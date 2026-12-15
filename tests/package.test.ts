import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { packageFiles, releaseName } from '../scripts/package.ts';

test('package metadata declares MIT and notices retain the bundled Vite license', () => {
  const read = (name: string) => readFileSync(join(import.meta.dirname, '..', name), 'utf8').replaceAll('\r\n', '\n');
  assert.equal(JSON.parse(read('package.json')).license, 'MIT');
  assert.equal(JSON.parse(read('package-lock.json')).packages[''].license, 'MIT');
  assert.match(read('LICENSE'), /^MIT License\n\nCopyright \(c\) /);
  const viteLicense = read('node_modules/vite/LICENSE.md').match(/MIT License\n\nCopyright.*?SOFTWARE\./s);
  assert.ok(viteLicense, 'Review the installed Vite license');
  assert.ok(read('THIRD_PARTY_NOTICES.md').includes(viteLicense[0]), 'Update the Vite notice');
});

test('release tags and package, lock and manifest versions must match', () => {
  const version = '1.2.3';
  for (const tag of [undefined, '', 'v1.2.3']) {
    assert.equal(releaseName(version, version, version, tag), 'chatgpt-enhanced-v1.2.3.zip');
  }
  for (const tag of ['1.2.3', 'v1.2.4', 'v1.2.3-beta.1', 'v1.2.3/extra']) {
    assert.throws(() => releaseName(version, version, version, tag), /Expected tag/);
  }
  assert.throws(() => releaseName(version, '1.2.2', version), /matching/);
  assert.throws(() => releaseName(version, version, '1.2.2'), /matching/);
});

test('packaging requires the manifest resources and each page bundle and rejects stray files', t => {
  const root = mkdtempSync(join(tmpdir(), 'extension-package-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const manifest: chrome.runtime.ManifestV3 = {
    manifest_version: 3, name: 'Example', version: '1.2.3',
    action: { default_popup: 'src/popup/index.html', default_icon: { 16: 'icons/icon-16.png' } },
    content_scripts: [{ matches: ['https://chatgpt.com/*'], js: ['content.js'] }],
  };
  for (const dir of ['assets', 'icons', 'src/popup', 'src/bookmarks', 'src/color-overview']) {
    mkdirSync(join(root, dir), { recursive: true });
  }
  writeFileSync(join(root, 'manifest.json'), JSON.stringify(manifest));
  writeFileSync(join(root, 'content.js'), 'void 0');
  for (const page of ['popup', 'bookmarks', 'color-overview']) {
    writeFileSync(join(root, 'src', page, 'index.html'), '<script src="../../assets/ui.js"></script>');
  }
  assert.throws(() => packageFiles(root, manifest), /icon-16\.png/);
  writeFileSync(join(root, 'icons/icon-16.png'), 'icon');
  for (const name of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) {
    const dest = join(root, name);
    assert.throws(() => packageFiles(root, manifest), { message: `Missing or empty extension file: ${name}` });
    writeFileSync(dest, '');
    assert.throws(() => packageFiles(root, manifest), /Missing or empty/);
    writeFileSync(dest, 'out of date');
    assert.throws(() => packageFiles(root, manifest), { message: `Stale release notice: ${name}` });
    copyFileSync(join(import.meta.dirname, '..', name), dest);
  }
  assert.throws(() => packageFiles(root, manifest), /assets\/ui\.js/);
  writeFileSync(join(root, 'assets/ui.js'), 'void 0');
  const files = packageFiles(root, manifest);
  assert.equal(files.length, 9);
  assert.ok(files.includes('dist/LICENSE'));
  assert.ok(files.includes('dist/THIRD_PARTY_NOTICES.md'));
  assert.ok(files.every(path => path.startsWith('dist/')));
  assert.ok(files.includes('dist/manifest.json'));
  writeFileSync(join(root, '.env'), 'unexpected');
  assert.throws(() => packageFiles(root, manifest), /Unexpected build output/);
});
