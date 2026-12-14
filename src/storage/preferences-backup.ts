import { t } from '../shared/language.ts';
import { FEATURE_IDS } from '../shared/settings.ts';
import { colorToHex } from '../shared/sidebar-colors/palette.ts';
import type { Color, HexColor } from '../shared/sidebar-colors/palette.ts';
import { chatColorStore } from './chat-colors.ts';
import { codexCloudColorStore } from './codex-cloud-colors.ts';
import { COLOR_ITEM_DETAILS_PREFIX, parseColorItemDetails } from './color-item-details.ts';
import { FAVORITE_COLOR_PREFIX, parseFavoriteColors } from './favorite-colors.ts';
import { collectNavigationBookmarks } from './navigation-bookmarks.ts';
import type { StoredBookmark } from './navigation-bookmarks.ts';
import { projectColorStore } from './project-colors.ts';
import { featureSettingKey } from './settings.ts';

const FORMAT = 'chatgpt-enhanced-preferences';
const settingKeys = FEATURE_IDS.map(featureSettingKey);
const colorStores = [projectColorStore, chatColorStore, codexCloudColorStore];

export type PreferenceValue = boolean | Color | { name: string; color: HexColor };
type Preferences = Record<string, PreferenceValue>;

export interface PreferenceConflict {
  key: string;
  local: PreferenceValue | null;
  incoming: PreferenceValue;
  title?: string;
}

interface ImportPlan {
  missingKeys: readonly string[];
  overrides: readonly PreferenceConflict[];
}

export class PreferenceImportChangedError extends Error {}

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
  catch { throw new SyntaxError(t('文件不是有效的 JSON。', 'Invalid JSON file.')); }
  if (!isRecord(data) || data.format !== FORMAT) throw new SyntaxError(t('请选择 ChatGPT Enhanced 导出的配置文件。', 'Choose a settings file exported by ChatGPT Enhanced.'));
  if (data.version !== 1 && data.version !== 2) throw new SyntaxError(t('当前扩展版本无法读取此配置文件。', 'This version cannot read that settings file.'));
  if (!isRecord(data.preferences)) throw new SyntaxError(t('配置文件缺少有效的设置条目。', 'Missing or invalid settings.'));
  const preferences = collectPreferences(data.preferences);
  if (Object.keys(preferences).length !== Object.keys(data.preferences).length) {
    throw new SyntaxError(t('配置文件包含无效或不受支持的设置条目。', 'The file contains invalid or unsupported settings.'));
  }
  if (data.version === 1) return { format: FORMAT, version: 1, preferences };
  if (!isRecord(data.bookmarks)) throw new SyntaxError(t('配置文件缺少有效的问题书签。', 'The file has no valid question bookmarks.'));
  const bookmarks = collectNavigationBookmarks(data.bookmarks);
  if (Object.keys(bookmarks).length !== Object.keys(data.bookmarks).length) {
    throw new SyntaxError(t('配置文件包含无效的问题书签。', 'The file contains invalid question bookmarks.'));
  }
  return { format: FORMAT, version: 2, preferences, bookmarks };
}

function samePreference(a: PreferenceValue | null, b: PreferenceValue | null): boolean {
  if (a === b) return true;
  if (typeof a === 'string' && typeof b === 'string') return colorToHex(a) === colorToHex(b);
  return a !== null && b !== null && typeof a === 'object' && typeof b === 'object' && a.name === b.name && a.color === b.color;
}

export async function previewPreferenceImport(backup: PreferencesBackup) {
  const { preferences, bookmarks = {} } = backup;
  const entries = Object.entries(preferences);
  const bookmarkKeys = Object.keys(bookmarks);
  const settings = settingKeys.filter((key) => Object.hasOwn(preferences, key)).length;
  const favorites = Object.keys(preferences).filter((key) => key.startsWith(FAVORITE_COLOR_PREFIX)).length;
  const keys = [...entries.map(([key]) => key), ...bookmarkKeys,
    ...entries.filter(([, value]) => typeof value === 'string').map(([key]) => `${COLOR_ITEM_DETAILS_PREFIX}${key}`)];
  const stored = keys.length ? await chrome.storage.local.get(keys) : {};
  const current = collectPreferences(stored);
  const missingKeys: string[] = [];
  const conflicts: PreferenceConflict[] = [];
  for (const [key, incoming] of entries) {
    if (!Object.hasOwn(stored, key)) { missingKeys.push(key); continue; }
    const local = current[key] ?? null;
    if (samePreference(local, incoming)) continue;
    const { title } = parseColorItemDetails(stored[`${COLOR_ITEM_DETAILS_PREFIX}${key}`]);
    conflicts.push({ key, local, incoming, ...(title && { title }) });
  }
  const added = missingKeys.length;
  const missingBookmarks = bookmarkKeys.filter((key) => !Object.hasOwn(stored, key));
  const bookmarkAdded = missingBookmarks.length;
  missingKeys.push(...missingBookmarks);
  return {
    settings, colors: entries.length - settings - favorites, favorites, added, skipped: entries.length - added,
    bookmarks: bookmarkKeys.length, bookmarkAdded, bookmarkSkipped: bookmarkKeys.length - bookmarkAdded,
    conflicts, missingKeys,
  };
}

export async function importPreferences(backup: PreferencesBackup, includeBookmarks = false, plan?: ImportPlan) {
  const preferences = Object.entries(backup.preferences);
  const bookmarks = Object.entries(includeBookmarks ? backup.bookmarks ?? {} : {});
  const keys = [...preferences, ...bookmarks].map(([key]) => key);
  const stored = keys.length ? await chrome.storage.local.get(keys) : {};
  const current = collectPreferences(stored);
  const missing = plan && new Set(plan.missingKeys);
  const overrides = new Map(plan?.overrides.map((conflict) => [conflict.key, conflict]));
  const writes: Record<string, PreferenceValue | StoredBookmark> = {};
  let added = 0;
  let overwritten = 0;
  for (const [key, incoming] of preferences) {
    const override = overrides.get(key);
    const exists = Object.hasOwn(stored, key);
    if (!override && !exists && (!missing || missing.has(key))) {
      writes[key] = incoming;
      added++;
    } else if (override || missing?.has(key)) {
      const local = current[key] ?? null;
      if (samePreference(local, incoming)) continue;
      if (!override || !exists || !samePreference(local, override.local) || !samePreference(incoming, override.incoming)) {
        throw new PreferenceImportChangedError('Local preferences changed after preview');
      }
      writes[key] = incoming;
      overwritten++;
    }
  }
  for (const [key, bookmark] of bookmarks) {
    if (Object.hasOwn(stored, key) || (missing && !missing.has(key))) continue;
    writes[key] = bookmark;
    added++;
  }
  if (added || overwritten) await chrome.storage.local.set(writes);
  return { added, overwritten, skipped: keys.length - added - overwritten };
}
