import { getLanguage, onLanguageChange, t } from '../language.ts';
import { NATIVE_OVERLAY_SELECTOR, PROJECT_METADATA_SELECTOR } from './dom.ts';
import { COLORS, colorLabel, colorToHex } from './palette.ts';
import type { Color, HexColor } from './palette.ts';
import { SIDEBAR_REGION_SELECTOR } from './sidebar.ts';
import type { SidebarRow } from './types.ts';

const FILTER_HOST = 'data-cge-sidebar-color-filter';
const FILTER_HIDDEN = 'data-cge-color-filter-hidden';
const PRESETS = new Map(COLORS.map((color) => [colorToHex(color), color]));
const OUTER_SHELL = '#stage-sidebar, #stage-slideover-sidebar';
const HISTORY_COLUMN = '#history, nav, [role="navigation"], [data-testid="sidebar-navigation"]';
const UNSAFE_MOUNT = `a, button, summary, ul, ol, [role="button"], [role="link"], [role="list"], [role="listitem"],
  [role="group"][data-sidebar-archive-chatgpt-id], ${PROJECT_METADATA_SELECTOR}, ${NATIVE_OVERLAY_SELECTOR}`;
const CSS = `
  :host { display: block; box-sizing: border-box; min-width: 0; flex: none;
    color: inherit; font: inherit; }
  .bar { display: flex; align-items: center; gap: 5px; min-width: 0; padding: 3px 16px 6px; }
  .label { margin-inline-end: 2px; flex: none; font-size: 12px; white-space: nowrap;
    color: color-mix(in srgb, currentColor 65%, transparent); }
  .swatches { display: flex; align-items: center; overflow-x: auto; min-width: 0; scrollbar-width: none; }
  button { display: grid; place-items: center; box-sizing: border-box; min-width: 26px; height: 28px;
    flex: none; padding: 0; border: 0; border-radius: 999px;
    background: transparent; color: inherit; font: inherit; cursor: pointer; }
  button:hover, button.all[aria-pressed="true"] { background: color-mix(in srgb, currentColor 8%, transparent); }
  button:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
  button.all { padding-inline: 8px; font-size: 12px; font-weight: 600; white-space: nowrap; }
  .swatch { box-sizing: border-box; width: 12px; height: 12px; border-radius: 50%;
    border: 1px solid color-mix(in srgb, currentColor 26%, transparent); }
  button[aria-pressed="true"] .swatch { outline: 1px solid currentColor; outline-offset: 3px; }
  p { margin: 0 16px 6px; font-size: 12px; opacity: .75; }
`;

interface FilterRow extends SidebarRow {
  color: Color | undefined;
}

function findMount(root: HTMLElement, rows: FilterRow[]) {
  const units = rows.map((row) => row.projectContainer ?? row.element);
  const window = root.ownerDocument.defaultView!;
  // A detection root can be a horizontal shell around the actual history column.
  // Mount before the first row section in a column that contains every item being filtered.
  const columns: HTMLElement[] = [];
  for (let parent = units[0]?.parentElement; parent && root.contains(parent); parent = parent.parentElement) {
    if (parent.matches(OUTER_SHELL) && !parent.matches(HISTORY_COLUMN)) continue;
    if (parent.closest(UNSAFE_MOUNT) || !units.every((unit) => parent.contains(unit))) continue;
    const { display, flexDirection } = window.getComputedStyle(parent);
    const vertical = display === 'flex' || display === 'inline-flex' ? flexDirection === 'column'
      : display === 'block' || display === 'flow-root' || !display;
    if (vertical) columns.push(parent);
  }
  const history = columns.find((column) => column.matches(HISTORY_COLUMN));
  const parent = units.length > 1 ? columns[0] : history ?? columns.at(-1);
  const before = parent && Array.from(parent.children).find((child) => units.some((unit) => child.contains(unit)));
  return parent && before ? { parent, before } : null;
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
  const label = document.createElement('span');
  label.className = 'label';
  label.setAttribute('aria-hidden', 'true');
  const all = document.createElement('button');
  all.type = 'button';
  all.className = 'all';
  all.addEventListener('click', () => select(null));
  const options = document.createElement('div');
  options.className = 'swatches';
  const empty = document.createElement('p');
  empty.setAttribute('role', 'status');
  empty.hidden = true;
  bar.append(label, all, options);
  shadow.append(style, bar, empty);
  const buttons = new Map<HexColor, HTMLButtonElement>();
  let renderedColors = '';

  function nameButton(button: HTMLButtonElement, hex: HexColor): void {
    const preset = PRESETS.get(hex);
    button.title = preset ? colorLabel(preset) : hex.toUpperCase();
    button.setAttribute('aria-label', button.title);
  }

  function localize(): void {
    host.lang = getLanguage();
    bar.setAttribute('aria-label', t('按颜色筛选侧边栏', 'Filter sidebar by color'));
    label.textContent = t('颜色筛选', 'Color');
    all.textContent = t('全部', 'All');
    all.title = t('显示全部侧边栏条目', 'Show all sidebar items');
    empty.textContent = t('当前列表暂无匹配', 'No matches in this list');
    for (const [hex, button] of buttons) nameButton(button, hex);
  }
  localize();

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
          nameButton(button, hex);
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

  return { host, render, localize };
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
    const mounts = new Map<HTMLElement, NonNullable<ReturnType<typeof findMount>>>();
    const rows: FilterRow[] = [];
    for (const root of roots) {
      if (!root.matches(SIDEBAR_REGION_SELECTOR) || root.closest(UNSAFE_MOUNT)) continue;
      const sidebarRows = candidates.filter((row) => root !== row.element && root.contains(row.element));
      const mount = findMount(root, sidebarRows);
      if (!mount) continue;
      mounts.set(root, mount);
      rows.push(...sidebarRows);
    }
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
    if (!colors.length) mounts.clear();
    for (const [root, panel] of panels) {
      if (mounts.has(root)) continue;
      panel.host.remove();
      panels.delete(root);
    }
    for (const [root, { parent, before }] of mounts) {
      let panel = panels.get(root);
      if (!panel) {
        panel = createPanel(document, select);
        panels.set(root, panel);
      }
      if (panel.host.nextElementSibling !== before) parent.insertBefore(panel.host, before);
      panel.render(colors, selection, [...matches].some((row) => root.contains(row)));
    }

    const nextHidden = new Set<HTMLElement>();
    if (selection) {
      const visible = new Set<HTMLElement>();
      for (const row of matches) {
        for (let parent: HTMLElement | null = row; parent && !mounts.has(parent); parent = parent.parentElement) {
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

  const stopLanguage = onLanguageChange(() => {
    for (const panel of panels.values()) panel.localize();
  });
  return { render, dispose: () => { stopLanguage(); selection = null; render([], []); } };
}
