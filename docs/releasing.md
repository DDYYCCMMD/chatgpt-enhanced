# Preparing and publishing a Chrome release

**Merging a same-repository `release/vX-Y-Z` PR into `main` publishes vX.Y.Z after checks pass.** Use a feature or docs branch for workflow changes. A new matching tag pushed manually also triggers publication.

## Prepare a draft

Start from a clean, up-to-date `main` with the previous release tag available. Use Node.js 22.18+, npm, Git and Info-ZIP on macOS or Linux. The PR helper additionally requires Bash and [GitHub CLI](https://cli.github.com/) authenticated with branch push and PR access. Replace 0.5.0 with the intended version.

```sh
git switch main
git pull --ff-only origin main
git fetch origin --tags
npm ci
npm run release:prepare -- 0.5.0 --dry-run
```

Review the preview, then choose **one** path.

- **Open a draft automatically.** Run `npm run release:pr -- 0.5.0`. The helper checks the base, creates `release/v0-5-0`, prepares the files, tests, builds, commits the release files and pushes the branch. It opens a draft PR against `main`. If a step fails, inspect the current branch and resume from the failed step.
- **Prepare locally.** Run `git switch -c release/v0-5-0` followed by `npm run release:prepare -- 0.5.0`. Review the changes, run the checks below, commit and open a PR against `main`. The preparation command writes files locally and does not contact GitHub.

Use a higher three-part version with numeric components from 0 to 65535 and no leading zeros or prerelease suffixes. Preparation checks for an existing tag, notes file and local edits. It updates the package, both root lockfile versions, the extension manifest and both README download links. The two changelogs receive a new section dated on the preparation day in Shanghai. Review the date if the release moves. The public release body is `docs/releases/vX.Y.Z.md`.

## Review the bilingual text

The generator reads first-parent history since the current version tag. A merge contributes its PR title once. Squash commits and direct commits use their subjects. Conventional Commit prefixes group entries by feature, fix, performance, documentation or other changes. To supply precise wording, include these optional lines in the **commit body that reaches main**, including the merge or squash message where applicable.

```text
feat: search question bookmarks

Release-en: Search starred questions across conversations.
Release-zh: 跨对话搜索已收藏的问题。
```

Without those lines the original title is retained in its language. The other language gets a short category and topic summary with a link to the PR or commit. This is an offline draft. Review both changelogs and the release body together, combine related items, remove internal changes and check privacy implications. Push any revisions to the same release branch.

## Verify before merging

```sh
npm test
RELEASE_TAG=v0.5.0 npm run package
```

Packaging runs the type check and both Vite builds, validates extension files and writes the ZIP and checksum under `artifacts/release/`. A failed build can leave an older archive on disk. Verify the named checksum with `shasum -a 256 -c chatgpt-enhanced-v0.5.0.zip.sha256` from that folder. Extract into an empty directory and load `dist/` in Chrome. Run the [manual checks](verification.md) for fresh installation and update over an existing installation.

Review [third-party notices](../THIRD_PARTY_NOTICES.md) when bundled code or assets change. The build copies that file and the [MIT License](../LICENSE) into `dist/`. Packaging rejects missing, empty or outdated copies.

The [workflow](../.github/workflows/extension.yml) checks release branch names against the package version, previous version, README links, changelogs and notes. Use a merge commit or squash merge so the first parent of the final commit is the previous main revision. Re-check the release scope if other changes land on main during review.

## Publication and recovery

- Branch pushes, open PRs and manual runs produce check artifacts retained for seven days. Closing an unmerged PR, merging an ordinary PR or merging a fork PR cannot trigger the release job.
- A qualifying merge checks out the exact merge SHA and repeats tests and packaging. Only the publish job receives write permission. It downloads that run's artifact, verifies its checksum and creates a lightweight tag on the tested commit. It publishes the ZIP and checksum with the reviewed notes in the same run.
- The existing manual tag path accepts a new matching `vX.Y.Z` tag. Without a notes file this path uses the installation link and GitHub-generated notes.
- If publication is interrupted, inspect the tag and release before rerunning the failed job. A tag pointing elsewhere stops publication. A matching tag can resume publication. An existing public release is left untouched. Inspect any partial draft manually. Never move a published tag or replace an archive with another build.
- Verify the [public release](https://github.com/DDYYCCMMD/chatgpt-enhanced/releases), both README links and the downloaded checksum. The ZIP is for loading unpacked. Chrome Web Store distribution is separate.
