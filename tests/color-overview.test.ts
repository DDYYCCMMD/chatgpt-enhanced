import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { bindColorOverview } from '../src/color-overview/overview.ts';
import { enableChatColors } from '../src/features/chat-colors/index.ts';
import { chatColorStore } from '../src/storage/chat-colors.ts';
import { codexCloudColorStore } from '../src/storage/codex-cloud-colors.ts';
import { COLOR_ITEM_DETAILS_PREFIX } from '../src/storage/color-item-details.ts';
import { FAVORITE_COLOR_PREFIX } from '../src/storage/favorite-colors.ts';
import { exportPreferences } from '../src/storage/preferences-backup.ts';
import { projectColorStore } from '../src/storage/project-colors.ts';
import { mockChromeStorage } from './helpers/chrome-storage.ts';

const project = 'g-p-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const chat = '11111111-1111-1111-1111-111111111111';
const codex = '22222222-2222-2222-2222-222222222222';
const projectKey = `${projectColorStore.prefix}${project}`;
const chatKey = `${chatColorStore.prefix}${chat}`;
const codexKey = `${codexCloudColorStore.prefix}${codex}`;
const detailsKey = (key: string) => `${COLOR_ITEM_DETAILS_PREFIX}${key}`;
const html = readFileSync(new URL('../src/color-overview/index.html', import.meta.url), 'utf8');
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

function installDialogTestMethods(dialog: HTMLDialogElement): void {
  dialog.showModal = () => dialog.setAttribute('open', '');
  dialog.close = () => {
    dialog.removeAttribute('open');
    dialog.dispatchEvent(new dialog.ownerDocument.defaultView!.Event('close'));
  };
}

test('overview lists saved colors without a sidebar, coalesces colors, and only links to matching ChatGPT paths', async (t) => {
  const storage = mockChromeStorage({
    [projectKey]: 'red',
    [chatKey]: '#EF3340',
    [detailsKey(chatKey)]: { title: '<b>Nested chat</b>', path: `/g/${project}/c/${chat}?discard#discard` },
    [codexKey]: '#337799',
    [detailsKey(codexKey)]: { title: 'Cloud task', path: `https://example.org/local/${codex}` },
    [`${chatColorStore.prefix}invalid`]: 'purple',
    [detailsKey(`${chatColorStore.prefix}${codex}`)]: { title: 'Uncolored' },
  });
  const dom = new JSDOM(html);
  const { document } = dom.window;
  const dispose = bindColorOverview(document);
  t.after(() => { dispose(); dom.window.close(); });
  await tick();
  const headings = () => [...document.querySelectorAll('#results h2')].map((h) => h.textContent);
  const links = () => [...document.querySelectorAll<HTMLAnchorElement>('#results a')];
  const buttons = () => [...document.querySelectorAll<HTMLButtonElement>('#colors button')];
  assert.deepEqual(headings(), ['项目', '聊天', 'Codex Cloud']);
  assert.deepEqual(links().map((a) => a.href), [
    `https://chatgpt.com/g/${project}/project`, `https://chatgpt.com/g/${project}/c/${chat}`, `https://chatgpt.com/local/${codex}`,
  ]);
  assert.match(links()[0]!.textContent!, /aaaaaaaa/);
  assert.match(links()[1]!.textContent!, /<b>Nested chat<\/b>/);
  assert.equal(document.querySelector('#results b'), null);
  assert.equal(links().every((a) => a.target === '_blank' && a.rel.includes('noopener')), true);
  assert.deepEqual(buttons().map((button) => button.textContent), ['全部', 'Red', '#337799']);

  const red = buttons()[1]!;
  red.focus();
  red.click();
  assert.equal(document.activeElement, red);
  assert.equal(red.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(headings(), ['项目', '聊天']);
  await storage.local.set({ [detailsKey(chatKey)]: { title: 'Renamed', path: `/c/${codex}` } });
  await tick();
  assert.deepEqual(headings(), ['项目', '聊天']);
  assert.equal(links()[1]!.href, `https://chatgpt.com/c/${chat}`);
  assert.match(links()[1]!.textContent!, /Renamed/);
  await storage.local.remove([projectKey, chatKey]);
  await tick();
  assert.equal(buttons()[0]!.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(headings(), ['Codex Cloud']);
  await storage.local.remove(codexKey);
  await tick();
  assert.equal(document.getElementById('colors')!.hidden, true);
  assert.match(document.getElementById('status')!.textContent!, /还没有标色条目/);
  dispose();
  assert.equal(storage.listeners.size, 0);
});

test('reselecting a legacy color fills in details and resetting removes both records', async () => {
  const storage = mockChromeStorage({ [chatKey]: 'red' });
  const details = { title: '  Sidebar   title  ', path: `/c/${chat}` };
  await chatColorStore.save(chat, 'red', details);
  await chatColorStore.save(chat, 'red', details);
  assert.equal(storage.state.writes, 1);
  assert.deepEqual(storage.values[detailsKey(chatKey)], { title: 'Sidebar title', path: `/c/${chat}` });
  assert.deepEqual((await exportPreferences()).preferences, { [chatKey]: 'red' });
  await chatColorStore.save(chat, null);
  assert.deepEqual(storage.values, {});
  assert.equal(storage.state.removals, 1);
});

test('an open overview picks up titles for old colors from existing and newly rendered sidebar rows', async (t) => {
  const nestedId = '33333333-3333-3333-3333-333333333333';
  const nestedPath = `/g/${project}/c/${nestedId}`;
  const nestedKey = `${chatColorStore.prefix}${nestedId}`;
  const uncoloredId = '44444444-4444-4444-4444-444444444444';
  const storage = mockChromeStorage({ [chatKey]: 'red', [nestedKey]: 'blue' });
  const overview = new JSDOM(html);
  const page = new JSDOM(`<aside data-sidebar>
    <div data-sidebar-archive-chatgpt-id="${chat}" aria-label="Visible chat"><a href="/c/${chat}"></a></div>
    <a href="/c/${uncoloredId}">Uncolored title</a>
  </aside><main><a href="${nestedPath}">Message content</a></main>`, { url: 'https://chatgpt.com/' });
  const { document } = overview.window;
  const close = bindColorOverview(document);
  let stop = () => {};
  t.after(() => { stop(); close(); overview.window.close(); page.window.close(); });
  const result = () => document.getElementById('results')!.textContent!;
  const note = document.getElementById('title-sync-note')!;
  await tick();
  assert.match(result(), /待同步标题/);
  stop = enableChatColors(page.window.document, page.window as unknown as Window);
  await tick();
  assert.match(result(), /Visible chat/);
  assert.match(result(), /待同步标题/);
  assert.doesNotMatch(result(), /Message content|Uncolored title/);
  assert.equal(note.hidden, false);

  const sidebar = page.window.document.querySelector('aside')!;
  sidebar.insertAdjacentHTML('beforeend', `<a id="new-link" href="${nestedPath}?keep-out"><span data-thread-title> </span></a>`);
  await new Promise((resolve) => setTimeout(resolve, 100));
  const text = page.window.document.querySelector('#new-link span')!.firstChild as Text;
  text.data = 'Expanded chat';
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.match(result(), /Expanded chat/);
  assert.doesNotMatch(result(), /待同步标题/);
  assert.equal(note.hidden, true);
  assert.deepEqual(storage.values, {
    [chatKey]: 'red', [nestedKey]: 'blue',
    [detailsKey(chatKey)]: { title: 'Visible chat', path: `/c/${chat}` },
    [detailsKey(nestedKey)]: { title: 'Expanded chat', path: nestedPath },
  });
  const writes = storage.state.writes;
  text.data = 'Rerendered elsewhere';
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(storage.state.writes, writes);
});

test('backfill keeps saved titles and skips missing or inactive color records', async () => {
  const storage = mockChromeStorage({ [chatKey]: 'red', [detailsKey(chatKey)]: { title: 'Saved title' } });
  const candidates = new Map([[chat, { title: 'Sidebar title', path: `/c/${chat}` }]]);
  await chatColorStore.fillMissingDetails(candidates, () => true);
  assert.deepEqual(storage.values[detailsKey(chatKey)], { title: 'Saved title', path: `/c/${chat}` });
  await chatColorStore.save(chat, null);
  await chatColorStore.fillMissingDetails(candidates, () => true);
  assert.deepEqual(storage.values, {});
  await chatColorStore.save(chat, 'red');
  await chatColorStore.fillMissingDetails(candidates, () => false);
  assert.deepEqual(storage.values, { [chatKey]: 'red' });
});

test('manage mode edits presets, favorites and custom colors and clears colors in the overview and sidebar', async (t) => {
  const details = { title: 'Manage this chat', path: `/g/${project}/c/${chat}` };
  const favoriteKey = `${FAVORITE_COLOR_PREFIX}88888888-8888-8888-8888-888888888888`;
  const storage = mockChromeStorage({
    [chatKey]: 'red', [detailsKey(chatKey)]: details, [projectKey]: 'red',
    [favoriteKey]: { name: 'Ocean', color: '#007789' },
  });
  const page = new JSDOM(`<aside data-sidebar><a href="${details.path}">${details.title}</a></aside>`, { url: 'https://chatgpt.com/' });
  const overview = new JSDOM(html);
  const { document } = overview.window;
  const dialog = document.querySelector<HTMLDialogElement>('#color-editor')!;
  installDialogTestMethods(dialog);
  const stop = enableChatColors(page.window.document, page.window as unknown as Window);
  const close = bindColorOverview(document);
  t.after(() => { close(); stop(); overview.window.close(); page.window.close(); });
  const actions = () => [...document.querySelectorAll<HTMLButtonElement>('.row-actions button')];
  const button = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!;
  const manage = button('#manage');
  const sidebarColor = () => page.window.document.querySelector('aside a')!.getAttribute('data-cge-chat-color');
  await tick();
  assert.equal(actions().length, 0);
  document.querySelector<HTMLButtonElement>('#colors button:nth-child(2)')!.click();
  manage.click();
  assert.equal(manage.getAttribute('aria-pressed'), 'true');
  assert.equal(actions().length, 4);
  actions()[2]!.click();
  assert.equal(dialog.open, true);
  assert.equal(document.getElementById('editor-item')!.textContent, details.title);
  assert.equal(button('#editor-presets button').getAttribute('aria-pressed'), 'true');
  button('#editor-presets button:last-child').click();
  button('#editor-form button[type="submit"]').click();
  await tick();
  assert.equal(dialog.open, false);
  assert.equal(storage.values[chatKey], 'purple');
  assert.equal(sidebarColor(), 'purple');
  assert.equal(actions().length, 2, 'the edited chat leaves the active red filter');
  assert.equal(document.activeElement, actions()[0]);
  button('#colors button').click();
  actions()[2]!.click();
  const favorites = document.querySelector<HTMLSelectElement>('#editor-favorites')!;
  favorites.value = '#007789';
  favorites.dispatchEvent(new overview.window.Event('change'));
  button('#editor-form button[type="submit"]').click();
  await tick();
  assert.equal(storage.values[chatKey], '#007789');
  assert.equal(sidebarColor(), '#007789');

  actions()[2]!.click();
  const hex = document.querySelector<HTMLInputElement>('#editor-hex')!;
  hex.value = '#bad';
  hex.dispatchEvent(new overview.window.Event('input'));
  button('#editor-form button[type="submit"]').click();
  assert.equal(hex.getAttribute('aria-invalid'), 'true');
  assert.equal(storage.values[chatKey], '#007789');
  hex.value = '#395FAB';
  hex.dispatchEvent(new overview.window.Event('input'));
  button('#editor-form button[type="submit"]').click();
  await tick();
  assert.equal(storage.values[chatKey], '#395fab');
  assert.deepEqual(storage.values[detailsKey(chatKey)], details);

  actions()[3]!.click();
  await tick();
  assert.equal(sidebarColor(), null);
  assert.equal(storage.values[chatKey], undefined);
  assert.equal(storage.values[detailsKey(chatKey)], undefined);
  assert.equal(storage.values[projectKey], 'red');
  assert.deepEqual(storage.values[favoriteKey], { name: 'Ocean', color: '#007789' });
  assert.equal(actions().length, 2);
  manage.click();
  assert.equal(actions().length, 0);
  assert.equal(document.querySelector('#results a')?.getAttribute('href'), `https://chatgpt.com/g/${project}/project`);
});

test('the editor can retry a failed save and respects a color removed by another page', async (t) => {
  const storage = mockChromeStorage({ [codexKey]: '#332288' });
  const overview = new JSDOM(html);
  const { document } = overview.window;
  const dialog = document.querySelector<HTMLDialogElement>('#color-editor')!;
  installDialogTestMethods(dialog);
  const dispose = bindColorOverview(document);
  t.after(() => { dispose(); overview.window.close(); });
  const click = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!.click();
  await tick();
  click('#manage');
  click('.row-actions button');
  click('#editor-presets button');
  storage.state.failWrite = true;
  click('#editor-form button[type="submit"]');
  await tick();
  assert.equal(dialog.open, true);
  assert.match(document.getElementById('editor-error')!.textContent!, /保存颜色失败/);
  assert.equal(storage.values[codexKey], '#332288');
  storage.state.failWrite = false;
  await codexCloudColorStore.save(codex, null);
  await tick();
  click('#editor-form button[type="submit"]');
  await tick();
  assert.equal(dialog.open, false);
  assert.equal(storage.values[codexKey], undefined);
  assert.match(document.getElementById('manage-status')!.textContent!, /已更新/);
});
