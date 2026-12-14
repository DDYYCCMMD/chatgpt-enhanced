import { t } from '../shared/language.ts';
import { FEATURE_IDS, FEATURE_LABELS } from '../shared/settings.ts';
import { COLORS, colorLabel, colorToHex } from '../shared/sidebar-colors/palette.ts';
import { chatColorStore } from '../storage/chat-colors.ts';
import { codexCloudColorStore } from '../storage/codex-cloud-colors.ts';
import { projectColorStore } from '../storage/project-colors.ts';
import { featureSettingKey } from '../storage/settings.ts';
import type { PreferenceConflict, PreferenceValue } from '../storage/preferences-backup.ts';

const settingLabels = new Map(FEATURE_IDS.map((id) => [featureSettingKey(id), FEATURE_LABELS[id]]));

function preferenceTitle(key: string, title?: string): string {
  const setting = settingLabels.get(key);
  if (setting) return setting;
  const colorLabels = [
    [projectColorStore.prefix, t('项目', 'Project')], [chatColorStore.prefix, t('聊天', 'Chat')], [codexCloudColorStore.prefix, 'Codex Cloud'],
  ] as const;
  const kind = colorLabels.find(([prefix]) => key.startsWith(prefix))?.[1] ?? t('常用色', 'Favorite');
  const shortId = `…${key.slice(-8)}`;
  return title ? `${kind} · ${title} (${shortId})` : `${kind} · ${shortId}`;
}

function renderValue(document: Document, value: PreferenceValue | null): HTMLElement {
  const cell = document.createElement('span');
  if (value === null || typeof value === 'boolean') {
    cell.textContent = value === null ? t('无效记录', 'Invalid entry') : value ? t('开启', 'On') : t('关闭', 'Off');
    return cell;
  }
  const favorite = typeof value === 'object' ? value : null;
  const color = typeof value === 'object' ? value.color : value;
  const preset = COLORS.find((candidate) => candidate === color);
  const hex = colorToHex(color);
  const swatch = document.createElement('span');
  swatch.className = 'preference-swatch';
  swatch.style.backgroundColor = hex;
  swatch.setAttribute('aria-hidden', 'true');
  const label = favorite ? `${favorite.name} · ${hex.toUpperCase()}` : preset ? colorLabel(preset) : hex.toUpperCase();
  cell.append(swatch, label);
  return cell;
}

export function renderPreferenceAdditions(list: HTMLElement, entries: readonly [string, PreferenceValue][]): void {
  const document = list.ownerDocument;
  const fragment = document.createDocumentFragment();
  for (const [key, value] of entries) {
    const row = document.createElement('li');
    const title = document.createElement('strong');
    title.textContent = preferenceTitle(key);
    row.append(title, renderValue(document, value));
    fragment.append(row);
  }
  list.replaceChildren(fragment);
}

export function renderPreferenceConflicts(list: HTMLElement, conflicts: readonly PreferenceConflict[]) {
  const document = list.ownerDocument;
  list.replaceChildren();
  return conflicts.map((conflict) => {
    const row = document.createElement('li');
    const title = document.createElement('strong');
    title.textContent = preferenceTitle(conflict.key, conflict.title);
    const comparison = document.createElement('dl');
    for (const [label, value] of [[t('本机', 'Local'), conflict.local], [t('备份', 'Backup'), conflict.incoming]] as const) {
      const column = document.createElement('div');
      const heading = document.createElement('dt');
      heading.textContent = label;
      const cell = document.createElement('dd');
      cell.append(renderValue(document, value));
      column.append(heading, cell);
      comparison.append(column);
    }
    const choice = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.setAttribute('aria-label', t(`用备份覆盖 ${title.textContent}`, `Replace ${title.textContent} with backup`));
    choice.append(checkbox, t('用备份覆盖', 'Use backup'));
    row.append(title, comparison, choice);
    list.append(row);
    return { conflict, checkbox };
  });
}
