import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';
import { JSDOM } from 'jsdom';
import { noticeFiles } from './notices.ts';

export function releaseName(version: string, lockVersion: string, manifestVersion: string, tag?: string) {
  if (!/^\d+\.\d+\.\d+$/.test(version) || version !== lockVersion || version !== manifestVersion) {
    throw new Error('Expected matching X.Y.Z versions in package.json, package-lock.json and manifest.json');
  }
  if (tag && tag !== `v${version}`) throw new Error(`Expected tag v${version}, got ${tag}`);
  return `chatgpt-enhanced-v${version}.zip`;
}

export function packageFiles(root: string, manifest: chrome.runtime.ManifestV3) {
  if (manifest.manifest_version !== 3 || !manifest.content_scripts?.some(script => script.js?.includes('content.js'))) {
    throw new Error('Expected a Manifest V3 extension with content.js registered');
  }
  const files = new Set<string>();
  const allowed = [
    /^manifest\.json$/, /^content\.js$/, /^assets\/[\w.-]+\.(js|css)$/,
    /^icons\/icon-\d+\.png$/, /^src\/(popup|bookmarks|color-overview)\/index\.html$/,
  ];
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue;
    const name = relative(root, join(entry.parentPath, entry.name)).split(sep).join('/');
    const expected = noticeFiles.some(file => file === name) || allowed.some(pattern => pattern.test(name));
    if (!entry.isFile() || !expected) {
      throw new Error(`Unexpected build output: ${name}`);
    }
    files.add(name);
  }

  function required(name?: string) {
    if (!name || !files.has(name) || !readFileSync(join(root, name)).length) {
      throw new Error(`Missing or empty extension file: ${name}`);
    }
  }
  required('manifest.json');
  required(manifest.action?.default_popup);
  required('content.js');
  for (const script of manifest.content_scripts ?? []) {
    for (const path of script.js ?? []) required(path);
  }
  for (const icons of [manifest.icons, manifest.action?.default_icon]) {
    if (typeof icons === 'string') required(icons);
    else for (const icon of Object.values(icons ?? {})) required(icon);
  }
  for (const name of noticeFiles) {
    required(name);
    if (!readFileSync(join(root, name)).equals(readFileSync(join(import.meta.dirname, '..', name)))) {
      throw new Error(`Stale release notice: ${name}`);
    }
  }
  for (const page of ['popup', 'bookmarks', 'color-overview']) {
    const path = `src/${page}/index.html`;
    required(path);
    const document = JSDOM.fragment(readFileSync(join(root, path), 'utf8'));
    if (!document.querySelector('script[src]')) throw new Error(`No entry script in ${path}`);
    for (const el of document.querySelectorAll('script[src], link[href]')) {
      const src = el.getAttribute('src') ?? el.getAttribute('href')!;
      required(posix.join(posix.dirname(path), src));
    }
  }
  return [...files].sort().map(name => `dist/${name}`);
}

if (import.meta.main) {
  const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
  const manifest = JSON.parse(readFileSync('dist/manifest.json', 'utf8'));
  const name = releaseName(version, lock.version, manifest.version, process.env.RELEASE_TAG);
  if (lock.packages[''].version !== version) throw new Error('Stale root package version in lockfile');
  const files = packageFiles('dist', manifest);
  // Write a fresh archive to stdout so an older ZIP cannot retain obsolete Vite assets.
  const zip = execFileSync('zip', ['-Xq', '-', ...files], { maxBuffer: 32 * 1024 * 1024 });
  const sha = createHash('sha256').update(zip).digest('hex');
  const dir = 'artifacts/release';
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), zip);
  writeFileSync(join(dir, name + '.sha256'), `${sha}  ${name}\n`);
  console.log(`Packaged ${files.length} files in ${dir}/${name}`);
}
