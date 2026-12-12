import { exportPreferences, importPreferences, parsePreferencesBackup, previewPreferenceImport } from '../storage/preferences-backup.ts';

export function bindPreferencesBackup(section: HTMLElement): void {
  const document = section.ownerDocument;
  const exportButton = section.querySelector<HTMLButtonElement>('#export-preferences')!;
  const choose = section.querySelector<HTMLButtonElement>('#choose-preferences')!;
  const file = section.querySelector<HTMLInputElement>('#preferences-file')!;
  const preview = section.querySelector<HTMLElement>('#preferences-preview')!;
  const counts = section.querySelector<HTMLElement>('#preferences-counts')!;
  const exportBookmarks = section.querySelector<HTMLInputElement>('#export-bookmarks')!;
  const restoreBookmarks = section.querySelector<HTMLInputElement>('#restore-bookmarks')!;
  const restoreOption = section.querySelector<HTMLElement>('#restore-bookmark-option')!;
  const confirm = section.querySelector<HTMLButtonElement>('#confirm-preferences')!;
  const cancel = section.querySelector<HTMLButtonElement>('#cancel-preferences')!;
  const status = section.querySelector<HTMLElement>('#preferences-status')!;
  let pending: {
    backup: ReturnType<typeof parsePreferencesBackup>;
    counts: Awaited<ReturnType<typeof previewPreferenceImport>>;
  } | undefined;

  function selectedCounts() {
    if (!pending) return { added: 0, skipped: 0 };
    const { added, skipped, bookmarkAdded, bookmarkSkipped } = pending.counts;
    return restoreBookmarks.checked ? { added: added + bookmarkAdded, skipped: skipped + bookmarkSkipped } : { added, skipped };
  }

  function refreshPreviewStatus(): void {
    const { added, skipped } = selectedCounts();
    const availableBookmarks = pending?.counts.bookmarkAdded ?? 0;
    if (added) status.textContent = `可新增 ${added} 项，保留 ${skipped} 项本地记录。`;
    else if (!restoreBookmarks.checked && availableBookmarks) {
      status.textContent = `勾选「恢复问题书签」可新增 ${availableBookmarks} 条书签。`;
    } else status.textContent = '没有需要新增的条目。';
  }

  function setBusy(busy: boolean): void {
    for (const control of [exportButton, exportBookmarks, choose, restoreBookmarks, cancel]) control.disabled = busy;
    confirm.disabled = busy || !selectedCounts().added;
  }

  function clearPreview(): void {
    pending = undefined;
    preview.hidden = true;
    counts.textContent = '';
    restoreBookmarks.checked = false;
    restoreOption.hidden = true;
    confirm.disabled = true;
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
      status.textContent = '已开始下载配置文件。';
    } catch {
      status.textContent = '导出失败，请重试。';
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
    status.textContent = '正在读取配置…';
    try {
      const backup = parsePreferencesBackup(await selected.text());
      const result = await previewPreferenceImport(backup);
      const totals = [`功能开关 ${result.settings} 项`, `已应用颜色 ${result.colors} 项`, `常用色 ${result.favorites} 项`];
      if (backup.version === 2) totals.push(`问题书签 ${result.bookmarks} 条`);
      counts.textContent = totals.join(' · ');
      preview.hidden = false;
      restoreOption.hidden = result.bookmarks === 0;
      pending = { backup, counts: result };
      refreshPreviewStatus();
    } catch (error) {
      status.textContent = error instanceof SyntaxError ? error.message : '读取配置失败，请重试。';
    } finally {
      setBusy(false);
    }
  });

  restoreBookmarks.addEventListener('change', () => {
    refreshPreviewStatus();
    setBusy(false);
  });

  cancel.addEventListener('click', () => {
    clearPreview();
    status.textContent = '';
    choose.focus();
  });

  confirm.addEventListener('click', async () => {
    if (!pending) return;
    setBusy(true);
    status.textContent = '正在导入配置…';
    try {
      const { added, skipped } = await importPreferences(pending.backup, restoreBookmarks.checked);
      clearPreview();
      status.textContent = `已导入 ${added} 项，保留 ${skipped} 项本地记录。`;
    } catch {
      status.textContent = '导入失败，请重试。';
    } finally {
      setBusy(false);
    }
    if (pending) confirm.focus();
    else choose.focus();
  });
}
