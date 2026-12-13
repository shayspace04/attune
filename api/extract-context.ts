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

/**
 * Pure request handler shared by Vercel Serverless Function (`api/extract-context.ts`)
 * and local Vite dev middleware.
 *
 * Public-deployment protections:
 * - Method check (POST only)
 * - Request size cap (16 KB)
 * - Per-instance sliding-window rate limit (NOTE: in-memory Map bounds a single warm
 *   serverless container only; distributed multi-instance deployments require shared store)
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

  if (!rawBody || typeof rawBody !== 'object') {
    return {
      statusCode: 400,
      payload: { error: 'Request body must be a JSON object.' },
    };
  }

  const serializedSize = Buffer.byteLength(JSON.stringify(rawBody), 'utf8');
  if (serializedSize > MAX_REQUEST_BYTES) {
    return {
      statusCode: 413,
      payload: { error: `Request payload exceeds ${MAX_REQUEST_BYTES} byte limit.` },
    };
  }

  const bodyObj = rawBody as { events?: unknown; evaluatedAt?: unknown };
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

  const result = await extractWithOpenAiCompatibleAdapter(events, bodyObj.evaluatedAt, {
    env,
  });

  return {
    statusCode: 200,
    payload: result,
  };
}

function getClientKey(req: VercelLikeRequest): string {
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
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
