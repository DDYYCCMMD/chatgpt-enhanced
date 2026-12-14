import { setLanguage } from '../src/shared/language.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { JSDOM } from 'jsdom';
import { enableChatColors } from '../src/features/chat-colors/index.ts';
import { enableCodexCloudColors } from '../src/features/codex-cloud-colors/index.ts';
import { enableProjectColors } from '../src/features/project-colors/index.ts';
import { CHAT_COLOR_PREFIX } from '../src/storage/chat-colors.ts';
import { PROJECT_COLOR_PREFIX } from '../src/storage/project-colors.ts';
import {
  deleteFavoriteColor, FAVORITE_COLOR_PREFIX, loadFavoriteColors, renameFavoriteColor, saveFavoriteColor,
} from '../src/storage/favorite-colors.ts';
import { mockChromeStorage } from './helpers/chrome-storage.ts';

setLanguage('en');

const fixture = readFileSync(new URL('./fixtures/sidebar-variants.html', import.meta.url), 'utf8');
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
const projectId = 'g-p-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const chatId = '22222222-2222-2222-2222-222222222222';
const cloudId = '8f62a4ce-1111-8222-a333-444444444444';

function setup(t: TestContext) {
  const dom = new JSDOM(fixture, { url: 'https://chatgpt.com/', pretendToBeVisual: true });
  const { document } = dom.window;
  document.getElementById('unfamiliar-sidebar')!.insertAdjacentHTML('beforeend',
    `<a id="codex-row" href="/local/${cloudId}">Codex task</a>`);
  const storage = mockChromeStorage();
  const window = dom.window as unknown as Window;
  const stops = [enableProjectColors(document, window), enableChatColors(document, window), enableCodexCloudColors(document, window)];
  t.after(() => { for (const stop of stops) stop(); dom.window.close(); });
  const shadow = () => document.querySelector('[data-cge-color-menu]')?.shadowRoot;
  const find = <T extends HTMLElement>(selector: string) => shadow()!.querySelector<T>(selector)!;
  const button = (label: string) => [...shadow()!.querySelectorAll('button')].find((candidate) =>
    !candidate.closest('[hidden]') && (candidate.getAttribute('aria-label') ?? candidate.textContent) === label)!;
  const row = (id: string) => document.getElementById(id)!;
  const open = async (id: string) => {
    assert.equal(row(id).dispatchEvent(new dom.window.MouseEvent('contextmenu', {
      bubbles: true, cancelable: true, clientX: 80, clientY: 100,
    })), false);
    await tick();
  };
  return { storage, dom, shadow, find, button, row, open };
}

test('favorite storage validates records and keeps independently named colors and row preferences separate', async () => {
  const rowKey = `${PROJECT_COLOR_PREFIX}${projectId}`;
  const prefix = FAVORITE_COLOR_PREFIX;
  const storage = mockChromeStorage({
    [rowKey]: '#3366cc',
    [`${prefix}bad-id`]: { name: 'Bad ID', color: '#123456' },
    [`${prefix}11111111-1111-1111-1111-111111111111`]: { name: 'Invalid color', color: 'red' },
    [`${prefix}22222222-2222-2222-2222-222222222222`]: { name: ' ', color: '#abcdef' },
  });
  const [a, b] = await Promise.all([saveFavoriteColor('  Sea  ', '#3366CC'), saveFavoriteColor('Sky', '#3366cc')]);
  assert.deepEqual(await loadFavoriteColors(), [a, b]);
  assert.equal(a.name, 'Sea');
  assert.equal(a.color, '#3366cc');
  const renamed = await renameFavoriteColor(a.id, '  Deep sea  ');
  assert.deepEqual(renamed, { ...a, name: 'Deep sea' });
  assert.deepEqual(await loadFavoriteColors(), [renamed, b]);
  await deleteFavoriteColor(a.id);
  assert.equal(await renameFavoriteColor(a.id, 'Removed'), null);
  assert.deepEqual(await loadFavoriteColors(), [b]);
  assert.equal(storage.values[rowKey], '#3366cc');
  await assert.rejects(saveFavoriteColor(' ', '#123456'));
  await assert.rejects(renameFavoriteColor(b.id, 'x'.repeat(61)));
});

test('save, one-click apply on all row kinds, rename, and delete through the shared context menu', async (t) => {
  const s = setup(t);
  await tick();
  await s.open('project-button');
  s.button('Custom color…').click();
  s.find<HTMLInputElement>('input[placeholder="#RRGGBB"]').value = '#A75BC2';
  s.button('Save as favorite…').click();
  const name = s.find<HTMLInputElement>('.favorite-editor input');
  assert.equal(s.shadow()?.activeElement, name);
  s.button('Save').click();
  assert.equal(name.getAttribute('aria-invalid'), 'true');
  name.value = '<em>Orchid</em>';
  s.button('Save').click();
  await tick();
  assert.equal(s.find('.favorite-name').textContent, '<em>Orchid</em>');
  assert.equal(s.shadow()?.querySelector('em'), null);
  assert.equal(s.storage.values[`${PROJECT_COLOR_PREFIX}${projectId}`], undefined);

  const targets = [
    ['project-header-shell', 'project', `${PROJECT_COLOR_PREFIX}${projectId}`],
    ['chat-row', 'chat', `${CHAT_COLOR_PREFIX}${chatId}`],
    ['codex-row', 'codex-cloud', `codexCloudColors.v1.${cloudId}`],
  ] as const;
  for (const [rowId, kind, key] of targets) {
    await s.open(rowId);
    s.button('<em>Orchid</em>').click();
    assert.equal(s.row(rowId).getAttribute(`data-cge-${kind}-color`), '#a75bc2');
    await tick();
    assert.equal(s.storage.values[key], '#a75bc2');
    assert.equal(s.shadow(), undefined);
  }

  await s.open('chat-row');
  s.button('Manage favorites…').click();
  s.button('Rename <em>Orchid</em>').click();
  assert.equal(s.find<HTMLInputElement>('.favorite-editor input').value, '<em>Orchid</em>');
  s.find<HTMLInputElement>('.favorite-editor input').value = 'Orchid';
  s.button('Save').click();
  await tick();
  assert.equal(s.shadow()?.activeElement, s.button('Done'));
  s.button('Done').click();
  assert.equal(s.button('Orchid').getAttribute('aria-current'), 'true');
  await s.open('codex-row');
  assert.ok(s.button('Orchid'));
  s.button('Manage favorites…').click();
  s.button('Delete Orchid').click();
  await tick();
  assert.match(s.find('.favorite-empty').textContent!, /No favorites/);
  assert.deepEqual(await loadFavoriteColors(), []);
  for (const [, , key] of targets) assert.equal(s.storage.values[key], '#a75bc2');
});

test('cancel preserves the HEX draft and a failed favorite write stays retryable', async (t) => {
  const s = setup(t);
  await tick();
  await s.open('project-button');
  s.button('Manage favorites…').click();
  s.button('Add favorite…').click();
  const hex = s.find<HTMLInputElement>('input[placeholder="#RRGGBB"]');
  hex.value = '#bad';
  s.button('Save as favorite…').click();
  assert.equal(hex.getAttribute('aria-invalid'), 'true');
  hex.value = '#123456';
  s.button('Save as favorite…').click();
  s.button('Cancel').click();
  assert.equal(hex.value, '#123456');
  s.button('Save as favorite…').click();
  const name = s.find<HTMLInputElement>('.favorite-editor input');
  name.value = 'Ocean';
  const save = s.button('Save');
  const tab = new s.dom.window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, composed: true, cancelable: true });
  save.focus();
  save.dispatchEvent(tab);
  assert.equal(tab.defaultPrevented, true);
  assert.equal(s.shadow()?.activeElement, name);
  s.storage.state.failWrite = true;
  save.click();
  await tick();
  assert.match(s.find('[role=status]').textContent!, /Could not update favorites/);
  assert.equal(name.value, 'Ocean');
  s.storage.state.failWrite = false;
  save.click();
  await tick();
  s.button('Reset to default').click();
  await tick();
  await s.open('chat-row');
  assert.ok(s.button('Ocean'));
});
