import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createNavigationBackup, NAVIGATION_BACKUP_SETTING, clearNavigationBackups, setNavigationBackupEnabled, validateNavigationBackup } from '../src/storage/navigation-backup.ts';
import { mockChromeStorage } from './helpers/chrome-storage.ts';
import { navigationDom, FIRST_CONVERSATION, SECOND_CONVERSATION } from './helpers/navigation-dom.ts';
import type { IndexedQuestion } from '../src/features/chat-navigation/types.ts';

const row: IndexedQuestion = { key: 'message:id:unique', preview: 'Preview', tooltip: 'Longer preview', searchText: 'NOT PERSISTED FULL TEXT', order: 1, position: 1200,
  positionSample: { height: 8000, width: 1500 } };
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

test('backups are opt-in, restore bounded summaries per conversation, and never store full search text', async (t) => {
  const s = navigationDom(); const storage = mockChromeStorage();
  const restored: IndexedQuestion[][] = [];
  const backup = createNavigationBackup(s.window, { entries: () => [row], restore: (rows) => restored.push(rows), error: () => assert.fail('Storage failed') });
  t.after(() => { backup.dispose(); s.dom.window.close(); });
  backup.activate(FIRST_CONVERSATION); await tick(); backup.flush(); await backup.settled();
  assert.equal(storage.state.writes, 0);
  await setNavigationBackupEnabled(true); await tick(); backup.flush(); await backup.settled();
  const key = Object.keys(storage.values).find((key) => key.startsWith('navigation.backup.v1.'))!;
  assert(key.endsWith(FIRST_CONVERSATION));
  assert.equal(JSON.stringify(storage.values[key]).includes('NOT PERSISTED FULL TEXT'), false);
  backup.activate(SECOND_CONVERSATION); await tick();
  assert.deepEqual(restored.at(-1), []);
  backup.activate(FIRST_CONVERSATION); await tick();
  assert.equal(restored.at(-1)![0]!.key, row.key);
  assert.equal(restored.at(-1)![0]!.searchText, row.tooltip);
  assert.equal(restored.at(-1)![0]!.positionSample, undefined);
});

test('clear rotates the backup namespace so an in-flight save cannot resurrect cleared records', async (t) => {
  const s = navigationDom(); const storage = mockChromeStorage({ [NAVIGATION_BACKUP_SETTING]: true, 'projectColors.v1.keep': 'red' });
  let release!: () => void; let entered!: () => void;
  const blocked = new Promise<void>((resolve) => { release = resolve; });
  const started = new Promise<void>((resolve) => { entered = resolve; });
  const original = storage.local.set;
  storage.local.set = async (entries) => {
    if (Object.keys(entries).some((key) => key.startsWith('navigation.backup.v1.'))) { entered(); await blocked; }
    await original(entries);
  };
  const backup = createNavigationBackup(s.window, { entries: () => [row], restore: () => {}, error: () => assert.fail('Storage failed') });
  t.after(() => { release(); backup.dispose(); s.dom.window.close(); });
  backup.activate(FIRST_CONVERSATION); await tick(); backup.flush(); await started;
  await clearNavigationBackups(); release(); await backup.settled();
  assert.equal(Object.keys(storage.values).some((key) => key.startsWith('navigation.backup.v1.')), false);
  assert.equal(storage.values['projectColors.v1.keep'], 'red');
  assert.equal(storage.values[NAVIGATION_BACKUP_SETTING], false);
});

test('backup validation rejects ambiguous keys, malformed positions and excessive previews', () => {
  const entries = validateNavigationBackup({version: 1, updated: 1, entries: [row, row,
    {...row, key:'dom:1'}, {...row, key:'message:test:conversation-turn-0'},
    {...row, key:'message:id:other', position:Infinity}, {...row, key:'message:id:long', tooltip:'x'.repeat(721)}]});
  assert.equal(entries.length, 1);
  assert.deepEqual(validateNavigationBackup({ version: 999, updated: 1, entries: [row] }), []);
  assert.equal(validateNavigationBackup({version: 1, updated: 1, entries: Array.from({length: 350}, (_, i) => ({...row, key:`message:id:${i}`}))}).length, 300);
});

test('retained scan misses round-trip without crowding the actual conversation tail out of a bounded backup', () => {
  const missed = { ...row, key: 'message:id:scan-miss', missingFromScan: true };
  const small = validateNavigationBackup({ version: 1, updated: 1, entries: [row, missed] });
  assert.equal(small[1]?.missingFromScan, true);
  const active = Array.from({ length: 301 }, (_, i) => ({ ...row, key: `message:id:active-${i}` }));
  const large = validateNavigationBackup({ version: 1, updated: 1, entries: [...active, missed] });
  assert.equal(large.length, 300);
  assert.equal(large[0]?.key, active[0]?.key);
  assert.equal(large.at(-1)?.key, active.at(-1)?.key);
});

test('reopening after a long history scan restores both ends of the saved directory', async (t) => {
  const s = navigationDom();
  mockChromeStorage({ [NAVIGATION_BACKUP_SETTING]: true });
  const questions = Array.from({ length: 350 }, (_, index) => ({ ...row, key: `message:id:question-${index + 1}` }));
  // Unsupported entries near the tail must not use up slots reserved for valid questions.
  questions.splice(349, 0, { ...row, key: 'dom:transient' });
  let entries = questions;
  const backup = createNavigationBackup(s.window, {
    entries: () => entries,
    restore: (stored) => { entries = stored; },
    error: () => assert.fail('Storage failed'),
  });
  t.after(() => { backup.dispose(); s.dom.window.close(); });
  backup.activate(FIRST_CONVERSATION); await tick();
  entries = questions;
  backup.flush(); await backup.settled();
  backup.activate(SECOND_CONVERSATION); await tick();
  backup.activate(FIRST_CONVERSATION); await tick();
  assert.equal(entries.length, 300);
  assert.equal(entries[0]!.key, 'message:id:question-1');
  assert.equal(entries[149]!.key, 'message:id:question-150');
  assert.equal(entries[150]!.key, 'message:id:question-201');
  assert.equal(entries.at(-1)!.key, 'message:id:question-350');
  assert.equal(entries.at(-1)!.order, 300);
});

test('leaving a tab flushes a pending directory update before the save timer', async (t) => {
  const s = navigationDom();
  const key = `navigation.backup.v1.0.${FIRST_CONVERSATION}`;
  const storage = mockChromeStorage({ [NAVIGATION_BACKUP_SETTING]: true });
  const entries = [row];
  const backup = createNavigationBackup(s.window, {
    entries: () => entries, restore: () => {}, error: () => assert.fail('Storage failed'),
  });
  t.after(() => { backup.dispose(); s.dom.window.close(); });
  backup.activate(FIRST_CONVERSATION); await tick();
  entries.push({ ...row, key: 'message:id:latest-question' });
  backup.schedule();
  assert.equal(storage.values[key], undefined);
  Object.defineProperty(s.document, 'visibilityState', { value: 'hidden' });
  s.document.dispatchEvent(new s.dom.window.Event('visibilitychange'));
  await backup.settled();
  assert.equal(validateNavigationBackup(storage.values[key]).at(-1)!.key, 'message:id:latest-question');
});

test('backup eviction bounds the number of conversations while keeping the newest save', async (t) => {
  const s = navigationDom(); const storage = mockChromeStorage({ [NAVIGATION_BACKUP_SETTING]: true });
  const backup = createNavigationBackup(s.window, { entries: () => [row], restore: () => {}, error: () => assert.fail('Storage failed') });
  t.after(() => { backup.dispose(); s.dom.window.close(); });
  for (let i = 0; i < 10; i++) { backup.activate(`conversation-${i}`); await tick(); backup.flush(); await backup.settled(); }
  const keys = Object.keys(storage.values).filter((key) => key.startsWith('navigation.backup.v1.'));
  assert.equal(keys.length, 8);
  assert(keys.some((key) => key.endsWith('conversation-9')));
});

test('a delayed restore cannot be overwritten by a partial live directory before merging', async (t) => {
  const s = navigationDom();
  const key = `navigation.backup.v1.0.${FIRST_CONVERSATION}`;
  const saved = { version: 1, updated: 1, entries: [row] };
  const storage = mockChromeStorage({ [NAVIGATION_BACKUP_SETTING]: true, [key]: saved });
  const read = storage.state.read;
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  storage.state.read = async (keys) => {
    const result = await read(keys);
    if (keys === key) await pending;
    return result;
  };
  let entries = [{ ...row, key: 'message:id:live-tail' }];
  const backup = createNavigationBackup(s.window, {
    entries: () => entries,
    restore: (restored) => { entries = [...restored, ...entries]; },
    error: () => assert.fail('Storage failed'),
  });
  t.after(() => { release(); backup.dispose(); s.dom.window.close(); });
  backup.activate(FIRST_CONVERSATION); await tick();
  // Models the debounce firing or a route-change flush during a slow read.
  backup.schedule(); backup.flush(); await backup.settled();
  assert.equal(storage.state.writes, 0);
  assert.deepEqual(storage.values[key], saved);
  release(); await tick(); backup.flush(); await backup.settled();
  assert.deepEqual(validateNavigationBackup(storage.values[key]).map((entry) => entry.key), [row.key, 'message:id:live-tail']);
});

for (const action of ['route', 'disable', 'dispose'] as const) {
  test(`a late backup read is ignored after ${action}`, async (t) => {
    const s = navigationDom();
    const key = `navigation.backup.v1.0.${FIRST_CONVERSATION}`;
    const storage = mockChromeStorage({ [NAVIGATION_BACKUP_SETTING]: true,
      [key]: { version: 1, updated: 1, entries: [row] } });
    const read = storage.state.read;
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    storage.state.read = async (keys) => {
      const result = await read(keys);
      if (keys === key) await pending;
      return result;
    };
    const restored: IndexedQuestion[][] = [];
    const backup = createNavigationBackup(s.window, { entries: () => [], restore: (rows) => restored.push(rows), error: () => assert.fail('Storage failed') });
    t.after(() => { release(); backup.dispose(); s.dom.window.close(); });
    backup.activate(FIRST_CONVERSATION); await tick();
    if (action === 'route') backup.activate(SECOND_CONVERSATION);
    else if (action === 'disable') await setNavigationBackupEnabled(false);
    else backup.dispose();
    await tick(); release(); await tick();
    assert.equal(restored.flat().length, 0);
    if (action === 'dispose') assert.equal(storage.listeners.size, 0);
  });
}
