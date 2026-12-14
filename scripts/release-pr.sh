#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 1 || ! $1 =~ ^v?[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo 'Usage: npm run release:pr -- X.Y.Z' >&2
  exit 1
fi
version=${1#v}
branch="release/v${version//./-}"
notes="docs/releases/v$version.md"
if [[ $(git branch --show-current) != main || -n $(git status --porcelain) ]]; then
  echo 'Start on a clean main branch.' >&2
  exit 1
fi
gh auth status --hostname github.com
git fetch origin main --tags
if [[ $(git rev-parse HEAD) != $(git rev-parse origin/main) ]]; then
  echo 'Sync main with origin/main before preparing a release.' >&2
  exit 1
fi
npm run release:prepare -- "$version" --dry-run
git switch -c "$branch"
npm run release:prepare -- "$version"
npm test
RELEASE_TAG="v$version" npm run package
git add -- package.json package-lock.json public/manifest.json README.md README.zh-CN.md \
  CHANGELOG.md CHANGELOG.zh-CN.md "$notes"
git diff --cached --check
git commit -m "chore(release): prepare v$version"
git -c push.followTags=false push --set-upstream origin "$branch"
gh pr create --draft --base main --head "$branch" --title "chore(release): prepare v$version" \
  --body-file "$notes"
