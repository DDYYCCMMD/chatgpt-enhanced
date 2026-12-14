import { parseColor } from '../shared/sidebar-colors/palette.ts';
import type { Color, ColorMap } from '../shared/sidebar-colors/palette.ts';
import { COLOR_ITEM_DETAILS_PREFIX, parseColorItemDetails } from './color-item-details.ts';
import type { ColorItemDetails } from './color-item-details.ts';
import { watchColorChange } from './color-undo.ts';
import type { ColorChange } from './color-undo.ts';

export function createColorStore(prefix: string, isId: (id: string) => boolean) {
  function parse(values: Record<string, unknown>): ColorMap {
    const result: ColorMap = {};
    for (const [key, value] of Object.entries(values)) {
      if (!key.startsWith(prefix)) continue;
      const id = key.slice(prefix.length);
      const color = parseColor(value);
      if (isId(id) && id === id.toLowerCase() && color) result[id] = color;
    }
    return result;
  }

  function keyForId(id: string): string {
    if (!isId(id) || id !== id.toLowerCase()) throw new Error('Invalid sidebar color ID');
    return `${prefix}${id}`;
  }

  async function save(id: string, color: Color | null, details?: ColorItemDetails): Promise<void> {
    const normalized = parseColor(color);
    if (color !== null && !normalized) throw new Error('Invalid sidebar color preference');
    const key = keyForId(id);
    const detailsKey = `${COLOR_ITEM_DETAILS_PREFIX}${key}`;
    const stored = await chrome.storage.local.get([key, detailsKey]);
    if (normalized === null) {
      const keys = [key, detailsKey].filter((name) => Object.hasOwn(stored, name));
      if (keys.length) await chrome.storage.local.remove(keys);
      return;
    }
    const writes: Record<string, unknown> = {};
    if (stored[key] !== normalized) writes[key] = normalized;
    if (details) {
      const previous = parseColorItemDetails(stored[detailsKey]);
      const next = { ...previous, ...parseColorItemDetails(details) };
      if (next.title !== previous.title || next.path !== previous.path) writes[detailsKey] = next;
    }
    if (Object.keys(writes).length) await chrome.storage.local.set(writes);
  }

  async function fillMissingDetails(
    candidates: ReadonlyMap<string, ColorItemDetails>,
    stillColored: (id: string) => boolean,
  ): Promise<void> {
    const keys = [...candidates.keys()].filter((id) => isId(id) && id === id.toLowerCase())
      .map((id) => ({ id, color: `${prefix}${id}`, details: `${COLOR_ITEM_DETAILS_PREFIX}${prefix}${id}` }));
    const stored = await chrome.storage.local.get(keys.flatMap(({ color, details }) => [color, details]));
    const writes: Record<string, ColorItemDetails> = {};
    for (const { id, color, details } of keys) {
      if (!stillColored(id) || !parseColor(stored[color])) continue;
      const previous = parseColorItemDetails(stored[details]);
      const next = { ...parseColorItemDetails(candidates.get(id)), ...previous };
      if (next.title !== previous.title || next.path !== previous.path) writes[details] = next;
    }
    if (Object.keys(writes).length) await chrome.storage.local.set(writes);
  }

  function observe(
    onColors: (colors: ColorMap) => void,
    onError: (error: unknown) => void,
  ): () => void {
    let active = true;
    let initialized = false;
    let colors: ColorMap = {};
    const pending: Record<string, chrome.storage.StorageChange> = {};
    const apply = (changes: Record<string, chrome.storage.StorageChange>): boolean => {
      let changed = false;
      for (const [key, change] of Object.entries(changes)) {
        const id = key.slice(prefix.length);
        if (!key.startsWith(prefix) || !isId(id) || id !== id.toLowerCase()) continue;
        const color = parseColor(change.newValue);
        if (color) colors[id] = color;
        else delete colors[id];
        changed = true;
      }
      return changed;
    };
    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string): void => {
      if (area !== 'local' || !active) return;
      if (!initialized) Object.assign(pending, changes);
      else if (apply(changes)) onColors({ ...colors });
    };
    chrome.storage.onChanged.addListener(listener);
    void chrome.storage.local.get(null).then((values) => {
      if (!active) return;
      colors = parse(values);
      apply(pending);
      initialized = true;
      onColors({ ...colors });
    }).catch((error: unknown) => { if (active) onError(error); });
    return () => {
      active = false;
      chrome.storage.onChanged.removeListener(listener);
    };
  }

  return { prefix, keyForId, parse, save, fillMissingDetails, observe };
}

export type ColorStore = ReturnType<typeof createColorStore>;

interface ExistingColorTarget {
  store: ColorStore;
  id: string;
  savedColor: Color;
}

export async function changeExistingColors(items: readonly ExistingColorTarget[], color: Color | null, undoable = false) {
  const normalized = parseColor(color);
  if (color !== null && !normalized) throw new Error('Invalid sidebar color preference');
  const expected = new Map(items.map((item) => [item.store.keyForId(item.id), item.savedColor]));
  if (!expected.size) return { changed: 0, skipped: 0, undo: undefined };
  const keys = [...expected.keys()];
  const stored = await chrome.storage.local.get(undoable && normalized === null
    ? keys.flatMap((key) => [key, `${COLOR_ITEM_DETAILS_PREFIX}${key}`]) : keys);
  const changed: ColorChange[] = [];
  let skipped = 0;
  for (const [key, previous] of expected) {
    const current = parseColor(stored[key]);
    // Only apply to colors the user saw when they opened the editor.
    if (current !== previous) skipped++;
    else if (current !== normalized) {
      const details = undoable && normalized === null ? parseColorItemDetails(stored[`${COLOR_ITEM_DETAILS_PREFIX}${key}`]) : undefined;
      changed.push({ key, before: previous, after: normalized, ...(details && (details.title || details.path) && { details }) });
    }
  }
  const undo = undoable && changed.length ? watchColorChange(changed) : undefined;
  try {
    if (changed.length && normalized === null) {
      await chrome.storage.local.remove(changed.flatMap(({ key }) => [key, `${COLOR_ITEM_DETAILS_PREFIX}${key}`]));
    } else if (changed.length) {
      await chrome.storage.local.set(Object.fromEntries(changed.map(({ key }) => [key, normalized])));
    }
  } catch (error) {
    undo?.dispose();
    throw error;
  }
  return { changed: changed.length, skipped, undo };
}
