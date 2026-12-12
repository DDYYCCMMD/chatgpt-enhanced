import { exportPreferences, importPreferences, parsePreferencesBackup, previewPreferenceImport } from '../storage/preferences-backup.ts';

export function bindPreferencesBackup(section: HTMLElement): void {
  const document = section.ownerDocument;
  const exportButton = section.querySelector<HTMLButtonElement>('#export-preferences')!;
  const choose = section.querySelector<HTMLButtonElement>('#choose-preferences')!;
  const file = section.querySelector<HTMLInputElement>('#preferences-file')!;
  const preview = section.querySelector<HTMLElement>('#preferences-preview')!;
  const counts = section.querySelector<HTMLElement>('#preferences-counts')!;
  const confirm = section.querySelector<HTMLButtonElement>('#confirm-preferences')!;
  const cancel = section.querySelector<HTMLButtonElement>('#cancel-preferences')!;
  const status = section.querySelector<HTMLElement>('#preferences-status')!;
  let pending: ReturnType<typeof parsePreferencesBackup> | undefined;

  function setBusy(busy: boolean): void {
    for (const control of [exportButton, choose, cancel]) control.disabled = busy;
    confirm.disabled = busy || !pending;
  }

  function clearPreview(): void {
    pending = undefined;
    preview.hidden = true;
    counts.textContent = '';
    confirm.disabled = true;
  }

  exportButton.addEventListener('click', async () => {
    setBusy(true);
    status.textContent = '';
    try {
      const backup = await exportPreferences();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'chatgpt-enhanced-settings.json';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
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
      counts.textContent = `功能开关 ${result.settings} 项 · 已应用颜色 ${result.colors} 项 · 常用色 ${result.favorites} 项`;
      preview.hidden = false;
      if (result.added) pending = backup;
      status.textContent = result.added
        ? `可新增 ${result.added} 项，保留 ${result.skipped} 项本地配置。`
        : '没有需要新增的配置。';
    } catch (error) {
      status.textContent = error instanceof SyntaxError ? error.message : '读取配置失败，请重试。';
    } finally {
      setBusy(false);
    }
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
      const { added, skipped } = await importPreferences(pending);
      clearPreview();
      status.textContent = `已导入 ${added} 项，保留 ${skipped} 项本地配置。`;
    } catch {
      status.textContent = '导入失败，请重试。';
    } finally {
      setBusy(false);
    }
    if (pending) confirm.focus();
    else choose.focus();
  });
}
