import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { bindColorOverview } from '../src/color-overview/overview.ts';
import { chatColorStore } from '../src/storage/chat-colors.ts';
import { codexCloudColorStore } from '../src/storage/codex-cloud-colors.ts';
import { COLOR_ITEM_DETAILS_PREFIX } from '../src/storage/color-item-details.ts';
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
