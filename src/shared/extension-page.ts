import { loadLanguage } from '../storage/language.ts';
import { setLanguage } from './language.ts';

// Only translate explicitly marked extension UI, before rendering user data.
export async function localizePage(document: Document): Promise<void> {
  const language = await loadLanguage();
  setLanguage(language);
  document.documentElement.lang = language;
  if (language !== 'zh-CN') return;
  for (const node of document.querySelectorAll('[data-zh]')) {
    node.textContent = node.getAttribute('data-zh');
  }
  for (const attribute of ['placeholder', 'aria-label', 'title']) {
    const source = `data-zh-${attribute}`;
    for (const node of document.querySelectorAll(`[${source}]`)) {
      node.setAttribute(attribute, node.getAttribute(source)!);
    }
  }
}
