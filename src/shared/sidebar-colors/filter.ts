import { NATIVE_OVERLAY_SELECTOR, PROJECT_METADATA_SELECTOR } from './dom.ts';
import { COLORS, COLOR_LABELS, colorToHex } from './palette.ts';
import type { Color, HexColor } from './palette.ts';
import { SIDEBAR_REGION_SELECTOR } from './sidebar.ts';
import type { SidebarRow } from './types.ts';

const FILTER_HOST = 'data-cge-sidebar-color-filter';
const FILTER_HIDDEN = 'data-cge-color-filter-hidden';
const PRESETS = new Map(COLORS.map((color) => [colorToHex(color), COLOR_LABELS[color]]));
const CSS = `
  :host { display: block; min-width: 0; flex: none; padding: 3px 10px 5px; color: inherit; font: inherit; }
  .bar { display: flex; align-items: center; gap: 5px; min-width: 0; }
  .swatches { display: flex; align-items: center; overflow-x: auto; min-width: 0; scrollbar-width: thin; }
  button { display: grid; place-items: center; box-sizing: border-box; min-width: 26px; height: 28px;
    flex: none; padding: 0; border: 1px solid transparent; border-radius: 8px;
    background: transparent; color: inherit; font: inherit; cursor: pointer; }
  button:hover, button[aria-pressed="true"] { background: color-mix(in srgb, currentColor 9%, transparent); }
  button[aria-pressed="true"] { border-color: color-mix(in srgb, currentColor 28%, transparent); }
  button:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
  button.all { padding-inline: 8px; font-size: 12px; font-weight: 600; white-space: nowrap; }
  .swatch { box-sizing: border-box; width: 12px; height: 12px; border-radius: 50%;
    border: 1px solid color-mix(in srgb, currentColor 26%, transparent); }
  p { margin: 4px 3px 0; font-size: 12px; opacity: .75; }
`;

interface FilterRow extends SidebarRow {
  color: Color | undefined;
}

function createPanel(document: Document, select: (color: HexColor | null) => void) {
  const host = document.createElement('div');
  host.setAttribute(FILTER_HOST, '');
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = CSS;
  const bar = document.createElement('div');
  bar.className = 'bar';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', '按颜色筛选侧边栏');
  const all = document.createElement('button');
  all.type = 'button';
  all.className = 'all';
  all.textContent = '全部';
  all.title = '显示全部侧边栏条目';
  all.addEventListener('click', () => select(null));
  const options = document.createElement('div');
  options.className = 'swatches';
  const empty = document.createElement('p');
  empty.textContent = '当前列表暂无匹配';
  empty.setAttribute('role', 'status');
  empty.hidden = true;
  bar.append(all, options);
  shadow.append(style, bar, empty);
  const buttons = new Map<HexColor, HTMLButtonElement>();
  let renderedColors = '';

  function render(colors: HexColor[], selected: HexColor | null, hasMatches: boolean): void {
    const key = colors.join(',');
    if (key !== renderedColors) {
      renderedColors = key;
      const focused = shadow.activeElement;
      for (const [hex, button] of buttons) {
        if (colors.includes(hex)) continue;
        button.remove();
        buttons.delete(hex);
        if (focused === button) all.focus({ preventScroll: true });
      }
      for (const [index, hex] of colors.entries()) {
        let button = buttons.get(hex);
        if (!button) {
          button = document.createElement('button');
          button.type = 'button';
          button.title = PRESETS.get(hex) ?? hex.toUpperCase();
          button.setAttribute('aria-label', button.title);
          const swatch = document.createElement('span');
          swatch.className = 'swatch';
          swatch.style.backgroundColor = hex;
          button.append(swatch);
          button.addEventListener('click', () => select(hex));
          buttons.set(hex, button);
        }
        if (options.children[index] !== button) options.insertBefore(button, options.children[index] ?? null);
      }
    }
    all.setAttribute('aria-pressed', String(selected === null));
    for (const [hex, button] of buttons) button.setAttribute('aria-pressed', String(hex === selected));
    empty.hidden = selected === null || hasMatches;
  }

  return { host, render };
}

export function createSidebarColorFilter(document: Document) {
  let selection: HexColor | null = null;
  let roots: HTMLElement[] = [];
  let candidates: FilterRow[] = [];
  let hidden = new Set<HTMLElement>();
  let style: HTMLStyleElement | undefined;
  const panels = new Map<HTMLElement, ReturnType<typeof createPanel>>();

  function select(color: HexColor | null): void {
    selection = color;
    render(roots, candidates);
  }

  function render(nextRoots: HTMLElement[], nextRows: FilterRow[]): void {
    roots = nextRoots;
    candidates = nextRows;
    const regions = roots.filter((root) => root.matches(SIDEBAR_REGION_SELECTOR)
      && !root.closest(`${NATIVE_OVERLAY_SELECTOR}, ${PROJECT_METADATA_SELECTOR}`)
      && !root.matches('ol, ul, [role="list"], [role="listitem"], [role="button"]'));
    const rows = candidates.filter((row) => regions.some((root) => root !== row.element && root.contains(row.element)));
    const used = new Set<HexColor>();
    const matches = new Set<HTMLElement>();
    for (const row of rows) {
      if (!row.color) continue;
      const hex = colorToHex(row.color);
      used.add(hex);
      if (hex === selection) matches.add(row.element);
    }
    if (selection) used.add(selection);
    const colors = [...PRESETS.keys()].filter((hex) => used.delete(hex)).concat([...used].sort());
    const activeRegions = colors.length ? regions.filter((root) => rows.some((row) => root.contains(row.element))
      || panels.has(root)) : [];
    for (const [root, panel] of panels) {
      if (activeRegions.includes(root)) continue;
      panel.host.remove();
      panels.delete(root);
    }
    for (const root of activeRegions) {
      let panel = panels.get(root);
      if (!panel) {
        panel = createPanel(document, select);
        panels.set(root, panel);
      }
      if (panel.host.parentElement !== root) root.prepend(panel.host);
      panel.render(colors, selection, [...matches].some((row) => root.contains(row)));
    }

    const nextHidden = new Set<HTMLElement>();
    if (selection) {
      const visible = new Set<HTMLElement>();
      for (const row of matches) {
        for (let parent: HTMLElement | null = row; parent && !regions.includes(parent); parent = parent.parentElement) {
          visible.add(parent);
        }
      }
      for (const row of rows) {
        const container = row.projectContainer ?? row.element;
        if (!visible.has(container)) nextHidden.add(container);
      }
    }
    if (nextHidden.size && !style) {
      style = document.createElement('style');
      style.textContent = `[${FILTER_HIDDEN}] { display: none !important; }`;
      document.head.append(style);
    } else if (!nextHidden.size && style) {
      style.remove();
      style = undefined;
    }
    for (const row of hidden) if (!nextHidden.has(row)) row.removeAttribute(FILTER_HIDDEN);
    for (const row of nextHidden) if (!hidden.has(row)) row.setAttribute(FILTER_HIDDEN, '');
    hidden = nextHidden;
  }

  return { render, dispose: () => { selection = null; render([], []); } };
}
