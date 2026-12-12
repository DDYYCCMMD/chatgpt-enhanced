import { FEATURE_IDS } from '../shared/settings.ts';
import type { Color, HexColor } from '../shared/sidebar-colors/palette.ts';
import { chatColorStore } from './chat-colors.ts';
import { codexCloudColorStore } from './codex-cloud-colors.ts';
import { FAVORITE_COLOR_PREFIX, parseFavoriteColors } from './favorite-colors.ts';
import { projectColorStore } from './project-colors.ts';
import { featureSettingKey } from './settings.ts';

const FORMAT = 'chatgpt-enhanced-preferences';
const VERSION = 1;
const settingKeys = FEATURE_IDS.map(featureSettingKey);
const colorStores = [projectColorStore, chatColorStore, codexCloudColorStore];

type Preferences = Record<string, boolean | Color | { name: string; color: HexColor }>;

interface PreferencesBackup {
  format: typeof FORMAT;
  version: typeof VERSION;
  preferences: Preferences;
}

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

export async function exportPreferences(): Promise<PreferencesBackup> {
  const values = await chrome.storage.local.get(null);
  return { format: FORMAT, version: VERSION, preferences: collectPreferences(values) };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function parsePreferencesBackup(text: string): PreferencesBackup {
  let data: unknown;
  try { data = JSON.parse(text); }
  catch { throw new SyntaxError('文件不是有效的 JSON。'); }
  if (!isRecord(data) || data.format !== FORMAT) throw new SyntaxError('请选择 ChatGPT Enhanced 导出的配置文件。');
  if (data.version !== VERSION) throw new SyntaxError('当前扩展版本无法读取此配置文件。');
  if (!isRecord(data.preferences)) throw new SyntaxError('配置文件缺少有效的设置条目。');
  const preferences = collectPreferences(data.preferences);
  if (Object.keys(preferences).length !== Object.keys(data.preferences).length) {
    throw new SyntaxError('配置文件包含无效或不受支持的设置条目。');
  }
  return { format: FORMAT, version: VERSION, preferences };
}

async function missingPreferences(preferences: Preferences): Promise<Preferences> {
  const keys = Object.keys(preferences);
  if (!keys.length) return {};
  const existing = await chrome.storage.local.get(keys);
  return Object.fromEntries(Object.entries(preferences).filter(([key]) => !Object.hasOwn(existing, key)));
}

export async function previewPreferenceImport(backup: PreferencesBackup) {
  const { preferences } = backup;
  const total = Object.keys(preferences).length;
  const settings = settingKeys.filter((key) => Object.hasOwn(preferences, key)).length;
  const favorites = Object.keys(preferences).filter((key) => key.startsWith(FAVORITE_COLOR_PREFIX)).length;
  const added = Object.keys(await missingPreferences(preferences)).length;
  return { settings, colors: total - settings - favorites, favorites, added, skipped: total - added };
}

export async function importPreferences(backup: PreferencesBackup): Promise<{ added: number; skipped: number }> {
  // Read again at confirmation because another tab may have changed settings since preview.
  const missing = await missingPreferences(backup.preferences);
  const added = Object.keys(missing).length;
  if (added) await chrome.storage.local.set(missing);
  return { added, skipped: Object.keys(backup.preferences).length - added };
}
