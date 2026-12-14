import type { ColorItemDetails } from '../../storage/color-item-details.ts';
import type { ColorStore } from '../../storage/color-store.ts';
import { describeColorRow } from './item-details.ts';
import type { ColorMap } from './palette.ts';
import type { ColorKind, SidebarRow } from './types.ts';

export function createColorDetailsSync(kind: ColorKind, store: ColorStore, state: {
  active: boolean; ready: boolean; colors: ColorMap; rows: SidebarRow[];
}): () => void {
  const checked = new Map<string, ColorItemDetails>();
  let running = false;
  let dirty = false;
  const stillColored = (id: string) => state.active && Object.hasOwn(state.colors, id);

  function sync(): void {
    if (!state.active || !state.ready) return;
    for (const id of checked.keys()) if (!stillColored(id)) checked.delete(id);
    if (running) { dirty = true; return; }
    const candidates = new Map<string, ColorItemDetails>();
    for (const row of state.rows) {
      if (!stillColored(row.id) || !row.element.isConnected) continue;
      const previous = candidates.get(row.id) ?? checked.get(row.id);
      if (previous?.title && previous.path) continue;
      const { title, path } = describeColorRow(kind, row);
      if ((!previous?.title && title) || (!previous?.path && path)) {
        candidates.set(row.id, { ...(title && { title }), ...(path && { path }), ...previous });
      }
    }
    if (!candidates.size) return;

    running = true;
    void store.fillMissingDetails(candidates, stillColored).then(() => {
      for (const [id, details] of candidates) if (stillColored(id)) checked.set(id, details);
    }).catch(() => {
      // A later scan can retry after a transient storage failure.
    }).finally(() => {
      running = false;
      if (dirty) { dirty = false; sync(); }
    });
  }

  return sync;
}
