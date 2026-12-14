import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { bindPreferencesBackup } from '../src/popup/preferences-backup.ts';
import { COLOR_ITEM_DETAILS_PREFIX } from '../src/storage/color-item-details.ts';
import { FAVORITE_COLOR_PREFIX } from '../src/storage/favorite-colors.ts';
import { exportPreferences, importPreferences, parsePreferencesBackup, PreferenceImportChangedError, previewPreferenceImport } from '../src/storage/preferences-backup.ts';
import { mockChromeStorage } from './helpers/chrome-storage.ts';
import { setLanguage } from '../src/shared/language.ts';

setLanguage('zh-CN');

const toggle = 'settings.v1.chatColors';
const project = 'projectColors.v1.g-p-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const chat = 'chatColors.v1.11111111-1111-1111-1111-111111111111';
const codex = 'codexCloudColors.v1.22222222-2222-2222-2222-222222222222';
const favorite = `${FAVORITE_COLOR_PREFIX}33333333-3333-3333-3333-333333333333`;
const directory = 'navigation.backup.v1.11111111-1111-1111-1111-111111111111';
const bookmark = 'navigation.bookmark.v1.11111111-1111-1111-1111-111111111111.message:id:user-1';
const secondBookmark = 'navigation.bookmark.v1.other-conversation.message:id:user-1';
const savedQuestion = {
  key: 'message:id:user-1', preview: 'Short question preview', tooltip: 'Question preview used to verify jumps',
  position: 120, order: 2, identityKeys: ['message:turn:turn-1'],
};

test('a settings export round-trips saved toggle values, all three color stores and favorites only', async () => {
  mockChromeStorage({
    [toggle]: false, [project]: 'orange', [chat]: '#ABCDEF', [codex]: 'green',
    [favorite]: { name: '  Ocean  ', color: '#1122CC', extra: 'private' },
    [directory]: { preview: 'directory text' }, [bookmark]: { ...savedQuestion, preview: 'bookmarked text' },
    'unknown.key': true, 'chatColors.v1.invalid-id': 'red',
  });
  const serialized = JSON.stringify(await exportPreferences());
  assert.doesNotMatch(serialized, /directory text|bookmarked text|private|invalid-id|unknown\.key/);
  const exported = parsePreferencesBackup(serialized);
  const expected = {
    [toggle]: false, [project]: 'orange', [chat]: '#abcdef', [codex]: 'green',
    [favorite]: { name: 'Ocean', color: '#1122cc' },
  };
  assert.deepEqual(exported.preferences, expected);
  const destination = mockChromeStorage();
  assert.deepEqual(await importPreferences(exported), { added: 5, overwritten: 0, skipped: 0 });
  assert.deepEqual(destination.values, expected);
});

test('import rechecks local entries after preview and skips conflicts on repeated imports', async () => {
  mockChromeStorage({ [toggle]: true, [chat]: 'red', [favorite]: { name: 'New name', color: '#1122cc' } });
  const exported = await exportPreferences();
  const localFavorite = { name: 'Local name', color: '#2244ee' };
  const destination = mockChromeStorage({ [toggle]: false, [directory]: { preview: 'keep' } });
  assert.deepEqual(await previewPreferenceImport(exported), {
    settings: 1, colors: 1, favorites: 1, added: 2, skipped: 1, bookmarks: 0, bookmarkAdded: 0, bookmarkSkipped: 0,
    conflicts: [{ key: toggle, local: false, incoming: true }], missingKeys: [chat, favorite],
  });
  assert.equal(destination.state.writes, 0);
  await destination.local.set({ [favorite]: localFavorite });
  assert.deepEqual(await importPreferences(exported), { added: 1, overwritten: 0, skipped: 2 });
  assert.deepEqual(await importPreferences(exported), { added: 0, overwritten: 0, skipped: 3 });
  assert.deepEqual(destination.values, {
    [toggle]: false, [chat]: 'red', [favorite]: localFavorite, [directory]: { preview: 'keep' },
  });
  assert.equal(destination.state.writes, 2, 'the import commits new entries in a single write, and retry is a no-op');
});

test('version two exports approved bookmark fields and restores only selected, missing bookmarks', async () => {
  mockChromeStorage({
    [chat]: 'red', [bookmark]: { ...savedQuestion, searchText: 'full question' }, [secondBookmark]: savedQuestion,
    [directory]: { preview: 'directory text' }, [`${bookmark}.bad`]: savedQuestion,
  });
  const serialized = JSON.stringify(await exportPreferences(true));
  assert.doesNotMatch(serialized, /full question|directory text|user-1\.bad/);
  const backup = parsePreferencesBackup(serialized);
  assert.equal(backup.version, 2);
  assert.deepEqual(backup.bookmarks, { [bookmark]: savedQuestion, [secondBookmark]: savedQuestion });

  const destination = mockChromeStorage();
  assert.deepEqual(await previewPreferenceImport(backup), {
    settings: 0, colors: 1, favorites: 0, added: 1, skipped: 0, bookmarks: 2, bookmarkAdded: 2, bookmarkSkipped: 0,
    conflicts: [], missingKeys: [chat, bookmark, secondBookmark],
  });
  assert.deepEqual(await importPreferences(backup), { added: 1, overwritten: 0, skipped: 0 });
  assert.deepEqual(destination.values, { [chat]: 'red' });
  const localBookmark = { ...savedQuestion, preview: 'Locally saved text' };
  await destination.local.set({ [bookmark]: localBookmark });
  assert.deepEqual(await importPreferences(backup, true), { added: 1, overwritten: 0, skipped: 2 });
  assert.deepEqual(destination.values, { [chat]: 'red', [bookmark]: localBookmark, [secondBookmark]: savedQuestion });
  assert.deepEqual(await importPreferences(backup, true), { added: 0, overwritten: 0, skipped: 3 });
});

test('conflicts include valid local values and titles, and only the selected preference is overwritten', async () => {
  const incomingFavorite = { name: 'Backup favorite', color: '#1122cc' };
  mockChromeStorage({
    [toggle]: true, [project]: '#EF3340', [chat]: 'red', [codex]: 'purple', [favorite]: incomingFavorite,
    [bookmark]: savedQuestion, [secondBookmark]: savedQuestion,
  });
  const backup = await exportPreferences(true);
  const localFavorite = { name: 'Local favorite', color: '#1122cc' };
  const localBookmark = { ...savedQuestion, preview: 'Keep local question' };
  const titleKey = `${COLOR_ITEM_DETAILS_PREFIX}${chat}`;
  const destination = mockChromeStorage({ [toggle]: false, [project]: 'red', [chat]: 'blue', [favorite]: localFavorite,
    [bookmark]: localBookmark, [titleKey]: { title: 'Local sidebar title' } });
  const plan = await previewPreferenceImport(backup);
  assert.equal(destination.state.writes, 0);
  assert.deepEqual(plan.missingKeys, [codex, secondBookmark]);
  assert.deepEqual(plan.conflicts, [
    { key: toggle, local: false, incoming: true },
    { key: chat, local: 'blue', incoming: 'red', title: 'Local sidebar title' },
    { key: favorite, local: localFavorite, incoming: incomingFavorite },
  ]);
  const overrides = plan.conflicts.filter(({ key }) => key === chat);
  assert.deepEqual(await importPreferences(backup, true, { ...plan, overrides }), { added: 2, overwritten: 1, skipped: 4 });
  assert.deepEqual(destination.values, {
    [toggle]: false, [project]: 'red', [chat]: 'red', [codex]: 'purple', [favorite]: localFavorite,
    [bookmark]: localBookmark, [secondBookmark]: savedQuestion, [titleKey]: { title: 'Local sidebar title' },
  });
  assert.equal(destination.state.writes, 1);
  assert.deepEqual(await importPreferences(backup, true, { ...plan, overrides }), { added: 0, overwritten: 0, skipped: 7 });
  assert.equal(destination.state.writes, 1);
});

test('a stale overwrite or a newly occupied addition refreshes the plan before any writes', async () => {
  mockChromeStorage({ [chat]: 'red', [project]: 'green', [codex]: 'purple' });
  const backup = await exportPreferences();
  const destination = mockChromeStorage({ [chat]: 'blue', [project]: 'yellow' });
  const plan = await previewPreferenceImport(backup);
  const overrides = plan.conflicts.filter(({ key }) => key === chat);
  await destination.local.set({ [chat]: 'orange' });
  await assert.rejects(importPreferences(backup, false, { ...plan, overrides }), PreferenceImportChangedError);
  assert.equal(destination.state.writes, 1);
  assert.equal(destination.values[codex], undefined);
  await destination.local.set({ [codex]: 'blue' });
  await assert.rejects(importPreferences(backup, false, { ...plan, overrides: [] }), PreferenceImportChangedError);
  assert.equal(destination.state.writes, 2);

  const refreshed = await previewPreferenceImport(backup);
  await destination.local.remove(project);
  const newOverrides = refreshed.conflicts.filter(({ key }) => key === chat);
  assert.deepEqual(await importPreferences(backup, false, { ...refreshed, overrides: newOverrides }), { added: 0, overwritten: 1, skipped: 2 });
  assert.deepEqual(destination.values, { [chat]: 'red', [codex]: 'blue' });
});

test('corrupt files, unknown namespaces and unsupported versions fail before any write', async () => {
  const storage = mockChromeStorage();
  const backup = await exportPreferences();
  const invalid = [
    '{invalid json', '{}', JSON.stringify({ ...backup, version: 3 }), JSON.stringify({ ...backup, version: 2 }),
    JSON.stringify({ ...backup, preferences: [] }),
    JSON.stringify({ ...backup, preferences: { [toggle]: 'true', [chat]: 'red' } }),
    JSON.stringify({ ...backup, preferences: { [favorite]: { name: '', color: '#ffffff' } } }),
    JSON.stringify({ ...backup, preferences: { [chat]: 'red', [bookmark]: {} } }),
    JSON.stringify({ ...backup, version: 2, bookmarks: { [bookmark]: { ...savedQuestion, key: 'message:id:user-2' } } }),
    JSON.stringify({ ...backup, version: 2, bookmarks: { [bookmark]: { ...savedQuestion, tooltip: 'x'.repeat(721) } } }),
    JSON.stringify({ ...backup, version: 2, bookmarks: { [directory]: savedQuestion } }),
    '{"format":"chatgpt-enhanced-preferences","version":1,"preferences":{"__proto__":{"enabled":true}}}',
  ];
  for (const text of invalid) assert.throws(() => parsePreferencesBackup(text), SyntaxError);
  assert.equal(storage.state.writes, 0);
});

test('popup previews without writing, supports cancel, and can retry a failed import', async (t) => {
  mockChromeStorage({ [chat]: 'red', [bookmark]: savedQuestion });
  const text = JSON.stringify(await exportPreferences());
  const withBookmarks = JSON.stringify(await exportPreferences(true));
  const storage = mockChromeStorage();
  const markup = readFileSync(new URL('../src/popup/index.html', import.meta.url), 'utf8');
  const dom = new JSDOM(markup);
  t.after(() => dom.window.close());
  const { document } = dom.window;
  bindPreferencesBackup(document.getElementById('preferences-backup')!);
  const file = document.querySelector<HTMLInputElement>('#preferences-file')!;
  const confirm = document.querySelector<HTMLButtonElement>('#confirm-preferences')!;
  const preview = document.getElementById('preferences-preview')!;
  const language = document.querySelector<HTMLSelectElement>('#language')!;
  language.disabled = false;
  const restore = document.querySelector<HTMLInputElement>('#restore-bookmarks')!;
  const status = document.getElementById('preferences-status')!;
  const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
  async function select(content: string): Promise<void> {
    Object.defineProperty(file, 'files', { configurable: true, value: [{ text: async () => content }] });
    file.dispatchEvent(new dom.window.Event('change'));
    await tick();
  }

  await select(text);
  assert.match(preview.textContent!, /已应用颜色 1 项/);
  assert.match(document.getElementById('preferences-addition-list')!.textContent!, /聊天.*11111111.*红色/);
  assert.equal(storage.state.writes, 0);
  document.querySelector<HTMLButtonElement>('#cancel-preferences')!.click();
  assert.equal(preview.hidden, true);
  assert.equal(language.disabled, false);
  assert.equal(confirm.disabled, true);
  await select(text);
  storage.state.failWrite = true;
  confirm.click();
  await tick();
  assert.match(status.textContent!, /导入失败/);
  assert.equal(confirm.disabled, false);
  storage.state.failWrite = false;
  confirm.click();
  await tick();
  assert.equal(preview.hidden, true);
  assert.equal(storage.values[chat], 'red');
  await select('{}');
  assert.match(status.textContent!, /请选择/);
  assert.equal(preview.hidden, true);
  assert.equal(storage.state.writes, 1);

  await select(withBookmarks);
  assert.match(preview.textContent!, /问题书签 1 条/);
  assert.equal(restore.checked, false);
  assert.equal(confirm.disabled, true);
  assert.match(status.textContent!, /勾选「恢复问题书签」可新增 1 条/);
  restore.click();
  assert.equal(confirm.disabled, false);
  assert.equal(storage.state.writes, 1);
  confirm.click();
  await tick();
  assert.deepEqual(storage.values[bookmark], savedQuestion);
  assert.equal(restore.checked, false);
  assert.equal(preview.hidden, true);
});

test('popup shows both values, defaults to keeping local choices and re-prompts when the selected value changes', async (t) => {
  const storage = mockChromeStorage({ [chat]: 'blue', [toggle]: false,
    [`${COLOR_ITEM_DETAILS_PREFIX}${chat}`]: { title: '<b>Sidebar title</b>' }, [bookmark]: savedQuestion });
  const incoming = { format: 'chatgpt-enhanced-preferences', version: 2,
    preferences: { [chat]: 'red', [toggle]: true }, bookmarks: { [bookmark]: { ...savedQuestion, preview: 'Backup preview' } } };
  const markup = readFileSync(new URL('../src/popup/index.html', import.meta.url), 'utf8');
  const dom = new JSDOM(markup);
  t.after(() => dom.window.close());
  const { document } = dom.window;
  bindPreferencesBackup(document.getElementById('preferences-backup')!);
  const file = document.querySelector<HTMLInputElement>('#preferences-file')!;
  const confirm = document.querySelector<HTMLButtonElement>('#confirm-preferences')!;
  const restore = document.querySelector<HTMLInputElement>('#restore-bookmarks')!;
  const conflicts = document.getElementById('preferences-conflict-list')!;
  const status = document.getElementById('preferences-status')!;
  const choice = () => conflicts.querySelector<HTMLInputElement>('li:last-child input')!;
  const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
  Object.defineProperty(file, 'files', { value: [{ text: async () => JSON.stringify(incoming) }] });
  file.dispatchEvent(new dom.window.Event('change'));
  await tick();
  assert.equal(conflicts.querySelectorAll('li').length, 2);
  assert.match(conflicts.textContent!, /Chat Colors.*本机关闭.*备份开启/);
  assert.match(conflicts.textContent!, /<b>Sidebar title<\/b>.*本机蓝色.*备份红色/);
  assert.equal(conflicts.querySelector('b'), null);
  assert.equal(conflicts.querySelectorAll('input:checked').length, 0);
  assert.equal(restore.checked, false);
  assert.equal(confirm.disabled, true);
  assert.equal(storage.state.writes, 0);

  choice().click();
  assert.equal(confirm.disabled, false);
  assert.match(status.textContent!, /覆盖 1 项/);
  await storage.local.set({ [chat]: 'purple' });
  confirm.click();
  await tick();
  assert.match(status.textContent!, /本机设置已变化/);
  assert.match(conflicts.textContent!, /本机紫色.*备份红色/);
  assert.equal(choice().checked, false);
  assert.equal(confirm.disabled, true);
  assert.equal(storage.state.writes, 1);

  choice().click();
  restore.click();
  confirm.click();
  await tick();
  assert.match(status.textContent!, /覆盖 1 项.*保留 2 项/);
  assert.equal(storage.values[chat], 'red');
  assert.equal(storage.values[toggle], false);
  assert.deepEqual(storage.values[bookmark], savedQuestion);
  assert.equal(storage.state.writes, 2);
});
