import { parseColor } from '../shared/sidebar-colors/palette.ts';
import type { Color } from '../shared/sidebar-colors/palette.ts';
import { COLOR_ITEM_DETAILS_PREFIX, parseColorItemDetails } from './color-item-details.ts';
import type { ColorItemDetails } from './color-item-details.ts';

export interface PreviousColor {
  key: string;
  color: Color;
  details?: ColorItemDetails;
}

export function watchColorUndo(previous: readonly PreviousColor[], applied: Color | null) {
  const records = new Map(previous.map((item) => [item.key, { ...item, appliedSeen: false, edited: false }]));
  let active = true;

  function onChanged(changes: Record<string, chrome.storage.StorageChange>, area: string): void {
    if (area !== 'local') return;
    for (const [key, change] of Object.entries(changes)) {
      const record = records.get(key);
      if (!record || change.oldValue === change.newValue) continue;
      const matchesWrite = applied === null ? change.newValue === undefined : parseColor(change.newValue) === applied;
      if (!record.appliedSeen && parseColor(change.oldValue) === record.color && matchesWrite) record.appliedSeen = true;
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
    async restore() {
      const keys = [...records.keys()];
      const stored = keys.length ? await chrome.storage.local.get(applied === null
        ? keys.flatMap((key) => [key, `${COLOR_ITEM_DETAILS_PREFIX}${key}`]) : keys) : {};
      if (!active) return { restored: 0, skipped: keys.length };
      const writes: Record<string, Color | ColorItemDetails> = {};
      let restored = 0;
      for (const [key, record] of records) {
        // Storage events also detect a later edit that returns to the same color.
        const safe = applied === null ? !Object.hasOwn(stored, key) : parseColor(stored[key]) === applied;
        if (record.edited || !safe) continue;
        writes[key] = record.color;
        if (record.details) {
          const detailsKey = `${COLOR_ITEM_DETAILS_PREFIX}${key}`;
          writes[detailsKey] = { ...record.details, ...parseColorItemDetails(stored[detailsKey]) };
        }
        restored++;
      }
      if (restored) await chrome.storage.local.set(writes);
      dispose();
      return { restored, skipped: keys.length - restored };
    },
    dispose,
  };
}

export type ColorUndo = ReturnType<typeof watchColorUndo>;
