# Changelog

**English** · [简体中文](CHANGELOG.zh-CN.md) · [Back to README](README.md)

Dates below mark source milestones. See [GitHub Releases](https://github.com/DDYYCCMMD/chatgpt-enhanced/releases) for published packages.

## [0.4.0](https://github.com/DDYYCCMMD/chatgpt-enhanced/releases/tag/v0.4.0) · 2026-12-15

### Added

- Switch between English and Simplified Chinese in the popup. English is the default. A first-use guide introduces chat colors and navigation.
- Color Codex sidebar entries, choose custom HEX colors, save named favorites and filter the sidebar by color.
- Search colored items by title, type and color. Change or remove colors in batches and undo or redo the latest batch.
- Star questions and search across conversations in the bookmark library.
- Export settings and review conflicts before importing. Including bookmarks in an export and restoring them are separate choices.
- Added [bilingual guides](README.md), a [privacy notice](PRIVACY.md) and [automated ZIP packaging](docs/releasing.md) with SHA-256 checksums.

### Changed

- Refined popup controls, the extension icon and the preset palette. The former orange preset now appears cyan. Existing assignments keep their saved keys.
- Long question list backups prioritize both the earliest and latest questions.

### Fixed

- Editing a question can retire its previous navigation target. Scans flag stale entries, and jumps recheck the original message when older history loads.
- Codex highlights cover the sidebar row. Missing titles are filled in as colored items appear in the sidebar.

## Beta 1 test build · 2026-12-14

The [beta verification record](docs/beta-verification.zh-CN.md) covers a local build from `b085d91` using manifest version 0.3.1. The guide, language switch and final icon came later.

## 0.3.1 · 2026-11-26

- Prevented partial question lists from overwriting a backup while earlier entries were still being restored. See the [patch notes](docs/release-0.3.1.md).

## 0.3.0 · 2026-11-25

- Introduced searchable question navigation, manual history scans and jumps within a conversation.

## 0.2.1 · 2026-11-25

- Added chat colors and improved right-click recognition for project headers and nested conversations.

## 0.2.0 · 2026-11-24

- Added persistent project colors and a sidebar color menu.

## 0.1.0 · 2026-11-24

- Introduced the Manifest V3 extension, popup switches and local preferences.
