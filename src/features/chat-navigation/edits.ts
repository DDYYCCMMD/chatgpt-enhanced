import { MESSAGE_EDITOR_SELECTOR } from './discovery.ts';
import { sameQuestionSnapshot, sameQuestionTurn } from './identity.ts';
import type { Question, QuestionSummary } from './types.ts';

// An observed native inline editor is evidence of an edit, unlike a virtualized
// message simply disappearing. Keep summaries and a weak anchor, never draft text.
export function createQuestionEditTracker() {
  const pending = new Map<string, { original: QuestionSummary; target: WeakRef<HTMLElement>; window: QuestionSummary[]; unresolvedAt: number | null }>();
  const summary = ({ key, identityKeys, preview, tooltip, searchText, order }: QuestionSummary): QuestionSummary =>
    ({ key, identityKeys: identityKeys ?? [], preview, tooltip, searchText, order });
  return {
    capture(root: HTMLElement, questions: readonly Question[]): boolean {
      let captured = false;
      for (const question of questions) {
        if (pending.has(question.key) || !root.contains(question.target) || !question.target.querySelector(MESSAGE_EDITOR_SELECTOR)) continue;
        pending.set(question.key, { original: summary(question), target: new WeakRef(question.target), window: questions.map(summary), unresolvedAt: null });
        captured = true;
      }
      return captured;
    },
    reconcile(root: HTMLElement, next: readonly Question[], index: {
      replace(key: string, replacement: string): boolean;
      truncateAfter(key: string): void;
      remove(key: string): boolean;
    }): boolean {
      let settling = false;
      for (const [key, edit] of pending) {
        const target = edit.target.deref();
        if (target && root.contains(target) && target.querySelector(MESSAGE_EDITOR_SELECTOR)) { edit.unresolvedAt = null; continue; }
        if (next.some((question) => sameQuestionSnapshot(question, edit.original))) { pending.delete(key); continue; }
        let candidates = next.filter((question) => question.target === target || sameQuestionTurn(question, edit.original));
        if (!candidates.length) {
          const at = edit.window.findIndex((question) => question.key === key);
          const before = edit.window.slice(0, at).reverse().map((entry) => next.findIndex((question) => sameQuestionSnapshot(question, entry))).find((i) => i >= 0);
          const after = edit.window.slice(at + 1).map((entry) => next.findIndex((question) => sameQuestionSnapshot(question, entry))).find((i) => i >= 0);
          if (before !== undefined || after !== undefined || edit.window.length === 1) {
            candidates = next.slice(before === undefined ? 0 : before + 1, after)
              .filter((question) => !edit.window.some((entry) => sameQuestionSnapshot(question, entry)));
          }
        }
        if (!candidates.length) {
          // Editor removal alone is not evidence of saving: it can be cancelled
          // or virtualized. Allow a short render handoff, then keep the cache if
          // no replacement can be proved. Never prune on disappearance alone.
          edit.unresolvedAt ??= Date.now();
          if (Date.now() - edit.unresolvedAt < 1000) settling = true;
          else pending.delete(key);
          continue;
        }
        // Saving an edited user turn changes its branch. Drop the cached suffix;
        // merge() will re-add only messages actually rendered on the new branch.
        index.truncateAfter(key);
        if (candidates.length === 1) index.replace(key, candidates[0]!.key);
        else index.remove(key); // Retire the obsolete entry without guessing a replacement.
        pending.delete(key);
      }
      return settling;
    },
    has: (key: string) => pending.has(key),
    clear: () => pending.clear(),
  };
}
