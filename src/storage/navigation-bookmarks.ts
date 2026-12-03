import type { IndexedQuestion } from '../features/chat-navigation/types.ts';
import { parseStoredQuestion } from './navigation-backup.ts';

export const NAVIGATION_BOOKMARK_PREFIX = 'navigation.bookmark.v1.';

export function createNavigationBookmarks(options: {
  update(entries: readonly IndexedQuestion[], ready: boolean): void;
  error(): void;
}) {
  const available = typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
  let active = true;
  let generation = 0;
  let prefix = '';
  let ready = false;
  const entries = new Map<string, IndexedQuestion>();
  const pendingChanges = new Map<string, unknown>();
  const saving = new Set<string>();
  const publish = () => options.update([...entries.values()].sort((a, b) => a.order - b.order), ready);

  function apply(key: string, value: unknown): void {
    const order = (value as Partial<IndexedQuestion> | undefined)?.order;
    const entry = parseStoredQuestion(value, typeof order === 'number' && Number.isSafeInteger(order) && order > 0 ? order : 1);
    if (entry && key === entry.key) entries.set(key, entry);
    else entries.delete(key);
  }

  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string): void => {
    if (area !== 'local' || !active || !prefix) return;
    let changed = false;
    for (const [storageKey, change] of Object.entries(changes)) {
      if (!storageKey.startsWith(prefix)) continue;
      const key = storageKey.slice(prefix.length);
      if (ready) { apply(key, change.newValue); changed = true; }
      else pendingChanges.set(key, change.newValue);
    }
    if (changed) publish();
  };
  if (available) chrome.storage.onChanged.addListener(listener);

  return {
    activate(route: string | null): void {
      const version = ++generation;
      prefix = route && /^[a-z0-9-]{1,128}$/.test(route) ? `${NAVIGATION_BOOKMARK_PREFIX}${route}.` : '';
      ready = false; entries.clear(); pendingChanges.clear(); publish();
      if (!available || !prefix) return;
      void chrome.storage.local.get(null).then((stored) => {
        if (!active || version !== generation) return;
        for (const [key, value] of Object.entries(stored)) {
          if (key.startsWith(prefix)) apply(key.slice(prefix.length), value);
        }
        for (const [key, value] of pendingChanges) apply(key, value);
        pendingChanges.clear(); ready = true; publish();
      }).catch(() => { if (active && version === generation) options.error(); });
    },
    async set(question: IndexedQuestion, bookmarked: boolean): Promise<void> {
      if (!active || !available || !ready) return;
      const entry = parseStoredQuestion(question, question.order);
      if (!entry) return;
      const key = prefix + entry.key;
      if (saving.has(key)) return;
      const version = generation;
      saving.add(key);
      try {
        if (bookmarked) {
          const { key: id, preview, tooltip, position, order, identityKeys } = entry;
          await chrome.storage.local.set({ [key]: { key: id, preview, tooltip, position, order, identityKeys } });
        } else await chrome.storage.local.remove(key);
      } catch {
        if (active && version === generation) options.error();
      } finally {
        saving.delete(key);
      }
    },
    dispose(): void {
      active = false;
      if (available) chrome.storage.onChanged.removeListener(listener);
      entries.clear(); pendingChanges.clear();
    },
  };
}
