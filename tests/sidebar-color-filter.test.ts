import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { JSDOM } from 'jsdom';
import { enableChatColors } from '../src/features/chat-colors/index.ts';
import { enableCodexCloudColors } from '../src/features/codex-cloud-colors/index.ts';
import { enableProjectColors } from '../src/features/project-colors/index.ts';
import { CHAT_COLOR_PREFIX, parseChatColors } from '../src/storage/chat-colors.ts';
import { PROJECT_COLOR_PREFIX, parseProjectColors } from '../src/storage/project-colors.ts';
import { mockChromeStorage } from './helpers/chrome-storage.ts';
import { setLanguage } from '../src/shared/language.ts';

setLanguage('zh-CN');

const fixture = readFileSync(new URL('./fixtures/sidebar-user-capture.html', import.meta.url), 'utf8');
const projectId = 'g-p-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const nestedId = '11111111-1111-1111-1111-111111111111';
const chatId = '22222222-2222-2222-2222-222222222222';
const codexId = '8f62a4ce-1111-8222-a333-444444444444';
const projectKey = `${PROJECT_COLOR_PREFIX}${projectId}`;
const nestedKey = `${CHAT_COLOR_PREFIX}${nestedId}`;
const chatKey = `${CHAT_COLOR_PREFIX}${chatId}`;
const codexKey = `codexCloudColors.v1.${codexId}`;
const filterSelector = '[data-cge-sidebar-color-filter]';
const hiddenSelector = '[data-cge-color-filter-hidden]';
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 125));

function setup(t: TestContext, initial: Record<string, unknown>, layout: 'plain' | 'shell' | 'metadata' = 'plain') {
  const dom = new JSDOM(fixture, { url: 'https://chatgpt.com/', pretendToBeVisual: true });
  const { document } = dom.window;
  const node = (id: string) => document.getElementById(id)!;
  const root = node('unlabelled-layout');
  if (layout !== 'metadata') root.setAttribute('data-sidebar', '');
  root.insertAdjacentHTML('afterbegin', '<button id="native-search">Search</button>');
  root.insertAdjacentHTML('beforeend', `
    <a id="codex-row" href="/local/${codexId}">Codex task</a>
    <a id="uncolored-chat" href="/c/33333333-3333-3333-3333-333333333333">Ordinary chat</a>`);
  if (layout === 'shell') {
    root.id = 'history';
    root.style.cssText = 'display: flex; flex-direction: column; width: 260px';
    const listColumn = document.createElement('div');
    listColumn.id = 'history-scroll';
    listColumn.append(...root.children);
    root.append(listColumn);
    const shell = document.createElement('aside');
    shell.id = 'stage-sidebar';
    shell.style.cssText = 'display: flex; flex-direction: row';
    root.replaceWith(shell);
    shell.append(root);
  }
  const storage = mockChromeStorage(initial);
  const window = dom.window as unknown as Window;
  const stops = [enableProjectColors(document, window), enableChatColors(document, window), enableCodexCloudColors(document, window)] as const;
  t.after(() => { for (const stop of stops) stop(); dom.window.close(); });
  const panel = () => document.querySelector<HTMLElement>(filterSelector);
  const buttons = () => [...panel()!.shadowRoot!.querySelectorAll('button')];
  const choose = (label: string) => {
    const button = buttons().find((item) => (item.getAttribute('aria-label') ?? item.textContent) === label);
    assert.ok(button, label);
    button.click();
    return button;
  };
  const filtered = (id: string) => Boolean(node(id).closest(hiddenSelector));
  return { dom, document, node, root, storage, stops, panel, buttons, choose, filtered };
}

test('filters presets and custom HEX colors across row kinds, keeps project context, and restores native order and state', async (t) => {
  const s = setup(t, { [projectKey]: 'red', [nestedKey]: 'blue', [chatKey]: '#2563EB', [codexKey]: '#8751bb' });
  const nativeNodes = [...s.root.children];
  await tick();
  const sidebarSyncWrites = s.storage.state.writes;
  assert.deepEqual(s.buttons().map((item) => item.getAttribute('aria-label') ?? item.textContent), ['全部', '红色', '蓝色', '#8751BB']);
  const header = s.node('captured-project');
  const nested = s.node('captured-chat');
  const expanded = header.getAttribute('aria-expanded');
  nested.setAttribute('aria-hidden', 'true'); // Native collapse state belongs to ChatGPT.

  assert.equal(s.choose('蓝色').getAttribute('aria-pressed'), 'true');
  assert.equal(s.filtered('captured-project'), false, 'an alternate-colored header stays visible for the matching nested chat');
  assert.equal(s.filtered('captured-chat'), false);
  assert.equal(s.filtered('captured-normal-chat'), false, 'preset and equivalent custom HEX match the same swatch');
  assert.equal(s.filtered('codex-row'), true);
  assert.equal(s.filtered('uncolored-chat'), true);
  assert.equal(s.filtered('native-search'), false);

  s.choose('#8751BB');
  assert.equal(s.filtered('codex-row'), false);
  assert.equal(s.filtered('captured-project'), true);
  assert.equal(s.filtered('captured-chat'), true);
  assert.equal(s.filtered('captured-normal-chat'), true);

  assert.equal(s.choose('全部').getAttribute('aria-pressed'), 'true');
  assert.equal(s.document.querySelectorAll(hiddenSelector).length, 0);
  assert.deepEqual([...s.root.children].filter((item) => item !== s.panel()), nativeNodes);
  assert.equal(header.getAttribute('aria-expanded'), expanded);
  assert.equal(nested.getAttribute('aria-hidden'), 'true');
  assert.equal(s.storage.state.writes, sidebarSyncWrites);
});

test('mounts between native controls and history rows inside the column rather than in the horizontal sidebar shell', async (t) => {
  const s = setup(t, { [chatKey]: '#8751bb', [nestedKey]: 'blue' }, 'shell');
  const shell = s.node('stage-sidebar');
  const listColumn = s.node('history-scroll');
  await tick();
  assert.deepEqual([...shell.children], [s.root]);
  assert.equal(s.panel()?.parentElement, listColumn);
  assert.equal(s.panel()?.previousElementSibling, s.node('native-search'));
  s.choose('蓝色');
  assert.equal(s.filtered('captured-normal-chat'), true);
  assert.equal(s.filtered('captured-project'), false);

  // A layout-only change can invalidate the mount without removing the history DOM.
  s.root.style.flexDirection = 'row';
  listColumn.style.cssText = 'display: flex; flex-direction: row';
  s.dom.window.dispatchEvent(new s.dom.window.Event('resize'));
  await settle();
  assert.equal(s.panel(), null);
  assert.equal(s.document.querySelector(hiddenSelector), null);
  s.root.style.flexDirection = 'column';
  listColumn.style.flexDirection = 'column';
  s.dom.window.dispatchEvent(new s.dom.window.Event('resize'));
  await settle();
  assert.equal(s.panel()?.parentElement, listColumn);
  assert.equal(s.filtered('captured-normal-chat'), true);
  s.choose('全部');
  assert.equal(s.document.querySelector(hiddenSelector), null);
});

test('storage changes and replaced or recycled rows update an active filter without leaving stale markers', async (t) => {
  const s = setup(t, { [chatKey]: 'blue', [nestedKey]: 'green' });
  await tick();
  s.choose('蓝色');
  assert.equal(s.filtered('captured-chat'), true);
  assert.equal(s.filtered('captured-normal-chat'), false);

  await s.storage.local.remove(chatKey);
  assert.equal(s.filtered('captured-normal-chat'), true);
  const empty = () => s.panel()!.shadowRoot!.querySelector<HTMLElement>('[role=status]')!;
  assert.equal(empty().hidden, false);
  assert.equal(s.buttons().find((item) => item.title === '蓝色')?.getAttribute('aria-pressed'), 'true');

  const replacement = s.root.cloneNode(true) as HTMLElement;
  replacement.querySelector(filterSelector)!.remove();
  // React can recycle outer rows after SPA navigation. The new IDs determine visibility.
  const row = replacement.querySelector<HTMLElement>('#captured-normal-chat')!;
  row.setAttribute('data-sidebar-archive-chatgpt-id', nestedId);
  row.querySelector('a')!.setAttribute('href', `/c/${nestedId}`);
  // The replacement is native markup without extension-owned attributes.
  for (const marked of replacement.querySelectorAll(hiddenSelector)) marked.removeAttribute('data-cge-color-filter-hidden');
  s.root.replaceWith(replacement);
  await settle();
  assert.equal(s.root.querySelectorAll(hiddenSelector).length, 0);
  assert.equal(s.document.querySelectorAll(filterSelector).length, 1);
  assert.equal(s.filtered('captured-normal-chat'), true);
  await s.storage.local.set({ [nestedKey]: '#2563eb' });
  assert.equal(s.filtered('captured-chat'), false);
  assert.equal(s.filtered('captured-normal-chat'), false);
  assert.equal(s.filtered('captured-project'), false);
  assert.equal(empty().hidden, true);
});

test('feature cleanup removes filter effects, and metadata-only detection does not inject a toolbar into a row', async (t) => {
  const s = setup(t, { [chatKey]: 'blue', [projectKey]: 'red' });
  await tick();
  s.choose('蓝色');
  assert.equal(s.filtered('captured-project'), true);
  s.stops[0]();
  assert.equal(s.filtered('captured-project'), false);
  s.stops[1]();
  s.stops[2]();
  assert.equal(s.panel(), null);
  assert.equal(s.document.querySelectorAll(hiddenSelector).length, 0);
  assert.deepEqual(parseChatColors(s.storage.values), { [chatId]: 'blue' });
  assert.deepEqual(parseProjectColors(s.storage.values), { [projectId]: 'red' });

  const fallback = setup(t, { [projectKey]: 'red' }, 'metadata');
  await tick();
  assert.equal(fallback.node('captured-project').getAttribute('data-cge-project-color'), 'red');
  assert.equal(fallback.panel(), null);
});
