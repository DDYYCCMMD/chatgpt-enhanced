import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { bindPreferencesBackup } from '../src/popup/preferences-backup.ts';
import { FAVORITE_COLOR_PREFIX } from '../src/storage/favorite-colors.ts';
import { exportPreferences, importPreferences, parsePreferencesBackup, previewPreferenceImport } from '../src/storage/preferences-backup.ts';
import { mockChromeStorage } from './helpers/chrome-storage.ts';

const toggle = 'settings.v1.chatColors';
const project = 'projectColors.v1.g-p-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const chat = 'chatColors.v1.11111111-1111-1111-1111-111111111111';
const codex = 'codexCloudColors.v1.22222222-2222-2222-2222-222222222222';
const favorite = `${FAVORITE_COLOR_PREFIX}33333333-3333-3333-3333-333333333333`;
const directory = 'navigation.backup.v1.11111111-1111-1111-1111-111111111111';
const bookmark = 'navigation.bookmark.v1.11111111-1111-1111-1111-111111111111.question';

test('a settings export round-trips saved toggle values, all three color stores and favorites only', async () => {
  mockChromeStorage({
    [toggle]: false, [project]: 'orange', [chat]: '#ABCDEF', [codex]: 'green',
    [favorite]: { name: '  Ocean  ', color: '#1122CC', extra: 'private' },
    [directory]: { preview: 'directory text' }, [bookmark]: { preview: 'bookmarked text' },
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
  assert.deepEqual(await importPreferences(exported), { added: 5, skipped: 0 });
  assert.deepEqual(destination.values, expected);
});

test('import rechecks local entries after preview and skips conflicts on repeated imports', async () => {
  mockChromeStorage({ [toggle]: true, [chat]: 'red', [favorite]: { name: 'New name', color: '#1122cc' } });
  const exported = await exportPreferences();
  const localFavorite = { name: 'Local name', color: '#2244ee' };
  const destination = mockChromeStorage({ [toggle]: false, [directory]: { preview: 'keep' } });
  assert.deepEqual(await previewPreferenceImport(exported), { settings: 1, colors: 1, favorites: 1, added: 2, skipped: 1 });
  assert.equal(destination.state.writes, 0);
  await destination.local.set({ [favorite]: localFavorite });
  assert.deepEqual(await importPreferences(exported), { added: 1, skipped: 2 });
  assert.deepEqual(await importPreferences(exported), { added: 0, skipped: 3 });
  assert.deepEqual(destination.values, {
    [toggle]: false, [chat]: 'red', [favorite]: localFavorite, [directory]: { preview: 'keep' },
  });
  assert.equal(destination.state.writes, 2, 'the import commits new entries in a single write, and retry is a no-op');
});

test('corrupt files, unknown namespaces and unsupported versions fail before any write', async () => {
  const storage = mockChromeStorage();
  const backup = await exportPreferences();
  const invalid = [
    '{invalid json', '{}', JSON.stringify({ ...backup, version: 2 }),
    JSON.stringify({ ...backup, preferences: [] }),
    JSON.stringify({ ...backup, preferences: { [toggle]: 'true', [chat]: 'red' } }),
    JSON.stringify({ ...backup, preferences: { [favorite]: { name: '', color: '#ffffff' } } }),
    JSON.stringify({ ...backup, preferences: { [chat]: 'red', [bookmark]: {} } }),
    '{"format":"chatgpt-enhanced-preferences","version":1,"preferences":{"__proto__":{"enabled":true}}}',
  ];
  for (const text of invalid) assert.throws(() => parsePreferencesBackup(text), SyntaxError);
  assert.equal(storage.state.writes, 0);
});

test('popup previews without writing, supports cancel, and can retry a failed import', async (t) => {
  mockChromeStorage({ [chat]: 'red' });
  const text = JSON.stringify(await exportPreferences());
  const storage = mockChromeStorage();
  const markup = readFileSync(new URL('../src/popup/index.html', import.meta.url), 'utf8');
  const dom = new JSDOM(markup);
  t.after(() => dom.window.close());
  const { document } = dom.window;
  bindPreferencesBackup(document.getElementById('preferences-backup')!);
  const file = document.querySelector<HTMLInputElement>('#preferences-file')!;
  const confirm = document.querySelector<HTMLButtonElement>('#confirm-preferences')!;
  const preview = document.getElementById('preferences-preview')!;
  const status = document.getElementById('preferences-status')!;
  const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
  async function select(content: string): Promise<void> {
    Object.defineProperty(file, 'files', { configurable: true, value: [{ text: async () => content }] });
    file.dispatchEvent(new dom.window.Event('change'));
    await tick();
  }

  await select(text);
  assert.match(preview.textContent!, /已应用颜色 1 项/);
  assert.equal(storage.state.writes, 0);
  document.querySelector<HTMLButtonElement>('#cancel-preferences')!.click();
  assert.equal(preview.hidden, true);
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
});
