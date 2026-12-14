import { t } from '../shared/language.ts';
import { COLORS, colorLabel, colorToHex, parseHexColor } from '../shared/sidebar-colors/palette.ts';
import type { Color, PresetColor } from '../shared/sidebar-colors/palette.ts';
import type { FavoriteColor } from '../storage/favorite-colors.ts';

export function bindColorEditor(document: Document) {
  const dialog = document.querySelector<HTMLDialogElement>('#color-editor')!;
  const form = document.querySelector<HTMLFormElement>('#editor-form')!;
  const fields = document.querySelector<HTMLFieldSetElement>('#editor-fields')!;
  const itemTitle = document.getElementById('editor-item')!;
  const palette = document.getElementById('editor-presets')!;
  const favoriteLabel = document.getElementById('editor-favorite-label')!;
  const favorites = document.querySelector<HTMLSelectElement>('#editor-favorites')!;
  const picker = document.querySelector<HTMLInputElement>('#editor-picker')!;
  const hex = document.querySelector<HTMLInputElement>('#editor-hex')!;
  const error = document.getElementById('editor-error')!;
  const cancel = document.getElementById('editor-cancel')!;
  const controller = new document.defaultView!.AbortController();
  const { signal } = controller;
  let draft: { apply: (color: Color) => Promise<void>; restoreFocus: () => void } | undefined;
  let selectedPreset: PresetColor | undefined;
  const choices = new Map<PresetColor, HTMLButtonElement>();

  function clearError(): void {
    error.textContent = '';
    hex.removeAttribute('aria-invalid');
  }

  function showColor(color: Color): void {
    const value = colorToHex(color);
    picker.value = value;
    hex.value = value.toUpperCase();
    selectedPreset = COLORS.find((preset) => preset === color);
    updatePresets();
    clearError();
  }

  function updatePresets(): void {
    for (const [preset, button] of choices) button.setAttribute('aria-pressed', String(preset === selectedPreset));
  }

  for (const preset of COLORS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'control';
    const dot = document.createElement('span');
    dot.className = 'color-swatch';
    dot.style.backgroundColor = colorToHex(preset);
    dot.setAttribute('aria-hidden', 'true');
    button.append(dot, colorLabel(preset));
    button.addEventListener('click', () => { favorites.value = ''; showColor(preset); }, { signal });
    choices.set(preset, button);
    palette.append(button);
  }

  favorites.addEventListener('change', () => {
    const color = parseHexColor(favorites.value);
    if (color) showColor(color);
  }, { signal });
  picker.addEventListener('input', () => {
    const color = parseHexColor(picker.value);
    if (color) { favorites.value = ''; showColor(color); }
  }, { signal });
  hex.addEventListener('input', () => {
    const color = parseHexColor(hex.value.trim());
    if (color) picker.value = color;
    favorites.value = '';
    selectedPreset = undefined;
    updatePresets();
    clearError();
  }, { signal });
  cancel.addEventListener('click', () => dialog.close(), { signal });
  dialog.addEventListener('cancel', (event) => { if (fields.disabled) event.preventDefault(); }, { signal });
  dialog.addEventListener('close', () => {
    const previous = draft;
    draft = undefined;
    previous?.restoreFocus();
  }, { signal });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!draft || fields.disabled) return;
    const color = selectedPreset ?? parseHexColor(hex.value.trim());
    if (!color) {
      error.textContent = t('请输入六位 HEX 色值，例如 #3366CC。', 'Enter a six-digit hex color, such as #3366CC.');
      hex.setAttribute('aria-invalid', 'true');
      hex.focus();
      return;
    }
    fields.disabled = true;
    const current = draft;
    clearError();
    void current.apply(color).then(() => {
      if (draft === current && dialog.open) dialog.close();
    }).catch(() => {
      if (draft === current) error.textContent = t('保存颜色失败，请重试。', 'Could not save the color. Try again.');
    }).finally(() => {
      if (draft === current) fields.disabled = false;
    });
  }, { signal });

  return {
    open(title: string, color: Color | null, savedFavorites: FavoriteColor[], next: NonNullable<typeof draft>): void {
      draft = next;
      fields.disabled = false;
      itemTitle.textContent = title;
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = t('选择常用色', 'Choose a favorite');
      favorites.replaceChildren(placeholder);
      for (const favorite of savedFavorites) {
        const option = document.createElement('option');
        option.value = favorite.color;
        option.textContent = favorite.name;
        favorites.append(option);
      }
      favoriteLabel.hidden = savedFavorites.length === 0;
      if (color) showColor(color);
      else {
        picker.value = '#000000';
        hex.value = '';
        selectedPreset = undefined;
        updatePresets();
        clearError();
      }
      if (!dialog.open) dialog.showModal();
      (selectedPreset ? choices.get(selectedPreset) : color ? picker : hex)?.focus();
    },
    dispose(): void {
      draft = undefined;
      controller.abort();
      palette.replaceChildren();
      if (dialog.open) dialog.close();
    },
  };
}
