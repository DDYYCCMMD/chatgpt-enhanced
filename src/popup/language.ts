import { getLanguage, t } from '../shared/language.ts';
import { parseLanguage, saveLanguage } from '../storage/language.ts';

export function bindLanguage(select: HTMLSelectElement, status: HTMLElement, reload: () => void): void {
  select.value = getLanguage();
  select.disabled = false;
  select.addEventListener('change', async () => {
    const next = parseLanguage(select.value);
    if (next === getLanguage()) return;
    select.disabled = true;
    try {
      await saveLanguage(next);
      reload();
    } catch {
      select.value = getLanguage();
      select.disabled = false;
      status.textContent = t('语言保存失败，请重试。', 'Could not save the language. Try again.');
    }
  });
}
