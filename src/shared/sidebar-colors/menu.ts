import { getLanguage, onLanguageChange, t } from '../language.ts';
import { COLORS, colorLabel, COLOR_RGB, colorToHex, parseHexColor } from './palette.ts';
import type { Color } from './palette.ts';
import { colorSwatch, createFavoriteEditor } from './favorites.ts';

const MENU_CSS = `
  :host { all: initial; color-scheme: light dark; font: 13px/1.5 var(--page-font, ui-sans-serif, system-ui, sans-serif);
    --surface: #fff; --hover: #f3f3f3; --border: #e5e5e5; --muted: #737373; --text: #202020; }
  .menu { box-sizing: border-box; position: fixed; z-index: 2147483647; width: 208px;
    max-width: calc(100vw - 16px); max-height: calc(100vh - 16px); overflow-y: auto;
    padding: 6px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface);
    color: var(--text); box-shadow: 0 4px 6px -4px #0000001a, 0 12px 28px -8px #00000024; }
  h2 { margin: 6px 10px 8px; color: var(--muted); font-size: 11px; font-weight: 600; }
  button { box-sizing: border-box; display: flex; align-items: center; gap: 10px; width: 100%;
    padding: 7px 10px; border: 0; border-radius: 8px; color: inherit; background: transparent;
    text-align: start; font: inherit; font-weight: 500; cursor: pointer; }
  button:hover, button:is([aria-checked="true"], [aria-current="true"]) { background: var(--hover); }
  button:focus-visible { outline: 2px solid var(--muted); outline-offset: -2px; }
  button[data-color="default"] { margin-top: 10px; position: relative; }
  button[data-color="default"]::before { content: ''; position: absolute; top: -5px; inset-inline: 8px; height: 1px; background: var(--border); }
  button[data-color="default"] .swatch { box-sizing: border-box; border: 1px solid var(--muted); }
  button:is([aria-checked="true"], [aria-current="true"])::after { content: '✓'; margin-inline-start: auto; }
  .swatch { display: inline-block; width: 12px; height: 12px; border-radius: 50%; flex: none; }
  button:disabled { opacity: .55; cursor: default; }
  .favorite-group { margin-bottom: 5px; padding-bottom: 5px; border-bottom: 1px solid var(--border); }
  .favorite-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .favorite-empty { margin: 6px 0; color: var(--muted); }
  .favorite-row { display: flex; flex-wrap: wrap; gap: 4px; padding: 4px 0; border-bottom: 1px solid var(--border); }
  .favorite-row > div, .favorite-editor label > span { display: flex; min-width: 0; gap: 7px; align-items: center; }
  .favorite-row > div { width: 100%; font-weight: 600; }
  .favorite-row > div > span:last-child { overflow-wrap: anywhere; }
  .favorite-row button { width: auto; padding: 4px 8px; color: var(--muted); font-size: 12px; }
  .save-favorite { margin-top: 4px; padding-inline: 4px; color: var(--muted); font-size: 12px; }
  [data-color="custom"] .swatch { background: conic-gradient(#f04458, #f4bc32, #16b788, #3277e9, #a65ad7, #f04458); }
  ${COLORS.map((color) => `[data-color="${color}"] .swatch { background: rgb(${COLOR_RGB[color]}); }`).join('\n')}
  [hidden] { display: none !important; }
  .editor { padding: 2px 8px 6px; }
  .fields { display: grid; grid-template-columns: 40px minmax(0, 1fr); align-items: end; gap: 8px; }
  .fields label { display: block; font-size: 11px; color: var(--muted); }
  input { box-sizing: border-box; width: 100%; height: 34px; margin-top: 4px;
    border: 1px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text); }
  input[type="color"] { padding: 3px; cursor: pointer; }
  input[type="color"]::-webkit-color-swatch-wrapper { padding: 1px; }
  input[type="color"]::-webkit-color-swatch { border: 0; border-radius: 4px; }
  input[type="text"] { padding-inline: 8px; font: inherit; font-variant-numeric: tabular-nums; }
  input:focus-visible { outline: 2px solid var(--muted); outline-offset: 1px; }
  .actions { display: flex; justify-content: end; gap: 6px; margin-top: 10px; }
  .actions button { width: auto; justify-content: center; }
  .actions button[type="submit"] { background: var(--text); color: var(--surface); }
  .actions button[type="submit"]:hover { opacity: .85; }
  [role="status"] { margin: 7px; font-size: 12px; }
  :host([data-theme="dark"]) { --surface: #2f2f2f; --hover: #3a3a3a; --border: #424242; --muted: #aaa; --text: #ececec; }
  @supports (corner-shape: squircle) { .menu, button { corner-shape: squircle; } }
`;

export interface MenuOptions {
  anchor: HTMLElement;
  label?: string;
  x: number;
  y: number;
  selected: Color | undefined;
  onSelect: (color: Color | null) => Promise<void>;
}

export function createColorMenu(document: Document, window: Window) {
  let host: HTMLElement | undefined;
  let removeListeners: (() => void) | undefined;
  let anchor: HTMLElement | undefined;

  function close(restoreFocus = false): void {
    removeListeners?.();
    removeListeners = undefined;
    host?.remove();
    host = undefined;
    if (restoreFocus && anchor?.isConnected) anchor.focus({ preventScroll: true });
    anchor = undefined;
  }

  function open(options: MenuOptions): void {
    close();
    anchor = options.anchor;
    host = document.createElement('div');
    host.lang = getLanguage();
    host.setAttribute('data-cge-color-menu', '');
    // A fixed host escapes native sidebar clipping and establishes a stacking context.
    host.style.cssText = 'position:fixed;inset:0 auto auto 0;z-index:2147483647;';
    const font = window.getComputedStyle(document.body).fontFamily;
    if (font) host.style.setProperty('--page-font', font);
    const dark = document.documentElement.matches('.dark, [data-theme="dark"]')
      || (!document.documentElement.matches('.light, [data-theme="light"]') && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
    host.setAttribute('data-theme', dark ? 'dark' : 'light');
    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = MENU_CSS;
    const menu = document.createElement('div');
    menu.className = 'menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', options.label ?? t('项目颜色', 'Project color'));
    const title = document.createElement('h2');
    title.textContent = options.label ?? t('项目颜色', 'Project color');
    menu.append(title);
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.hidden = true;
    const openedHost = host;
    const choices = document.createElement('div');
    const favoriteGroup = document.createElement('div');
    favoriteGroup.className = 'favorite-group';
    favoriteGroup.hidden = true;
    choices.append(favoriteGroup);
    const editor = document.createElement('form');
    editor.className = 'editor';
    editor.hidden = true;
    const fields = document.createElement('div');
    fields.className = 'fields';
    const picker = document.createElement('input');
    picker.type = 'color';
    const hex = document.createElement('input');
    hex.type = 'text';
    hex.autocomplete = 'off';
    hex.spellcheck = false;
    hex.placeholder = '#RRGGBB';
    for (const [labelText, input] of [[t('颜色', 'Color'), picker], [t('HEX 色值', 'Hex color'), hex]] as const) {
      const label = document.createElement('label');
      label.append(labelText, input);
      fields.append(label);
    }
    const actions = document.createElement('div');
    actions.className = 'actions';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = t('取消', 'Cancel');
    const apply = document.createElement('button');
    apply.type = 'submit';
    apply.textContent = t('应用', 'Apply');
    actions.append(cancel, apply);
    const saveFavorite = document.createElement('button');
    saveFavorite.type = 'button';
    saveFavorite.className = 'save-favorite';
    saveFavorite.textContent = t('保存为常用色…', 'Save as favorite…');
    editor.append(fields, actions, saveFavorite);
    const selectedCustom = parseHexColor(options.selected);
    const customButton = document.createElement('button');
    const manageFavorites = document.createElement('button');
    manageFavorites.type = 'button';
    manageFavorites.setAttribute('role', 'menuitem');
    manageFavorites.setAttribute('aria-haspopup', 'dialog');
    manageFavorites.textContent = t('管理常用色…', 'Manage favorites…');
    let saving = false;
    const favorites = createFavoriteEditor(document, {
      onChange: (entries) => {
        favoriteGroup.replaceChildren();
        favoriteGroup.hidden = entries.length === 0;
        if (!entries.length) return;
        const heading = document.createElement('h2');
        heading.textContent = t('常用色', 'Favorites');
        favoriteGroup.append(heading);
        for (const entry of entries) {
          const button = document.createElement('button');
          button.type = 'button';
          button.setAttribute('role', 'menuitem');
          button.title = entry.name;
          button.disabled = saving;
          if (selectedCustom === entry.color) button.setAttribute('aria-current', 'true');
          const name = document.createElement('span');
          name.className = 'favorite-name';
          name.textContent = entry.name;
          button.append(colorSwatch(document, entry.color), name);
          button.addEventListener('click', () => save(entry.color));
          favoriteGroup.append(button);
        }
      },
      onResize: () => position(),
      report,
      back: () => { showView('menu'); manageFavorites.focus({ preventScroll: true }); },
      editColor: () => showColorEditor(),
      cancelSave: () => { showView('color'); saveFavorite.focus({ preventScroll: true }); },
    });

    function report(message: string): void {
      status.hidden = !message;
      status.textContent = message;
      position();
    }

    function setSelecting(disabled: boolean): void {
      for (const control of [
        ...choices.querySelectorAll('button'), ...editor.querySelectorAll<HTMLButtonElement | HTMLInputElement>('input, button'),
      ]) control.disabled = disabled;
    }

    function save(color: Color | null): void {
      if (saving) return;
      saving = true;
      setSelecting(true);
      void options.onSelect(color).then(() => {
        if (host === openedHost) close(true);
      }).catch(() => {
        if (host !== openedHost) return;
        saving = false;
        setSelecting(false);
        report(t('保存颜色失败，请重试。', 'Could not save color. Please try again.'));
      });
    }

    function showView(view: 'menu' | 'color' | 'favorites'): void {
      choices.hidden = view !== 'menu';
      editor.hidden = view !== 'color';
      favorites.panel.hidden = view !== 'favorites';
      const label = view === 'color' ? t('自定义颜色', 'Custom color') : view === 'favorites' ? t('常用色', 'Favorite colors') : options.label ?? t('项目颜色', 'Project color');
      menu.setAttribute('role', view === 'menu' ? 'menu' : 'dialog');
      menu.setAttribute('aria-label', label);
      title.textContent = label;
      report('');
    }

    function showColorEditor(): void {
      hex.removeAttribute('aria-invalid');
      const initial = colorToHex(options.selected ?? 'blue');
      picker.value = initial;
      hex.value = initial;
      showView('color');
      hex.focus();
      hex.select();
    }

    for (const color of [...COLORS, 'custom' as const, null]) {
      const button = color === 'custom' ? customButton : document.createElement('button');
      button.type = 'button';
      button.dataset.color = color ?? 'default';
      const swatch = colorSwatch(document);
      let label: string;
      if (color === 'custom') {
        button.setAttribute('role', 'menuitem');
        button.setAttribute('aria-haspopup', 'dialog');
        if (selectedCustom) {
          swatch.style.background = selectedCustom;
          button.setAttribute('aria-current', 'true');
        }
        label = selectedCustom ? t(`自定义颜色 ${selectedCustom.toUpperCase()}`, `Custom color ${selectedCustom.toUpperCase()}`) : t('自定义颜色…', 'Custom color…');
        button.addEventListener('click', showColorEditor);
      } else {
        button.setAttribute('role', 'menuitemradio');
        button.setAttribute('aria-checked', String((options.selected ?? null) === color));
        label = color ? colorLabel(color) : t('恢复默认颜色', 'Reset to default');
        button.addEventListener('click', () => save(color));
      }
      button.append(swatch, document.createTextNode(label));
      if (color === null) choices.append(manageFavorites);
      choices.append(button);
    }
    const clearEditorError = (): void => {
      hex.removeAttribute('aria-invalid');
      if (!status.hidden) { status.hidden = true; position(); }
    };
    picker.addEventListener('input', () => { hex.value = picker.value; clearEditorError(); });
    hex.addEventListener('input', () => {
      const color = parseHexColor(hex.value.trim());
      if (color) picker.value = color;
      clearEditorError();
    });
    cancel.addEventListener('click', () => { showView('menu'); customButton.focus({ preventScroll: true }); });
    function readColor() {
      const color = parseHexColor(hex.value.trim());
      if (!color) {
        hex.setAttribute('aria-invalid', 'true');
        report(t('请输入六位 HEX 色值，例如 #3366CC。', 'Enter a six-digit hex color, such as #3366CC.'));
        hex.focus();
      }
      return color;
    }
    editor.addEventListener('submit', (event) => {
      event.preventDefault();
      const color = readColor();
      if (color) save(color);
    });
    saveFavorite.addEventListener('click', () => {
      const color = readColor();
      if (!color) return;
      showView('favorites');
      favorites.showName(color);
    });
    manageFavorites.addEventListener('click', () => {
      showView('favorites');
      favorites.showManage();
    });
    menu.append(choices, editor, favorites.panel, status);
    shadow.append(style, menu);
    document.body.append(host);
    const position = (): void => {
      const bounds = menu.getBoundingClientRect();
      menu.style.left = `${Math.max(8, Math.min(options.x, window.innerWidth - bounds.width - 8))}px`;
      menu.style.top = `${Math.max(8, Math.min(options.y, window.innerHeight - bounds.height - 8))}px`;
    };
    position();
    favorites.load();
    const outside = (event: Event): void => {
      if (!event.composedPath().includes(openedHost)) close();
    };
    const keydown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close(true);
      } else if (choices.hidden) {
        // Keep Tab inside the active dialog while inputs handle their own keys.
        if (event.key !== 'Tab') return;
        const controls = [...menu.querySelectorAll<HTMLElement>('button:enabled, input:enabled')]
          .filter((control) => !control.closest('[hidden]'));
        const first = controls[0];
        const last = controls.at(-1);
        if (controls.includes(shadow.activeElement as HTMLElement) && shadow.activeElement !== (event.shiftKey ? first : last)) return;
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      } else if (event.key === 'Tab') close(true);
      else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        event.stopPropagation();
        const buttons = [...choices.querySelectorAll<HTMLButtonElement>('button:enabled')];
        if (!buttons.length) return;
        const index = buttons.indexOf(shadow.activeElement as HTMLButtonElement);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
          : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
        buttons[next]?.focus();
      }
    };
    const dismiss = (): void => close();
    // Chrome can move focus to its native color picker while the editor is open.
    const blur = (): void => { if (editor.hidden) close(); };
    const scroll = (event: Event): void => {
      if (!event.composedPath().includes(openedHost)) close();
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('contextmenu', outside, true);
    document.addEventListener('keydown', keydown, true);
    window.addEventListener('resize', dismiss);
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('blur', blur);
    const stopLanguage = onLanguageChange(dismiss);
    removeListeners = () => {
      stopLanguage();
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('contextmenu', outside, true);
      document.removeEventListener('keydown', keydown, true);
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('blur', blur);
    };
    const selectedButton = selectedCustom ? customButton : choices.querySelector<HTMLButtonElement>('[aria-checked="true"]');
    selectedButton?.focus({ preventScroll: true });
  }

  return { open, close };
}
