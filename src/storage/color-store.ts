import { parseColor } from '../shared/sidebar-colors/palette.ts';
import type { Color, ColorMap } from '../shared/sidebar-colors/palette.ts';
import { COLOR_ITEM_DETAILS_PREFIX, parseColorItemDetails } from './color-item-details.ts';
import type { ColorItemDetails } from './color-item-details.ts';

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

  async function writeColor(id: string, color: Color | null, details?: ColorItemDetails, expected?: Color): Promise<boolean> {
    const normalized = parseColor(color);
    if (!isId(id) || id !== id.toLowerCase() || (color !== null && !normalized)) {
      throw new Error('Invalid sidebar color preference');
    }
    const key = `${prefix}${id}`;
    const detailsKey = `${COLOR_ITEM_DETAILS_PREFIX}${key}`;
    const stored = await chrome.storage.local.get([key, detailsKey]);
    if (expected !== undefined && parseColor(stored[key]) !== expected) return false;
    if (normalized === null) {
      const keys = [key, detailsKey].filter((name) => Object.hasOwn(stored, name));
      if (keys.length) await chrome.storage.local.remove(keys);
      return true;
    }
    const writes: Record<string, unknown> = {};
    if (stored[key] !== normalized) writes[key] = normalized;
    if (details) {
      const previous = parseColorItemDetails(stored[detailsKey]);
      const next = { ...previous, ...parseColorItemDetails(details) };
      if (next.title !== previous.title || next.path !== previous.path) writes[detailsKey] = next;
    }
    if (Object.keys(writes).length) await chrome.storage.local.set(writes);
    return true;
  }

  async function save(id: string, color: Color | null, details?: ColorItemDetails): Promise<void> {
    await writeColor(id, color, details);
  }

  function changeExistingColor(id: string, expected: Color, color: Color | null): Promise<boolean> {
    return writeColor(id, color, undefined, expected);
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

  return { prefix, parse, save, changeExistingColor, fillMissingDetails, observe };
}

export type ColorStore = ReturnType<typeof createColorStore>;
