import { t } from '../shared/language.ts';
import { exportPreferences, importPreferences, parsePreferencesBackup, PreferenceImportChangedError, previewPreferenceImport } from '../storage/preferences-backup.ts';
import { renderPreferenceAdditions, renderPreferenceConflicts } from './preference-conflicts.ts';

type Backup = ReturnType<typeof parsePreferencesBackup>;

export function bindPreferencesBackup(section: HTMLElement): void {
  const document = section.ownerDocument;
  const language = document.querySelector<HTMLSelectElement>('#language')!;
  const exportButton = section.querySelector<HTMLButtonElement>('#export-preferences')!;
  const choose = section.querySelector<HTMLButtonElement>('#choose-preferences')!;
  const file = section.querySelector<HTMLInputElement>('#preferences-file')!;
  const preview = section.querySelector<HTMLElement>('#preferences-preview')!;
  const counts = section.querySelector<HTMLElement>('#preferences-counts')!;
  const additions = section.querySelector<HTMLDetailsElement>('#preferences-additions')!;
  const additionCount = section.querySelector<HTMLElement>('#preferences-addition-count')!;
  const additionList = section.querySelector<HTMLElement>('#preferences-addition-list')!;
  const conflictSection = section.querySelector<HTMLFieldSetElement>('#preferences-conflicts')!;
  const conflictCount = section.querySelector<HTMLElement>('#preferences-conflict-count')!;
  const conflictList = section.querySelector<HTMLElement>('#preferences-conflict-list')!;
  const exportBookmarks = section.querySelector<HTMLInputElement>('#export-bookmarks')!;
  const restoreBookmarks = section.querySelector<HTMLInputElement>('#restore-bookmarks')!;
  const restoreOption = section.querySelector<HTMLElement>('#restore-bookmark-option')!;
  const confirm = section.querySelector<HTMLButtonElement>('#confirm-preferences')!;
  const cancel = section.querySelector<HTMLButtonElement>('#cancel-preferences')!;
  const status = section.querySelector<HTMLElement>('#preferences-status')!;
  let busy = false;
  let pending: {
    backup: Backup;
    counts: Awaited<ReturnType<typeof previewPreferenceImport>>;
    choices: ReturnType<typeof renderPreferenceConflicts>;
  } | undefined;

  function selectedOverrides() {
    return pending?.choices.filter(({ checkbox }) => checkbox.checked).map(({ conflict }) => conflict) ?? [];
  }

  function selectedCounts() {
    if (!pending) return { added: 0, skipped: 0, overwritten: 0 };
    const { added, skipped, bookmarkAdded, bookmarkSkipped } = pending.counts;
    const overwritten = selectedOverrides().length;
    return {
      added: added + (restoreBookmarks.checked ? bookmarkAdded : 0),
      skipped: skipped - overwritten + (restoreBookmarks.checked ? bookmarkSkipped : 0), overwritten,
    };
  }

  function refreshPreviewStatus(note = ''): void {
    const { added, skipped, overwritten } = selectedCounts();
    const availableBookmarks = pending?.counts.bookmarkAdded ?? 0;
    if (!added && !overwritten && !restoreBookmarks.checked && availableBookmarks) {
      status.textContent = t(`${note}勾选「恢复问题书签」可新增 ${availableBookmarks} 条书签。`, `${note}Select “Restore question bookmarks” to add ${availableBookmarks}.`);
    } else if (added || overwritten || skipped) {
      status.textContent = t(`${note}将新增 ${added} 项、覆盖 ${overwritten} 项、保留 ${skipped} 项本机记录。`, `${note}Add ${added} · Replace ${overwritten} · Keep ${skipped} local`);
    } else status.textContent = t(`${note}没有需要导入的条目。`, `${note}Nothing to import.`);
    confirm.disabled = busy || !(added || overwritten);
  }

  function setBusy(value: boolean): void {
    busy = value;
    // Changing language reloads the popup. Keep an unconfirmed preview intact.
    language.disabled = busy || !!pending;
    for (const control of [exportButton, exportBookmarks, choose, restoreBookmarks, conflictSection, cancel]) control.disabled = busy;
    const { added, overwritten } = selectedCounts();
    confirm.disabled = busy || !(added || overwritten);
  }

  function clearPreview(): void {
    pending = undefined;
    preview.hidden = true;
    language.disabled = busy;
    counts.textContent = '';
    additions.hidden = true;
    additions.open = false;
    additionList.replaceChildren();
    conflictList.replaceChildren();
    conflictSection.hidden = true;
    restoreBookmarks.checked = false;
    restoreOption.hidden = true;
    confirm.disabled = true;
  }

  async function showPreview(backup: Backup, note = ''): Promise<void> {
    const result = await previewPreferenceImport(backup);
    const totals = [t(`功能开关 ${result.settings} 项`, `Features ${result.settings}`), t(`已应用颜色 ${result.colors} 项`, `Colors ${result.colors}`), t(`常用色 ${result.favorites} 项`, `Favorites ${result.favorites}`)];
    if (backup.version === 2) totals.push(t(`问题书签 ${result.bookmarks} 条`, `Bookmarks ${result.bookmarks}`));
    counts.textContent = totals.join(' · ');
    const missing = new Set(result.missingKeys);
    renderPreferenceAdditions(additionList, Object.entries(backup.preferences).filter(([key]) => missing.has(key)));
    additionCount.textContent = t(`待新增配置 ${result.added} 项`, `New entries (${result.added})`);
    additions.hidden = result.added === 0;
    conflictCount.textContent = t(`冲突 ${result.conflicts.length} 项`, `Conflicts (${result.conflicts.length})`);
    conflictSection.hidden = result.conflicts.length === 0;
    const choices = renderPreferenceConflicts(conflictList, result.conflicts);
    restoreOption.hidden = result.bookmarks === 0;
    pending = { backup, counts: result, choices };
    preview.hidden = false;
    refreshPreviewStatus(note);
  }

  exportButton.addEventListener('click', async () => {
    setBusy(true);
    status.textContent = '';
    try {
      const backup = await exportPreferences(exportBookmarks.checked);
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'chatgpt-enhanced-settings.json';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      exportBookmarks.checked = false;
      status.textContent = t('已开始下载配置文件。', 'The settings download has started.');
    } catch {
      status.textContent = t('导出失败，请重试。', 'Export failed. Try again.');
    } finally {
      setBusy(false);
    }
  });

  choose.addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const selected = file.files?.[0];
    if (!selected) return;
    file.value = '';
    clearPreview();
    setBusy(true);
    status.textContent = t('正在读取配置…', 'Reading settings…');
    try {
      await showPreview(parsePreferencesBackup(await selected.text()));
    } catch (error) {
      status.textContent = error instanceof SyntaxError ? error.message : t('读取配置失败，请重试。', 'Could not read settings. Try again.');
    } finally {
      setBusy(false);
    }
  });

  restoreBookmarks.addEventListener('change', () => refreshPreviewStatus());
  conflictSection.addEventListener('change', () => refreshPreviewStatus());

  cancel.addEventListener('click', () => {
    clearPreview();
    status.textContent = '';
    choose.focus();
  });

  confirm.addEventListener('click', async () => {
    if (!pending || confirm.disabled) return;
    const { backup, counts: { missingKeys } } = pending;
    const overrides = selectedOverrides();
    setBusy(true);
    status.textContent = t('正在导入配置…', 'Importing settings…');
    try {
      const { added, overwritten, skipped } = await importPreferences(backup, restoreBookmarks.checked, { missingKeys, overrides });
      clearPreview();
      status.textContent = t(`已新增 ${added} 项、覆盖 ${overwritten} 项、保留 ${skipped} 项本机记录。`, `Added ${added} · Replaced ${overwritten} · Kept ${skipped} local`);
    } catch (error) {
      if (error instanceof PreferenceImportChangedError) {
        try { await showPreview(backup, t('本机设置已变化，请重新核对。', 'Local settings changed. Review the preview again. ')); }
        catch { clearPreview(); status.textContent = t('刷新预览失败，请重新选择配置文件。', 'Could not refresh the preview. Choose the file again.'); }
      } else status.textContent = t('导入失败，请重试。', 'Import failed. Try again.');
    } finally {
      setBusy(false);
    }
    if (!pending) choose.focus();
    else if (!confirm.disabled) confirm.focus();
    else (pending.choices[0]?.checkbox ?? cancel).focus();
  });
}
