# Chrome diagnostics and manual checks

Run these checks on a signed-in test profile after [building and loading the extension](../README.md#install). Use disposable examples for color edits, bookmarks and imports. Record the version, layout and observed result for each test.

- [Sidebar and navigation diagnostics](#safe-sidebar-diagnosis)
- [Color checks](#manual-chrome-testing)
- [Question navigation checks](#manual-chat-navigation-checklist)
- [Compatibility limits](#compatibility-and-unverified-behaviors)

## Safe sidebar diagnosis

### Check without DevTools

Open the extension popup while the failing ChatGPT tab is active. **Page diagnostics → Check current page** (页面诊断 → 检查当前页) checks a same-extension message connection to the top-frame content script. It reports the page script version, settings state, independent feature readiness, detected Project/Chat counts, and whether the latest context event stayed native, opened a color menu, or was unrecognized. The popup also runs this check when opened. After changing a toggle, click the button to refresh the report.

For a missing question panel, read the **Chat Navigation** (问题导航) line. It distinguishes an unrecognized conversation address/container, zero discovered user messages, and a panel hidden by layout constraints. Layout diagnostics include only viewport width and measured gutter width, plus an identified-question count; they never include question text or conversation identifiers. Reload the extension and refresh ChatGPT after rebuilding so both sides use the current diagnostic protocol.

If it reports zero user messages despite visible questions, select one of your message bubbles using DevTools' element picker, review and run [docs/navigation-diagnostic.js](navigation-diagnostic.js) in the page Console. This reports a bounded ancestor chain and candidate-container counts to distinguish a wrong scope from unsupported author markers or visibility filtering. It includes attribute names and fixed role labels, never attribute identifiers/values or message text. It makes no changes or network requests.

If it reports no connection or an unsupported old script, reload the extension at `chrome://extensions` and refresh the ChatGPT tab. If a feature is off, its native context behavior is intentional. If connected/enabled with zero detected rows, collect the structural report below. If rows are detected but a sidebar right-click remains unrecognized, share the status text and selected item's structural attributes. This separates loading, settings, detection, and event problems rather than assuming one cause from the browser menu screenshot.

The check sends only a fixed internal message and returns booleans/counts/status labels. It does not transmit IDs, URLs, titles, message bodies, or other content. It adds no permission: basic active-tab ID querying and content-script messaging do not require access to sensitive tab properties. See [Chrome Tabs permissions](https://developer.chrome.com/docs/extensions/reference/api/tabs#permissions).

### Structural inspection if needed

1. Open DevTools on the affected `https://chatgpt.com` tab.
2. In Elements, select the problematic sidebar label/row (right-click it, choose **Inspect**).
3. Review [docs/sidebar-diagnostic.js](sidebar-diagnostic.js), then run its contents in Console if you are comfortable doing so. It uses `$0` for the selected element. It reports a bounded ancestor chain, up to 12 relevant descendants, tag/role/attribute names, and sanitized stable IDs/route flags. It omits names, titles, HTML, URL slugs/queries, and message bodies; makes no writes or network requests; and refuses a message-pane selection.
4. Share only the structural report after removing any remaining identifiers. Keep the page HTML private.

If Chrome blocks pasting, you can instead read the selected element and its ancestor attributes in **Elements** and share only `href` route shape, `role`, and relevant `data-*` attribute names. No code execution is needed. Remove title slugs and query strings first.

The Console's “Don't paste code…” message is Chrome's [self-XSS protection](https://developer.chrome.com/blog/self-xss); it is not evidence that the snippet ran. An inline-script CSP violation is a separate blocked execution and needs its source link/stack to attribute. This extension and the diagnostic do not inject script tags, use inline event-handler attributes, or change CSP. Do not disable CSP for this extension. See [Chrome content-script isolation](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts) and [script-src documentation](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src).

To check registration without console code, open DevTools **Sources → Content scripts → ChatGPT Enhanced**, and verify `content.js` appears. Also inspect errors on the extension card at `chrome://extensions`. In the popup, verify the version matches `public/manifest.json` and that the relevant feature toggle is on.

## Manual Chrome testing

Use ordinary secondary click for all color-menu tests below: on a Mac trackpad, use a two-finger secondary click; with a mouse, use its right button. No Option, Shift, or other modifier is required. Reload the extension and refresh ChatGPT after updating so an older modifier-based script is not left running. Verify that native three-dot controls and unrelated page areas keep their existing menus.

1. Build, reload the unpacked extension, and refresh ChatGPT. Verify the expected popup version, four independent toggles, and retained V0.2 settings.
2. Enable Project Colors alone. Right-click actual project label text, its header button, and surrounding row padding. Test the presets, choose a custom HEX color, and refresh to confirm it persists. Test Cancel and Reset. Enable the corresponding feature before repeating the custom-color flow for a Chat and a Codex Cloud conversation. Try duplicate Project names and renaming. Colors must follow IDs. Confirm three-dot controls and ordinary chats keep native behavior.
3. Disable Project Colors, enable Chat Colors. Color two ordinary chats with the same title differently. Color a rendered conversation nested in a Project; the conversation ID must keep its color when rendered as a normal history entry. Confirm Project headers keep native behavior.
4. Enable both. Alternate between Project and Chat menus; only one menu should be present. Reset one item and verify all others remain colored. Test cross-tab changes, including reset.
5. Disable each feature separately while its menu is open. Its menu/highlights must disappear while the other feature still works. Re-enable and confirm saved values return. The Chat Navigation panel must remain independent when either color feature is toggled.
6. Rename items, switch chats/Projects, collapse/expand the sidebar, resize desktop/mobile layouts, navigate back/forward, and refresh. Restart Chrome. Verify restored colors and no duplicate menus/listeners or stale row colors.
7. Confirm left-click navigation, expansion, hover/selection/focus, and native three-dot menus still work. Test light/dark themes, RTL if available, viewport edges/short windows, Escape/outside dismissal, keyboard navigation/selection, and page scrolling.
8. Confirm typing and conversation scrolling work normally, and inspect both page/extension errors. Do not assume passing fixtures establish real DOM compatibility. If a native menu still appears, collect the bounded structural diagnostic above.

Live signed-in verification of a 17-question conversation, with remaining limits, is recorded in [navigation live verification](navigation-live-verification.md).

## Manual Chat Navigation checklist

1. Verify the expected version in the popup and enable Chat Navigation on a long signed-in conversation with a wide viewport. Confirm a frameless tick rail appears between the native sidebar and message column and above the composer. Hover/focus ticks to preview; test Escape and pointer-leave dismissal. Expand using the top button; the rail/list should stay in the gutter without covering sidebar, messages or composer. Tick previews may temporarily overlay messages within the viewport while hovered.
2. Compare list order with rendered user turns, including two identical prompts. Confirm assistant answers, hidden templates, unsent composer text, and other conversations do not appear.
3. Test multiline/code prompts, long Unicode text, image/attachment-only messages, and edited prompts. Confirm readable previews, generic attachment labels, and bounded tooltips.
4. Search with different letter cases, clear the search, and verify original order/numbers. Test a query with angle brackets; no HTML should execute.
5. Click early/middle/late entries or the preview card. Mounted targets should jump instantly below sticky headers; unmounted cached targets may need several seconds of bounded history loading before exact alignment. Even if the native scroller uses CSS smooth scrolling, no animated traversal or destination flashing should occur. The URL must not change. Try a target just removed by a branch/edit or virtualized history; it should fail safely.
6. Scroll manually through user/assistant turns; the highlighted question should follow reading position without causing any scrolling. Click an entry during manual scrolling and verify no repeated forced jumps.
7. Send a new user prompt and wait through assistant streaming: the new entry should appear once and the existing question list/search focus should remain stable during the answer. Edit/regenerate/change branches and verify stale entries cannot select a different message; entries whose deletion cannot be distinguished from unmounting may remain as safely failing hints.
8. Switch conversations using the native sidebar, including Project chats, and browser back/forward. Old question text/search/targets must clear and only the new conversation should populate the list. Same-conversation remounts should retain known summaries without retaining detached message nodes.
9. Collapse/expand the navigation and use Tab/Enter to operate its controls. Change light/dark theme, collapse/expand ChatGPT's native sidebar, resize the browser, and grow the composer. At narrow widths or insufficient left gutter the panel should hide safely; restoring space should show it again.
10. Toggle Chat Navigation off while a jump or answer is in progress; panel/highlight work should stop. Re-enable and verify a single panel. Independently test Project Colors and Chat Colors, right-click menus, reset, and normal typing/left-click navigation.
11. Start with question list backups off. Navigating alone should write no question previews to storage. Bookmarking a question should save its preview, identifiers and position hints separately. With backups on, verify that the extension saves bounded question lists and excludes assistant replies, search queries and full transcripts. Check that page diagnostics omit previews.
12. Start a history scan halfway through a long virtualized conversation. Confirm the count grows, cached questions remain after returning, and your original reading offset is restored. Stop midway; then repeat and use the wheel to take over. Switch conversation or disable during a scan and verify no subsequent automated scrolling. Click a cached old question and verify exact identity relocation or a clear failure message. Test a long preview: no large browser-native text box should appear.
13. Enable local backups, scan, refresh and confirm known summaries restore alongside newly mounted questions. Disable backup reads/writes; then clear all backups and confirm colors are unaffected. Test a recycled row whose question text changes before clicking: it must update the directory without jumping to the replacement. At the top and bottom, transient zero-width virtualized columns should retain navigation using the last measured geometry.

If the panel is absent on a wide window, first ensure a conversation URL and mounted user turns exist and there is actual space left of the content column. The compatibility adapter requires visible `main`/`role=main` and either `[data-message-author-role="user"]` or `[data-user-message-bubble]` nodes. If these differ, report only structural attributes and measurements; a screenshot or question text is not required.


## Compatibility and unverified behaviors

The 2026-11-26 signed-in Chrome records cover one 17-question conversation: earliest/middle/latest relocation, rapid selection, scan/explicit-stop reading-position restoration, and directory restoration after refresh. Some successful targets were checked again after 2s and 8s. These observations belong to the recorded V0.3.0 baseline, not a new live test of V0.3.1. Other accounts, Project/custom-GPT conversations, streaming, edited branches, slow networks, window layouts and actual Chrome-restart persistence still need broader live verification. Local headless previews and automated fixtures do not establish those results. Use the [acceptance matrix](navigation-acceptance.md); cold history may take seconds, bounded scans may miss server-side history, and deleted/edited targets or timeouts may fail safely. No controlled evidence establishes a universal speedup percentage.

Detection uses exact canonical IDs, never titles. Supported Project routes include `/g/g-p-<32-hex-or-UUID>[-slug]` with optional `/project`, and `/project(s)/g-p-<id>`. Explicit project metadata may use canonical `g-p-` IDs or bare stable IDs, normalized to `g-p-…`. Chat routes use `/c/<stable-id>` or `/g/<stable-gizmo-id>[-slug]/c/<stable-id>`; arbitrary title-like segments are rejected. Unsupported formats fail closed.

Known sidebar IDs/test IDs are preferred. Unlabelled semantic `aside`/`nav`/navigation fallback roots require sidebar-item evidence and must be outside generic `main`. Explicit sidebar IDs/test IDs/`data-sidebar` and sidebar-specific metadata can sit inside a `main` app shell, while actual message boundaries are always excluded. Explicitly sidebar-named project metadata and `data-sidebar-archive-chatgpt-id` groups can bootstrap their own bounded roots. A Chat group is used only when its ID agrees with its conversation URL. Native popovers, tooltips, pin/new-chat buttons, and menu controls are excluded. Completely unlabelled layouts without such evidence remain unsupported. When no root is mounted, root-only discovery polls every 1.5 seconds; it stops once mounted. Dynamic DOM changes and interaction-time rediscovery handle SPA updates without intercepting history APIs.

Preferences are device-local and keyed by stable IDs. Separate keys prevent Project/Chat collision and cross-item write races. Same-item concurrent writes use last-write behavior. Deleted-item preferences are retained until reset or uninstall. Future undocumented DOM changes may require adapter updates; rendering fewer uncertain rows is preferable to coloring the wrong item.

### Codex sidebar routes

The [Codex adapter](../src/features/codex-cloud-colors/detection.ts) accepts `/local/<UUID>`, `/codex/cloud/tasks/<task-id>` and `/codex/tasks/<task-id>` in the ChatGPT sidebar. The first path identifies a conversation without specifying where it runs. Earlier signed-in testing confirmed that the palette opened and the color survived refresh on a `/local/` row. The two task routes have fixture coverage only. Check the entire row including the space around the title and make sure its nested actions still work.

### Long conversations

With local backups enabled, test a conversation with over 300 identified questions. After reopening, check both ends of the list. The backup prioritizes entries found during scanning and retains the first 150 and last 150 when more than 300 are available. The middle may need another scan. The extension retains up to eight conversation lists. See [history traversal](architecture.md#manual-history-traversal) for scan limits and [backup validation](../src/storage/navigation-backup.ts) for the selection rules.

## Additional checks

- Set a favorite color on a supported Codex row, refresh, then rename the favorite. Its saved color should remain. Test each route separately. The [beta notes](beta-verification.zh-CN.md) describe the scope of browser testing.
- In **Colored items**, combine title, type and color filters. Select the current results, recolor them, then undo and redo. Verify that items outside the selection keep their original colors. Confirm a batch removal and undo it.
- Switch the popup language with a filter active and a question search open. Verify that the controls change language while titles, favorite names, search text and the selected filter stay intact.
- Export with and without bookmarks. Inspect the files locally. Verify that only the opted-in file contains bookmarks and that neither contains question list backups, sidebar titles or paths. Preview a conflicting import, cancel it, then repeat and confirm with one override. Verify that bookmark restoration requires an explicit selection and skips duplicates.

## Related records

[Sidebar detection history](architecture.md#diagnosis-boundary) · [Reference review](architecture.md#reference-review) · [Navigation acceptance](navigation-acceptance.md) · [Edit regression checks](navigation-edit-verification.md) · [Performance checks](navigation-performance-verification.md) · [0.3.1 release notes](release-0.3.1.md)
