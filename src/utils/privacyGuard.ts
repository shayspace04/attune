import type { ConversationEvent, SimulationState } from '../types/models.ts';

/**
 * Keys that represent Protected Information and must never appear in persisted state,
 * telemetry, or context processing inputs.
 */
export const PROTECTED_FIELD_KEYS = [
  'unsentDraft',
  'draftText',
  'deletedDraft',
  'deletedDrafts',
  'keystrokes',
  'keystrokeLog',
  'clipboardContent',
  'clipboardText',
] as const;

/**
 * Validates that a ConversationEvent represents an explicitly submitted message
 * and does not carry any protected transient fields.
 */
export function assertPermittedConversationEvent(event: ConversationEvent): void {
  if (event.submitted !== true) {
    throw new Error('Privacy boundary violation: unsent conversation drafts cannot enter engine state.');
  }

  const raw = event as unknown as Record<string, unknown>;
  for (const forbiddenKey of PROTECTED_FIELD_KEYS) {
    if (forbiddenKey in raw && raw[forbiddenKey] !== undefined) {
      throw new Error(
        `Privacy boundary violation: protected field "${forbiddenKey}" is prohibited in ConversationEvent.`,
      );
    }
  }
}

/**
 * Recursively inspects any serialized SimulationState object to verify that
 * no protected information keys exist anywhere inside engine or persisted state.
 */
export function containsProtectedInformation(value: unknown): string[] {
  const violations: string[] = [];
  const forbiddenSet = new Set<string>(PROTECTED_FIELD_KEYS);

  function walk(node: unknown, path: string): void {
    if (node === null || typeof node !== 'object') {
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((item, index) => walk(item, `${path}[${index}]`));
      return;
    }
    const record = node as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      const nextPath = path ? `${path}.${key}` : key;
      if (forbiddenSet.has(key)) {
        violations.push(nextPath);
      }
      walk(record[key], nextPath);
    }
  }

  walk(value, 'state');
  return violations;
}

/**
 * Strips any accidental protected keys before accepting external state snapshots.
 */
export function sanitizeSimulationState(state: SimulationState): SimulationState {
  const permittedConversations = state.conversationEvents.filter((event) => {
    if (event.submitted !== true) {
      return false;
    }
    assertPermittedConversationEvent(event);
    return true;
  });

  const violations = containsProtectedInformation({
    ...state,
    conversationEvents: permittedConversations,
  });

  if (violations.length > 0) {
    throw new Error(`Privacy boundary violation detected at: ${violations.join(', ')}`);
  }

  return {
    ...state,
    conversationEvents: permittedConversations,
  };
}
