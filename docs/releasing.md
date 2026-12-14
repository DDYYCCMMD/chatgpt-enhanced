# Building and publishing a Chrome ZIP

## Local verification

Use Node.js 22.18 or later, npm and the Info-ZIP `zip` command on macOS or Linux. Only packaging needs `zip`. Run these commands in a clean checkout.

```sh
npm ci
npm test
npm run package
```

The package command runs the type check and both Vite builds, validates extension entry points, icons and page assets, then writes a fresh archive and SHA-256 file under `artifacts/release/`. It accepts only the expected runtime files. If a new page or asset type is added, update [the packaging checks](../scripts/package.ts) and [their tests](../tests/package.test.ts).

For a local rehearsal, set `RELEASE_TAG` to the planned tag when running the package command. For example, `RELEASE_TAG=v0.4.0 npm run package` checks version 0.4.0 without creating a tag or publishing anything. Check the exit status before using an archive. A failed build can leave an older file on disk.

1. From the release folder, run `shasum -a 256 -c chatgpt-enhanced-vX.Y.Z.zip.sha256` with the actual version.
2. Extract the ZIP into an empty directory. The extension manifest must be at `dist/manifest.json`.
3. Load the extracted `dist/` in a test Chrome profile. Run the [manual checks](verification.md), including an update over an existing installation.

## Release trigger

[The workflow](../.github/workflows/extension.yml) runs on pull requests, branch pushes, matching tag pushes and manual dispatches. The check job has read-only repository access. It runs the locked install, tests, type check, build, packaging and archive verification. A passing run retains its ZIP and checksum as a workflow artifact for seven days.

For a new version, align `package.json`, both root versions in `package-lock.json`, `public/manifest.json` and the version labels in both READMEs. Review the privacy notice, record the changes in the changelog and verify the intended commit.

Prepare the public release description in `docs/releases/vX.Y.Z.md` using the [v0.4.0 notes](releases/v0.4.0.md) as an example. Use absolute links pinned to the intended tag. The workflow includes the description in the check artifact as `notes.md`, outside the extension ZIP. Without a nonempty notes file, publication falls back to the installation link and GitHub-generated notes.

**Pushing a new matching tag publishes a GitHub Release.** Only a new tag push of the form `vX.Y.Z` that matches the build version can reach publication. Suffixes such as `-beta.1` are unsupported. Ordinary branches, PRs and manual dispatches only produce test artifacts. Use a manual dispatch to rehearse on GitHub without creating a release.

The release job alone receives write access. It downloads the tested files without running repository code, verifies the checksum again and uses [GitHub CLI](https://cli.github.com/manual/gh_release_create) with `--verify-tag` to attach both files to the release. If publication fails, inspect the job and any existing release before retrying. Never move a published tag or replace a distributed archive with a different build.

The ZIP is for loading unpacked in Chrome. This workflow does not submit a Chrome Web Store listing, install the extension or update an unpacked installation.
