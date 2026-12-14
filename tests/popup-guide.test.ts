import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { JSDOM } from 'jsdom';
import { bindFeatures } from '../src/popup/features.ts';
import { exportPreferences } from '../src/storage/preferences-backup.ts';
import { featureSettingKey } from '../src/storage/settings.ts';
import { mockChromeStorage } from './helpers/chrome-storage.ts';

const markup = readFileSync(new URL('../src/popup/index.html', import.meta.url), 'utf8');
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

async function openPopup(t: TestContext) {
  const dom = new JSDOM(markup);
  const { document } = dom.window;
  const features = document.querySelector<HTMLFieldSetElement>('#features')!;
  const status = document.getElementById('status')!;
  const unsubscribe = bindFeatures(features, status, document.getElementById('page-status')!);
  function close() {
    unsubscribe();
    dom.window.close();
  }
  t.after(close);
  await tick();
  const toggle = features.querySelector<HTMLButtonElement>('#guide-toggle')!;
  function checkGuide(expanded: boolean) {
    assert.equal(toggle.getAttribute('aria-expanded'), String(expanded));
    assert.equal(document.getElementById('guide-intro')!.hidden, !expanded);
    assert.equal(document.getElementById('guide-tip')!.hidden, !expanded);
  }
  return {
    features, status, toggle, close, checkGuide,
    chat: features.querySelector<HTMLInputElement>('#chatColors')!,
    navigation: features.querySelector<HTMLInputElement>('#chatNavigation')!,
  };
}

test('first use explains both actions beside the real switches without writing settings', async (t) => {
  const storage = mockChromeStorage();
  const popup = await openPopup(t);
  popup.checkGuide(true);
  assert.equal(popup.features.disabled, false);
  assert.equal(popup.features.querySelectorAll(':checked').length, 0);
  assert.deepEqual(Array.from(popup.features.querySelectorAll('.essentials input'), el => el.id),
    ['chatColors', 'chatNavigation']);
  assert.match(popup.chat.labels![0]!.textContent!, /Right-click a chat in the sidebar/);
  assert.match(popup.navigation.labels![0]!.textContent!, /tick.*jump/);
  assert.equal(storage.state.writes, 0);
});

test('guided switches save independently, stay in place, then reopen in compact mode', async (t) => {
  const storage = mockChromeStorage();
  const popup = await openPopup(t);
  popup.chat.click();
  await tick();
  assert.equal(popup.navigation.checked, false);
  popup.navigation.click();
  await tick();
  popup.checkGuide(true);
  assert.deepEqual(storage.values, { [featureSettingKey('chatColors')]: true, [featureSettingKey('chatNavigation')]: true });
  popup.close();
  assert.equal(storage.listeners.size, 0);
  const next = await openPopup(t);
  next.checkGuide(false);
  assert.ok(next.chat.checked && next.navigation.checked);
  next.toggle.click();
  next.checkGuide(true);
  assert.equal(storage.state.writes, 2);
});

test('dismissal persists independently of feature choices and stays out of exports', async (t) => {
  const storage = mockChromeStorage();
  const popup = await openPopup(t);
  popup.toggle.click();
  popup.checkGuide(false);
  await tick();
  popup.close();
  const next = await openPopup(t);
  next.checkGuide(false);
  assert.deepEqual((await exportPreferences()).preferences, {});
  assert.equal(storage.state.writes, 1);
});

test('existing preferences including explicit off skip onboarding and still follow storage changes', async (t) => {
  const storage = mockChromeStorage({ [featureSettingKey('projectColors')]: false });
  const popup = await openPopup(t);
  popup.checkGuide(false);
  popup.toggle.click();
  await storage.local.set({ [featureSettingKey('chatNavigation')]: true });
  popup.checkGuide(true);
  assert.equal(popup.navigation.checked, true);
  assert.equal(popup.chat.checked, false);
});

test('failed saves leave the guide and switches usable for retry', async (t) => {
  const storage = mockChromeStorage();
  storage.state.failWrite = true;
  const popup = await openPopup(t);
  popup.chat.click();
  await tick();
  popup.checkGuide(true);
  assert.equal(popup.chat.checked, false);
  assert.equal(popup.chat.disabled, false);
  assert.match(popup.status.textContent!, /Could not save settings/);
  popup.toggle.click();
  await tick();
  popup.checkGuide(false);
  popup.close();
  (await openPopup(t)).checkGuide(true);
});
