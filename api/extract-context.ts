import { LocalBaselineSemanticExtractor } from '../src/engine/semanticExtractor.ts';
import { extractWithOpenAiCompatibleAdapter, type LlmAdapterEnv } from '../src/server/llmSemanticAdapter.ts';
import type { ConversationEvent } from '../src/types/models.ts';
import { assertPermittedConversationEvent, containsProtectedInformation } from '../src/utils/privacyGuard.ts';

export interface VercelLikeRequest {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}

export interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  json: (payload: unknown) => void;
}

const MAX_REQUEST_BYTES = 16_384;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;
const GLOBAL_DAILY_MAX_REQUESTS = 150;

const requestLogByClient = new Map<string, number[]>();

export function resetEndpointRateLimitsForTest(): void {
  requestLogByClient.clear();
}

function checkRateLimit(clientKey: string, nowMs: number): boolean {
  const history = requestLogByClient.get(clientKey) ?? [];
  const recent = history.filter((ts) => nowMs - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    requestLogByClient.set(clientKey, recent);
    return false;
  }
  recent.push(nowMs);
  requestLogByClient.set(clientKey, recent);
  return true;
}

async function checkSharedUpstashRateLimit(
  env: LlmAdapterEnv,
  clientKey: string,
): Promise<{ status: 'allowed' | 'limited' | 'unavailable'; reason?: string }> {
  const url = env.UPSTASH_REDIS_REST_URL?.trim();
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) {
    return { status: 'allowed' };
  }

  const dayBucket = new Date().toISOString().slice(0, 10);
  const minuteBucket = Math.floor(Date.now() / RATE_LIMIT_WINDOW_MS);
  const safeClient = clientKey.replace(/[^a-zA-Z0-9.:_-]/g, '_').slice(0, 64);

  try {
    const pipelineRes = await fetch(`${url.replace(/\/+$/, '')}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', `attune:rl:ip:${safeClient}:${minuteBucket}`],
        ['EXPIRE', `attune:rl:ip:${safeClient}:${minuteBucket}`, 120, 'NX'],
        ['INCR', `attune:rl:global:${dayBucket}`],
        ['EXPIRE', `attune:rl:global:${dayBucket}`, 90_000, 'NX'],
      ]),
    });

    if (!pipelineRes.ok) {
      return {
        status: 'unavailable',
        reason: `Shared quota store returned HTTP ${pipelineRes.status}; falling back cleanly without calling external AI.`,
      };
    }

    const results = (await pipelineRes.json()) as Array<{ result?: number }>;
    const ipCount = Number(results?.[0]?.result ?? 0);
    const globalCount = Number(results?.[2]?.result ?? 0);

    if (ipCount > RATE_LIMIT_MAX_REQUESTS) {
      return { status: 'limited', reason: 'Per-client shared rate limit exceeded.' };
    }
    if (globalCount > GLOBAL_DAILY_MAX_REQUESTS) {
      return { status: 'limited', reason: 'Daily public demonstration AI quota reached.' };
    }
    return { status: 'allowed' };
  } catch {
    return {
      status: 'unavailable',
      reason: 'Shared quota store unreachable; running cleanly in local mode without calling external AI.',
    };
  }
}

function buildPublicSafeguardFallback(
  events: readonly ConversationEvent[],
  evaluatedAt: string,
  reason: string,
) {
  const baseline = new LocalBaselineSemanticExtractor();
  const localOut = baseline.extract(events, evaluatedAt);
  return {
    ...localOut,
    providerName: `${baseline.providerName} (quota-guarded local mode)`,
    isLocalBaseline: true,
    mode: 'local_fallback' as const,
    status: 'failed_fallback' as const,
    errorCode: 'MISSING_CREDENTIALS' as const,
    fallbackReason: reason,
    notes: [
      reason,
      'Running safely in transparent limited local baseline mode without calling external paid APIs.',
    ],
  };
}

/**
 * Pure request handler shared by Vercel Serverless Function (`api/extract-context.ts`)
 * and local Vite dev middleware.
 *
 * Public-deployment safeguards:
 * - Method check (POST only) + JSON validation + 16 KB payload limit
 * - Per-instance rate limiter PLUS optional cross-instance Upstash Redis quota
 * - Public Vercel safeguard: unless `UPSTASH_REDIS_REST_URL` is configured or
 *   `ALLOW_UNSHARED_PUBLIC_LIVE_AI === 'true'`, public multi-instance runs fail closed
 *   to transparent local baseline rather than exposing an unguarded paid endpoint
 * - Supports `LIVE_AI_ENABLED=false` kill-switch
 * - Privacy boundary validation (rejects unsent/protected fields)
 * - Never logs raw user message content or server credentials
 */
export async function handleExtractContextHttp(
  method: string | undefined,
  rawBody: unknown,
  env: LlmAdapterEnv,
  clientKey = 'default',
): Promise<{ statusCode: number; payload: unknown }> {
  if (method !== 'POST') {
    return {
      statusCode: 405,
      payload: { error: 'Method not allowed. Use POST.' },
    };
  }

  if (!checkRateLimit(clientKey, Date.now())) {
    return {
      statusCode: 429,
      payload: { error: 'Rate limit exceeded. Please wait before submitting more requests.' },
    };
  }

  let parsedBody = rawBody;
  if (typeof rawBody === 'string') {
    try {
      parsedBody = JSON.parse(rawBody);
    } catch {
      return {
        statusCode: 400,
        payload: { error: 'Invalid JSON request body.' },
      };
    }
  }

  if (!parsedBody || typeof parsedBody !== 'object') {
    return {
      statusCode: 400,
      payload: { error: 'Request body must be a JSON object.' },
    };
  }

  const serializedSize = Buffer.byteLength(JSON.stringify(parsedBody), 'utf8');
  if (serializedSize > MAX_REQUEST_BYTES) {
    return {
      statusCode: 413,
      payload: { error: `Request payload exceeds ${MAX_REQUEST_BYTES} byte limit.` },
    };
  }

  const bodyObj = parsedBody as { events?: unknown; evaluatedAt?: unknown };
  if (!Array.isArray(bodyObj.events) || typeof bodyObj.evaluatedAt !== 'string') {
    return {
      statusCode: 400,
      payload: { error: 'Expected { events: ConversationEvent[], evaluatedAt: string }.' },
    };
  }

  const violations = containsProtectedInformation(bodyObj.events);
  if (violations.length > 0) {
    return {
      statusCode: 400,
      payload: {
        error: `Privacy boundary rejection: protected fields are prohibited (${violations.join(', ')}).`,
      },
    };
  }

  const events: ConversationEvent[] = [];
  for (const item of bodyObj.events) {
    if (!item || typeof item !== 'object') {
      return { statusCode: 400, payload: { error: 'Invalid ConversationEvent element.' } };
    }
    const ev = item as ConversationEvent;
    try {
      assertPermittedConversationEvent(ev);
    } catch (err) {
      return {
        statusCode: 400,
        payload: { error: err instanceof Error ? err.message : 'Privacy boundary error.' },
      };
    }
    events.push(ev);
  }

  if (env.LIVE_AI_ENABLED?.trim().toLowerCase() === 'false') {
    return {
      statusCode: 200,
      payload: buildPublicSafeguardFallback(
        events,
        bodyObj.evaluatedAt,
        'Live external AI is intentionally disabled via LIVE_AI_ENABLED=false.',
      ),
    };
  }

  const hasSharedLimiter = Boolean(
    env.UPSTASH_REDIS_REST_URL?.trim() && env.UPSTASH_REDIS_REST_TOKEN?.trim(),
  );

  if (
    env.VERCEL === '1' &&
    env.LLM_API_KEY?.trim() &&
    !hasSharedLimiter &&
    env.ALLOW_UNSHARED_PUBLIC_LIVE_AI !== 'true'
  ) {
    return {
      statusCode: 200,
      payload: buildPublicSafeguardFallback(
        events,
        bodyObj.evaluatedAt,
        'Public deployment running in quota-protected local mode (configure Upstash Redis for bounded global live AI limits).',
      ),
    };
  }

  if (hasSharedLimiter && env.LLM_API_KEY?.trim()) {
    const sharedCheck = await checkSharedUpstashRateLimit(env, clientKey);
    if (sharedCheck.status === 'limited') {
      return {
        statusCode: 429,
        payload: {
          error: sharedCheck.reason ?? 'Shared demonstration rate limit exceeded.',
        },
      };
    }
    if (sharedCheck.status === 'unavailable') {
      return {
        statusCode: 200,
        payload: buildPublicSafeguardFallback(
          events,
          bodyObj.evaluatedAt,
          sharedCheck.reason ?? 'Shared quota store unavailable; using bounded local fallback.',
        ),
      };
    }
  }

  const result = await extractWithOpenAiCompatibleAdapter(events, bodyObj.evaluatedAt, {
    env,
  });

  return {
    statusCode: 200,
    payload: result,
  };
}

function getClientKey(req: VercelLikeRequest): string {
  // Prefer edge/proxy-verified client headers over spoofable leftmost X-Forwarded-For values
  const vercelForwarded = req.headers?.['x-vercel-forwarded-for'];
  if (typeof vercelForwarded === 'string' && vercelForwarded.trim()) {
    return vercelForwarded.split(',').at(-1)!.trim();
  }
  const realIp = req.headers?.['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',').at(-1)!.trim();
  }
  return req.socket?.remoteAddress ?? 'vercel-client';
}

/**
 * Vercel-compatible serverless function entrypoint (`POST /api/extract-context`).
 */
export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse,
): Promise<void> {
  const { statusCode, payload } = await handleExtractContextHttp(
    req.method,
    req.body,
    process.env as LlmAdapterEnv,
    getClientKey(req),
  );
  res.status(statusCode).json(payload);
}
