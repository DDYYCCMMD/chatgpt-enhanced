import { displayPreview } from './preview.ts';
import { getLanguage, onLanguageChange, t } from '../../shared/language.ts';
import type { PanelLayout } from './layout.ts';
import type { QuestionSummary } from './types.ts';
import type { HistoryState } from './history.ts';
import { isStoredMessageKey, matchingBookmark } from './identity.ts';

const CSS = `
  :host { all: initial; position: fixed; z-index: 1000; font: 13px/1.5 var(--page-font,ui-sans-serif,system-ui,sans-serif);
    color: #202020; --surface: #fff; --hover: #f3f3f3; --selected: #ebebeb; --border: #e5e5e5; --muted: #737373; --focus: #737373; }
  :host([hidden]) { display: none !important; }
  * { box-sizing: border-box; }
  .panel { display: flex; flex-direction: column; max-height: inherit; width: 100%; padding: 8px;
    border: 1px solid var(--border); border-radius: 14px; background: var(--surface); overflow: hidden;
    box-shadow: 0 4px 16px #00000008; }
  header { display: flex; gap: 8px; align-items: center; padding: 2px 4px 10px 8px; flex: none; }
  h2 { margin: 0; font-size: 12px; font-weight: 600; color: var(--muted); }
  button, input { font: inherit; color: inherit; }
  button { cursor: pointer; border: 0; background: transparent; }
  button:focus-visible, input:focus-visible { outline: 2px solid var(--focus); outline-offset: -2px; }
  svg { display: block; width: 16px; height: 16px; flex: none; pointer-events: none; }
  .collapse, .clear { display: grid; place-items: center; flex: none; width: 26px; height: 26px; border-radius: 6px; color: var(--muted); }
  .collapse { margin-left: auto; }
  .collapse:hover, .clear:hover, .expand:hover { background: var(--hover); color: inherit; }
  .search { display: flex; align-items: center; flex: none; margin: 0 4px 8px; padding: 0 7px; gap: 6px; border-radius: 8px; color: var(--muted); background: var(--hover); }
  .search:focus-within { background: var(--hover); }
  input { min-width: 0; width: 100%; height: 32px; border: 0; border-radius: 5px; background: transparent; padding: 0; font-size: 12px; }
  input::placeholder { color: var(--muted); opacity: 1; }
  input::-webkit-search-cancel-button { -webkit-appearance: none; }
  .clear { width: 20px; height: 20px; }
  .clear:disabled { visibility: hidden; }
  .count { color: var(--muted); font-size: 11px; font-variant-numeric: tabular-nums; }
  ol { margin: 0; padding: 0; list-style: none; overflow-y: auto; min-height: 0; flex: 0 1 auto;
    overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #9995 transparent; }
  li + li { margin-top: 2px; }
  .question-row { display: flex; align-items: center; }
  .question { width: 100%; min-width: 0; display: flex; text-align: start; padding: 8px 10px; border-radius: 10px; line-height: 20px; font-weight: 500; transition: background 120ms ease; }
  .question:hover { background: var(--hover); }
  .question[aria-current="true"] { background: var(--selected); }
  .number { display: none; }
  .preview { display: block; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bookmark-toggle, .bookmark-filter { display: flex; align-items: center; justify-content: center; gap: 5px;
    flex: none; border-radius: 7px; color: var(--muted); }
  .bookmark-toggle { width: 28px; height: 30px; }
  .bookmark-filter { align-self: flex-start; min-height: 25px; margin: 0 4px 4px; padding: 0 6px; font-size: 11px; }
  .bookmark-filter svg { width: 13px; height: 13px; }
  .bookmark-toggle:hover, .bookmark-filter:hover, .bookmark-filter[aria-pressed="true"] { background: var(--hover); color: inherit; }
  .bookmark-toggle[aria-pressed="true"] { color: inherit; }
  .bookmark-toggle[aria-pressed="true"] svg, .bookmark-filter[aria-pressed="true"] svg { fill: currentColor; }
  .bookmark-toggle:disabled { opacity: .5; }
  .preview-bookmark { position: absolute; top: 7px; inset-inline-end: 7px; }
  .tooltip:has(.preview-bookmark:not([hidden])) .tooltip-number { margin-inline-end: 28px; }
  .empty { padding: 12px 10px; color: var(--muted); font-size: 12px; }
  .expand { display: grid; place-items: center; width: 36px; height: 36px; color: var(--muted); background: var(--surface); border-radius: 8px; }
  .rail { display: flex; flex-direction: column; max-height: inherit; width: 36px; }
  .rail .expand { flex: none; height: 26px; background: transparent; opacity: 0; }
  .rail:hover .expand, .rail:focus-within .expand { opacity: 1; }
  .rail .expand:hover { background: var(--hover); }
  .ticks { padding: 2px 0; scrollbar-width: none; }
  .ticks::-webkit-scrollbar { display: none; }
  .ticks li + li { margin: 0; }
  .tick { display: grid; place-items: center; width: 36px; height: 12px; padding: 0; border-radius: 3px; }
  .tick::after { content: ''; width: 6px; height: 2px; border-radius: 1px; background: #d1d1d1; }
  .tick[aria-current="true"]::after { width: 24px; background: #171717; }
  .tick:hover::after, .tick:focus-visible::after { width: 24px; background: #555; }
  .tooltip { position: absolute; width: var(--preview-width); border: 1px solid var(--border);
    border-radius: 14px; background: var(--surface); box-shadow: 0 4px 6px -4px #0000001a, 0 12px 28px -8px #00000024; pointer-events: auto; }
  .preview-jump { display: block; width: 100%; padding: 12px 15px; border-radius: 14px; text-align: start; }
  .tooltip-number { display: block; color: inherit; font-size: 13px; font-weight: 600; line-height: 21px;
    margin-bottom: 5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tooltip-text { color: var(--muted); font-size: 12px; font-weight: 400; line-height: 20px; display: -webkit-box;
    -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
  .footer { flex: none; padding: 8px 4px 2px; margin-top: 8px; border-top: 1px solid #8882; }
  .scan-history { display: flex; align-items: center; justify-content: center; gap: 7px; width: 100%; min-height: 32px; border-radius: 8px;
    color: var(--muted); font-size: 12px; background: var(--hover); }
  .scan-history:hover { color: inherit; background: var(--selected); }
  .scan-status { font-size: 11px; color: var(--muted); line-height: 17px; padding: 7px 3px 0; overflow-wrap: anywhere; }
  .rail :is(.scan-rail, .bookmark-rail) { display: grid; place-items: center; height: 26px; width: 36px; flex: none; border-radius: 6px; color: var(--muted); opacity: 0; }
  .rail:is(:hover, :focus-within) :is(.scan-rail, .bookmark-rail), .scan-rail[data-busy="true"], .scan-rail[data-error="true"],
  .bookmark-rail[aria-pressed="true"] { opacity: 1; }
  .bookmark-rail[aria-pressed="true"] svg { fill: currentColor; }
  .scan-rail:hover, .bookmark-rail:hover { background: var(--hover); color: inherit; }
  .tick:disabled, .question:disabled { cursor: progress; opacity: .65; }
  .control-hint { position: absolute; max-width: 240px; width: max-content; padding: 7px 10px;
    border: 1px solid #8882; border-radius: 8px; color: inherit; background: var(--surface);
    box-shadow: 0 4px 16px #00000012; font: inherit; font-size: 12px; line-height: 18px; pointer-events: none; }
  [hidden] { display: none !important; }
  :host([data-theme="dark"]) { color: #ececec; --surface: #2f2f2f; --hover: #3a3a3a; --selected: #424242; --border: #424242; --muted: #aaa; --focus: #aaa; }
  :host([data-theme="dark"]) .tick::after { background: #555; }
  :host([data-theme="dark"]) .tick[aria-current="true"]::after,
  :host([data-theme="dark"]) .tick:hover::after, :host([data-theme="dark"]) .tick:focus-visible::after { background: #d4d4d4; }
  @supports (corner-shape: squircle) { .panel, .tooltip, .preview-jump, .question, .control-hint { corner-shape: squircle; } }
  @media (prefers-reduced-motion: reduce) { .question { transition: none; } }
`;

function icon(document: Document, path: string): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '1.6');
  svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'path'); line.setAttribute('d', path);
  svg.append(line); return svg;
}
const SIDEBAR_ICON = 'M9 4v16M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z';
const BOOKMARK_ICON = 'm12 3 2.8 5.7 6.3.9-4.6 4.4 1.1 6.3-5.6-3-5.6 3 1.1-6.3L3 9.6l6.2-.9Z';

export function createQuestionPanel(document: Document, onJump: (key: string, fromBookmark?: boolean) => void,
  onCollapse: () => void, onScan: () => void, onBookmark: (key: string, fromBookmark: boolean) => void) {
  const host = document.createElement('div');
  host.setAttribute('data-cge-question-navigation', '');
  host.hidden = true;
  const shadow = host.attachShadow({ mode: 'open' });
  const controlHint = document.createElement('div'); controlHint.className = 'control-hint'; controlHint.id = 'navigation-control-hint';
  controlHint.setAttribute('role', 'tooltip'); controlHint.hidden = true;
  let hintTrigger: HTMLButtonElement | null = null;
  function hideHint(): void { controlHint.hidden = true; hintTrigger?.removeAttribute('aria-describedby'); hintTrigger = null; }
  function attachHint(button: HTMLButtonElement): void {
    const show = () => {
      hideHint(); if (host.hidden) return;
      const rect = button.getBoundingClientRect(), box = host.getBoundingClientRect();
      controlHint.textContent = button.dataset.hint ?? button.getAttribute('aria-label') ?? '';
      controlHint.style.left = `${Math.max(-box.left + 8, Math.min(rect.left - box.left, document.defaultView!.innerWidth - box.left - 248))}px`;
      controlHint.style.top = `${Math.max(0, rect.bottom - box.top + 6)}px`;
      controlHint.hidden = false; button.setAttribute('aria-describedby', controlHint.id); hintTrigger = button;
    };
    button.addEventListener('pointerenter', show); button.addEventListener('pointerleave', hideHint);
    button.addEventListener('focus', show); button.addEventListener('blur', hideHint);
    button.addEventListener('click', hideHint);
  }
  const style = document.createElement('style'); style.textContent = CSS;
  const panel = document.createElement('section'); panel.className = 'panel'; panel.setAttribute('role', 'navigation');
  const header = document.createElement('header');
  const title = document.createElement('h2');
  const collapse = document.createElement('button'); collapse.className = 'collapse'; collapse.type = 'button';
  collapse.append(icon(document, SIDEBAR_ICON));
  collapse.setAttribute('aria-expanded', 'true'); collapse.setAttribute('aria-controls', 'question-panel');
  panel.id = 'question-panel';
  collapse.addEventListener('click', onCollapse);
  const search = document.createElement('div'); search.className = 'search';
  const input = document.createElement('input'); input.type = 'search';
  const clear = document.createElement('button'); clear.type = 'button'; clear.className = 'clear';
  clear.append(icon(document, 'm7 7 10 10M17 7 7 17'));
  const count = document.createElement('span'); count.className = 'count'; count.setAttribute('aria-live', 'polite');
  const bookmarkFilter = document.createElement('button'); bookmarkFilter.type = 'button'; bookmarkFilter.className = 'bookmark-filter';
  const bookmarkLabel = document.createTextNode('');
  bookmarkFilter.append(icon(document, BOOKMARK_ICON), bookmarkLabel);
  bookmarkFilter.setAttribute('aria-pressed', 'false'); bookmarkFilter.hidden = true;
  const bookmarkRail = document.createElement('button'); bookmarkRail.type = 'button'; bookmarkRail.className = 'bookmark-rail';
  bookmarkRail.append(icon(document, BOOKMARK_ICON));
  bookmarkRail.setAttribute('aria-pressed', 'false'); bookmarkRail.hidden = true;
  header.append(title, count, collapse);
  const list = document.createElement('ol');
  const rail = document.createElement('nav'); rail.className = 'rail';
  const ticks = document.createElement('ol'); ticks.className = 'ticks';
  const tooltip = document.createElement('div'); tooltip.className = 'tooltip'; tooltip.id = 'question-preview'; tooltip.setAttribute('role', 'group'); tooltip.hidden = true;
  const tooltipNumber = document.createElement('div'); tooltipNumber.className = 'tooltip-number';
  const tooltipText = document.createElement('div'); tooltipText.className = 'tooltip-text';
  const previewJump = document.createElement('button'); previewJump.type = 'button'; previewJump.className = 'preview-jump';
  const previewBookmark = document.createElement('button'); previewBookmark.type = 'button'; previewBookmark.className = 'bookmark-toggle preview-bookmark';
  previewBookmark.append(icon(document, BOOKMARK_ICON)); previewBookmark.hidden = true;
  previewJump.append(tooltipNumber, tooltipText); tooltip.append(previewJump, previewBookmark);
  const expand = document.createElement('button'); expand.type = 'button'; expand.className = 'expand'; expand.append(icon(document, SIDEBAR_ICON));
  expand.setAttribute('aria-expanded', 'false'); expand.setAttribute('aria-controls', 'question-panel');
  expand.addEventListener('click', onCollapse);
  const footer = document.createElement('div'); footer.className = 'footer';
  const scan = document.createElement('button'); scan.type = 'button'; scan.className = 'scan-history';
  scan.append(icon(document, 'M4 8V4m0 0h4M4 4l4 4M5 14a7 7 0 1 0 2-8M12 8v5l3 2'));
  const scanLabel = document.createElement('span'); scan.append(scanLabel);
  scan.addEventListener('click', onScan);
  const scanStatus = document.createElement('div'); scanStatus.className = 'scan-status'; scanStatus.setAttribute('role', 'status'); scanStatus.setAttribute('aria-live', 'polite');
  const scanRail = document.createElement('button'); scanRail.type = 'button'; scanRail.className = 'scan-rail';
  scanRail.append(icon(document, 'M4 8V4m0 0h4M4 4l4 4M5 14a7 7 0 1 0 2-8M12 8v5l3 2'));
  scanRail.addEventListener('click', onScan);
  let questions: readonly QuestionSummary[] = [];
  let bookmarks: readonly QuestionSummary[] = [];
  let bookmarksReady = false;
  let onlyBookmarks = false;
  let mountedCount = 0;
  let busy = false;
  let canSeek = false;
  let active: string | null = null;
  let collapsed = true;
  panel.hidden = true;
  collapse.setAttribute('aria-expanded', 'false');
  host.dataset.mode = 'rail';
  let previewWidth = 0;
  let layoutHeight = 0;
  let previewTrigger: HTMLButtonElement | null = null;
  let previewDestination: { key: string; fromBookmark: boolean } | null = null;
  let hideTimer: number | undefined;
  const buttons = new Map<string, HTMLButtonElement>();
  const tickButtons = new Map<string, HTMLButtonElement>();
  const bookmarkButtons = new Map<string, HTMLButtonElement>();
  function hidePreview(): void {
    document.defaultView!.clearTimeout(hideTimer); hideTimer = undefined; previewDestination = null;
    tooltip.hidden = true; tooltipNumber.textContent = ''; tooltipText.textContent = '';
    previewTrigger?.removeAttribute('aria-describedby'); previewTrigger = null;
  }
  function deferHide(): void { document.defaultView!.clearTimeout(hideTimer); hideTimer = document.defaultView!.setTimeout(hidePreview, 150); }
  const keepPreview = () => { document.defaultView!.clearTimeout(hideTimer); hideTimer = undefined; };
  tooltip.addEventListener('pointerenter', keepPreview); tooltip.addEventListener('pointerleave', deferHide);
  tooltip.addEventListener('focusin', keepPreview); tooltip.addEventListener('focusout', deferHide);
  previewJump.addEventListener('click', () => {
    const destination = previewDestination;
    hidePreview();
    if (destination && (!busy || canSeek)) onJump(destination.key, destination.fromBookmark);
  });
  previewBookmark.addEventListener('click', () => {
    const destination = previewDestination;
    if (destination && (!busy || canSeek)) onBookmark(destination.key, destination.fromBookmark);
  });
  const outside = (event: Event) => { if (!event.composedPath().includes(host)) { hidePreview(); hideHint(); } };
  document.addEventListener('pointerdown', outside);
  function questionLabel(question: QuestionSummary): string {
    const missing = question.missingFromScan ? t('（完整扫描未找到）', ' (missing from last full scan)') : '';
    const preview = displayPreview(question);
    return t(`问题 ${question.order}：${preview}`, `Question ${question.order}: ${preview}`) + missing;
  }

  function showPreview(button: HTMLButtonElement, question: QuestionSummary, bookmarkKey?: string): void {
    hidePreview();
    if (host.hidden || previewWidth < 120 || (busy && !canSeek)) return;
    previewDestination = { key: bookmarkKey ?? question.key, fromBookmark: bookmarkKey !== undefined };
    const saved = bookmarkKey !== undefined || !!matchingBookmark(question, bookmarks);
    previewBookmark.hidden = !bookmarksReady || !(saved || (isStoredMessageKey(question.key) && !question.missingFromScan));
    previewBookmark.setAttribute('aria-pressed', String(saved));
    const preview = displayPreview(question);
    previewBookmark.setAttribute('aria-label', t(`书签：${preview}`, `Bookmark: ${preview}`));
    tooltipNumber.textContent = preview;
    tooltipText.textContent = question.missingFromScan ? t('最近一次完整扫描未找到这条缓存记录。', 'Question missing from the last full scan.')
      : question.placeholder ? preview : question.tooltip;
    previewJump.setAttribute('aria-label', t(`跳转到问题 ${question.order}：${preview}`, `Jump to question ${question.order}: ${preview}`));
    tooltip.style.left = collapsed ? '42px' : '0';
    tooltip.style.top = `${Math.max(0, Math.min(layoutHeight - 130, button.getBoundingClientRect().top - host.getBoundingClientRect().top - 12))}px`;
    tooltip.hidden = false; button.setAttribute('aria-describedby', tooltip.id); previewTrigger = button;
  }
  function render(): void {
    const fromPreview = shadow.activeElement === previewBookmark;
    const focusedElement = fromPreview ? previewTrigger : shadow.activeElement as HTMLElement | null;
    const focused = focusedElement?.dataset.questionKey;
    const tickFocused = focusedElement?.classList.contains('tick');
    const bookmarkFocused = !fromPreview && focusedElement?.classList.contains('bookmark-toggle');
    hidePreview();
    buttons.clear();
    tickButtons.clear();
    bookmarkButtons.clear();
    const rows = onlyBookmarks
      ? bookmarks.map((bookmark) => ({ question: matchingBookmark(bookmark, questions) ?? bookmark, bookmark }))
      : questions.map((question) => ({ question, bookmark: matchingBookmark(question, bookmarks) }));
    const tickFragment = document.createDocumentFragment();
    for (const { question, bookmark } of rows) {
      const item = document.createElement('li');
      const bookmarkKey = onlyBookmarks ? bookmark?.key : undefined;
      const tick = document.createElement('button'); tick.type = 'button'; tick.className = 'tick';
      tick.dataset.questionKey = question.key; tick.disabled = busy && !canSeek;
      tick.setAttribute('aria-label', questionLabel(question));
      tick.setAttribute('aria-current', String(question.key === active));
      tick.addEventListener('pointerenter', () => showPreview(tick, question, bookmarkKey));
      tick.addEventListener('pointerleave', deferHide);
      tick.addEventListener('focus', () => showPreview(tick, question, bookmarkKey));
      tick.addEventListener('blur', deferHide);
      tick.addEventListener('click', () => { hidePreview(); onJump(bookmarkKey ?? question.key, bookmarkKey !== undefined); });
      item.append(tick); tickFragment.append(item); tickButtons.set(question.key, tick);
    }
    ticks.replaceChildren(tickFragment);
    const query = input.value.trim().toLocaleLowerCase();
    const filtered = rows.filter(({ question }) => (question.placeholder ? displayPreview(question) : question.searchText).toLocaleLowerCase().includes(query));
    const fragment = document.createDocumentFragment();
    for (const { question, bookmark } of filtered) {
      const item = document.createElement('li'); item.className = 'question-row';
      const bookmarkKey = onlyBookmarks ? bookmark?.key : undefined;
      const button = document.createElement('button'); button.type = 'button'; button.className = 'question';
      button.dataset.questionKey = question.key; button.disabled = busy && !canSeek;
      button.setAttribute('aria-label', questionLabel(question));
      button.setAttribute('aria-current', String(question.key === active));
      const number = document.createElement('span'); number.className = 'number'; number.textContent = `${question.order}.`;
      number.setAttribute('aria-hidden', 'true');
      const preview = document.createElement('span'); preview.className = 'preview'; preview.textContent = displayPreview(question);
      button.append(number, preview);
      button.addEventListener('pointerenter', () => showPreview(button, question, bookmarkKey));
      button.addEventListener('pointerleave', deferHide);
      button.addEventListener('focus', () => showPreview(button, question, bookmarkKey));
      button.addEventListener('blur', deferHide);
      button.addEventListener('click', () => { hidePreview(); onJump(bookmarkKey ?? question.key, bookmarkKey !== undefined); });
      item.append(button);
      if (bookmarksReady && (bookmark || (isStoredMessageKey(question.key) && !question.missingFromScan))) {
        const toggle = document.createElement('button');
        toggle.type = 'button'; toggle.className = 'bookmark-toggle'; toggle.dataset.questionKey = question.key;
        toggle.append(icon(document, BOOKMARK_ICON));
        toggle.setAttribute('aria-label', t(`书签：${preview.textContent}`, `Bookmark: ${preview.textContent}`));
        toggle.setAttribute('aria-pressed', String(!!bookmark)); toggle.disabled = busy && !canSeek;
        toggle.addEventListener('click', () => onBookmark(bookmarkKey ?? question.key, bookmarkKey !== undefined));
        item.append(toggle); bookmarkButtons.set(question.key, toggle);
      }
      fragment.append(item); buttons.set(question.key, button);
    }
    if (!filtered.length) {
      const empty = document.createElement('li'); empty.className = 'empty';
      empty.textContent = onlyBookmarks ? query ? t('没有匹配的书签', 'No matching bookmarks') : t('还没有收藏问题', 'No bookmarks yet')
        : query ? t('没有匹配的问题', 'No matching questions') : t('当前没有已渲染的用户问题', 'No questions on this page yet');
      fragment.append(empty);
    }
    list.replaceChildren(fragment);
    const label = onlyBookmarks ? t('书签', 'Bookmarks') : t('已识别问题', 'Questions');
    count.textContent = query ? `${filtered.length} / ${rows.length}` : String(rows.length);
    count.setAttribute('aria-label', t(
      query ? `匹配 ${filtered.length} 条，共 ${rows.length} 条${label}` : `${rows.length} 条${label}`,
      `${label}: ${count.textContent}`,
    ));
    count.title = t(`已识别 ${questions.length} 条，当前挂载 ${mountedCount} 条`, `${questions.length} found, ${mountedCount} on page`);
    clear.disabled = input.value.length === 0;
    if (focused) {
      const restore = bookmarkFocused ? bookmarkButtons.get(focused) ?? bookmarkFilter
        : (tickFocused ? tickButtons : buttons).get(focused) ?? (fromPreview ? collapsed ? bookmarkRail : bookmarkFilter : undefined);
      restore?.focus({ preventScroll: true });
    }
  }
  function updateExpandHint(): void {
    expand.dataset.hint = expand.disabled
      ? t('左侧空间不足以展开列表，请收起 ChatGPT 侧边栏或放大窗口', 'Collapse the sidebar or widen the window to show the list')
      : t('展开问题导航', 'Expand navigation');
  }

  function updateScanLabel(error = ''): void {
    const stop = t('停止并返回原位置', 'Stop and return');
    scanLabel.textContent = busy ? stop : t('扫描历史问题', 'Scan history');
    scanRail.setAttribute('aria-label', scanLabel.textContent);
    scanRail.dataset.hint = busy ? stop : error || t('扫描历史问题，结束后返回原阅读位置', 'Scan history and return to this position');
    scanRail.dataset.error = String(Boolean(error));
  }

  function localize(): void {
    hideHint();
    host.lang = getLanguage();
    panel.setAttribute('aria-label', t('会话问题导航', 'Chat navigation'));
    title.textContent = t('本次对话', 'This chat');
    input.placeholder = t('搜索问题', 'Search questions');
    input.setAttribute('aria-label', t('搜索当前会话的问题', 'Search questions in this chat'));
    bookmarkLabel.data = t('只看书签', 'Bookmarks only');
    for (const [button, label] of [
      [collapse, t('收起问题导航', 'Collapse navigation')],
      [clear, t('清除搜索', 'Clear search')],
      [bookmarkRail, bookmarkLabel.data],
      [expand, t('展开问题导航', 'Expand navigation')],
    ] as const) {
      button.setAttribute('aria-label', label);
      button.dataset.hint = label;
    }
    for (const node of [list, ticks]) node.setAttribute('aria-label', t('当前会话已识别的问题', 'Questions in this chat'));
    rail.setAttribute('aria-label', t('问题刻度导航', 'Question ticks'));
    tooltip.setAttribute('aria-label', t('历史问题预览', 'Question preview'));
    updateExpandHint();
    updateScanLabel();
    scanStatus.textContent = '';
  }

  function toggleBookmarkFilter(): void {
    onlyBookmarks = !onlyBookmarks;
    for (const button of [bookmarkFilter, bookmarkRail]) button.setAttribute('aria-pressed', String(onlyBookmarks));
    list.scrollTop = 0;
    ticks.scrollTop = 0;
    render();
  }
  bookmarkFilter.addEventListener('click', toggleBookmarkFilter);
  bookmarkRail.addEventListener('click', toggleBookmarkFilter);
  input.addEventListener('input', render);
  clear.addEventListener('click', () => { input.value = ''; render(); input.focus(); });
  ticks.addEventListener('scroll', hidePreview);
  list.addEventListener('scroll', hidePreview);
  shadow.addEventListener('keydown', (event) => { if ((event as KeyboardEvent).key === 'Escape') { hidePreview(); hideHint(); } });
  search.append(icon(document, 'm16 16 4 4M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z'), input, clear);
  footer.append(scan, scanStatus); panel.append(header, search, bookmarkFilter, list, footer);
  rail.append(expand, scanRail, bookmarkRail, ticks);
  for (const button of [collapse, expand, clear, scanRail, bookmarkRail]) attachHint(button);
  localize();
  const stopLanguage = onLanguageChange(() => { localize(); render(); });
  shadow.append(style, panel, rail, tooltip, controlHint); document.body.append(host);
  return {
    host,
    setQuestions(next: readonly QuestionSummary[], resetSearch = false, mounted = next.length): void {
      questions = next; mountedCount = mounted;
      if (resetSearch) { input.value = ''; active = null; }
      render();
    },
    setBookmarks(next: readonly QuestionSummary[], ready: boolean): void {
      bookmarks = next; bookmarksReady = ready;
      if (!ready) onlyBookmarks = false;
      for (const button of [bookmarkFilter, bookmarkRail]) {
        button.hidden = !ready; button.setAttribute('aria-pressed', String(onlyBookmarks));
      }
      render();
    },
    setHistoryState(state: HistoryState): void {
      busy = state.busy;
      canSeek = state.canSeek === true;
      scanStatus.textContent = state.text;
      scanRail.dataset.busy = String(busy);
      hideHint();
      updateScanLabel(state.seekFailed ? state.text : '');
      panel.setAttribute('aria-busy', String(busy));
      if (busy) hidePreview();
      for (const button of [...buttons.values(), ...tickButtons.values(), ...bookmarkButtons.values()]) button.disabled = busy && !canSeek;
    },
    setActive(key: string | null): void {
      active = key;
      for (const [id, button] of buttons) button.setAttribute('aria-current', String(id === key));
      for (const [id, button] of tickButtons) button.setAttribute('aria-current', String(id === key));
      const tick = key ? tickButtons.get(key) : null;
      if (collapsed && tick) {
        const box = tick.getBoundingClientRect(); const viewport = ticks.getBoundingClientRect();
        if (box.top < viewport.top) ticks.scrollTop -= viewport.top - box.top;
        else if (box.bottom > viewport.bottom) ticks.scrollTop += box.bottom - viewport.bottom;
      }
    },
    setCollapsed(value: boolean): void {
      const restoreFocus = shadow.activeElement === collapse || shadow.activeElement === expand;
      hidePreview(); hideHint();
      collapsed = value; panel.hidden = value; rail.hidden = !value; host.dataset.mode = value ? 'rail' : 'list';
      collapse.setAttribute('aria-expanded', String(!value)); expand.setAttribute('aria-expanded', String(!value));
      if (restoreFocus) (value ? expand : collapse).focus({ preventScroll: true });
    },
    isCollapsed: () => collapsed,
    setLayout(layout: PanelLayout): void {
      hidePreview(); hideHint();
      host.hidden = !layout.visible;
      const viewportWidth = document.defaultView!.innerWidth;
      previewWidth = collapsed ? Math.max(0, Math.min(340, viewportWidth - layout.left - 42 - 16)) : layout.width;
      layoutHeight = layout.height;
      expand.disabled = layout.gutter < 200;
      updateExpandHint();
      host.style.setProperty('--preview-width', `${previewWidth}px`);
      host.style.left = `${Math.round(layout.left)}px`; host.style.top = `${Math.round(layout.top)}px`;
      host.style.width = `${Math.round(layout.width)}px`; host.style.maxHeight = `${Math.round(layout.height)}px`;
    },
    setTheme(dark: boolean): void { host.dataset.theme = dark ? 'dark' : 'light'; },
    setFontFamily(family: string): void { if (family) host.style.setProperty('--page-font', family); },
    dispose(): void { stopLanguage(); hidePreview(); hideHint(); document.removeEventListener('pointerdown', outside); questions = []; bookmarks = []; input.value = ''; buttons.clear(); tickButtons.clear(); bookmarkButtons.clear(); list.replaceChildren(); ticks.replaceChildren(); host.remove(); },
  };
}
