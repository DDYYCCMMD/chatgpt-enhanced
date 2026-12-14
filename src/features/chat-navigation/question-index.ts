import type { IndexedQuestion, Question } from './types.ts';
import { scrollRoot } from './scroll.ts';
import { sameQuestionSnapshot, sameQuestionTurn } from './identity.ts';

// Page-memory summaries only: never retain detached DOM in the history index.
export function createQuestionIndex(window: Window, limit = 2000) {
  const entries = new Map<string, IndexedQuestion>();
  let order: string[] = [];
  let previousWindow: string[] = [];
  let previousTop = 0;
  let previousTargets = new WeakMap<HTMLElement, string>();
  const retired = new Set<string>();
  function retire(key: string): void {
    retired.add(key);
    if (retired.size > limit) retired.delete(retired.values().next().value!);
  }
  function replace(key: string, replacement: string): boolean {
    if (key === replacement || !entries.delete(key)) return false;
    retire(key);
    order = [...new Set(order.map((item) => item === key ? replacement : item))];
    previousWindow = [...new Set(previousWindow.map((item) => item === key ? replacement : item))];
    return true;
  }
  const ordered = () => {
    const existing = order.flatMap((key) => {
      const entry = entries.get(key);
      return entry ? [entry] : [];
    });
    const results = [...existing.filter((entry) => !entry.missingFromScan), ...existing.filter((entry) => entry.missingFromScan)];
    results.forEach((entry, index) => { entry.order = index + 1; });
    return results;
  };
  return {
    confirmScan(keys: readonly string[]): IndexedQuestion[] {
      const verified = new Set(keys.filter((key) => entries.has(key)));
      if (!verified.size) return ordered();
      const remaining = order.filter((key) => !verified.has(key));
      for (const key of verified) delete entries.get(key)!.missingFromScan;
      for (const key of remaining) {
        const entry = entries.get(key);
        if (entry) entry.missingFromScan = true;
      }
      order = [...verified, ...remaining];
      return ordered();
    },
    restore(saved: readonly IndexedQuestion[]): void {
      const liveOrder = order;
      const restored: string[] = [];
      for (const entry of saved) {
        if (retired.has(entry.key)) continue;
        const known = entries.get(entry.key) ?? [...entries.values()].find((known) => sameQuestionSnapshot(known, entry));
        if (known) { if (!restored.includes(known.key)) restored.push(known.key); continue; }
        if (entries.size >= limit) continue;
        const { positionSample: _sessionGeometry, ...summary } = entry;
        entries.set(entry.key, { ...summary }); restored.push(entry.key);
      }
      // Storage can return after the page has already mounted its last turns.
      // Keep live values, but do not put that tail before the restored history.
      order = restored;
      for (let i = 0; i < liveOrder.length; i++) {
        const key = liveOrder[i]!;
        if (order.includes(key)) continue;
        const before = liveOrder[i - 1];
        const after = liveOrder.slice(i + 1).find((item) => order.includes(item));
        const at = before && order.includes(before) ? order.indexOf(before) + 1
          : after ? order.indexOf(after) : order.length;
        order.splice(at, 0, key);
      }
    },
    merge(mounted: readonly Question[]): IndexedQuestion[] {
      if (!mounted.length) return ordered();
      const container = scrollRoot(mounted[0]!.target, window);
      const top = container?.scrollTop ?? window.scrollY;
      const windowKeys: string[] = [];
      const mountedKeys = new Set(mounted.map((question) => question.key));
      const nextTargets = new WeakMap<HTMLElement, string>();
      for (const question of mounted) {
        const box = question.message.getBoundingClientRect();
        // Inactive cached panes have no geometry; never replace usable hints with 0.
        if (!box.width) continue;
        // A virtualized history window can reuse turn metadata. Only infer
        // replacement from an in-place update to the same mounted turn.
        const previousKey = previousTargets.get(question.target);
        const previous = previousKey ? entries.get(previousKey) : undefined;
        if (previous && previous.key !== question.key && !mountedKeys.has(previous.key)
          && Math.abs(top - previousTop) <= 2 && sameQuestionTurn(previous, question)
          && !sameQuestionSnapshot(previous, question)) {
          replace(previous.key, question.key);
        }
        if (!entries.has(question.key) && entries.size >= limit) continue;
        retired.delete(question.key); // A deliberate return to an older live branch is allowed.
        const position = box.top - (container?.getBoundingClientRect().top ?? 0) + top;
        const { key, preview, tooltip, searchText, order: ordinal } = question;
        for (const alias of question.identityKeys ?? []) {
          const previous = entries.get(alias);
          if (previous && alias !== key && sameQuestionSnapshot(previous, question)) {
            entries.delete(alias); order = order.map((item) => item === alias ? key : item);
            previousWindow = previousWindow.map((item) => item === alias ? key : item);
          }
        }
        entries.set(key, { key, identityKeys: question.identityKeys ?? [], preview, tooltip, searchText, order: ordinal,
          ...(question.placeholder && { placeholder: true }), position: Math.max(0, position),
          positionSample: { height: container?.scrollHeight ?? question.message.ownerDocument.scrollingElement?.scrollHeight ?? 0,
            width: container?.clientWidth || window.innerWidth } });
        windowKeys.push(key);
        nextTargets.set(question.target, key);
      }
      // Native history loading rebases pixels. Preserve known logical order and
      // merge overlapping DOM windows instead of globally sorting cached offsets.
      for (let i = 0; i < windowKeys.length; i++) {
        const key = windowKeys[i]!;
        const before = windowKeys[i - 1];
        const after = windowKeys.slice(i + 1).find((item) => order.includes(item));
        let at = order.indexOf(key);
        if (before && at >= 0 && at < order.indexOf(before)) { order.splice(at, 1); at = -1; }
        if (at >= 0) continue;
        const previous = before ?? (top < previousTop ? undefined : previousWindow.at(-1));
        const next = after ?? (top < previousTop ? previousWindow[0] : undefined);
        const insert = previous && order.includes(previous) ? order.indexOf(previous) + 1
          : next && order.includes(next) ? order.indexOf(next) : top < previousTop ? 0 : order.length;
        order.splice(insert, 0, key);
      }
      if (windowKeys.length) { previousWindow = windowKeys; previousTop = top; }
      previousTargets = nextTargets;
      return ordered();
    },
    get: (key: string) => {
      if (entries.has(key)) return entries.get(key);
      const matches = [...entries.values()].filter((entry) => entry.identityKeys?.includes(key));
      return matches.length === 1 ? matches[0] : undefined;
    },
    replace,
    truncateAfter(key: string): void {
      const at = order.indexOf(key);
      if (at < 0) return;
      for (const stale of order.slice(at + 1)) { entries.delete(stale); retire(stale); }
      order = order.slice(0, at + 1);
      previousWindow = previousWindow.filter((item) => entries.has(item));
    },
    remove(key: string): boolean {
      order = order.filter((item) => item !== key);
      previousWindow = previousWindow.filter((item) => item !== key);
      const removed = entries.delete(key);
      if (removed) retire(key);
      return removed;
    },
    get size() { return entries.size; },
    get full() { return entries.size >= limit; },
    isRetired: (key: string) => retired.has(key),
    clear(): void { entries.clear(); retired.clear(); order = []; previousWindow = []; previousTop = 0; previousTargets = new WeakMap(); },
  };
}
