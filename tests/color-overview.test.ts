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
import { setLanguage } from '../src/shared/language.ts';

setLanguage('zh-CN');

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
  assert.deepEqual(buttons().map((button) => button.textContent), ['全部', '红色', '#337799']);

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

test('title search combines with color and type filters while storage changes update the cached rows', async (t) => {
  const storage = mockChromeStorage({
    [projectKey]: 'red', [detailsKey(projectKey)]: { title: '旅行 ＡＩ 计划' },
    [chatKey]: 'blue', [detailsKey(chatKey)]: { title: 'AI 旅行清单' },
    [codexKey]: 'red', [detailsKey(codexKey)]: { title: 'Other task' },
  });
  const read = storage.state.read;
  const reads: (string | string[] | null)[] = [];
  storage.state.read = (keys) => { reads.push(keys); return read(keys); };
  const overview = new JSDOM(html);
  const { document } = overview.window;
  const close = bindColorOverview(document);
  t.after(() => { close(); overview.window.close(); });
  const links = () => [...document.querySelectorAll<HTMLAnchorElement>('#results a')];
  const filter = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('#colors button')].find((b) => b.textContent === name)!.click();
  const search = document.querySelector<HTMLInputElement>('#item-search')!;
  const kind = document.querySelector<HTMLSelectElement>('#item-kind')!;
  await tick();
  search.value = '  ai　旅行  ';
  search.dispatchEvent(new overview.window.Event('input'));
  assert.equal(links().length, 2);
  filter('红色');
  assert.equal(links().length, 1);
  const projectLink = links()[0]!;
  assert.match(projectLink.textContent!, /旅行 ＡＩ 计划/);
  await storage.local.set({ 'navigation.backup.v1.test': { preview: 'unrelated' }, [detailsKey(codexKey)]: { title: 'Different task' } });
  assert.equal(links()[0], projectLink, 'changes to an excluded item do not replace visible rows');

  kind.value = 'chat';
  kind.dispatchEvent(new overview.window.Event('change'));
  assert.equal(links().length, 0);
  filter('全部');
  assert.match(links()[0]!.textContent!, /AI 旅行清单/);
  await storage.local.set({ [detailsKey(chatKey)]: { title: '旅行攻略' } });
  assert.equal(links().length, 0);
  assert.match(document.getElementById('status')!.textContent!, /没有符合/);
  assert.deepEqual(reads, [null]);
});

test('pending title status shows a total and warns only when the search scope includes pending titles', async (t) => {
  const storage = mockChromeStorage({ [projectKey]: 'red', [chatKey]: 'blue', [codexKey]: 'red',
    [detailsKey(codexKey)]: { title: 'Known Codex task' } });
  const overview = new JSDOM(html);
  const { document } = overview.window;
  const close = bindColorOverview(document);
  t.after(() => { close(); overview.window.close(); });
  const note = document.getElementById('title-sync-note')!;
  const count = document.getElementById('title-sync-count')!;
  const impact = document.getElementById('title-sync-impact')!;
  const search = document.querySelector<HTMLInputElement>('#item-search')!;
  const kind = document.querySelector<HTMLSelectElement>('#item-kind')!;
  const filter = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('#colors button')].find((b) => b.textContent === name)!.click();
  await tick();
  assert.equal(note.hidden, false);
  assert.match(count.textContent!, /2 项待同步标题/);
  assert.equal(impact.hidden, true);

  search.value = '新标题';
  search.dispatchEvent(new overview.window.Event('input'));
  assert.equal(impact.hidden, false);
  assert.match(impact.textContent!, /这些条目暂时无法按标题匹配/);
  kind.value = 'chat';
  kind.dispatchEvent(new overview.window.Event('change'));
  assert.match(impact.textContent!, /当前筛选范围内有 1 项/);
  filter('红色');
  assert.equal(impact.hidden, true);
  assert.match(count.textContent!, /2 项待同步标题/);

  filter('全部');
  await storage.local.set({ [detailsKey(chatKey)]: { title: '新标题' } });
  assert.match(document.querySelector('#results a')!.textContent!, /新标题/);
  assert.match(count.textContent!, /1 项待同步标题/);
  assert.equal(impact.hidden, true);
  await storage.local.remove(projectKey);
  assert.equal(note.hidden, true);
});

test('initial overview snapshot applies changes that arrived during the storage read', async (t) => {
  const original = { [chatKey]: 'green', [detailsKey(chatKey)]: { title: 'Old chat' }, [projectKey]: 'yellow' };
  const storage = mockChromeStorage(original);
  let finishRead!: (value: Record<string, unknown>) => void;
  storage.state.read = () => new Promise((resolve) => { finishRead = resolve; });
  const overview = new JSDOM(html);
  const close = bindColorOverview(overview.window.document);
  t.after(() => { close(); overview.window.close(); });
  await storage.local.remove([chatKey, detailsKey(chatKey)]);
  await storage.local.set({ [projectKey]: 'blue', [detailsKey(projectKey)]: { title: 'New project title' }, 'chatColors.v1.__proto__': 'red' });
  finishRead(original);
  await tick();
  const { document } = overview.window;
  assert.equal(document.querySelectorAll('#results a').length, 1);
  assert.match(document.querySelector('#results a')!.textContent!, /New project title/);
  assert.deepEqual([...document.querySelectorAll('#colors button')].map((b) => b.textContent), ['全部', '蓝色']);
});

test('bulk actions apply only to visible selections, confirm reset, and batch writes across item types', async (t) => {
  const storage = mockChromeStorage({
    [projectKey]: 'red', [detailsKey(projectKey)]: { title: '旅行项目' },
    [chatKey]: 'blue', [detailsKey(chatKey)]: { title: '旅行清单' },
    [codexKey]: 'purple', [detailsKey(codexKey)]: { title: '部署任务' },
  });
  const read = storage.state.read;
  const reads: (string | string[] | null)[] = [];
  storage.state.read = (keys) => { reads.push(keys); return read(keys); };
  const overview = new JSDOM(html);
  const { document } = overview.window;
  const edit = document.querySelector<HTMLDialogElement>('#color-editor')!;
  const remove = document.querySelector<HTMLDialogElement>('#batch-remove-dialog')!;
  installDialogTestMethods(edit);
  installDialogTestMethods(remove);
  const close = bindColorOverview(document);
  t.after(() => { close(); overview.window.close(); });
  const button = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!;
  const select = document.querySelector<HTMLInputElement>('#select-visible')!;
  const search = document.querySelector<HTMLInputElement>('#item-search')!;
  await tick();
  button('#manage').click();
  select.click();
  assert.match(document.getElementById('batch-count')!.textContent!, /已选 3 项/);
  search.value = '旅行';
  search.dispatchEvent(new overview.window.Event('input'));
  assert.match(document.getElementById('batch-count')!.textContent!, /已选 2 项/);
  button('#batch-edit').click();
  assert.equal(edit.open, true);
  assert.match(document.getElementById('editor-item')!.textContent!, /2 项/);
  assert.equal(document.querySelector<HTMLInputElement>('#editor-hex')!.value, '', 'mixed colors require an explicit choice');
  button('#editor-presets button:nth-child(4)').click();
  button('#editor-form button[type="submit"]').click();
  await tick();
  assert.deepEqual(reads, [null, [projectKey, chatKey]]);
  assert.equal(storage.state.writes, 1);
  assert.equal(storage.values[projectKey], 'green');
  assert.equal(storage.values[chatKey], 'green');
  assert.equal(storage.values[codexKey], 'purple');
  assert.deepEqual(storage.values[detailsKey(chatKey)], { title: '旅行清单' });
  assert.match(document.getElementById('batch-count')!.textContent!, /已选 0 项/);

  select.click();
  button('#batch-remove').click();
  assert.equal(remove.open, true);
  assert.match(document.getElementById('batch-remove-summary')!.textContent!, /2 项/);
  button('#batch-remove-cancel').click();
  assert.equal(storage.state.removals, 0);
  button('#batch-remove').click();
  await storage.local.set({ [projectKey]: 'yellow' });
  button('#batch-remove-confirm').click();
  await tick();
  assert.equal(remove.open, false);
  assert.equal(storage.state.removals, 1);
  assert.equal(storage.values[projectKey], 'yellow', 'a concurrent edit is skipped');
  assert.equal(storage.values[codexKey], 'purple');
  assert.equal(storage.values[chatKey], undefined);
  assert.equal(storage.values[detailsKey(chatKey)], undefined);
  assert.match(document.getElementById('manage-status')!.textContent!, /取消 1 项.*1 项已更新并跳过/);
});

test('undo and redo recolor skip later edits, support retries and replace history after a new batch', async (t) => {
  const storage = mockChromeStorage({ [projectKey]: 'red', [chatKey]: 'yellow' });
  const overview = new JSDOM(html);
  const { document } = overview.window;
  installDialogTestMethods(document.querySelector<HTMLDialogElement>('#color-editor')!);
  const close = bindColorOverview(document);
  t.after(() => { close(); overview.window.close(); });
  const button = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!;
  const undo = button('#batch-undo');
  const redo = button('#batch-redo');
  await tick();
  assert.equal(document.getElementById('batch-history')!.hidden, true);
  button('#manage').click();
  assert.equal(undo.disabled, true);
  assert.equal(redo.disabled, true);
  document.querySelector<HTMLInputElement>('#select-visible')!.click();
  button('#batch-edit').click();
  button('#editor-presets button:nth-child(5)').click();
  button('#editor-form button[type="submit"]').click();
  await tick();
  assert.equal(undo.disabled, false);
  assert.equal(redo.disabled, true);
  assert.deepEqual(storage.values, { [projectKey]: 'blue', [chatKey]: 'blue' });
  assert.equal(storage.listeners.size, 2);
  await chatColorStore.save(chat, 'purple');
  await chatColorStore.save(chat, 'blue');
  storage.state.failWrite = true;
  undo.click();
  await tick();
  assert.equal(undo.disabled, false);
  assert.match(document.getElementById('manage-status')!.textContent!, /撤销失败/);
  assert.deepEqual(storage.values, { [projectKey]: 'blue', [chatKey]: 'blue' });
  storage.state.failWrite = false;
  undo.click();
  await tick();
  assert.deepEqual(storage.values, { [projectKey]: 'red', [chatKey]: 'blue' });
  assert.match(document.getElementById('manage-status')!.textContent!, /已恢复 1 项.*1 项后来已修改/);
  assert.equal(undo.disabled, true);
  assert.equal(redo.disabled, false);
  assert.equal(document.activeElement, redo);
  assert.equal(storage.listeners.size, 2);

  await chatColorStore.save(chat, 'green');
  redo.click();
  await tick();
  assert.deepEqual(storage.values, { [projectKey]: 'blue', [chatKey]: 'green' });
  assert.match(document.getElementById('manage-status')!.textContent!, /已重做 1 项/);
  assert.equal(redo.disabled, true);
  undo.click();
  await tick();
  assert.deepEqual(storage.values, { [projectKey]: 'red', [chatKey]: 'green' });
  assert.equal(redo.disabled, false);
  document.querySelector<HTMLInputElement>('#select-visible')!.click();
  button('#batch-edit').click();
  button('#editor-presets button:last-child').click();
  button('#editor-form button[type="submit"]').click();
  await tick();
  assert.equal(redo.disabled, true);
  assert.equal(undo.disabled, false);
  assert.deepEqual(storage.values, { [projectKey]: 'purple', [chatKey]: 'purple' });

  undo.click();
  await tick();
  await projectColorStore.save(project, 'yellow');
  await projectColorStore.save(project, 'red');
  redo.click();
  await tick();
  assert.deepEqual(storage.values, { [projectKey]: 'red', [chatKey]: 'purple' });
  assert.match(document.getElementById('manage-status')!.textContent!, /已重做 1 项.*1 项后来已修改/);
});

test('batch clear can be undone from an empty list, redone, and undone again with the latest title', async (t) => {
  const details = { title: 'Nested Chat', path: `/g/${project}/c/${chat}` };
  const initial = { [projectKey]: 'purple', [chatKey]: '#abcdef', [detailsKey(chatKey)]: details };
  const storage = mockChromeStorage(initial);
  const overview = new JSDOM(html);
  const { document } = overview.window;
  installDialogTestMethods(document.querySelector<HTMLDialogElement>('#batch-remove-dialog')!);
  const close = bindColorOverview(document);
  t.after(() => { close(); overview.window.close(); });
  const button = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!;
  await tick();
  button('#manage').click();
  document.querySelector<HTMLInputElement>('#select-visible')!.click();
  button('#batch-remove').click();
  button('#batch-remove-confirm').click();
  await tick();
  assert.deepEqual(storage.values, {});
  assert.equal(document.getElementById('batch-controls')!.hidden, true);
  assert.equal(button('#batch-undo').disabled, false);
  button('#batch-undo').click();
  await tick();
  assert.deepEqual(storage.values, initial);
  assert.equal(storage.state.writes, 1);
  assert.equal(document.querySelector<HTMLAnchorElement>('#results section:last-child a')!.href, `https://chatgpt.com${details.path}`);
  assert.match(document.getElementById('manage-status')!.textContent!, /已恢复 2 项/);

  const refreshedDetails = { ...details, title: 'New sidebar title' };
  await storage.local.set({ [detailsKey(chatKey)]: refreshedDetails });
  button('#batch-redo').click();
  await tick();
  assert.deepEqual(storage.values, {});
  button('#batch-undo').click();
  await tick();
  assert.deepEqual(storage.values, { ...initial, [detailsKey(chatKey)]: refreshedDetails });
  assert.equal(storage.state.removals, 2);
});
