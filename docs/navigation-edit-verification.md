# Edited-message navigation verification

## Failure and fix

The directory deliberately retained summaries when virtualized messages unmounted. A saved edit could introduce a new message ID while leaving the old summary cached, causing an obsolete entry to drift to the directory tail. Inline editors could also overwrite a saved preview with an editing placeholder. An active alignment guard did not distinguish a destination edited after verification from an unsuccessful cold history probe.

The fix tracks an observed inline editor using a bounded summary and weak DOM anchor, without reading its draft. Cancelling preserves the original entry. Saving replaces its directory slot using the surviving target, turn metadata, or an unambiguous gap between known neighbours. It retires the cached old-branch suffix and indexes the rendered new branch. If multiple new candidates make replacement ambiguous, it removes the obsolete entry without guessing a new identity. If there is no replacement evidence, it allows a one-second render handoff and then preserves the cache; editor disappearance alone never prunes history. Ordinary virtualization does not trigger this branch pruning.

The index separately handles a changed message ID sharing stable turn metadata. This is evidence for replacing a slot, never permission to jump between conflicting message IDs. Retired IDs are excluded from delayed backup restores within the current lifecycle. An edit after a destination has been verified stops further alignment and disables restoration to its obsolete position. A cold probe discovering an older edit still restores the original reading position.

## Automated checks

- Three new regressions were first run against the original implementation and all failed: inline-edit preview/identity replacement, stable-turn ID replacement with a delayed backup read, and editing during alignment without an obsolete pullback.
- Added cancellation, complete turn remount with changed identifiers, old-branch suffix cleanup while preserving earlier virtualized questions, and editor disappearance without a proven replacement.
- All 132 tests passed, including prior history loading, duplicate previews, conflicting message IDs, readiness, snap-back stability, manual cancellation, scanning, and backup checks.
- TypeScript checking, production build, and diff checks passed.

## Browser observations

On 2026-11-26, a read-only inspection of signed-in Chrome confirmed rendered user bubbles with search-message-ID metadata and UUID-shaped turn keys. No message bodies were collected for diagnostics. No real ChatGPT question was edited or submitted by the agent.

A separate local browser fixture loaded the production content bundle and simulated an inline textarea followed by a completely remounted edited turn. The four original directory entries became three entries in the expected order: the first question, the edited question, and a new branch follow-up. The old original and old branch followers disappeared. Invoking the saved old directory button returned the changed-entry notice without starting a seek. Clicking the edited entry completed and returned the panel to its idle state.

This controlled fixture is not a live ChatGPT edit test. Native edit/save/cancel behavior, branch switching, edits during streaming, and future editor markup still require signed-in manual verification.

## 2026-12-01 follow-up

A signed-in long conversation reproduced unexpected “已停止” statuses during scanning and cold jumps. A temporary diagnostic identified the edit observer as the source. ChatGPT mounted two editable surfaces beside message bubbles: one for Markdown copying and one for an embedded writing widget. Opening and cancelling a native message editor in a separate tab showed its editable composer inside a form in the message turn. Discovery, jump validation, and edit tracking now share this distinction. The new regression fails on the previous implementation and passes with the fix. No edits were submitted to ChatGPT.

## Manual acceptance

1. Reload the extension and refresh ChatGPT. Enable Chat Navigation and optionally local directory backups.
2. Scan a long conversation. Edit an earlier user message. While its native editor is open, confirm the directory does not contain draft text or an editing placeholder and the original entry does not launch history traversal.
3. Cancel the edit and confirm the original entry and order remain intact.
4. Edit again and save. Confirm the saved version occupies the original directory slot, the old version is absent, and cached followers from the old branch do not remain at the bottom. Earlier virtualized history should remain available.
5. Jump to the edited question. Confirm the correct user turn is selected and the busy state clears. Change the destination while a jump is being verified and confirm there is no later pullback to the old branch.
6. Refresh with backups enabled and repeat. Check ordinary scanning, manual takeover, and rapid destination changes still behave normally.

## Limits

If an edit happened before this lifecycle, both IDs and turn keys changed, and no inline editor was observed, absence alone cannot prove that a cached entry belongs to an obsolete branch rather than unloaded history. Such entries retain the existing bounded identity-verified lookup behavior. A backup already containing these unidentifiable stale entries may require clearing the local directory and rescanning; colors are independent of that clear action.

Retirement is bounded to the directory limit and current lifecycle. Returning deliberately to an older branch with live matching messages can index that branch again. No backend requests, application-internal state access, assistant-response reading, or storage schema migration is introduced.
