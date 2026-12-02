# Navigation performance follow-up — 2026-11-26

This follow-up optimizes the locator documented in [the original live verification](navigation-live-verification.md). It preserves stable-ID/preview checks, header clearance, the 1.2-second stability period after the last correction, and safe failure/restoration. It adds no dependency, permission or network request.

## Changes

- **Target readiness:** a temporary, scoped MutationObserver wakes the locator on the next animation frame when the requested user-message anchor mounts. Unrelated/assistant mutations do not accelerate traversal. The timed poll remains a fallback. The observer and frame are removed on completion and synchronously on disposal.
- **Session geometry:** each position carries its observed native scroll height and width. At a matching width, a height change can supply an end-relative hint for prefix rebasing. Appending below a message can invalidate this prediction; original coordinates and identity-based traversal remain fallbacks. Cold or width-invalidated directory edges can also probe native boundaries. Layout samples are omitted from backups and discarded on restore. Hints never prove identity.
- **Immediate handoff:** questions remain selectable during seeking and confirmation. A new choice cancels the old operation without restoring its old location, waits for cleanup, and runs only the latest queued choice. Manual takeover, route changes and disposal invalidate queued choices. A fresh DOM discovery precedes scroll-container selection, and the queued click retains its original preview snapshot. Scans still block question buttons.
- **Already aligned targets:** a validated message at the requested line avoids redundant native anchoring and wheel intent, while retaining stability verification.

## Live method and observations

Tested in Chrome on macOS, in the same existing 17-question conversation. The measured viewport was 1512 × 469 CSS pixels with DevTools below the page. Diagnostics retained only timings, booleans, counts, geometry and fixed extension status; no conversation text or identifiers are stored here.

Early trials mixed native clicks and Console-generated button clicks. These are not interchangeable performance inputs: scripted clicks have a different trusted-input state and can leave the page unfocused. One early cold attempt safely failed after about 20.4s. Scripted middle/latest trials completed in about 2.7/1.6s before the change and 3.1/1.7s in the initial optimized trial. These samples **do not establish a general latency improvement** or a controlled comparison with identical cache state.

Final acceptance used actual native mouse input, recording trusted input and page focus as true:

| Scenario | First correct alignment | Completed | Observed result |
| --- | --- | --- | --- |
| Cold earliest question | 5.701s | 6.951s | Correct target; native scroll height expanded from about 18k to 39k pixels as history loaded. No scroll-host replacement was observed. |
| Rapid middle → latest choice | 0.545s for latest | 1.802s for latest | Old request superseded after about 0.310s; controls remained usable. Latest stayed aligned 2s and 8s after completion. |
| Latest → middle | 0.325s | 2.801s | Correct target, usable controls, stable alignment at both 2s and 8s after completion. |

The concrete responsiveness gain is that a new selection can take effect during verification, rather than waiting for the previous confirmation. The guard was not shortened. Cold history loading still depends on the website and can take several seconds. No universal speedup percentage or instant cold-cache jump is claimed.

## Final normal-window cold-load correction

A subsequent full-height cold attempt still missed the earliest target and restored the reading position. The remaining issue was modeled as a quiet *local* loaded-window top containing only known questions later than the requested entry. Treating that as fully settled could start downward traversal before older history mounted.

The final change keeps such a seek at the top within its existing overall budget, checking exact identity as history mounts. It does not extend manual scans indefinitely or assume a directory edge is the server's true history boundary. The added regression delays the older target beyond the local settling interval while a later known message remains at local zero.

After rebuilding/reloading and refreshing without DevTools, an actual click on the earliest entry completed with “已定位历史问题 · 已识别 17 条”. This normal-window check is separate from the earlier numeric timings; no new timing comparison is inferred from it.

Full scanning and explicit Stop were also retested: the original middle-message anchor and reading offset were restored, and all 17 entries remained. Native accessibility state confirmed question buttons were disabled during scanning. An initial capture-phase microtask probe had reported their pre-handler state; it was not used as evidence of the final disabled state.

## Automated regression coverage

Tests cover one-probe prefix rebasing, incorrect end-relative hints falling back to original coordinates, width invalidation, non-persistence of geometry, target readiness before a timed poll, and a simulated snap-back at 800ms. Handoff tests cover coalescing, no old-guard scrolling after replacement, manual/disposal cancellation, intervening edits, and observer cleanup. The DOM integration test keeps controls usable while the stability check continues.

The full suite has 116 passing tests; build/type checking and diff checks pass. Evidence covers one live conversation and website version. Other accounts, nested layouts, streaming/edited branches and slow-network extremes remain unverified live.

## 2026-12-01 long-conversation follow-up

A separate signed-in Chrome test used a long conversation with 62 directory entries after additional history loaded. Reloading with local backups enabled restored the directory and retained the previously recorded late entry. The test used temporary tabs without changing messages or clearing backups.

One failed late jump had already reached the verified message at the header offset. ChatGPT then expanded the scroll range by about 11,300 CSS pixels and moved the reading position by about 6,000 pixels, unmounting the target. Alignment now makes one new probe using the last verified distance from the end when the height changes substantially and the width is unchanged. Only a remount with the same identity and preview can pass the existing stability check. A regression distinguishes the direct recovery from an extra traversal.

The rebuilt extension reached the previously failing late message and it remained present on a delayed check. A separate middle seek still exhausted the cold-load budget without observing a matching mounted target and restored the original reading position. Directory position numbers shifted while history was discovered, so these checks identified the same previews and original messages independently of their displayed ordinal. These samples cover one signed-in conversation and do not establish complete history coverage or reliable cold jumps across all long conversations.

## 2026-12-02 cold jump from the loaded tail

Three real Chrome cold probes in the same 62-entry conversation started with about 24,400 CSS pixels of loaded history. The restored coordinates for the selected older questions were outside that range, and each probe landed at the current bottom. The baseline then took about 40 overlapping scroll steps before it reached the top and progress depended on ChatGPT mounting successive earlier windows. These probes eventually succeeded. They reproduced the extra traversal observed in the timeout path, while the timeout itself was reproduced in a controlled regression.

With a cold coordinate beyond the loaded end and only newer known messages mounted, the locator now triggers older-history loading at the top immediately. Success still requires the original identity, preview, and stable page position. Under the same search budget, the baseline timed out while walking the newer range and the fixed version reached the verified message in two moves.

The first cached entry exposed a second failure at the top. The latest observed window advanced from directory rank 58 to rank 4 within about 29.5 seconds, and the search expired at 30 seconds. During a seek at the top, each newly mounted earlier known question now gives that loading sequence up to four seconds from the observed progress, with a 45-second ceiling for the top search. The original budget applies without recent progress. A second regression mounts the exact target after the original deadline and verifies stable alignment.

Two middle-history targets passed in fresh Chrome tabs with the direct boundary change and stayed at their verified messages on delayed checks. The first cached entry still timed out in live trials with the added progress allowance. A later retry in the same tab discovered more earlier windows and increased the directory to 83 entries, then restored the starting position. The current evidence leaves the entry's presence in the complete active history unresolved.

## Cached first entry verification

The same long conversation restored 87 entries on a fresh tab. Two diagnostic passes inspected only user-message identifiers and scroll geometry. The second pass began at the settled head, visited overlapping viewports through the native bottom, and measured zero uncovered forward scroll gaps. It found 84 of those 87 identifiers. The only misses were the three entries at the cached head. The target's saved turn alias also never appeared. This establishes that these records could not be resolved in the active rendered history tested here. Their original branch and server-side deletion status remain unknown.

A complete manual scan places the observed questions in traversal order. Previously cached questions that did not appear retain their previews at the end of the directory and show their verification status. Clicking a marked record gives immediate feedback, and a later live mount clears the mark. The scan checks that adjacent viewports overlap and that the width stays constant. An interrupted, capped, or non-overlapping scan preserves the prior status of entries it did not observe. Local backups carry the bounded scan status alongside the existing summaries, and the 300-entry cap prioritizes both ends of the observed conversation.

The live repair scan retained 104 directory entries and placed the three unmatched records in slots 102–104. In a separately opened cold tab with the final build, the directory restored the corrected first entry and all three marks. Clicking the first entry found the same verified message identity and aligned its bubble at the 72-pixel reading line. Delayed inspection found the message still aligned. Clicking the original stale entry displayed the scan notice immediately, with no history traversal or change to the reading position.
