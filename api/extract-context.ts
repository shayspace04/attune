import { extractWithOpenAiCompatibleAdapter, type LlmAdapterEnv } from '../src/server/llmSemanticAdapter.ts';
import type { ConversationEvent } from '../src/types/models.ts';
import { assertPermittedConversationEvent, containsProtectedInformation } from '../src/utils/privacyGuard.ts';

export interface VercelLikeRequest {
  method?: string;
  body?: unknown;
}

export interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  json: (payload: unknown) => void;
}

/**
 * Pure request handler shared by Vercel Serverless Function (`api/extract-context.ts`)
 * and local Vite dev middleware.
 */
export async function handleExtractContextHttp(
  method: string | undefined,
  rawBody: unknown,
  env: LlmAdapterEnv,
): Promise<{ statusCode: number; payload: unknown }> {
  if (method !== 'POST') {
    return {
      statusCode: 405,
      payload: { error: 'Method not allowed. Use POST.' },
    };
  }

  if (!rawBody || typeof rawBody !== 'object') {
    return {
      statusCode: 400,
      payload: { error: 'Request body must be a JSON object.' },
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

/**
 * Vercel-compatible serverless function entrypoint (`POST /api/extract-context`).
 * Reads server-side LLM_API_KEY / LLM_BASE_URL / LLM_MODEL from process.env;
 * credentials never reach browser code.
 */
export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse,
): Promise<void> {
  const { statusCode, payload } = await handleExtractContextHttp(
    req.method,
    req.body,
    process.env as LlmAdapterEnv,
  );
  res.status(statusCode).json(payload);
}
