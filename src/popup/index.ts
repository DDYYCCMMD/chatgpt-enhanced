import { localizePage } from '../shared/extension-page.ts';
import { t } from '../shared/language.ts';
import './style.css';
import { bindLanguage } from './language.ts';
import { bindFeatures } from './features.ts';
import { checkCurrentPage } from './page-status.ts';
import { bindPreferencesBackup } from './preferences-backup.ts';
import { NAVIGATION_BACKUP_SETTING, getNavigationBackupEnabled, setNavigationBackupEnabled, clearNavigationBackups } from '../storage/navigation-backup.ts';

function element<T extends HTMLElement>(id: string): T {
  const result = document.getElementById(id);
  if (!result) throw new Error(`Missing popup element: ${id}`);
  return result as T;
}

void localizePage(document).then(() => {
  bindLanguage(element('language'), element('status'), () => location.reload());
  element('version').textContent = `v${chrome.runtime.getManifest().version}`;
  bindPreferencesBackup(element('preferences-backup'));
  const checkButton = element<HTMLButtonElement>('check-page');
  const pageStatus = element('page-status');
  const unsubscribe = bindFeatures(element('features'), element('status'), pageStatus);
  window.addEventListener('pagehide', unsubscribe, { once: true });

  async function updatePageStatus(): Promise<void> {
    checkButton.disabled = true;
    pageStatus.textContent = t('正在检查当前标签页…', 'Checking this tab…');
    try { pageStatus.textContent = await checkCurrentPage(); }
    finally { checkButton.disabled = false; }
  }
  checkButton.addEventListener('click', () => { void updatePageStatus(); });
  void updatePageStatus();

  const backupToggle = element<HTMLInputElement>('navigationBackup');
  const backupFieldset = element<HTMLFieldSetElement>('history-backup');
  const backupStatus = element('backup-status');
  void getNavigationBackupEnabled().then((enabled) => { backupToggle.checked = enabled; backupFieldset.disabled = false; })
    .catch(() => { backupStatus.textContent = t('无法读取备份设置，请重新打开弹窗。', 'Could not load backup settings. Reopen the popup.'); });
  const backupListener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === 'local' && changes[NAVIGATION_BACKUP_SETTING]) backupToggle.checked = changes[NAVIGATION_BACKUP_SETTING].newValue === true;
  };
  chrome.storage.onChanged.addListener(backupListener);
  window.addEventListener('pagehide', () => chrome.storage.onChanged.removeListener(backupListener), { once: true });
  backupToggle.addEventListener('change', () => {
    const enabled = backupToggle.checked; backupFieldset.disabled = true;
    void setNavigationBackupEnabled(enabled).then(() => {
      backupStatus.textContent = enabled ? t('已开启本地备份。只保存问题目录，不发送到网络。', 'Question lists are now backed up on this device only.') : t('已停止备份读写，已有备份可用下方按钮清除。', 'Backups are off. Use the button below to clear existing backups.');
    }).catch(() => { backupToggle.checked = !enabled; backupStatus.textContent = t('设置保存失败，请重试。', 'Could not save settings. Try again.'); })
      .finally(() => { backupFieldset.disabled = false; });
  });
  element<HTMLButtonElement>('clear-navigation-backup').addEventListener('click', () => {
    backupFieldset.disabled = true;
    void clearNavigationBackups().then(() => { backupToggle.checked = false; backupStatus.textContent = t('已关闭备份并清除所有本地问题目录，项目和聊天颜色不受影响。', 'Backups are off. All question lists were cleared. Colors are unchanged.'); })
      .catch(() => { backupStatus.textContent = t('清除未完成，请重试。', 'Could not clear backups. Try again.'); }).finally(() => { backupFieldset.disabled = false; });
  });
});
