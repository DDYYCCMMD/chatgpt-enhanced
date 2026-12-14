import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { changes, releaseNotes, repository } from './release-notes.ts';

const read = (path: string) => readFileSync(path, 'utf8');
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' });
const languages = [['', 'en'], ['.zh-CN', 'zh']] as const;

export function versionNumber(version: string) {
  const parts = version.split('.').map(Number);
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)
      || parts.some(n => n > 65535) || parts.every(n => !n)) {
    throw new Error(`Invalid Chrome release version: ${version}`);
  }
  return parts.reduce((n, part) => n * 65536 + part, 0);
}

function currentVersion() {
  const version: string = JSON.parse(read('package.json')).version;
  versionNumber(version);
  const lock = JSON.parse(read('package-lock.json'));
  if ([lock.version, lock.packages[''].version, JSON.parse(read('public/manifest.json')).version]
    .some(item => item !== version)) throw new Error('Inconsistent package, lock or manifest versions');
  return version;
}

function checkReadme(text: string, tag: string) {
  const url = `${repository}/releases/download/${tag}/chatgpt-enhanced-${tag}.zip`;
  if (text.split(url).length !== 3 || !text.includes(`${repository}/releases/tag/${tag}`)
    || !text.includes(`chatgpt-enhanced-${tag}.zip]`)) throw new Error(`Check README links for ${tag}`);
}

export function validateRelease(branch: string, previous?: string) {
  const version = currentVersion();
  const tag = `v${version}`;
  if (branch !== `release/v${version.replaceAll('.', '-')}`) throw new Error('Release branch and version disagree');
  if (previous && versionNumber(version) <= versionNumber(previous)) throw new Error('Version must increase');
  for (const [suffix] of languages) {
    checkReadme(read(`README${suffix}.md`), tag);
    const heading = read(`CHANGELOG${suffix}.md`).match(/^## .+$/m)?.[0];
    if (!heading?.startsWith(`## [${version}](${repository}/releases/tag/${tag}) · `) ||
        !/\d{4}-\d{2}-\d{2}$/.test(heading)) throw new Error(`Check CHANGELOG${suffix}.md for ${tag}`);
  }
  const notes = read(`docs/releases/${tag}.md`);
  if (!["## What's new", '## 本次更新', `chatgpt-enhanced-${tag}.zip`, `/blob/${tag}/`]
    .every(value => notes.includes(value))) throw new Error(`Check bilingual notes for ${tag}`);
  return tag;
}

export function prepare(version: string, dryRun: boolean) {
  const previous = currentVersion();
  if (versionNumber(version) <= versionNumber(previous)) throw new Error('Version must increase');
  const tag = `v${version}`;
  const base = `v${previous}`;
  const notesPath = `docs/releases/${tag}.md`;
  if (existsSync(notesPath) || git('tag', '--list', tag)) throw new Error(`${tag} already exists`);
  const latest = git('tag', '--merged', 'HEAD', '--sort=-version:refname', '--list', 'v*')
    .split('\n').find(name => /^v\d+\.\d+\.\d+$/.test(name));
  if (latest !== base) throw new Error(`Expected latest reachable tag ${base}. Fetch tags and check the base version.`);
  const log = git('log', '--first-parent', '--reverse', '-z', '--format=%H%x00%s%x00%b', `${base}..HEAD`);
  const entries = changes(log);
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());
  const output = new Map<string, string>();

  for (const path of ['package.json', 'package-lock.json']) {
    const data = JSON.parse(read(path));
    data.version = version;
    if (path === 'package-lock.json') data.packages[''].version = version;
    output.set(path, JSON.stringify(data, null, 2) + '\n');
  }
  const manifest = read('public/manifest.json').replace(/("version"\s*:\s*)"[^"]+"/, `$1"${version}"`);
  if (JSON.parse(manifest).version !== version) throw new Error('Could not update manifest version');
  output.set('public/manifest.json', manifest);
  for (const [suffix, language] of languages) {
    const guide = `README${suffix}.md`;
    const text = read(guide);
    checkReadme(text, base);
    const updated = text.replaceAll(base, tag);
    checkReadme(updated, tag);
    output.set(guide, updated);
    const path = `CHANGELOG${suffix}.md`;
    const old = read(path);
    const index = old.search(/^## /m);
    if (index < 0 || old.includes(`## [${version}]`)) throw new Error(`Check existing headings in ${path}`);
    const section = `## [${version}](${repository}/releases/tag/${tag}) · ${date}\n\n${entries[language]}\n\n`;
    output.set(path, old.slice(0, index) + section + old.slice(index));
  }
  output.set(notesPath, releaseNotes(tag, entries));
  if (dryRun) {
    console.log(output.get(notesPath));
    return;
  }
  if (git('status', '--porcelain', '--', ...output.keys())) throw new Error('Commit or stash edits to release files first');
  for (const [path, content] of output) writeFileSync(path, content);
  console.log(`Prepared ${tag}. Review both languages in the changelogs and ${notesPath}.`);
}

if (import.meta.main) {
  const [command, argument, flag, ...extra] = process.argv.slice(2);
  if (command === 'prepare' && argument && (!flag || flag === '--dry-run') && !extra.length) {
    prepare(argument.replace(/^v/, ''), flag === '--dry-run');
  } else if (command === 'check' && argument) {
    const previous = JSON.parse(git('show', 'HEAD^1:package.json')).version;
    console.log(validateRelease(argument, previous));
  } else {
    throw new Error('Usage: npm run release:prepare -- X.Y.Z [--dry-run] or release.ts check release/vX-Y-Z');
  }
}
