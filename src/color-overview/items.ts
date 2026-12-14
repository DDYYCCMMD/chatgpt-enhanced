import { getLanguage, t } from '../shared/language.ts';
import { colorItemPath } from '../shared/sidebar-colors/item-details.ts';
import { colorToHex } from '../shared/sidebar-colors/palette.ts';
import type { Color, HexColor } from '../shared/sidebar-colors/palette.ts';
import { chatColorStore } from '../storage/chat-colors.ts';
import { codexCloudColorStore } from '../storage/codex-cloud-colors.ts';
import { COLOR_ITEM_DETAILS_PREFIX, parseColorItemDetails } from '../storage/color-item-details.ts';
import { FAVORITE_COLOR_PREFIX, parseFavoriteColors } from '../storage/favorite-colors.ts';
import { projectColorStore } from '../storage/project-colors.ts';

const groups = [
  { kind: 'project', get label() { return t('项目', 'Projects'); }, store: projectColorStore },
  { kind: 'chat', get label() { return t('聊天', 'Chats'); }, store: chatColorStore },
  { kind: 'codex-cloud', label: 'Codex Cloud', store: codexCloudColorStore },
] as const;

type Group = (typeof groups)[number];
export interface ColoredItem {
  key: string;
  id: string;
  store: Group['store'];
  title: string;
  searchTitle: string;
  missingTitle: boolean;
  savedColor: Color;
  color: HexColor;
  href: string;
}

export interface ColorOverviewSnapshot {
  groups: readonly (Group & { items: readonly ColoredItem[] })[];
  favorites: ReturnType<typeof parseFavoriteColors>;
}

export function normalizeTitle(text: string): string {
  return text.normalize('NFKC').toLocaleLowerCase();
}

function colorKey(key: string): string {
  return key.startsWith(COLOR_ITEM_DETAILS_PREFIX) ? key.slice(COLOR_ITEM_DETAILS_PREFIX.length) : key;
}

function matchesGroup(key: string): boolean {
  return groups.some(({ store }) => key.startsWith(store.prefix));
}

export function observeColorOverview(
  onSnapshot: (state: ColorOverviewSnapshot) => void,
  onError: () => void,
): () => void {
  const collator = new Intl.Collator(getLanguage());
  const values = new Map<string, unknown>();
  const favoriteValues = new Map<string, unknown>();
  const pending = new Map<string, unknown>();
  const cache = groups.map((group) => ({ group, items: new Map<string, ColoredItem>(), sorted: [] as ColoredItem[] }));
  let favorites: ColorOverviewSnapshot['favorites'] = [];
  let active = true;
  let initialized = false;

  function apply(entries: Iterable<[string, unknown]>): boolean {
    const changedKeys = new Set<string>();
    let favoritesChanged = false;
    for (const [key, value] of entries) {
      if (key.startsWith(FAVORITE_COLOR_PREFIX)) {
        if (value === undefined) favoriteValues.delete(key);
        else favoriteValues.set(key, value);
        favoritesChanged = true;
        continue;
      }
      const identity = colorKey(key);
      if (!matchesGroup(identity)) continue;
      if (value === undefined) values.delete(key);
      else values.set(key, value);
      changedKeys.add(identity);
    }
    if (favoritesChanged) {
      favorites = parseFavoriteColors(Object.fromEntries(favoriteValues)).sort((a, b) => collator.compare(a.name, b.name));
    }
    const dirty = new Set<(typeof cache)[number]>();
    for (const key of changedKeys) {
      const entry = cache.find(({ group }) => key.startsWith(group.store.prefix))!;
      const { group: { kind, store }, items } = entry;
      const id = key.slice(store.prefix.length);
      const parsed = store.parse({ [key]: values.get(key) });
      const savedColor = Object.hasOwn(parsed, id) ? parsed[id] : undefined;
      if (!savedColor) {
        if (items.delete(key)) dirty.add(entry);
        continue;
      }
      const { title, path } = parseColorItemDetails(values.get(`${COLOR_ITEM_DETAILS_PREFIX}${key}`));
      const href = new URL(colorItemPath(kind, id, path), 'https://chatgpt.com').href;
      const label = title ?? t(`待同步标题 · ${id.slice(-8)}`, `Title pending · ${id.slice(-8)}`);
      const previous = items.get(key);
      if (previous?.savedColor === savedColor && previous.title === label && previous.href === href && previous.missingTitle === !title) continue;
      items.set(key, { key, id, store, savedColor, color: colorToHex(savedColor), href, title: label,
        searchTitle: normalizeTitle(title ?? id), missingTitle: !title });
      dirty.add(entry);
    }
    for (const entry of dirty) {
      entry.sorted = [...entry.items.values()].sort((a, b) => collator.compare(a.title, b.title) || a.href.localeCompare(b.href));
    }
    return favoritesChanged || dirty.size > 0;
  }

  const publish = () => onSnapshot({ groups: cache.map(({ group, sorted }) => ({ ...group, items: sorted })), favorites });
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string): void => {
    if (!active || area !== 'local') return;
    const entries = Object.entries(changes).filter(([key]) => key.startsWith(FAVORITE_COLOR_PREFIX) || matchesGroup(colorKey(key)))
      .map(([key, { newValue }]): [string, unknown] => [key, newValue]);
    if (!initialized) for (const [key, value] of entries) pending.set(key, value);
    else if (apply(entries)) publish();
  };

  chrome.storage.onChanged.addListener(listener);
  function dispose(): void {
    active = false;
    pending.clear();
    values.clear();
    favoriteValues.clear();
    favorites = [];
    for (const entry of cache) { entry.items.clear(); entry.sorted = []; }
    chrome.storage.onChanged.removeListener(listener);
  }

  void chrome.storage.local.get(null).then((stored) => {
    if (!active) return;
    apply([...Object.entries(stored), ...pending]);
    pending.clear();
    initialized = true;
    publish();
  }).catch(() => {
    if (!active) return;
    dispose();
    onError();
  });
  return dispose;
}
