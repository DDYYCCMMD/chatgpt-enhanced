import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { bindBookmarkLibrary } from '../src/bookmarks/library.ts';
import { enableChatNavigation } from '../src/features/chat-navigation/index.ts';
import { bookmarkLink } from '../src/shared/bookmark-link.ts';
import { NAVIGATION_BOOKMARK_PREFIX } from '../src/storage/navigation-bookmarks.ts';
import { mockChromeStorage } from './helpers/chrome-storage.ts';
import { FIRST_CONVERSATION, SECOND_CONVERSATION, navigationDom, settleNavigation } from './helpers/navigation-dom.ts';

const key = 'message:id:user-2';
const storageKey = (route: string) => `${NAVIGATION_BOOKMARK_PREFIX}${route}.${key}`;
const preview = '重复的问题：如何开始？';
const bookmark = { key, preview, tooltip: preview, position: 452, order: 2, identityKeys: [] };
const html = readFileSync(new URL('../src/bookmarks/index.html', import.meta.url), 'utf8');
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

test('library searches saved question previews across conversations and builds scoped links', async (t) => {
  const storage = mockChromeStorage({
    'settings.v1.chatNavigation': true,
    [storageKey(FIRST_CONVERSATION)]: bookmark,
    [storageKey(SECOND_CONVERSATION)]: { ...bookmark, preview: '<b>Cloud</b>', tooltip: 'Cloud Deployment' },
    [`${NAVIGATION_BOOKMARK_PREFIX}invalid/route.${key}`]: bookmark,
  });
  const dom = new JSDOM(html);
  const { document } = dom.window;
  const dispose = bindBookmarkLibrary(document);
  t.after(() => { dispose(); dom.window.close(); });
  await tick();
  const links = () => [...document.querySelectorAll<HTMLAnchorElement>('#results a')];
  assert.deepEqual(links().map((a) => a.href), [bookmarkLink(FIRST_CONVERSATION, key), bookmarkLink(SECOND_CONVERSATION, key)]);
  assert.equal(document.querySelector('#results b'), null);
  const search = document.querySelector<HTMLInputElement>('#search')!;
  search.value = 'deployment';
  search.dispatchEvent(new dom.window.Event('input'));
  assert.equal(links().length, 1);
  assert.match(links()[0]!.textContent!, /<b>Cloud<\/b>/);
  assert.equal(new URL(links()[0]!.href).pathname, `/c/${SECOND_CONVERSATION}`);
  assert.doesNotMatch(links()[0]!.href, /Cloud|Deployment/);
  await storage.local.set({ 'settings.v1.chatNavigation': false });
  await tick();
  assert.equal(links()[0]!.href, bookmarkLink(SECOND_CONVERSATION));
  assert.equal(document.querySelector<HTMLElement>('#navigation-note')!.hidden, false);
});

test('a library link waits for the destination conversation and jumps only to its saved matching message', async (t) => {
  const dom = navigationDom();
  mockChromeStorage({
    [storageKey(FIRST_CONVERSATION)]: { ...bookmark, tooltip: 'Other conversation' },
    [storageKey(SECOND_CONVERSATION)]: bookmark,
  });
  dom.window.history.replaceState({ preserved: true }, '', bookmarkLink(SECOND_CONVERSATION, key));
  const root = dom.document.querySelector('#thread')!;
  const parent = root.parentNode!;
  root.remove();
  root.setAttribute('data-conversation-id', SECOND_CONVERSATION);
  const stop = enableChatNavigation(dom.document, dom.window);
  t.after(() => { stop(); dom.dom.window.close(); });
  await settleNavigation();
  assert.equal(dom.scrolls.length, 0);
  parent.appendChild(root);
  await new Promise((resolve) => dom.window.setTimeout(resolve, 650));
  assert.equal(dom.scrollArea.scrollTop, 452);
  assert.equal(dom.window.location.hash, '');
  assert.deepEqual(dom.window.history.state, { preserved: true });
});

test('a changed or missing saved bookmark cannot jump to a same-titled message', async (t) => {
  const dom = navigationDom();
  mockChromeStorage({ [storageKey(FIRST_CONVERSATION)]: { ...bookmark, tooltip: 'Unverified preview' } });
  dom.window.history.replaceState(null, '', bookmarkLink(FIRST_CONVERSATION, key));
  const stop = enableChatNavigation(dom.document, dom.window);
  t.after(() => { stop(); dom.dom.window.close(); });
  await settleNavigation();
  assert.equal(dom.scrolls.length, 0);
  assert.equal(dom.window.location.hash, '');
});
