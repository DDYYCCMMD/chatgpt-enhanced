import { bookmarkLink } from '../shared/bookmark-link.ts';
import { collectNavigationBookmarks, NAVIGATION_BOOKMARK_PREFIX } from '../storage/navigation-bookmarks.ts';
import type { StoredBookmark } from '../storage/navigation-bookmarks.ts';
import { featureSettingKey } from '../storage/settings.ts';

interface LibraryBookmark extends StoredBookmark {
  conversation: string;
}

export function bindBookmarkLibrary(document: Document): () => void {
  const search = document.querySelector<HTMLInputElement>('#search')!;
  const status = document.querySelector<HTMLElement>('#status')!;
  const results = document.querySelector<HTMLElement>('#results')!;
  const navigationNote = document.querySelector<HTMLElement>('#navigation-note')!;
  const navigationKey = featureSettingKey('chatNavigation');
  let bookmarks: LibraryBookmark[] = [];
  let navigationEnabled = false;
  let generation = 0;
  let ready = false;

  function render(): void {
    if (!ready) return;
    const query = search.value.trim().toLocaleLowerCase();
    const matches = bookmarks.filter(({ preview, tooltip }) => !query
      || preview.toLocaleLowerCase().includes(query) || tooltip.toLocaleLowerCase().includes(query));
    navigationNote.hidden = navigationEnabled || !bookmarks.length;
    status.textContent = !bookmarks.length ? '还没有问题书签。可在对话的问题导航中收藏。'
      : !matches.length ? '没有匹配的书签。'
      : query ? `找到 ${matches.length} 条书签，共 ${bookmarks.length} 条。` : `共 ${bookmarks.length} 条书签。`;

    const groups = new Map<string, HTMLUListElement>();
    const fragment = document.createDocumentFragment();
    for (const bookmark of matches) {
      let group = groups.get(bookmark.conversation);
      if (!group) {
        const section = document.createElement('section');
        const heading = document.createElement('h2');
        heading.textContent = `对话 ${bookmark.conversation.slice(0, 8)}`;
        heading.title = bookmark.conversation;
        group = document.createElement('ul');
        groups.set(bookmark.conversation, group);
        section.append(heading, group);
        fragment.append(section);
      }
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = bookmarkLink(bookmark.conversation, navigationEnabled ? bookmark.key : undefined);
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      const question = document.createElement('span');
      question.textContent = bookmark.preview || bookmark.tooltip || '收藏的问题';
      const arrow = document.createElement('span');
      arrow.className = 'open';
      arrow.textContent = '↗';
      arrow.setAttribute('aria-hidden', 'true');
      link.append(question, arrow);
      item.append(link);
      group.append(item);
    }
    results.replaceChildren(fragment);
  }

  async function load(): Promise<void> {
    const revision = ++generation;
    try {
      const values = await chrome.storage.local.get(null);
      if (revision !== generation) return;
      bookmarks = Object.entries(collectNavigationBookmarks(values)).map(([key, bookmark]) => ({
        ...bookmark, conversation: key.slice(NAVIGATION_BOOKMARK_PREFIX.length).split('.', 1)[0]!,
      })).sort((a, b) => a.conversation.localeCompare(b.conversation) || a.order - b.order || a.key.localeCompare(b.key));
      navigationEnabled = values[navigationKey] === true;
      ready = true;
      render();
    } catch {
      if (revision === generation) status.textContent = '无法读取本机书签，请刷新页面重试。';
    }
  }

  function onStorageChanged(changes: Record<string, chrome.storage.StorageChange>, area: string): void {
    if (area === 'local' && Object.keys(changes).some((key) => key === navigationKey || key.startsWith(NAVIGATION_BOOKMARK_PREFIX))) void load();
  }

  search.addEventListener('input', render);
  chrome.storage.onChanged.addListener(onStorageChanged);
  void load();
  return () => {
    generation++;
    search.removeEventListener('input', render);
    chrome.storage.onChanged.removeListener(onStorageChanged);
  };
}
