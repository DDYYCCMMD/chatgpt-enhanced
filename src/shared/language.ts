export type Language = 'zh-CN' | 'en';
export const DEFAULT_LANGUAGE: Language = 'en';

// Each extension page or isolated content script owns its UI language.
let language: Language = DEFAULT_LANGUAGE;
const listeners = new Set<() => void>();

export function getLanguage(): Language {
  return language;
}

export function t(chinese: string, english: string): string {
  return language === 'en' ? english : chinese;
}

export function setLanguage(next: Language): void {
  if (next === language) return;
  language = next;
  for (const listener of listeners) listener();
}

export function onLanguageChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
