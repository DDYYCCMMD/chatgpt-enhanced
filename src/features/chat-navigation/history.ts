import { t } from '../../shared/language.ts';
import type { IndexedQuestion, Question } from './types.ts';
import { isManagedScrollGesture, moveConversation, scrollRoot } from './scroll.ts';
import { findQuestionAnchor, sameQuestionIdentity, sameQuestionSnapshot } from './identity.ts';
import { USER_MESSAGE_SELECTOR, userRelevantMutation } from './discovery.ts';

export interface HistoryState { busy: boolean; text: string; canSeek?: boolean; seekFailed?: boolean }
interface Options {
  valid(): boolean;
  mounted(): readonly Question[];
  refresh(): void;
  entry(key: string): IndexedQuestion | undefined;
  entries?(): readonly IndexedQuestion[];
  count(): number;
  full(): boolean;
  scanned?(keys: readonly string[]): void;
  resolved(question: Question): boolean;
  headerBottom?(): number;
  state(value: HistoryState): void;
  settleMs?: number;
  stabilityMs?: number;
  boundaryMs?: number;
  maxSteps?: number;
  maxDurationMs?: number;
}

export function createHistoryNavigator(window: Window, root: HTMLElement, options: Options) {
  let disposed = false;
  let running: { kind: 'scan' | 'seek'; cancelled: boolean; restore: boolean; wake: (() => void) | undefined; done: Promise<void>; release: (() => void) | undefined } | null = null;
  let seekVersion = 0;
  const valid = () => !disposed && root.isConnected && options.valid();
  function surface() {
    const seed = options.mounted()[0]?.target ?? root.querySelector<HTMLElement>('[data-virtualized-turn]') ?? root;
    const element = scrollRoot(seed, window);
    return {
      top: () => element?.scrollTop ?? window.scrollY,
      height: () => element?.scrollHeight ?? root.ownerDocument.scrollingElement?.scrollHeight ?? 0,
      viewport: () => element?.clientHeight ?? window.innerHeight,
      edge: () => element?.getBoundingClientRect().top ?? 0,
      width: () => element?.clientWidth || window.innerWidth,
      nativeTimeline: element?.hasAttribute('data-app-action-timeline-scroll') === true,
      move: (top: number) => moveConversation(window, element, top),
    };
  }
  function interrupt(restore: boolean): void {
    if (!running) return;
    running.cancelled = true; running.restore = restore; running.wake?.();
  }
  function cancel(restore = true): void {
    seekVersion++;
    interrupt(restore);
  }
  async function operate(kind: 'scan' | 'seek', key?: string, snapshot?: IndexedQuestion): Promise<void> {
    if (running || !valid()) return;
    // A cancelled jump may have remounted its destination before its last poll.
    // Discover live nodes before choosing a scroll container for the next job.
    options.refresh();
    if (running || !valid()) return;
    let complete!: () => void;
    const job = { kind, cancelled: false, restore: true, wake: undefined as (() => void) | undefined, release: undefined as (() => void) | undefined,
      done: new Promise<void>((resolve) => { complete = resolve; }) };
    running = job;
    const state = (value: HistoryState) => options.state({ ...value, canSeek: value.busy && kind === 'seek' });
    const requested = kind === 'seek' && key ? snapshot ?? options.entry(key) : undefined;
    const view = surface();
    const startTop = view.top();
    const savedAnchor = (() => {
      const question = [...options.mounted()].sort((a, b) => Math.abs(a.message.getBoundingClientRect().top - view.edge())
        - Math.abs(b.message.getBoundingClientRect().top - view.edge()))[0];
      const entry = question ? options.entry(question.key) : undefined;
      return question && entry ? { entry: { ...entry }, offset: question.message.getBoundingClientRect().top - view.edge() } : null;
    })();
    let success = false; let limited = false; let restoredExactly = false;
    let alignmentFailure = ''; let sightings = 0;
    let identityChanged = false; let observed = 0; let identityCandidates = 0; let snapshotMatches = 0;
    const settle = options.settleMs ?? 120;
    const stability = options.stabilityMs ?? 1200;
    const boundary = options.boundaryMs ?? 800;
    let waitingFor: IndexedQuestion | undefined;
    let readyFrame: number | undefined;
    const allowed = (restoring = false) => {
      if (!restoring && requested) {
        const current = options.entry(requested.key);
        if (!current || !sameQuestionSnapshot(current, requested)) {
          identityChanged = true;
          // Stop correcting a destination that changes after it was verified.
          // A cold probe that only discovers an older edit still returns to the
          // starting reading position instead of leaving the page at that probe.
          if (sightings > 0) job.restore = false;
          return false;
        }
      }
      return valid() && (restoring ? job.restore : !job.cancelled);
    };
    const signature = () => `${view.height()}:${options.mounted().map((question) => question.key).join('\n')}`;
    // Wake early only for this exact target. Unrelated/assistant mutations must
    // not accelerate traversal past a window that has not finished mounting.
    const readyObserver = new root.ownerDocument.defaultView!.MutationObserver((records) => {
      if (!job.wake || !waitingFor || readyFrame !== undefined || !records.some(userRelevantMutation)) return;
      const anchor = findQuestionAnchor(root, waitingFor);
      if (!anchor || !(anchor.matches(USER_MESSAGE_SELECTOR) || anchor.querySelector(USER_MESSAGE_SELECTOR))) return;
      const expected = waitingFor;
      readyFrame = window.requestAnimationFrame(() => {
        readyFrame = undefined;
        if (valid() && waitingFor === expected) job.wake?.();
      });
    });
    readyObserver.observe(root, { childList: true, subtree: true, characterData: true, attributes: true,
      attributeFilter: ['data-message-id', 'data-turn-id', 'data-turn-key', 'data-chatgpt-search-message-ids', 'data-user-message-bubble', 'data-message-author-role'] });
    job.release = () => {
      readyObserver.disconnect();
      if (readyFrame !== undefined) window.cancelAnimationFrame(readyFrame);
      readyFrame = undefined;
    };
    async function wait(restoring = false): Promise<boolean> {
      if (!allowed(restoring)) return false;
      await new Promise<void>((resolve) => {
        const finish = () => { window.clearTimeout(timer); job.wake = undefined; resolve(); };
        const timer = window.setTimeout(finish, settle); job.wake = finish;
      });
      if (!allowed(restoring)) return false;
      options.refresh(); return allowed(restoring);
    }
    async function waitForRender(previous: string, restoring = false): Promise<boolean> {
      const deadline = Date.now() + Math.max(40, settle);
      do {
        if (!await wait(restoring)) return false;
        if (signature() !== previous) return true;
      } while (Date.now() < deadline);
      return allowed(restoring);
    }
    const interrupted = (event: Event): void => {
      if (isManagedScrollGesture(event)) return;
      if (event.composedPath().some((node) => node instanceof root.ownerDocument.defaultView!.Element && node.hasAttribute('data-cge-question-navigation'))) return;
      if (event.type === 'keydown' && !['Escape', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes((event as KeyboardEvent).key)) return;
      cancel(false);
    };
    for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) window.addEventListener(type, interrupted, { capture: true, passive: true });
    state({ busy: true, text: kind === 'scan' ? t('正在扫描历史问题…', 'Scanning questions…') : t('正在定位历史问题…', 'Finding question…') });

    function match(entry: IndexedQuestion): Question | undefined {
      const candidates = options.mounted().filter((question) => sameQuestionIdentity(question, entry));
      const matches = candidates.filter((question) => sameQuestionSnapshot(question, entry));
      observed = options.mounted().length; identityCandidates = candidates.length; snapshotMatches = matches.length;
      if (candidates.length && !matches.length) identityChanged = true;
      return matches.length === 1 ? matches[0] : undefined;
    }
    // Loading older turns can prepend/rebase the native scroll range. Re-read the
    // actual message after every render; a saved pixel offset is never a result.
    async function align(entry: IndexedQuestion, offset: number, restoring: boolean): Promise<boolean> {
      const initial = match(entry);
      if (!initial) return false;
      if (!restoring) sightings++;
      if (!restoring && !options.resolved(initial)) { alignmentFailure = t('目标节点校验未通过', 'Target verification failed'); return false; }
      let stableSince = Date.now();
      const deadline = Date.now() + stability + Math.max(1200, settle * 40);
      let aligned: { top: number; height: number; width: number } | undefined;
      let retriedAfterRebase = false;
      while (allowed(restoring) && Date.now() <= deadline) {
        const question = match(entry);
        if (!question) {
          const heightChange = aligned ? view.height() - aligned.height : 0;
          if (aligned && !retriedAfterRebase && (restoring || !identityChanged)
            && aligned.width === view.width() && Math.abs(heightChange) > view.viewport() / 2) {
            // A prefix rebase can unmount the freshly aligned message. Probe
            // its last confirmed distance from the end once, then recheck ID.
            const probe = Math.max(0, Math.min(aligned.top + heightChange, view.height() - view.viewport()));
            if (Math.abs(probe - view.top()) > 2) {
              retriedAfterRebase = true;
              view.move(probe);
              stableSince = Date.now();
              if (!await wait(restoring)) return false;
              continue;
            }
          }
          if (!restoring) alignmentFailure = t('校正期间目标被卸载', 'Target disappeared during alignment');
          return false;
        }
        const delta = question.message.getBoundingClientRect().top - view.edge() - offset;
        const destination = Math.max(0, Math.min(view.top() + delta, view.height() - view.viewport()));
        if (Math.abs(destination - view.top()) > 2) {
          view.move(destination); stableSince = Date.now();
        } else {
          aligned = { top: view.top(), height: view.height(), width: view.width() };
        }
        if (Date.now() - stableSince >= stability) return true;
        if (!await wait(restoring)) return false;
      }
      if (!restoring && allowed()) alignmentFailure = t('目标位置持续变化', 'Target kept moving');
      return false;
    }
    async function reachStart(restoring = false, budget = Infinity, entry?: IndexedQuestion, offset = 0): Promise<'found' | 'top' | 'failed'> {
      let previous = ''; let stableSince = Date.now();
      const manualScan = !entry && view.nativeTimeline && options.scanned;
      const deadline = entry ? budget : Math.min(budget, Date.now() + (manualScan
        ? options.maxDurationMs ?? 60000 : Math.max(8000, boundary * 8)));
      const maxDeadline = entry && !restoring ? deadline + (options.maxDurationMs ?? 30000) / 2 : deadline;
      const records = entry ? options.entries?.() ?? [] : [];
      const rank = records.findIndex((record) => entry && sameQuestionSnapshot(record, entry));
      // A standalone bookmark has no directory rank. On the native timeline,
      // allow a short settling window for previously unloaded history.
      const unrankedNativeTarget = entry && !restoring && rank < 0 && view.nativeTimeline;
      const quiet = manualScan ? boundary * 7 : unrankedNativeTarget ? boundary * 5 : boundary;
      let earliestKnown: number | undefined;
      let progressUntil = deadline;
      if (entry && !restoring) state({ busy: true, text: t('正在加载并定位原消息…', 'Loading the original question…') });
      while (allowed(restoring) && Date.now() < Math.min(maxDeadline, progressUntil)) {
        view.move(0);
        if (!await wait(restoring)) return 'failed';
        // A requested message may mount only briefly during native rebasing.
        // Anchor it immediately rather than waiting for the whole top to settle.
        if (entry && match(entry) && await align(entry, offset, restoring)) return 'found';
        const current = signature();
        const ranks = rank >= 0 ? options.mounted().flatMap((question) => {
          const at = records.findIndex((record) => sameQuestionSnapshot(record, question));
          return at < 0 ? [] : [at];
        }) : [];
        // Zero can be the beginning of the currently loaded window. If every
        // visible known question is later than the target, older history still
        // needs to mount; do not mistake a quiet local top for the real start.
        const laterWindow = ranks.length > 0 && ranks.every((at) => at > rank);
        if (laterWindow && !restoring) {
          const first = Math.min(...ranks);
          // Keep waiting through the normal deadline only when progressively
          // older known turns have actually entered the loaded window.
          if (earliestKnown !== undefined && first < earliestKnown) progressUntil = Math.max(deadline, Date.now() + boundary * 5);
          earliestKnown = Math.min(first, earliestKnown ?? first);
        }
        if (current !== previous || view.top() > 2 || laterWindow) stableSince = Date.now();
        previous = current;
        if (Date.now() - stableSince >= quiet) return 'top';
      }
      return 'failed';
    }
    // A short, overlapping native traversal is the fallback when virtualized
    // history has changed its coordinate origin. No binary search of stale pixels.
    async function traverse(entry?: IndexedQuestion, offset = 0, restoring = false, direction = 1, deadline = Infinity): Promise<boolean> {
      const started = Date.now();
      const verify = entry ? undefined : options.scanned;
      const duration = options.maxDurationMs ?? (entry ? 30000 : view.nativeTimeline && verify ? 180000 : 60000);
      const stepLimit = options.maxSteps ?? (!entry && view.nativeTimeline && verify ? 1600 : 240);
      const scanned = new Set<string>();
      const scanWidth = view.width();
      let continuous = true;
      let previousEnd = 0;
      let bottomSince = Date.now(); let previous = '';
      for (let step = 0; allowed(restoring); step++) {
        if (step >= stepLimit || Date.now() > deadline || Date.now() - started > duration || (!entry && options.full())) { limited = true; return false; }
        if (verify) {
          const top = view.top();
          continuous &&= view.width() === scanWidth && top <= previousEnd + 2;
          previousEnd = top + view.viewport();
          for (const question of options.mounted()) {
            if (question.message.getBoundingClientRect().width > 0) scanned.add(question.key);
          }
        }
        if (entry && match(entry) && await align(entry, offset, restoring)) return true;
        if (entry && identityChanged && !restoring) return false;
        const current = signature();
        const atBoundary = direction < 0 ? view.top() <= 2 : view.top() >= view.height() - view.viewport() - 2;
        if (!atBoundary || current !== previous) bottomSince = Date.now();
        previous = current;
        if (atBoundary && Date.now() - bottomSince >= boundary) {
          if (continuous && scanned.size) verify?.([...scanned]);
          return !entry;
        }
        if (!restoring) {
          const count = options.count();
          state({ busy: true, text: entry
            ? t('正在加载并定位原消息…', 'Loading the original question…')
            : t(`正在扫描 · 已识别 ${count} 条`, `Scanning · ${count} found`) });
        }
        if (!atBoundary || direction < 0) view.move(view.top() + direction * Math.max(120, view.viewport() * .8));
        if (!await waitForRender(current, restoring)) return false;
      }
      return false;
    }
    async function locate(entry: IndexedQuestion, offset: number, restoring = false): Promise<boolean> {
      waitingFor = entry;
      const deadline = Date.now() + (options.maxDurationMs ?? 30000);
      if (match(entry) && await align(entry, offset, restoring)) return true;
      if (!allowed(restoring) || (!restoring && identityChanged)) return false;
      const anchor = findQuestionAnchor(root, entry);
      const currentHint = options.entry(entry.key) ?? entry;
      const position = currentHint.position;
      const records = options.entries?.() ?? [];
      const rank = records.findIndex((record) => sameQuestionSnapshot(record, entry));
      const hints: number[] = [];
      const hint = (top: number) => {
        const value = Math.max(0, Math.min(top, view.height() - view.viewport()));
        if (!hints.some((known) => Math.abs(known - value) <= 2)) hints.push(value);
      };
      if (anchor && anchor.getBoundingClientRect().width > 0) hint(view.top() + anchor.getBoundingClientRect().top - view.edge() - offset);
      const sample = currentHint.positionSample;
      if (sample && sample.width === view.width() && sample.height > 0
        && Math.abs(view.height() - sample.height) > view.viewport() / 2) {
        // Prefix rebasing shifts both height and position. Preserve distance to
        // the end as an extra hint; append/reflow can invalidate it, so keep the
        // original coordinate and exact-identity traversal as fallbacks.
        hint(position + view.height() - sample.height - offset);
      }
      // Cold/width-invalidated directory edges are quick probes, never proof
      // that server history ends. A current sample keeps its direct fast path.
      if (!sample || sample.width !== view.width()) {
        if (rank === 0) hint(0);
        else if (rank === records.length - 1 && rank >= 0) hint(view.height() - view.viewport());
      }
      hint(position - offset);
      for (const top of hints) {
        if (!allowed(restoring) || Date.now() > deadline) return false;
        view.move(top);
        options.refresh();
        if (match(entry) && await align(entry, offset, restoring)) return true;
        const hintDeadline = Math.min(deadline, Date.now() + Math.max(40, settle * 4));
        for (let attempt = 0; attempt < 40 && Date.now() <= hintDeadline; attempt++) {
          if (!await wait(restoring)) return false;
          if (match(entry) && await align(entry, offset, restoring)) return true;
          if (!restoring && identityChanged) return false;
        }
      }
      const ranks = options.mounted().flatMap((question) => {
        const at = records.findIndex((record) => sameQuestionSnapshot(record, question));
        return at < 0 ? [] : [at];
      });
      if (rank >= 0 && ranks.length) {
        const direction = rank < Math.min(...ranks) ? -1 : rank > Math.max(...ranks) ? 1 : 0;
        // On a cold start only the tail may be loaded. If the old coordinate
        // clamped to its end but all known live turns are newer, walk straight
        // to the browser's older-history load boundary.
        const beyondLoadedEnd = !sample && position - offset > view.height() - view.viewport() + 2;
        if (direction && !(direction < 0 && beyondLoadedEnd)
          && await traverse(entry, offset, restoring, direction, deadline)) return true;
      }
      const start = await reachStart(restoring, deadline, entry, offset);
      if (start === 'found') return true;
      if (start === 'failed') return false;
      return traverse(entry, offset, restoring, 1, deadline);
    }
    try {
      if (kind === 'scan') {
        if (await reachStart() === 'top') success = await traverse();
      } else if (requested) {
        const offset = Math.max(view.edge(), options.headerBottom?.() ?? 56) + 16 - view.edge();
        success = await locate({ ...requested }, offset);
      }
    } catch {
      limited = true;
    } finally {
      const failedIdentityChanged = identityChanged;
      const seekDiagnostic = t(
        `（挂载 ${observed} 条，标识候选 ${identityCandidates} 条，预览匹配 ${snapshotMatches} 条，目标出现 ${sightings} 次${alignmentFailure ? `，${alignmentFailure}` : ''}）`,
        ` (${observed} rendered, ${identityCandidates} candidate IDs, ${snapshotMatches} preview matches, ${sightings} sightings${alignmentFailure ? `, ${alignmentFailure}` : ''})`,
      );
      if (valid() && job.restore && (kind === 'scan' || !success)) {
        state({ busy: true, text: t('正在恢复阅读位置…', 'Restoring reading position…') });
        try {
          if (savedAnchor) restoredExactly = await locate(savedAnchor.entry, savedAnchor.offset, true);
          if (!restoredExactly && allowed(true)) { view.move(startTop); await wait(true); }
        } catch { /* Scope may have disappeared while restoring. */ }
      }
      job.release();
      for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) window.removeEventListener(type, interrupted, true);
      readyObserver.disconnect();
      if (readyFrame !== undefined) window.cancelAnimationFrame(readyFrame);
      if (running === job) running = null;
      if (valid()) {
        const seekFailed = kind === 'seek' && !success && !job.cancelled;
        const restored = restoredExactly
          ? t('已恢复阅读位置', 'Reading position restored')
          : t('已返回原位置附近', 'Returned near the original position');
        let ending: string;
        if (job.cancelled) ending = t('已停止', 'Stopped');
        else if (seekFailed) {
          ending = failedIdentityChanged
            ? t('定位失败：该标识对应的预览已变化', 'Could not jump. The question preview changed')
            : t('定位失败：未找到可验证的原消息', 'Could not verify the original question');
          if (job.restore) ending += t('，', '. ') + restored;
          ending += seekDiagnostic;
        } else if (kind === 'seek') ending = t('已定位历史问题', 'Question found');
        else if (limited) ending = t('已达扫描上限，可稍后继续扫描', 'Scan limit reached. Try again later');
        else ending = success ? t('本轮扫描结束', 'Scan complete') : t('扫描未完成', 'Scan incomplete');
        if (job.restore && kind === 'scan') ending += ` · ${restored}`;
        const count = options.count();
        const summary = t(`已识别 ${count} 条`, `${count} found`);
        state({ busy: false, seekFailed, text: `${ending} · ${summary}` });
      }
      complete();
    }
  }
  return {
    scan: () => { seekVersion++; return operate('scan'); },
    async seek(key: string): Promise<void> {
      const entry = options.entry(key);
      if (!entry) return;
      const version = ++seekVersion;
      const snapshot = { ...entry };
      const previous = running;
      if (previous) { interrupt(false); await previous.done; }
      // Coalesce rapid clicks. Manual takeover, route changes and dispose also
      // invalidate queued intent; no old guard may scroll after the next starts.
      if (version === seekVersion && valid()) await operate('seek', key, snapshot);
    },
    cancel,
    get busy() { return running !== null; },
    get canSeek() { return running?.kind === 'seek'; },
    dispose(): void { disposed = true; running?.release?.(); cancel(false); },
  };
}
