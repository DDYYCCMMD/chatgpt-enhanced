import { DEFAULT_LANGUAGE, setLanguage } from '../shared/language.ts';
import type { Language } from '../shared/language.ts';

const key = 'settings.v1.language';

export function parseLanguage(value: unknown): Language {
  return value === 'en' || value === 'zh-CN' ? value : DEFAULT_LANGUAGE;
}

export async function loadLanguage(): Promise<Language> {
  try {
    return parseLanguage((await chrome.storage.local.get(key))[key]);
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

export async function saveLanguage(language: Language): Promise<void> {
  await chrome.storage.local.set({ [key]: language });
}

export function observeLanguage(): () => void {
  let useSnapshot = true;
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area !== 'local' || !changes[key]) return;
    useSnapshot = false;
    setLanguage(parseLanguage(changes[key].newValue));
  };
  chrome.storage.onChanged.addListener(listener);
  void loadLanguage().then((value) => {
    if (useSnapshot) setLanguage(value);
  });
  return () => {
    useSnapshot = false;
    chrome.storage.onChanged.removeListener(listener);
  };
}
