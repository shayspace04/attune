import type {
  ConversationEvent,
  SemanticExtractionResult,
} from '../types/models.ts';
import { assertPermittedConversationEvent } from '../utils/privacyGuard.ts';
import {
  type AsyncSemanticExtractor,
  LocalBaselineSemanticExtractor,
} from './semanticExtractor.ts';

/**
 * Browser-safe semantic extractor client.
 * Calls the server-side `/api/extract-context` endpoint with minimized submitted events
 * and NEVER accesses or embeds API keys in browser code.
 *
 * If the server endpoint fails or lacks credentials, falls back transparently to
 * `LocalBaselineSemanticExtractor` without pretending fallback output came from an LLM.
 */
export class RemoteApiSemanticExtractor implements AsyncSemanticExtractor {
  readonly providerName = 'remote-api-client';
  readonly isLocalBaseline = false;
  private readonly endpoint: string;
  private readonly customFetch?: typeof fetch;
  private readonly fallback = new LocalBaselineSemanticExtractor();

  constructor(endpoint = '/api/extract-context', fetchImpl?: typeof fetch) {
    this.endpoint = endpoint;
    this.customFetch = fetchImpl;
  }

  extract(
    events: readonly ConversationEvent[],
    evaluatedAt: string,
  ): SemanticExtractionResult {
    return this.fallback.extract(events, evaluatedAt);
  }

  async extractAsync(
    events: readonly ConversationEvent[],
    evaluatedAt: string,
  ): Promise<SemanticExtractionResult> {
    for (const ev of events) {
      assertPermittedConversationEvent(ev);
    }

    // Never call network when there are zero submitted text events
    const hasSubmittedText = events.some((e) => e.text.trim().length > 0);
    if (!hasSubmittedText) {
      return this.fallback.extract(events, evaluatedAt);
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId =
      controller && !this.customFetch
        ? setTimeout(() => controller.abort(), 14_000)
        : null;

    try {
      const doFetch = this.customFetch ?? ((url: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(url, init));
      const res = await doFetch(this.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: !this.customFetch && controller ? controller.signal : undefined,
        body: JSON.stringify({
          events: events.map((e) => ({
            id: e.id,
            userId: e.userId,
            submitted: e.submitted,
            timestamp: e.timestamp,
            text: e.text,
            selectedActionChip: e.selectedActionChip,
            selectedFeelingTag: e.selectedFeelingTag,
            requestedReminderCategory: e.requestedReminderCategory,
            requestedReminderDelayHours: e.requestedReminderDelayHours,
          })),
          evaluatedAt,
        }),
      });

      if (!res.ok) {
        const local = this.fallback.extract(events, evaluatedAt);
        return {
          ...local,
          providerName: `${local.providerName} (fallback after HTTP ${res.status})`,
          mode: 'local_fallback',
          status: 'failed_fallback',
          errorCode: 'NETWORK_ERROR',
          fallbackReason: `Server extraction endpoint returned HTTP ${res.status}.`,
          notes: [
            `Server endpoint returned HTTP ${res.status}; fell back transparently to limited local baseline.`,
          ],
        };
      }

      const data = (await res.json()) as SemanticExtractionResult;
      if (!data || typeof data !== 'object' || !Array.isArray(data.structuredSignals)) {
        const local = this.fallback.extract(events, evaluatedAt);
        return {
          ...local,
          providerName: `${local.providerName} (fallback after invalid server payload)`,
          mode: 'local_fallback',
          status: 'failed_fallback',
          errorCode: 'SCHEMA_VALIDATION_FAILED',
          fallbackReason: 'Invalid payload from /api/extract-context.',
        };
      }

      return data;
    } catch (error) {
      const local = this.fallback.extract(events, evaluatedAt);
      return {
        ...local,
        providerName: `${local.providerName} (fallback after network error)`,
        mode: 'local_fallback',
        status: 'failed_fallback',
        errorCode: 'NETWORK_ERROR',
        fallbackReason:
          error instanceof Error ? error.message : 'Unable to reach /api/extract-context.',
        notes: [
          'Server extraction endpoint unreachable; fell back transparently to limited local baseline.',
        ],
      };
    } finally {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
    }
  }
}
