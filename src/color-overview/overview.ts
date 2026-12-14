import { t } from '../shared/language.ts';
import { COLORS, colorLabel, colorToHex } from '../shared/sidebar-colors/palette.ts';
import type { HexColor } from '../shared/sidebar-colors/palette.ts';
import { normalizeTitle, observeColorOverview } from './items.ts';
import type { ColoredItem, ColorOverviewSnapshot } from './items.ts';
import { bindColorManagement } from './management.ts';

export function bindColorOverview(document: Document): () => void {
  const presets = new Map(COLORS.map((preset) => [colorToHex(preset), colorLabel(preset)]));
  const filters = document.getElementById('item-filters')!;
  const search = document.querySelector<HTMLInputElement>('#item-search')!;
  const kind = document.querySelector<HTMLSelectElement>('#item-kind')!;
  const colors = document.getElementById('colors')!;
  const results = document.getElementById('results')!;
  const status = document.getElementById('status')!;
  const titleSyncNote = document.getElementById('title-sync-note')!;
  const titleSyncCount = document.getElementById('title-sync-count')!;
  const titleSyncImpact = document.getElementById('title-sync-impact')!;
  const buttons = new Map<HexColor | null, HTMLButtonElement>();
  const controller = new document.defaultView!.AbortController();
  let snapshot: ColorOverviewSnapshot = { groups: [], favorites: [] };
  let visible: readonly ColoredItem[] = [];
  let selected: HexColor | null = null;
  let hasItems = false;
  let pendingTitles = 0;
  const management = bindColorManagement(document, () => snapshot.favorites, () => renderResults(true));

  function swatch(color: HexColor): HTMLSpanElement {
    const dot = document.createElement('span');
    dot.className = 'color-swatch';
    dot.style.backgroundColor = color;
    dot.setAttribute('aria-hidden', 'true');
    return dot;
  }

  function createRow(item: ColoredItem): HTMLLIElement {
    const row = document.createElement('li');
    row.className = 'colored-row';
    const link = document.createElement('a');
    link.href = item.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const name = document.createElement('span');
    name.className = 'item-name';
    name.append(swatch(item.color), document.createTextNode(item.title));
    const arrow = document.createElement('span');
    arrow.className = 'open';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '↗';
    link.append(name, arrow);
    row.append(link);
    if (management.managing()) management.attachRow(row, item);
    return row;
  }

  function renderResults(force = false): void {
    const terms = normalizeTitle(search.value).trim().split(/\s+/u).filter(Boolean);
    let inScope = 0;
    const matching = snapshot.groups.filter((group) => !kind.value || kind.value === group.kind)
      .map(({ label, items }) => ({ label, items: items.filter((item) => {
        if (selected && selected !== item.color) return false;
        if (item.missingTitle) inScope++;
        return terms.every((term) => item.searchTitle.includes(term));
      }) }));
    const next = matching.flatMap(({ items }) => items);
    management.updateVisible(next, hasItems);
    titleSyncNote.hidden = pendingTitles === 0;
    const impact = terms.length && inScope ? (inScope === pendingTitles ? t('这些条目暂时无法按标题匹配。', 'These titles are not searchable yet.')
      : t(`当前筛选范围内有 ${inScope} 项暂时无法按标题匹配。`, `Titles not yet searchable in these results: ${inScope}.`)) : '';
    if (titleSyncImpact.textContent !== impact) titleSyncImpact.textContent = impact;
    titleSyncImpact.hidden = !impact;
    const summary = next.length ? t(`${next.length} 个条目`, `Items (${next.length})`) : hasItems ? t('没有符合当前搜索和筛选条件的条目。', 'No items match this search and filters.')
      : t('还没有标色条目。在 ChatGPT 侧边栏右键选色后，条目会显示在这里。', 'Right-click a chat or project in the ChatGPT sidebar and choose a color to see it here.');
    if (status.textContent !== summary) status.textContent = summary;
    if (!force && next.length === visible.length && next.every((item, index) => item === visible[index])) return;
    visible = next;
    management.resetRows();
    const fragment = document.createDocumentFragment();
    for (const { label, items } of matching) {
      if (!items.length) continue;
      const section = document.createElement('section');
      const heading = document.createElement('h2');
      heading.textContent = label;
      const list = document.createElement('ul');
      for (const item of items) list.append(createRow(item));
      section.append(heading, list);
      fragment.append(section);
    }
    results.replaceChildren(fragment);
  }

  function updateSelection(): void {
    for (const [color, button] of buttons) button.setAttribute('aria-pressed', String(color === selected));
    renderResults();
  }

  function render(state: ColorOverviewSnapshot): void {
    snapshot = state;
    const available = new Set<HexColor>();
    pendingTitles = 0;
    for (const { items } of state.groups) {
      for (const item of items) {
        available.add(item.color);
        if (item.missingTitle) pendingTitles++;
      }
    }
    const syncSummary = t(`还有 ${pendingTitles} 项待同步标题。`, `Titles pending (${pendingTitles})`);
    if (titleSyncCount.textContent !== syncSummary) titleSyncCount.textContent = syncSummary;
    hasItems = available.size > 0;
    filters.hidden = colors.hidden = !hasItems;
    if (selected && !available.has(selected)) selected = null;
    const presetColors = [...presets.keys()].filter((color) => available.has(color));
    const customColors = [...available].filter((color) => !presets.has(color)).sort();
    const options = [null, ...presetColors, ...customColors];
    if (options.length !== buttons.size || options.some((color) => !buttons.has(color))) {
      buttons.clear();
      colors.replaceChildren();
      for (const color of options) {
        const button = document.createElement('button');
        button.type = 'button';
        if (color) button.append(swatch(color));
        button.append(color ? presets.get(color) ?? color.toUpperCase() : t('全部', 'All'));
        button.addEventListener('click', () => { selected = color; updateSelection(); });
        buttons.set(color, button);
        colors.append(button);
      }
    }
    updateSelection();
  }

  search.addEventListener('input', () => renderResults(), { signal: controller.signal });
  kind.addEventListener('change', () => renderResults(), { signal: controller.signal });
  const stop = observeColorOverview(render, () => {
    filters.hidden = colors.hidden = titleSyncNote.hidden = true;
    status.textContent = t('读取标色记录失败。请重新打开此页。', 'Could not read saved colors. Reopen this page.');
  });
  return () => {
    controller.abort();
    stop();
    management.dispose();
    snapshot = { groups: [], favorites: [] };
    visible = [];
    buttons.clear();
    results.replaceChildren();
    colors.replaceChildren();
  };
}
