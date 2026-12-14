import type { QuestionSummary } from './types.ts';

export function isStoredMessageKey(key: unknown): key is string {
  return typeof key === 'string' && /^message:(?:id|turn|turn-key):.{1,220}$/.test(key);
}

export function sameQuestionIdentity(a: QuestionSummary, b: QuestionSummary): boolean {
  if (a.key === b.key) return true;
  if (a.key.startsWith('message:id:') && b.key.startsWith('message:id:')) return false;
  const keys = new Set([a.key, ...a.identityKeys ?? []]);
  return [b.key, ...b.identityKeys ?? []].some((key) => /^(message:(id|turn|turn-key):)/.test(key) && keys.has(key));
}
export function sameQuestionSnapshot(a: QuestionSummary, b: QuestionSummary): boolean {
  return sameQuestionIdentity(a, b) && a.tooltip === b.tooltip;
}

export function matchingBookmark<T extends QuestionSummary>(question: QuestionSummary, bookmarks: readonly T[]): T | undefined {
  const exact = bookmarks.find((entry) => entry.key === question.key && entry.tooltip === question.tooltip);
  if (exact) return exact;
  const matches = bookmarks.filter((entry) => sameQuestionSnapshot(entry, question));
  return matches.length === 1 ? matches[0] : undefined;
}

export function questionTurnKeys(question: QuestionSummary): string[] {
  return [question.key, ...question.identityKeys ?? []].filter((key) => /^message:turn(?:-key)?:/.test(key));
}

// Shared turn metadata can identify a replaced slot, but must never make two
// different message IDs interchangeable as jump destinations.
export function sameQuestionTurn(a: QuestionSummary, b: QuestionSummary): boolean {
  const turns = new Set(questionTurnKeys(a));
  return questionTurnKeys(b).some((key) => turns.has(key));
}

// An explicit live anchor is a coordinate hint, never proof of success.
export function findQuestionAnchor(root: HTMLElement, entry: QuestionSummary): HTMLElement | null {
  const keys = new Set([entry.key, ...entry.identityKeys ?? []]);
  const matches = [...root.querySelectorAll<HTMLElement>('[data-message-id],[data-turn-id],[data-turn-key]')].filter((node) =>
    [['data-message-id','id'], ['data-turn-id','turn'], ['data-turn-key','turn-key']].some(([attribute, prefix]) => {
      const value = node.getAttribute(attribute!); return value !== null && keys.has(`message:${prefix}:${value}`);
    }));
  const outer = matches.filter((node) => !matches.some((other) => other !== node && other.contains(node)));
  return outer.length === 1 ? outer[0]! : null;
}
