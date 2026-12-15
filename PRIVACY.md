# ChatGPT Enhanced privacy notice

**English** · [简体中文](PRIVACY.zh-CN.md) · [Back to README](README.md)

Updated December 15, 2026 · Applies to the extension in this repository

ChatGPT Enhanced processes data in your browser. The extension has no backend, analytics, advertising or telemetry. It does not send your chats or settings to the developer, sell personal data or share it with third parties for marketing. The four optional features and question list backup are off on a new installation.

## Access and purpose

The [manifest](public/manifest.json) declares the `storage` permission and a content script on `https://chatgpt.com/*`. The script runs on matching pages to apply enabled features and respond to local diagnostics. The extension does not use OpenAI API credentials or request your ChatGPT password.

| Feature | What it uses | What it keeps |
| --- | --- | --- |
| Popup | Your language, switches and guide preference | These preferences in this Chrome profile |
| Sidebar colors | Sidebar links, item identifiers and labels to find and highlight supported rows | An assigned color and stable ID, plus the title and path when available. Favorites store a name, ID and color. |
| Chat Navigation | Rendered user questions, message identifiers, order and layout measurements to build the list and verify jumps | The active question index and searches stay in page memory by default. Navigation excludes assistant replies and unsent drafts. |
| Question bookmarks | Questions you star | Conversation and message identifiers, previews, order and position hints. Bookmarks persist independently of question list backup. |
| Optional question list backup | Questions previously identified in a conversation | Previews, identifiers, order, position hints, availability flags and update time for up to eight chats and 300 entries per chat |
| Page diagnostics | The active tab ID to contact the extension script when you open the popup or request a check | The popup displays version, feature status, counts, layout measurements and the latest right-click outcome. The diagnostic response excludes titles, URLs, identifiers and message text. |

A preview can contain an entire short question, including sensitive text. Titles and paths can also identify a conversation. The extension does not save full conversation transcripts.

## Where data goes

- **Local storage.** The extension uses [Chrome local extension storage](https://developer.chrome.com/docs/extensions/reference/api/storage#storage_areas) in the current browser profile. It does not sync records through a Google or ChatGPT account. Switching ChatGPT accounts in one profile can leave the previous account’s saved items visible. Use separate Chrome profiles for isolation.
- **ChatGPT pages.** Opening a saved item navigates to ChatGPT. A bookmark link may include a message identifier in the URL fragment for navigation. History scanning scrolls the page, which can cause ChatGPT to load more messages. ChatGPT handles those page requests under its own policies. The extension makes no direct requests for history.
- **Files you choose.** Export creates a local JSON file containing saved feature switches, item IDs and colors, and named favorites. Including question bookmarks is optional and adds their previews and identifiers. Import reads the file locally and shows a preview. Restoring bookmarks requires a separate selection. Exports exclude sidebar titles and paths, language, guide state and question list backups. Anyone with the file can read it.

## Retention and deletion

Changing chats, refreshing or disabling navigation clears the active in-memory list. Saved records remain available across restarts. Deleting a chat on ChatGPT does not automatically delete the extension’s records.

- Use **Reset to default** or **Colored items → Manage** to remove colors and associated item details. Turning a feature off keeps its settings. Delete named colors separately in **Manage favorites…**.
- Click a saved question’s star again to remove the bookmark. Turning off list backup keeps old lists. **Turn off and clear all question list backups** removes those lists and leaves bookmarks intact. Older lists are evicted as the eight-chat limit is exceeded.
- Removing the extension clears its local Chrome storage. Delete any downloaded JSON files and copies separately.

## Questions and changes

Review the [changelog](CHANGELOG.md) for changes. Report suspected data leaks privately using the [security policy](SECURITY.md). For general privacy questions, [open an issue](https://github.com/DDYYCCMMD/chatgpt-enhanced/issues). Omit private text, IDs, screenshots containing chats and exported files.
