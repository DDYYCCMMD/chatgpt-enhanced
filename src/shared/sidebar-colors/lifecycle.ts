import { t } from '../language.ts';
import type { Feature } from '../feature.ts';
import type { ColorStore } from '../../storage/color-store.ts';
import type { ColorMap } from './palette.ts';
import type { ColorKind, SidebarRow } from './types.ts';
import { rowAtTarget } from './dom.ts';
import { createColorMenu } from './menu.ts';
import { createSidebarColorFilter } from './filter.ts';
import { createHighlightRenderer } from './highlights.ts';
import { describeColorRow } from './item-details.ts';
import { watchSidebar } from './sidebar.ts';
import type { LastContext } from '../page-status.ts';
import { createColorDetailsSync } from './details-sync.ts';

interface Adapter {
  kind: ColorKind;
  discover: (root: HTMLElement) => SidebarRow[];
  store: ColorStore;
}
interface State {
  adapter: Adapter;
  rows: SidebarRow[];
  colors: ColorMap;
  ready: boolean;
  active: boolean;
  refs: number;
  syncDetails: () => void;
  renderer: ReturnType<typeof createHighlightRenderer>;
  dispose: () => void;
}

const MENU_LABEL: Record<ColorKind, string> = {
  get project() { return t('项目颜色', 'Project color'); },
  get chat() { return t('聊天颜色', 'Chat color'); },
  get 'codex-cloud'() { return t('Codex 云端颜色', 'Codex Cloud color'); },
};

// One delegation listener, menu, filter, and sidebar watcher per document.
const hosts = new WeakMap<Document, ReturnType<typeof createHost>>();

function createHost(document: Document, window: Window) {
  const states = new Map<ColorKind, State>();
  const menu = createColorMenu(document, window);
  const filter = createSidebarColorFilter(document);
  let menuTarget: { state: State; row: SidebarRow } | undefined;
  let lastContext: LastContext = 'none';

  function renderFilter(roots: HTMLElement[]): void {
    filter.render(roots, [...states.values()].filter((state) => state.ready)
      .flatMap(({ rows, colors }) => rows.map((row) => ({ ...row, color: colors[row.id] }))));
  }

  function refresh(state: State, roots: HTMLElement[]): void {
    const rows = roots.flatMap(state.adapter.discover);
    if (menuTarget?.state === state) {
      const { row } = menuTarget;
      if (!rows.some((current) => current.element === row.element && current.id === row.id)) {
        menu.close();
        menuTarget = undefined;
      }
    }
    const elements = new Set(rows.map((row) => row.element));
    state.renderer.clearHighlights(state.rows.filter((row) => !elements.has(row.element)));
    state.rows = rows;
    state.renderer.renderHighlights(rows, state.colors);
    state.syncDetails();
  }
  const watcher = watchSidebar(document, window, (roots) => {
    for (const state of states.values()) refresh(state, roots);
    renderFilter(roots);
  });

  function onContextMenu(event: MouseEvent): void {
    if (event.composedPath().some((node) => node instanceof document.defaultView!.Element && node.hasAttribute('data-cge-color-menu'))) return;
    watcher.scan(); // Also handles a new mount or recycled wrapper before mutation debounce.
    const target = event.composedPath().find((node): node is Element => node instanceof document.defaultView!.Element);
    if (!target) { lastContext = 'unrecognized'; return; }
    const matches = [...states.values()].flatMap((state) => {
      const row = state.ready ? rowAtTarget(target, state.rows) : undefined;
      return row ? [{ state, row }] : [];
    });
    if (matches.length !== 1) {
      lastContext = matches.length > 1 ? 'ambiguous'
        : [...states.values()].some((state) => !state.ready) ? 'not-ready' : 'unrecognized';
      return; // Ambiguous ownership must retain native behavior.
    }
    const { state, row } = matches[0]!;
    lastContext = state.adapter.kind;
    event.preventDefault();
    event.stopPropagation();
    const keyboard = event.clientX === 0 && event.clientY === 0;
    const bounds = row.element.getBoundingClientRect();
    menuTarget = { state, row };
    menu.open({
      anchor: row.element, label: MENU_LABEL[state.adapter.kind],
      x: keyboard ? bounds.left : event.clientX, y: keyboard ? bounds.bottom : event.clientY,
      selected: state.colors[row.id],
      onSelect: async (color) => {
        const current = state.active && row.element.isConnected && watcher.roots()
          .filter((root) => root.isConnected && root.contains(row.element))
          .flatMap(state.adapter.discover)
          .find((candidate) => candidate.element === row.element && candidate.id === row.id);
        if (!current) { menu.close(); throw new Error('Sidebar row identity changed'); }
        const previous = state.colors[row.id];
        if (color) state.colors[row.id] = color;
        else delete state.colors[row.id];
        state.renderer.renderHighlights(state.rows, state.colors);
        renderFilter(watcher.roots());
        try { await state.adapter.store.save(row.id, color, color ? describeColorRow(state.adapter.kind, current) : undefined); }
        catch (error) {
          if (state.active) {
            if (previous) state.colors[row.id] = previous;
            else delete state.colors[row.id];
            state.renderer.renderHighlights(state.rows, state.colors);
            renderFilter(watcher.roots());
          }
          throw error;
        }
      },
    });
  }
  // Window capture precedes native document/root listeners that may stop propagation.
  window.addEventListener('contextmenu', onContextMenu, true);

  function register(adapter: Adapter): () => void {
    let state = states.get(adapter.kind);
    if (state) state.refs++;
    else {
      const renderer = createHighlightRenderer(adapter.kind);
      const removeStyles = renderer.installHighlights(document);
      state = { adapter, renderer, colors: {}, rows: [], ready: false, active: true, refs: 1,
        syncDetails: () => {}, dispose: () => {} };
      const current = state;
      current.syncDetails = createColorDetailsSync(adapter.kind, adapter.store, current);
      const unsubscribe = adapter.store.observe((colors) => {
        current.colors = colors;
        current.ready = true;
        renderer.renderHighlights(current.rows, colors);
        renderFilter(watcher.roots());
        current.syncDetails();
      }, () => console.warn(`[ChatGPT Enhanced] ${adapter.kind} colors could not be loaded. Toggle the feature to retry.`));
      current.dispose = () => {
        current.active = false;
        unsubscribe();
        renderer.clearHighlights(current.rows);
        removeStyles();
        if (menuTarget?.state === current) { menu.close(); menuTarget = undefined; }
      };
      states.set(adapter.kind, current);
      refresh(current, watcher.roots());
      renderFilter(watcher.roots());
    }
    const current = state;
    let disposed = false;
    return () => {
      if (disposed) return;
      disposed = true;
      if (--current.refs > 0) return;
      current.dispose();
      states.delete(adapter.kind);
      if (!states.size) {
        watcher.dispose(); menu.close(); filter.dispose();
        window.removeEventListener('contextmenu', onContextMenu, true);
        hosts.delete(document);
      } else renderFilter(watcher.roots());
    };
  }
  return { register, status: () => ({
    projectReady: states.get('project')?.ready ?? false,
    chatReady: states.get('chat')?.ready ?? false,
    codexCloudReady: states.get('codex-cloud')?.ready ?? false,
    lastContext,
  }) };
}

export function sidebarColorStatus(document: Document) {
  return hosts.get(document)?.status() ?? { projectReady: false, chatReady: false, codexCloudReady: false, lastContext: 'none' as const };
}

export function enableSidebarColors(document: Document, window: Window, adapter: Adapter): () => void {
  let host = hosts.get(document);
  if (!host) { host = createHost(document, window); hosts.set(document, host); }
  return host.register(adapter);
}

export function colorFeature(id: Feature['id'], adapter: Adapter): Feature {
  return { id, enable: () => enableSidebarColors(document, window, adapter) };
}
