import { parseColor } from '../shared/sidebar-colors/palette.ts';
import type { Color } from '../shared/sidebar-colors/palette.ts';
import { COLOR_ITEM_DETAILS_PREFIX, parseColorItemDetails } from './color-item-details.ts';
import type { ColorItemDetails } from './color-item-details.ts';

export interface ColorChange {
  key: string;
  before: Color | null;
  after: Color | null;
  details?: ColorItemDetails;
}

export interface ColorHistoryStep {
  reverse(): Promise<{ changed: number; skipped: number; next: ColorHistoryStep | undefined }>;
  dispose(): void;
}

function matchesColor(value: unknown, expected: Color | null): boolean {
  return expected === null ? value === undefined : parseColor(value) === expected;
}

export function watchColorChange(changes: readonly ColorChange[]): ColorHistoryStep {
  const records = new Map(changes.map((item) => [item.key, { ...item, appliedSeen: false, edited: false }]));
  let active = true;

  function onChanged(changes: Record<string, chrome.storage.StorageChange>, area: string): void {
    if (area !== 'local') return;
    for (const [key, change] of Object.entries(changes)) {
      const record = records.get(key);
      if (!record || change.oldValue === change.newValue) continue;
      if (!record.appliedSeen && matchesColor(change.oldValue, record.before) && matchesColor(change.newValue, record.after)) record.appliedSeen = true;
      else record.edited = true;
    }
  }

  function dispose(): void {
    active = false;
    chrome.storage.onChanged.removeListener(onChanged);
    records.clear();
  }

  chrome.storage.onChanged.addListener(onChanged);
  return {
    async reverse() {
      const count = records.size;
      const keys = [...records.values()].flatMap(({ key, before, after }) => before === null || after === null
        ? [key, `${COLOR_ITEM_DETAILS_PREFIX}${key}`] : [key]);
      const stored = keys.length ? await chrome.storage.local.get(keys) : {};
      if (!active) return { changed: 0, skipped: count, next: undefined };
      const writes: Record<string, Color | ColorItemDetails> = {};
      const removals: string[] = [];
      const reversed: ColorChange[] = [];
      for (const [key, record] of records) {
        // Storage events also detect a later edit that returns to the same color.
        const safe = record.after === null ? !Object.hasOwn(stored, key) : matchesColor(stored[key], record.after);
        if (record.edited || !safe) continue;
        const detailsKey = `${COLOR_ITEM_DETAILS_PREFIX}${key}`;
        const inverse: ColorChange = { key, before: record.after, after: record.before };
        if (record.before === null) {
          removals.push(key, detailsKey);
          const details = parseColorItemDetails(stored[detailsKey]);
          if (details.title || details.path) inverse.details = details;
        } else {
          writes[key] = record.before;
          if (record.details) writes[detailsKey] = { ...record.details, ...parseColorItemDetails(stored[detailsKey]) };
        }
        reversed.push(inverse);
      }
      const next = reversed.length ? watchColorChange(reversed) : undefined;
      try {
        // A batch either clears every eligible item or sets a color for each of them.
        if (removals.length) await chrome.storage.local.remove(removals);
        else if (reversed.length) await chrome.storage.local.set(writes);
      } catch (error) {
        next?.dispose();
        throw error;
      }
      dispose();
      return { changed: reversed.length, skipped: count - reversed.length, next };
    },
    dispose,
  };
}
