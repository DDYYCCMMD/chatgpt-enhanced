# Contributing to ChatGPT Enhanced

**English** · [简体中文](CONTRIBUTING.zh-CN.md) · [README](README.md)

You can contribute in English or Simplified Chinese. Reproduction steps, translation fixes and small documentation changes are welcome.

## Report a problem or suggest a feature

For suspected vulnerabilities, follow the [security policy](SECURITY.md). Keep details out of public issues, pull requests and test fixtures.

[Search existing issues](https://github.com/DDYYCCMMD/chatgpt-enhanced/issues) first. If you find a match, add any new details there.

- [Report a bug](https://github.com/DDYYCCMMD/chatgpt-enhanced/issues/new?template=bug_report.yml) with the extension and Chrome versions, OS, relevant switches, steps, expected result and actual behavior. For page issues, open **Page diagnostics → Check current page** on the affected tab. Relevant status lines or counts are enough.
- [Suggest a feature](https://github.com/DDYYCCMMD/chatgpt-enhanced/issues/new?template=feature_request.yml) by describing what you want to do, where you get stuck and what a successful outcome would look like.

**Issues and pull requests are public.** Use fictional examples. Remove names, conversation titles, messages, private URLs and IDs from screenshots, logs and test fixtures. Keep exported settings, raw page HTML and credentials private. See the [privacy notice](PRIVACY.md).

## Start a branch

For code changes, use Git, Node.js 22.18 or later, npm and desktop Chrome 111 or later. For documentation-only changes, you can edit Markdown directly.

If you use a fork, clone your fork as `origin` and add the original repository as `upstream` once. From the repository root, start a branch from the latest upstream `main`.

```sh
git remote add upstream https://github.com/DDYYCCMMD/chatgpt-enhanced.git
git fetch upstream
git switch --no-track -c fix/sidebar-right-click upstream/main
```

If `origin` already points to the original repository and you have push access, skip adding `upstream`. Use `origin` in the last two commands.

Keep each branch focused on one change. Use `<type>/<short-description>` with lowercase words separated by hyphens. Examples include `feature/bookmark-search`, `fix/sidebar-right-click` and `docs/installation-guide`. Other prefixes include `hotfix/`, `refactor/`, `test/`, `perf/`, `experiment/` and `chore/`. Reserve `release/` for maintainers preparing a release.

## Run the extension

```sh
npm ci
npm run build
```

1. Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select the generated `dist/` directory containing `manifest.json`.
2. Open the extension popup. All four features start disabled on a fresh installation. Enable the feature you want to test and open or refresh [ChatGPT](https://chatgpt.com/).
3. During development, run `npm run dev`. After both builds finish, reload the extension in Chrome and refresh the ChatGPT tab. Stop the watchers before running a production build.

## Make a focused change

| Area | Where to start | What to preserve |
| --- | --- | --- |
| Feature lifecycle | [Content entry](src/content/index.ts) and [feature controller](src/shared/feature.ts) | Keep switches independent. Clean up listeners, observers and injected UI when disabled. |
| Sidebar and navigation | [Features](src/features/) and [shared color controls](src/shared/sidebar-colors/) | Prefer stable IDs. Leave native interactions intact when a row cannot be identified. Avoid undocumented APIs. |
| Interface and translation | [Popup](src/popup/) and [language helpers](src/shared/language.ts) | Update both languages and accessible labels. The helper takes Chinese first, `t(chinese, english)`. English is the default. |
| Local data | [Storage modules](src/storage/) and [manifest](public/manifest.json) | Validate saved data, preserve existing preferences and keep permissions minimal. Never transmit conversation content. |

Follow the existing TypeScript and CSS patterns. See the [architecture guide](docs/architecture.md) for module boundaries. Keep paired English and Chinese documentation in sync.

## Verify the change

For a bug fix, add a regression test that reproduces the failure. Keep DOM examples small and sanitized in [tests/fixtures](tests/fixtures/). You can run one test file while iterating.

```sh
node --experimental-strip-types --test tests/sidebar-colors.test.ts
```

Before submitting code, run the full checks. The build includes TypeScript checking.

```sh
npm test
npm run build
git diff --check
```

For a UI change, follow the relevant [Chrome checks](docs/verification.md). For example, after fixing a sidebar menu, try the row, its three-dot button and an unrelated link. Disable the feature and check that native behavior returns. Record the browser version, OS and observed results separately from automated tests. For documentation, check links, commands and rendering in both languages.

## Open a pull request

Submit original work you can share under the project's [MIT License](LICENSE). For third-party code or assets, identify the source and license in the PR, preserve required notices and update [third-party notices](THIRD_PARTY_NOTICES.md) for anything bundled with the extension.

1. Review the files with `git status`. Stage only the intended changes, then check `git diff --cached` and `git diff --cached --check`. Keep `dist/` and `artifacts/` out of commits.
2. Use a Conventional Commit describing the change, such as `fix: preserve the sidebar actions menu`. Push the branch with `git push -u origin HEAD`.
3. Open a draft PR against `DDYYCCMMD/chatgpt-enhanced` → `main`. Use the [PR template](.github/pull_request_template.md) to explain the change, link related issues, report checks and identify untested cases. Call out permission or data migration changes.
4. Review CI results, push revisions to the same branch and request review when ready.

Leave version bumps, tags and release notes to the [release workflow](docs/releasing.md). Ordinary PRs run checks without publishing a release.
