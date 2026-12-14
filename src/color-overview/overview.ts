import { colorItemPath } from '../shared/sidebar-colors/item-details.ts';
import { COLORS, COLOR_LABELS, colorToHex } from '../shared/sidebar-colors/palette.ts';
import type { Color, HexColor } from '../shared/sidebar-colors/palette.ts';
import { chatColorStore } from '../storage/chat-colors.ts';
import { codexCloudColorStore } from '../storage/codex-cloud-colors.ts';
import { COLOR_ITEM_DETAILS_PREFIX, parseColorItemDetails } from '../storage/color-item-details.ts';
import type { ColorStore } from '../storage/color-store.ts';
import { FAVORITE_COLOR_PREFIX, parseFavoriteColors } from '../storage/favorite-colors.ts';
import { projectColorStore } from '../storage/project-colors.ts';
import { bindColorEditor } from './editor.ts';

const groups = [
  { kind: 'project', label: '项目', store: projectColorStore },
  { kind: 'chat', label: '聊天', store: chatColorStore },
  { kind: 'codex-cloud', label: 'Codex Cloud', store: codexCloudColorStore },
] as const;

const presets = new Map(COLORS.map((preset) => [colorToHex(preset), COLOR_LABELS[preset]]));

function readGroups(values: Record<string, unknown>) {
  return groups.map(({ kind, label, store }) => ({
    label,
    store,
    items: Object.entries(store.parse(values)).map(([id, color]) => {
      const details = parseColorItemDetails(values[`${COLOR_ITEM_DETAILS_PREFIX}${store.prefix}${id}`]);
      return { id, savedColor: color, title: details.title ?? `待同步标题 · ${id.slice(-8)}`,
        missingTitle: !details.title, color: colorToHex(color),
        href: new URL(colorItemPath(kind, id, details.path), 'https://chatgpt.com').href };
    }).sort((a, b) => a.title.localeCompare(b.title, 'zh-CN') || a.href.localeCompare(b.href)),
  }));
}

type ColoredItem = ReturnType<typeof readGroups>[number]['items'][number];

export function bindColorOverview(document: Document): () => void {
  const colors = document.querySelector<HTMLElement>('#colors')!;
  const results = document.querySelector<HTMLElement>('#results')!;
  const status = document.querySelector<HTMLElement>('#status')!;
  const titleSyncNote = document.querySelector<HTMLElement>('#title-sync-note')!;
  const manage = document.querySelector<HTMLButtonElement>('#manage')!;
  const manageStatus = document.getElementById('manage-status')!;
  const buttons = new Map<HexColor | null, HTMLButtonElement>();
  const editButtons = new Map<string, HTMLButtonElement>();
  const resetButtons = new Map<string, HTMLButtonElement>();
  const resetting = new Set<string>();
  const editor = bindColorEditor(document);
  let favorites: ReturnType<typeof parseFavoriteColors> = [];
  let currentGroups: ReturnType<typeof readGroups> = [];
  let selected: HexColor | null = null;
  let managing = false;
  let disposed = false;
  let generation = 0;

  function swatch(color: HexColor): HTMLSpanElement {
    const dot = document.createElement('span');
    dot.className = 'color-swatch';
    dot.style.backgroundColor = color;
    dot.setAttribute('aria-hidden', 'true');
    return dot;
  }

  async function changeColor(item: ColoredItem, store: ColorStore, color: Color | null): Promise<void> {
    const changed = await store.changeExistingColor(item.id, item.savedColor, color);
    if (disposed) return;
    manageStatus.textContent = changed ? (color ? '颜色已保存。' : '已取消标色。') : '这条标色记录已更新，请重试。';
    await refresh();
  }

  function rowActions(item: ColoredItem, store: ColorStore): HTMLElement {
    const key = `${store.prefix}${item.id}`;
    const actions = document.createElement('div');
    actions.className = 'row-actions';
    const edit = document.createElement('button');
    const reset = document.createElement('button');
    edit.type = reset.type = 'button';
    edit.className = reset.className = 'control';
    edit.textContent = '改色';
    reset.textContent = '取消标色';
    edit.setAttribute('aria-label', `修改 ${item.title} 的颜色`);
    reset.setAttribute('aria-label', `取消 ${item.title} 的标色`);
    edit.disabled = reset.disabled = resetting.has(key);
    editButtons.set(key, edit);
    resetButtons.set(key, reset);
    const restoreRowFocus = () => {
      const order = [...editButtons.keys()];
      const position = order.indexOf(key);
      const alternate = order[position + 1] ?? order[position - 1];
      return () => (editButtons.get(key) ?? (alternate ? editButtons.get(alternate) : undefined) ?? manage).focus();
    };
    edit.addEventListener('click', () => {
      manageStatus.textContent = '';
      editor.open(item.title, item.savedColor, favorites, {
        apply: (color) => changeColor(item, store, color), restoreFocus: restoreRowFocus(),
      });
    });
    reset.addEventListener('click', () => {
      if (resetting.has(key)) return;
      resetting.add(key);
      manageStatus.textContent = '';
      edit.disabled = reset.disabled = true;
      const restoreFocus = restoreRowFocus();
      void changeColor(item, store, null).catch(() => {
        if (!disposed) manageStatus.textContent = '取消标色失败，请重试。';
      }).finally(() => {
        resetting.delete(key);
        if (disposed) return;
        const currentEdit = editButtons.get(key);
        const currentReset = resetButtons.get(key);
        if (currentEdit) currentEdit.disabled = false;
        if (currentReset) currentReset.disabled = false;
        if (document.activeElement === reset || document.activeElement === document.body) restoreFocus();
      });
    });
    actions.append(edit, reset);
    return actions;
  }

  function renderResults(): void {
    results.replaceChildren();
    editButtons.clear();
    resetButtons.clear();
    let count = 0;
    let missingTitle = false;
    for (const { label, store, items } of currentGroups) {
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
        row.className = 'colored-row';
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
        if (managing) row.append(rowActions(item, store));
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

  function toggleManage(): void {
    managing = !managing;
    manage.setAttribute('aria-pressed', String(managing));
    manage.textContent = managing ? '完成' : '管理';
    manageStatus.textContent = '';
    manage.hidden = !managing && currentGroups.every(({ items }) => !items.length);
    renderResults();
  }

  function render(values: Record<string, unknown>): void {
    currentGroups = readGroups(values);
    favorites = parseFavoriteColors(values).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
    const available = new Set(currentGroups.flatMap(({ items }) => items.map(({ color }) => color)));
    const presetColors = [...presets.keys()].filter((color) => available.has(color));
    const customColors = [...available].filter((color) => !presets.has(color)).sort();
    if (selected && !available.has(selected)) selected = null;
    colors.hidden = available.size === 0;
    manage.hidden = available.size === 0 && !managing;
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
        manage.hidden = true;
        titleSyncNote.hidden = true;
        status.textContent = '读取标色记录失败。请重新打开此页。';
      }
    }
  }

  const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string): void => {
    if (area === 'local' && Object.keys(changes).some((key) => key.startsWith(COLOR_ITEM_DETAILS_PREFIX)
      || key.startsWith(FAVORITE_COLOR_PREFIX)
      || groups.some(({ store }) => key.startsWith(store.prefix)))) void refresh();
  };
  manage.addEventListener('click', toggleManage);
  chrome.storage.onChanged.addListener(onChanged);
  void refresh();
  return () => {
    disposed = true;
    generation++;
    manage.removeEventListener('click', toggleManage);
    manage.textContent = '管理';
    manage.setAttribute('aria-pressed', 'false');
    manageStatus.textContent = '';
    editor.dispose();
    chrome.storage.onChanged.removeListener(onChanged);
  };
}
