import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test, type TestContext } from 'node:test';
import { changes, repository } from '../scripts/release-notes.ts';
import { versionNumber } from '../scripts/release.ts';

function sandbox(t: TestContext) {
  const cwd = mkdtempSync(join(tmpdir(), 'extension-release-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  return cwd;
}

function fixture(t: TestContext) {
  const cwd = sandbox(t);
  const git = (...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  const write = (path: string, text: string) => writeFileSync(join(cwd, path), text);
  const read = (path: string) => readFileSync(join(cwd, path), 'utf8');
  const cli = (...args: string[]) => execFileSync(process.execPath,
    ['--experimental-strip-types', resolve('scripts/release.ts'), ...args],
    { cwd, encoding: 'utf8', stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'user.name', 'Release fixture');
  git('config', 'commit.gpgsign', 'false');
  mkdirSync(join(cwd, 'docs/releases'), { recursive: true });
  mkdirSync(join(cwd, 'public'));
  const base = { version: '0.9.0' };
  write('public/manifest.json', JSON.stringify(base));
  write('package.json', JSON.stringify(base));
  write('package-lock.json', JSON.stringify({ ...base, packages: { '': base, 'node_modules/demo': base } }));
  write('docs/releases/v0.9.0.md', 'Previous notes');
  const zip = 'chatgpt-enhanced-v0.9.0.zip';
  const url = `${repository}/releases/download/v0.9.0/${zip}`;
  for (const lang of ['', '.zh-CN']) {
    write(`README${lang}.md`, `<a href="${repository}/releases/tag/v0.9.0">v0.9.0</a>\n<a href="${url}">Download v0.9.0</a>\n[${zip}](${url})`);
    write(`CHANGELOG${lang}.md`, '# History\n\n## 0.9.0\n\nPrevious');
  }
  git('add', '.');
  git('commit', '-qm', 'chore: previous release');
  git('tag', 'v0.9.0');
  git('commit', '-q', '--allow-empty', '-m', 'feat: save bookmarks (#12)', '-m', 'Release-zh: 收藏问题');
  return { cwd, git, cli, read, write };
}

test('release versions are numeric Chrome triples with monotonic ordering', () => {
  assert.ok(versionNumber('0.10.0') > versionNumber('0.9.65535'));
  for (const invalid of ['0.0.0', '01.0.0', '1.2', '1.2.3-beta', '1.65536.0', '1.2.3/other']) {
    assert.throws(() => versionNumber(invalid), /Invalid/);
  }
});

test('release drafts group PR titles and direct commits, prefer localized summaries and escape Markdown', () => {
  const log = ['a'.repeat(40), 'Merge pull request #9 from org/feature/test',
    'fix(nav): restore history\n\nRelease-en: Restore older questions\nRelease-zh: 恢复较早的问题',
    'b'.repeat(40), 'perf: 优化书签搜索', '', 'c'.repeat(40), 'feat: colors <img> @someone', ''].join('\0');
  const { en, zh } = changes(log);
  assert.match(en, /### Fixed\n\n- Restore older questions \(\[#9\]/);
  assert.match(zh, /### 修复\n\n- 恢复较早的问题/);
  assert.match(en, /Improved performance of question bookmarks/);
  assert.match(zh, /优化书签搜索/);
  assert.match(zh, /侧边栏上色/);
  assert.doesNotMatch(en, /<img>|@someone/);
  assert.throws(() => changes(''), /No changes/);
});

test('preview is read-only and preparation updates exactly eight files, preserving history and dependencies', t => {
  const { cli, read, git, write } = fixture(t);
  const preview = cli('prepare', 'v0.10.0', '--dry-run');
  assert.match(preview, /save bookmarks/);
  assert.match(preview, /收藏问题/);
  assert.match(preview, /pull\/12/);
  assert.equal(git('status', '--porcelain'), '');
  cli('prepare', '0.10.0');
  assert.equal(git('status', '--porcelain', '-uall').split('\n').length, 8);
  const lock = JSON.parse(read('package-lock.json'));
  assert.equal(lock.packages['node_modules/demo'].version, '0.9.0');
  assert.equal(read('docs/releases/v0.10.0.md').trim(), preview.trim());
  for (const suffix of ['', '.zh-CN']) {
    const history = read(`CHANGELOG${suffix}.md`);
    assert.match(history, /## \[0\.10\.0\].* · \d{4}-\d{2}-\d{2}/);
    assert.match(history, /## 0\.9\.0\n\nPrevious$/);
    assert.doesNotMatch(read(`README${suffix}.md`), /v0\.9\.0/);
  }
  git('add', '.');
  git('commit', '-qm', 'chore(release): prepare v0.10.0');
  assert.equal(cli('check', 'release/v0-10-0').trim(), 'v0.10.0');
  assert.throws(() => cli('check', 'release/v0-10-1'), /disagree/);
  write('README.zh-CN.md', 'invalid');
  assert.throws(() => cli('check', 'release/v0-10-0'), /README links/);
  assert.equal(git('tag'), 'v0.9.0');
});

test('preparation refuses stale versions, existing tags, local edits and missing history before writing', t => {
  const { cli, read, git, write } = fixture(t);
  assert.throws(() => cli('prepare', '0.8.0'), /must increase/);
  git('tag', 'v0.9.1');
  assert.throws(() => cli('prepare', '0.9.1'), /already exists/);
  git('tag', '-d', 'v0.9.1');
  write('CHANGELOG.md', read('CHANGELOG.md') + '\nlocal edit');
  assert.throws(() => cli('prepare', '0.10.0'), /stash edits/);
  git('tag', '-d', 'v0.9.0');
  assert.throws(() => cli('prepare', '0.10.0'), /latest reachable tag/);
  assert.equal(JSON.parse(read('package.json')).version, '0.9.0');
  assert.match(read('CHANGELOG.md'), /local edit$/);
});

// Execute the workflow's actual shell with a fake CLI. No credentials, network or repository refs.
test('publication pins the tested commit, rejects tag collisions and safely resumes retries', { skip: process.platform === 'win32' }, t => {
  const cwd = sandbox(t);
  const workflow = readFileSync('.github/workflows/extension.yml', 'utf8');
  const publish = workflow.split('      - name: Publish the checked ZIP and checksum')[1]!.split('        run: |\n')[1]!;
  const script = `
    sha256sum() { [[ "$3" == chatgpt-enhanced-v0.10.0.zip.sha256 ]]; }
    gh() {
      echo "$*" >> commands
      case "$*" in
        *matching-refs*) if [[ "$STATE" != new ]]; then echo "refs/tags/$TAG"; fi ;;
        "api --method POST"*) [[ "$STATE" == new ]] ;;
        *commits/*) if [[ "$STATE" == conflict ]]; then echo another; else echo "$TARGET"; fi ;;
        "release view"*) [[ "$STATE" == published ]] || return 1; echo '{"isDraft":false}' ;;
        "release create"*) [[ "$STATE" != published ]] ;;
        *) exit 2 ;;
      esac
    }
    jq() { grep -q 'false' "$3"; }
  ` + publish;
  function run(state: string, event = 'pull_request') {
    writeFileSync(join(cwd, 'commands'), '');
    const result = spawnSync('bash', ['-c', script], {
      cwd, encoding: 'utf8', env: {
        PATH: process.env.PATH, STATE: state, GITHUB_REPOSITORY: 'org/demo',
        GITHUB_EVENT_NAME: event, TARGET: 'tested', TAG: 'v0.10.0',
      },
    });
    return { status: result.status, calls: readFileSync(join(cwd, 'commands'), 'utf8') };
  }
  assert.notEqual(run('new').status, 0);
  writeFileSync(join(cwd, 'notes.md'), 'Release notes');
  const first = run('new');
  assert.equal(first.status, 0);
  assert.match(first.calls, /POST .*ref=refs\/tags\/v0.10.0 -f sha=tested/);
  assert.match(first.calls, /release create v0.10.0 .*--verify-tag .*--notes-file notes.md/);
  const conflict = run('conflict');
  assert.notEqual(conflict.status, 0);
  assert.doesNotMatch(conflict.calls, /POST|release create/);
  const retry = run('published');
  assert.equal(retry.status, 0);
  assert.doesNotMatch(retry.calls, /POST|release create/);
  for (const event of ['pull_request', 'push']) {
    const tagged = run('tagged', event);
    assert.equal(tagged.status, 0);
    assert.doesNotMatch(tagged.calls, /POST/);
    assert.match(tagged.calls, /release create/);
  }
});
