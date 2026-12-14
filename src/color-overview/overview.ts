import { colorItemPath } from '../shared/sidebar-colors/item-details.ts';
import { COLORS, COLOR_LABELS, colorToHex } from '../shared/sidebar-colors/palette.ts';
import type { HexColor } from '../shared/sidebar-colors/palette.ts';
import { chatColorStore } from '../storage/chat-colors.ts';
import { codexCloudColorStore } from '../storage/codex-cloud-colors.ts';
import { COLOR_ITEM_DETAILS_PREFIX, parseColorItemDetails } from '../storage/color-item-details.ts';
import { projectColorStore } from '../storage/project-colors.ts';

const groups = [
  { kind: 'project', label: '项目', store: projectColorStore },
  { kind: 'chat', label: '聊天', store: chatColorStore },
  { kind: 'codex-cloud', label: 'Codex Cloud', store: codexCloudColorStore },
] as const;

const presets = new Map(COLORS.map((preset) => [colorToHex(preset), COLOR_LABELS[preset]]));

function readGroups(values: Record<string, unknown>) {
  return groups.map(({ kind, label, store }) => ({
    label,
    items: Object.entries(store.parse(values)).map(([id, color]) => {
      const details = parseColorItemDetails(values[`${COLOR_ITEM_DETAILS_PREFIX}${store.prefix}${id}`]);
      return { title: details.title ?? `待同步标题 · ${id.slice(-8)}`, missingTitle: !details.title, color: colorToHex(color),
        href: new URL(colorItemPath(kind, id, details.path), 'https://chatgpt.com').href };
    }).sort((a, b) => a.title.localeCompare(b.title, 'zh-CN') || a.href.localeCompare(b.href)),
  }));
}

export function bindColorOverview(document: Document): () => void {
  const colors = document.querySelector<HTMLElement>('#colors')!;
  const results = document.querySelector<HTMLElement>('#results')!;
  const status = document.querySelector<HTMLElement>('#status')!;
  const titleSyncNote = document.querySelector<HTMLElement>('#title-sync-note')!;
  const buttons = new Map<HexColor | null, HTMLButtonElement>();
  let currentGroups: ReturnType<typeof readGroups> = [];
  let selected: HexColor | null = null;
  let generation = 0;

  function swatch(color: HexColor): HTMLSpanElement {
    const dot = document.createElement('span');
    dot.className = 'color-swatch';
    dot.style.backgroundColor = color;
    dot.setAttribute('aria-hidden', 'true');
    return dot;
  }

  function renderResults(): void {
    results.replaceChildren();
    let count = 0;
    let missingTitle = false;
    for (const { label, items } of currentGroups) {
      const matching = items.filter(({ color }) => !selected || color === selected);
      if (!matching.length) continue;
      count += matching.length;
      const section = document.createElement('section');
      const heading = document.createElement('h2');
      heading.textContent = label;
      const list = document.createElement('ul');
      for (const item of matching) {
        const { color, href, title } = item;
        missingTitle ||= item.missingTitle;
        const row = document.createElement('li');
        const link = document.createElement('a');
        link.href = href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        const name = document.createElement('span');
        name.className = 'item-name';
        name.append(swatch(color), document.createTextNode(title));
        const arrow = document.createElement('span');
        arrow.className = 'open';
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '↗';
        link.append(name, arrow);
        row.append(link);
        list.append(row);
      }
      section.append(heading, list);
      results.append(section);
    }
    titleSyncNote.hidden = !missingTitle;
    status.textContent = count ? `${count} 个条目` : '还没有标色条目。在 ChatGPT 侧边栏右键选色后，条目会显示在这里。';
  }

  function updateSelection(): void {
    for (const [color, button] of buttons) button.setAttribute('aria-pressed', String(color === selected));
    renderResults();
  }

  function render(values: Record<string, unknown>): void {
    currentGroups = readGroups(values);
    const available = new Set(currentGroups.flatMap(({ items }) => items.map(({ color }) => color)));
    const presetColors = [...presets.keys()].filter((color) => available.has(color));
    const customColors = [...available].filter((color) => !presets.has(color)).sort();
    if (selected && !available.has(selected)) selected = null;
    colors.hidden = available.size === 0;
    const options = [null, ...presetColors, ...customColors];
    if (options.length !== buttons.size || options.some((color) => !buttons.has(color))) {
      buttons.clear();
      colors.replaceChildren();
      for (const color of options) {
        const button = document.createElement('button');
        button.type = 'button';
        if (color) button.append(swatch(color));
        button.append(color ? presets.get(color) ?? color.toUpperCase() : '全部');
        button.addEventListener('click', () => { selected = color; updateSelection(); });
        buttons.set(color, button);
        colors.append(button);
      }
    }
    updateSelection();
  }

  async function refresh(): Promise<void> {
    const revision = ++generation;
    try {
      const values = await chrome.storage.local.get(null);
      if (revision === generation) render(values);
    } catch {
      if (revision === generation) {
        results.replaceChildren();
        colors.hidden = true;
        titleSyncNote.hidden = true;
        status.textContent = '读取标色记录失败。请重新打开此页。';
      }
    }
  }

  const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string): void => {
    if (area === 'local' && Object.keys(changes).some((key) => key.startsWith(COLOR_ITEM_DETAILS_PREFIX)
      || groups.some(({ store }) => key.startsWith(store.prefix)))) void refresh();
  };
  chrome.storage.onChanged.addListener(onChanged);
  void refresh();
  return () => {
    generation++;
    chrome.storage.onChanged.removeListener(onChanged);
  };
}
