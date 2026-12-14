import type { IndexedQuestion } from '../features/chat-navigation/types.ts';
import { isBookmarkConversationId } from '../shared/bookmark-link.ts';
import { parseStoredQuestion } from './navigation-backup.ts';

export const NAVIGATION_BOOKMARK_PREFIX = 'navigation.bookmark.v1.';

function parseBookmark(value: unknown): IndexedQuestion | undefined {
  const order = (value as Partial<IndexedQuestion> | undefined)?.order;
  return parseStoredQuestion(value, typeof order === 'number' && Number.isSafeInteger(order) && order > 0 ? order : 1);
}

function bookmarkSnapshot({ key, preview, tooltip, position, order, identityKeys, placeholder }: IndexedQuestion) {
  return { key, preview, tooltip, position, order, identityKeys, ...(placeholder && { placeholder }) };
}

export type StoredBookmark = ReturnType<typeof bookmarkSnapshot>;

export function collectNavigationBookmarks(values: Record<string, unknown>): Record<string, StoredBookmark> {
  const bookmarks: Record<string, StoredBookmark> = {};
  for (const [key, value] of Object.entries(values)) {
    if (!key.startsWith(NAVIGATION_BOOKMARK_PREFIX)) continue;
    const suffix = key.slice(NAVIGATION_BOOKMARK_PREFIX.length);
    const separator = suffix.indexOf('.');
    if (separator < 0 || !isBookmarkConversationId(suffix.slice(0, separator))) continue;
    const entry = parseBookmark(value);
    if (entry && entry.key === suffix.slice(separator + 1)) bookmarks[key] = bookmarkSnapshot(entry);
  }
  return bookmarks;
}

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
    const entry = parseBookmark(value);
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
      prefix = route && isBookmarkConversationId(route) ? `${NAVIGATION_BOOKMARK_PREFIX}${route}.` : '';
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
          await chrome.storage.local.set({ [key]: bookmarkSnapshot(entry) });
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
