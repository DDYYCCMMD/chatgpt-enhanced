<p align="center">
  <img src="public/icons/icon-128.png" width="88" height="88" alt="">
</p>

<h1 align="center">ChatGPT Enhanced</h1>

<p align="center"><strong>English</strong> · <a href="README.zh-CN.md">简体中文</a></p>

<p align="center">An independent extension for Google Chrome that helps you organize chats and return to earlier questions on ChatGPT.</p>

<p align="center">
  <strong>Desktop Chrome 111+</strong> · Local storage · No API key · <a href="LICENSE"><code>MIT License</code></a> · <a href="https://github.com/DDYYCCMMD/chatgpt-enhanced/releases/tag/v0.4.0">v0.4.0 release notes</a>
</p>

<p align="center">
  <a href="https://github.com/DDYYCCMMD/chatgpt-enhanced/releases/download/v0.4.0/chatgpt-enhanced-v0.4.0.zip"><strong>Download v0.4.0 (ZIP)</strong></a> ·
  <a href="#install">Install</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="PRIVACY.md">Privacy</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="#troubleshooting">Help</a>
</p>

## Why ChatGPT Enhanced?

Give travel chats a blue highlight and research chats a purple one. Select blue to see your trip plans together. Select **All** to restore the original order.

![Example sidebar before and after coloring. Selecting blue narrows five chats to a Kyoto itinerary and a rail pass discussion.](docs/images/sidebar-en.png)

| Task | Before | With ChatGPT Enhanced |
| --- | --- | --- |
| Tell chats with identical titles apart | Open each chat to check its contents | Give each one a distinct color that stays with it after a rename |
| Find related chats | Look through a mixed sidebar | Filter by color or search **Colored items** by title, type and color |
| Revisit an earlier question | Scroll back through questions and replies | Hover over a tick to preview a question or search the list and jump to a match |
| Find a useful exchange next week | Remember the chat title and where to look | Star the question and search **Question bookmarks** across chats |
| Move to another Chrome profile | Set up your colors again | Transfer settings and favorites in a local file, optionally including bookmarks |

## Install

[Download chatgpt-enhanced-v0.4.0.zip](https://github.com/DDYYCCMMD/chatgpt-enhanced/releases/download/v0.4.0/chatgpt-enhanced-v0.4.0.zip) and extract it. Keep the `dist/` folder in a permanent location. This package requires no Node.js installation.

<details>
<summary>Build from source if you downloaded “Source code (zip)”</summary>

Extract the source archive or clone this repository. With Node.js 22.18+ and npm, run these commands in the repository root to create `dist/`.

```sh
npm ci
npm run build
```

</details>

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the `dist/` folder containing `manifest.json`.
3. Open **ChatGPT Enhanced** from Chrome’s extensions menu. All four features are off by default. Enable the ones you want, then open or refresh ChatGPT.

**Updating?** Rebuild or replace `dist/` at the same path, click **Reload** on the extension card, then refresh open ChatGPT tabs.

## Quick start

English is the default. Choose **简体中文** in the popup’s top-right menu to switch languages. The choice stays in this Chrome profile. Refresh any open bookmark or color management pages to apply it there. Select **Guide** to reopen the first-use tips.

<details>
<summary>View the Quick start popup</summary>

![English popup showing four independent feature switches and the optional local backup setting](docs/images/popup-en.png)

</details>

The short demos below use the extension’s controls with fictional chats.

### Color and filter the sidebar

1. Enable **Chat Colors**, **Project Colors** or **Codex Cloud Colors**. Right-click a supported row in the ChatGPT sidebar. Left-click and the three-dot menu still work as usual.
2. Choose one of six presets or use **Custom color…** to pick a color or enter a HEX value such as `#3366CC`. Choose **Save as favorite…** to name it and reuse it from any color menu. **Manage favorites…** lets you rename or remove a saved color.
3. Click a color above the sidebar list to filter the rows ChatGPT has loaded. For older entries, open **Colored items** in the popup. Choose **Manage** to recolor or clear a selection. **←** and **→** undo and redo the latest batch while that page stays open.

**Reset to default** removes one highlight. Turning a color feature off hides its highlights and keeps your choices.

<details>
<summary>Watch a chat get colored and filtered</summary>

![Right-click Kansai rail passes, choose Blue, then select the blue filter to show both travel chats.](docs/images/color-en.gif)

</details>

### Find and bookmark questions

Enable **Chat Navigation** and open an existing conversation. Hover over a tick to the left of the messages to preview your question. Click to jump. The top button opens a searchable list.

- **Missing earlier questions?** Choose **Scan history**. The extension scrolls through the chat to load more questions and tries to return to your reading position when the scan finishes or you choose **Stop and return**. Scrolling manually takes control.
- **Want to come back later?** Click the star in a preview or the list. Open **Question bookmarks** from the popup to search across chats. A result opens its chat in a new tab. Keep navigation enabled to jump to the original question.

ChatGPT may load only part of a long conversation. Scans can miss older questions. A jump may take a few seconds or fail if the original message was edited, deleted or cannot be verified.

<details>
<summary>Watch a question search, jump and bookmark</summary>

![Search for train, select the Kyoto question to jump back, then click its star.](docs/images/navigation-en.gif)

</details>

## Privacy and local data

The extension has no backend or telemetry. Opening a bookmark or scanning history can cause ChatGPT to load more messages. See [privacy and deletion controls](PRIVACY.md). Navigation reads your questions as ChatGPT displays them and excludes assistant replies. It keeps the question list in memory by default.

- **Chrome profile** — Settings, colors, available titles and paths for colored items, and starred question previews are stored in `chrome.storage.local`. Switching ChatGPT accounts in one profile can expose previously saved titles and bookmarks. Use separate Chrome profiles for isolation.
- **Optional question list backup** — Save previews, identifiers and position hints for up to eight chats and 300 questions per chat. For longer lists, the backup prioritizes the first and last 150 questions. Turning backup off retains existing records. Use **Turn off and clear all question list backups** to delete them. Bookmarks are separate.

### Transfer settings

Open **Back up and transfer settings** in the popup.

1. Choose **Export settings** to save switches, color assignments and favorites as JSON. Select **Include question bookmarks** first if needed. Keep the file private because it contains IDs and may include question text.
2. In the destination profile, select **Choose file**. Review the preview and select any local values to overwrite. To add missing bookmarks, check **Restore question bookmarks** separately. Select **Confirm import**.

Language, sidebar titles, paths and question list backups stay local.

## Troubleshooting

| Symptom | What to try |
| --- | --- |
| No ticks beside a chat | Open a chat with an existing question. Widen the window to at least 960 CSS pixels and collapse the sidebar to make space. |
| Chrome’s menu opens on right-click | Check the matching toggle. Right-click the row itself. Unrecognized rows and nested controls keep their native behavior. |
| A colored item says **Title pending** | Enable its color feature and expand the relevant project or history in ChatGPT. The title fills in when the row appears. |

For suspected vulnerabilities or data leaks, follow the [security policy](SECURITY.md) before sharing details.

Still stuck? Open **Page diagnostics → Check current page** on the affected tab. [Report a bug](https://github.com/DDYYCCMMD/chatgpt-enhanced/issues/new?template=bug_report.yml) with the steps and relevant status lines. Reports are public. Redact titles, IDs and message text. Keep exported files private.

[Suggest a feature](https://github.com/DDYYCCMMD/chatgpt-enhanced/issues/new?template=feature_request.yml) · [Browse existing issues](https://github.com/DDYYCCMMD/chatgpt-enhanced/issues)

## Development

See the [contributing guide](CONTRIBUTING.md) for branch setup, local testing and opening a pull request.

Built with Manifest V3, TypeScript, CSS and Vite. The content script runs only on [chatgpt.com](https://chatgpt.com/) and the manifest requests only the `storage` permission.

`npm run dev` watches both Vite builds and writes to `dist/`. Wait for both builds, reload the extension and refresh ChatGPT. Stop the watchers before a production build.

```sh
npm run typecheck
npm test
npm run build
git diff --check
```

On macOS or Linux with `zip` installed, run `npm run package` to create a ZIP containing `dist/` and a separate SHA-256 checksum in `artifacts/release/`. See the [release workflow](docs/releasing.md).

The tests use local fixtures. Check real sidebar and navigation behavior separately with the [manual checklist](docs/verification.md).

[Architecture](docs/architecture.md) · [Debugging workflow](docs/debugging-workflow.md) · [Navigation acceptance](docs/navigation-acceptance.md) · [Beta test notes in Chinese](docs/beta-verification.zh-CN.md)

## License and branding

The [MIT License](LICENSE) allows you to use, modify and distribute the project, including commercially. Keep the copyright and permission notices in all copies or substantial portions of the software. See [third-party notices](THIRD_PARTY_NOTICES.md) for code bundled with the extension.

This independent project is unaffiliated with Google and OpenAI. The license grants no rights to third-party trademarks. If you publish a fork, use distinct branding so users can identify the publisher.
