import { parseHexColor } from '../shared/sidebar-colors/palette.ts';
import type { HexColor } from '../shared/sidebar-colors/palette.ts';

export const FAVORITE_COLOR_PREFIX = 'sidebar.favorite-color.v1.';
export const FAVORITE_NAME_LIMIT = 60;
const ID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export interface FavoriteColor {
  id: string;
  name: string;
  color: HexColor;
}

function keyFor(id: string): string {
  if (!ID_PATTERN.test(id)) throw new Error('Invalid favorite ID');
  return `${FAVORITE_COLOR_PREFIX}${id}`;
}

function parseName(value: unknown): string | null {
  const name = typeof value === 'string' ? value.trim() : '';
  return name && name.length <= FAVORITE_NAME_LIMIT ? name : null;
}

function parseFavorite(id: string, value: unknown): FavoriteColor | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const name = parseName(record.name);
  const color = parseHexColor(record.color);
  return name && color ? { id, name, color } : null;
}

export function parseFavoriteColors(values: Record<string, unknown>): FavoriteColor[] {
  const favorites: FavoriteColor[] = [];
  for (const [key, value] of Object.entries(values)) {
    if (!key.startsWith(FAVORITE_COLOR_PREFIX)) continue;
    const id = key.slice(FAVORITE_COLOR_PREFIX.length);
    if (!ID_PATTERN.test(id)) continue;
    const favorite = parseFavorite(id, value);
    if (favorite) favorites.push(favorite);
  }
  return favorites;
}

export async function loadFavoriteColors(): Promise<FavoriteColor[]> {
  return parseFavoriteColors(await chrome.storage.local.get(null));
}

export async function saveFavoriteColor(name: string, color: HexColor): Promise<FavoriteColor> {
  const id = crypto.randomUUID();
  const favorite = parseFavorite(id, { name, color });
  if (!favorite) throw new Error('Invalid favorite color');
  await chrome.storage.local.set({ [keyFor(id)]: { name: favorite.name, color: favorite.color } });
  return favorite;
}

export async function renameFavoriteColor(id: string, name: string): Promise<FavoriteColor | null> {
  const key = keyFor(id);
  const nextName = parseName(name);
  if (!nextName) throw new Error('Invalid favorite name');
  const favorite = parseFavorite(id, (await chrome.storage.local.get(key))[key]);
  if (!favorite) return null;
  if (favorite.name !== nextName) {
    await chrome.storage.local.set({ [key]: { name: nextName, color: favorite.color } });
  }
  return { ...favorite, name: nextName };
}

export async function deleteFavoriteColor(id: string): Promise<void> {
  await chrome.storage.local.remove(keyFor(id));
}
