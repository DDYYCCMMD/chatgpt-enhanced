import { FEATURE_IDS } from '../shared/settings.ts';
import type { Color, HexColor } from '../shared/sidebar-colors/palette.ts';
import { chatColorStore } from './chat-colors.ts';
import { codexCloudColorStore } from './codex-cloud-colors.ts';
import { FAVORITE_COLOR_PREFIX, parseFavoriteColors } from './favorite-colors.ts';
import { collectNavigationBookmarks } from './navigation-bookmarks.ts';
import type { StoredBookmark } from './navigation-bookmarks.ts';
import { projectColorStore } from './project-colors.ts';
import { featureSettingKey } from './settings.ts';

const FORMAT = 'chatgpt-enhanced-preferences';
const settingKeys = FEATURE_IDS.map(featureSettingKey);
const colorStores = [projectColorStore, chatColorStore, codexCloudColorStore];

type Preferences = Record<string, boolean | Color | { name: string; color: HexColor }>;

type PreferencesBackup = { format: typeof FORMAT; preferences: Preferences } & (
  { version: 1; bookmarks?: never } | { version: 2; bookmarks: Record<string, StoredBookmark> }
);

function collectPreferences(values: Record<string, unknown>): Preferences {
  const preferences: Preferences = {};
  for (const key of settingKeys) {
    const value = values[key];
    if (typeof value === 'boolean') preferences[key] = value;
  }
  for (const store of colorStores) {
    for (const [id, color] of Object.entries(store.parse(values))) preferences[`${store.prefix}${id}`] = color;
  }
  for (const { id, name, color } of parseFavoriteColors(values)) {
    preferences[`${FAVORITE_COLOR_PREFIX}${id}`] = { name, color };
  }
  return preferences;
}

export async function exportPreferences(includeBookmarks = false): Promise<PreferencesBackup> {
  const values = await chrome.storage.local.get(null);
  const preferences = collectPreferences(values);
  if (!includeBookmarks) return { format: FORMAT, version: 1, preferences };
  return { format: FORMAT, version: 2, preferences, bookmarks: collectNavigationBookmarks(values) };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function parsePreferencesBackup(text: string): PreferencesBackup {
  let data: unknown;
  try { data = JSON.parse(text); }
  catch { throw new SyntaxError('文件不是有效的 JSON。'); }
  if (!isRecord(data) || data.format !== FORMAT) throw new SyntaxError('请选择 ChatGPT Enhanced 导出的配置文件。');
  if (data.version !== 1 && data.version !== 2) throw new SyntaxError('当前扩展版本无法读取此配置文件。');
  if (!isRecord(data.preferences)) throw new SyntaxError('配置文件缺少有效的设置条目。');
  const preferences = collectPreferences(data.preferences);
  if (Object.keys(preferences).length !== Object.keys(data.preferences).length) {
    throw new SyntaxError('配置文件包含无效或不受支持的设置条目。');
  }
  if (data.version === 1) return { format: FORMAT, version: 1, preferences };
  if (!isRecord(data.bookmarks)) throw new SyntaxError('配置文件缺少有效的问题书签。');
  const bookmarks = collectNavigationBookmarks(data.bookmarks);
  if (Object.keys(bookmarks).length !== Object.keys(data.bookmarks).length) {
    throw new SyntaxError('配置文件包含无效的问题书签。');
  }
  return { format: FORMAT, version: 2, preferences, bookmarks };
}

async function missingEntries<T>(entries: Record<string, T>): Promise<Record<string, T>> {
  const keys = Object.keys(entries);
  if (!keys.length) return {};
  const existing = await chrome.storage.local.get(keys);
  return Object.fromEntries(Object.entries(entries).filter(([key]) => !Object.hasOwn(existing, key)));
}

export async function previewPreferenceImport(backup: PreferencesBackup) {
  const { preferences, bookmarks = {} } = backup;
  const total = Object.keys(preferences).length;
  const bookmarkKeys = Object.keys(bookmarks);
  const settings = settingKeys.filter((key) => Object.hasOwn(preferences, key)).length;
  const favorites = Object.keys(preferences).filter((key) => key.startsWith(FAVORITE_COLOR_PREFIX)).length;
  const missing = await missingEntries({ ...preferences, ...bookmarks });
  const bookmarkAdded = bookmarkKeys.filter((key) => Object.hasOwn(missing, key)).length;
  const added = Object.keys(missing).length - bookmarkAdded;
  return {
    settings, colors: total - settings - favorites, favorites, added, skipped: total - added,
    bookmarks: bookmarkKeys.length, bookmarkAdded, bookmarkSkipped: bookmarkKeys.length - bookmarkAdded,
  };
}

export async function importPreferences(backup: PreferencesBackup, includeBookmarks = false): Promise<{ added: number; skipped: number }> {
  const entries = includeBookmarks ? { ...backup.preferences, ...backup.bookmarks } : backup.preferences;
  // Read again at confirmation because another tab may have changed settings since preview.
  const missing = await missingEntries(entries);
  const added = Object.keys(missing).length;
  if (added) await chrome.storage.local.set(missing);
  return { added, skipped: Object.keys(entries).length - added };
}
