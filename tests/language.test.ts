import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, test } from 'node:test';
import { JSDOM } from 'jsdom';
import { bindBookmarkLibrary } from '../src/bookmarks/library.ts';
import { bindColorOverview } from '../src/color-overview/overview.ts';
import { enableChatColors } from '../src/features/chat-colors/index.ts';
import { enableChatNavigation } from '../src/features/chat-navigation/index.ts';
import { bindLanguage } from '../src/popup/language.ts';
import { describeNavigation } from '../src/popup/page-status.ts';
import { localizePage } from '../src/shared/extension-page.ts';
import { getLanguage, setLanguage } from '../src/shared/language.ts';
import { CHAT_COLOR_PREFIX } from '../src/storage/chat-colors.ts';
import { COLOR_ITEM_DETAILS_PREFIX } from '../src/storage/color-item-details.ts';
import { loadLanguage, observeLanguage, saveLanguage } from '../src/storage/language.ts';
import { NAVIGATION_BOOKMARK_PREFIX } from '../src/storage/navigation-bookmarks.ts';
import { exportPreferences } from '../src/storage/preferences-backup.ts';
import { mockChromeStorage } from './helpers/chrome-storage.ts';
import { FIRST_CONVERSATION, navigationDom, settleNavigation } from './helpers/navigation-dom.ts';

const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
const page = (name: string) => new JSDOM(readFileSync(new URL(`../src/${name}/index.html`, import.meta.url), 'utf8'));
const key = 'settings.v1.language';
afterEach(() => setLanguage('en'));

test('popup saves the chosen language independently, including after reopening and switching back', async (t) => {
  const storage = mockChromeStorage({ 'settings.v1.projectColors': true });
  for (const next of ['zh-CN', 'en']) {
    const dom = page('popup');
    t.after(() => dom.window.close());
    const { document } = dom.window;
    await localizePage(document);
    let reloads = 0;
    const select = document.querySelector<HTMLSelectElement>('#language')!;
    bindLanguage(select, document.getElementById('status')!, () => { reloads++; });
    assert.equal(select.value, next === 'en' ? 'zh-CN' : 'en');
    assert.equal(document.documentElement.lang, select.value);
    assert.match(document.getElementById('guide-intro')!.textContent!, select.value === 'en' ? /Turn on/ : /打开右侧开关/);
    select.value = next;
    select.dispatchEvent(new dom.window.Event('change'));
    await tick();
    assert.equal(reloads, 1);
    assert.equal(await loadLanguage(), next);
    assert.deepEqual(storage.values, { 'settings.v1.projectColors': true, [key]: next });
    assert.deepEqual((await exportPreferences()).preferences, { 'settings.v1.projectColors': true });
  }
});

test('invalid settings fall back safely and failed writes restore the selector', async (t) => {
  const storage = mockChromeStorage({ [key]: 'unknown' });
  const dom = page('popup');
  t.after(() => dom.window.close());
  const { document } = dom.window;
  await localizePage(document);
  const select = document.querySelector<HTMLSelectElement>('#language')!;
  const status = document.getElementById('status')!;
  bindLanguage(select, status, () => assert.fail('unexpected reload'));
  assert.equal(select.value, 'en');
  storage.state.failWrite = true;
  select.value = 'zh-CN';
  select.dispatchEvent(new dom.window.Event('change'));
  await tick();
  assert.equal(select.value, 'en');
  assert.equal(select.disabled, false);
  assert.match(status.textContent!, /Could not save the language/);
  assert.equal(storage.state.writes, 0);
});

test('explicit Chinese localizes extension pages and storage read failures fall back to English', async (t) => {
  const storage = mockChromeStorage({ [key]: 'zh-CN' });
  for (const [name, label] of [['popup', '界面语言'], ['bookmarks', '输入问题关键词'], ['color-overview', '搜索已标色条目的标题']] as const) {
    const dom = page(name);
    t.after(() => dom.window.close());
    const { document } = dom.window;
    assert.equal(document.documentElement.lang, 'en');
    await localizePage(document);
    assert.equal(document.documentElement.lang, 'zh-CN');
    assert.ok(document.querySelector(`[aria-label="${label}"], [placeholder="${label}"]`));
    if (name !== 'popup') assert.match(document.title, /书签库|标色条目/);
  }
  storage.state.read = async () => { throw new Error('Storage unavailable'); };
  assert.equal(await loadLanguage(), 'en');
  assert.equal(storage.state.writes, 0);
});

test('content language changes beat a delayed initial read and dispose cleanly', async () => {
  const storage = mockChromeStorage();
  let resolve!: (values: Record<string, unknown>) => void;
  storage.state.read = () => new Promise((done) => { resolve = done; });
  const stop = observeLanguage();
  await saveLanguage('zh-CN');
  resolve({ [key]: 'en' });
  await tick();
  assert.equal(getLanguage(), 'zh-CN');
  storage.emit({ [key]: { newValue: 'en' } }, 'sync');
  assert.equal(getLanguage(), 'zh-CN');
  await storage.local.remove(key);
  assert.equal(getLanguage(), 'en');
  stop();
  assert.equal(storage.listeners.size, 0);
});

test('extension pages default to English without replacing user content', async (t) => {
  const chat = CHAT_COLOR_PREFIX + FIRST_CONVERSATION;
  const userText = '已标色条目';
  const bookmark = { key: 'message:id:user-1', preview: userText, tooltip: userText, order: 1, position: 200 };
  mockChromeStorage({
    [chat]: 'blue', [COLOR_ITEM_DETAILS_PREFIX + chat]: { title: userText },
    [`${NAVIGATION_BOOKMARK_PREFIX}${FIRST_CONVERSATION}.${bookmark.key}`]: bookmark,
  });
  for (const name of ['popup', 'bookmarks', 'color-overview']) {
    const dom = page(name);
    const { document } = dom.window;
    await localizePage(document);
    assert.equal(document.documentElement.lang, 'en');
    for (const control of document.querySelectorAll('[aria-label], [title], [placeholder]')) {
      for (const attr of ['title', 'aria-label', 'placeholder']) assert.doesNotMatch(control.getAttribute(attr) ?? '', /\p{Script=Han}/u);
    }
    assert.doesNotMatch(document.title, /\p{Script=Han}/u);
    if (name === 'popup') {
      assert.match(document.getElementById('guide-intro')!.textContent!, /Turn on/);
      assert.match(document.getElementById('preferences-backup')!.textContent!, /Include question bookmarks/);
      dom.window.close();
      continue;
    }
    const stop = name === 'bookmarks' ? bindBookmarkLibrary(document) : bindColorOverview(document);
    t.after(() => { stop(); dom.window.close(); });
    await tick();
    assert.equal(document.querySelector('#results a span')!.textContent, userText);
    assert.doesNotMatch(document.getElementById('status')!.textContent!, /\p{Script=Han}/u);
    if (name === 'color-overview') {
      assert.equal(document.querySelector('#results h2')!.textContent, 'Chats');
      assert.match(document.querySelector('#colors')!.textContent!, /Blue/);
      document.getElementById('manage')!.click();
      assert.equal(document.querySelector('.row-actions button')!.textContent, 'Edit');
    }
  }
  assert.match(describeNavigation({ phase: 'empty', questions: 0, reason: 'none', viewportWidth: 0, gutter: 0 }), /no rendered questions/);
});

test('switching in a mounted conversation preserves search, user text, bookmark targets and the selected sidebar filter', async (t) => {
  const dom = navigationDom();
  const { document, window } = dom;
  const storage = mockChromeStorage({ [key]: 'zh-CN', [CHAT_COLOR_PREFIX + FIRST_CONVERSATION]: 'blue' });
  const sidebar = document.getElementById('stage-sidebar')!;
  const history = document.createElement('nav');
  history.append(...sidebar.children);
  sidebar.append(history);
  document.getElementById('user-1')!.textContent = '图片或附件消息';
  const stopLanguage = observeLanguage();
  const stopColors = enableChatColors(document, window);
  const stopNavigation = enableChatNavigation(document, window);
  t.after(() => { stopNavigation(); stopColors(); stopLanguage(); dom.dom.window.close(); });
  await settleNavigation();
  const panel = document.querySelector('[data-cge-question-navigation]')!.shadowRoot!;
  const filter = document.querySelector('[data-cge-sidebar-color-filter]')!.shadowRoot!;
  filter.querySelector<HTMLButtonElement>('[title="蓝色"]')!.click();
  const menu = () => {
    document.getElementById('sidebar-chat')!.dispatchEvent(new dom.dom.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    return document.querySelector('[data-cge-color-menu]')!.shadowRoot!;
  };
  assert.equal(menu().querySelector('h2')!.textContent, '聊天颜色');
  panel.querySelector<HTMLButtonElement>('.expand')!.click();
  const search = panel.querySelector('input')!;
  search.value = '图片';
  search.dispatchEvent(new dom.dom.window.Event('input'));
  assert.equal(panel.querySelectorAll('.question').length, 2);
  panel.querySelectorAll<HTMLButtonElement>('.question-row .bookmark-toggle')[1]!.click();
  await tick();
  await saveLanguage('en');
  assert.equal(document.documentElement.lang, '');
  assert.equal(search.value, '图片');
  assert.equal(search.placeholder, 'Search questions');
  assert.equal(panel.querySelectorAll('.question').length, 1);
  assert.equal(panel.querySelector('.preview')!.textContent, '图片或附件消息');
  assert.equal(filter.querySelector('[title="Blue"]')!.getAttribute('aria-pressed'), 'true');
  assert.equal(filter.querySelector('.all')!.textContent, 'All');
  assert.equal(menu().querySelector('h2')!.textContent, 'Chat color');
  panel.querySelector<HTMLButtonElement>('.clear')!.click();
  panel.querySelector<HTMLButtonElement>('.bookmark-filter')!.click();
  assert.equal(panel.querySelector('.preview')!.textContent, 'Image or attachment');
  assert.equal(dom.scrolls.length, 0);
  panel.querySelector<HTMLButtonElement>('.question')!.click();
  await settleNavigation();
  assert.equal(dom.scrollArea.scrollTop, 1252);
  assert.equal(storage.values[CHAT_COLOR_PREFIX + FIRST_CONVERSATION], 'blue');
});
