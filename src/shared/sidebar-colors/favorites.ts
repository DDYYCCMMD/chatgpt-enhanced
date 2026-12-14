import { t } from '../language.ts';
import {
  deleteFavoriteColor, FAVORITE_NAME_LIMIT, loadFavoriteColors, renameFavoriteColor, saveFavoriteColor,
} from '../../storage/favorite-colors.ts';
import type { FavoriteColor } from '../../storage/favorite-colors.ts';
import type { HexColor } from './palette.ts';

export function colorSwatch(document: Document, color?: HexColor): HTMLSpanElement {
  const swatch = document.createElement('span');
  swatch.className = 'swatch';
  swatch.setAttribute('aria-hidden', 'true');
  if (color) swatch.style.background = color;
  return swatch;
}

export function createFavoriteEditor(document: Document, options: {
  onChange: (favorites: FavoriteColor[]) => void;
  onResize: () => void;
  report: (message: string) => void;
  back: () => void;
  editColor: () => void;
  cancelSave: () => void;
}) {
  const panel = document.createElement('div');
  panel.className = 'editor favorite-editor';
  panel.hidden = true;
  const manage = document.createElement('div');
  const list = document.createElement('div');
  const nameForm = document.createElement('form');
  const label = document.createElement('label');
  const labelText = document.createElement('span');
  const name = document.createElement('input');
  name.type = 'text';
  name.autocomplete = 'off';
  name.maxLength = FAVORITE_NAME_LIMIT;
  label.append(labelText, name);

  function button(text: string): HTMLButtonElement {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = text;
    return element;
  }

  const add = button(t('添加常用色…', 'Add favorite…'));
  const done = button(t('完成', 'Done'));
  const cancel = button(t('取消', 'Cancel'));
  const save = button(t('保存', 'Save'));
  save.type = 'submit';
  const manageActions = document.createElement('div');
  const nameActions = document.createElement('div');
  manageActions.className = nameActions.className = 'actions';
  manageActions.append(add, done);
  nameActions.append(cancel, save);
  manage.append(list, manageActions);
  nameForm.append(label, nameActions);
  panel.append(manage, nameForm);
  let favorites: FavoriteColor[] = [];
  let emptyMessage = t('正在加载常用色…', 'Loading favorites…');
  let draft: { color: HexColor; favorite?: FavoriteColor } | undefined;
  let initialRead: Promise<void>;

  function showManage(): void {
    draft = undefined;
    manage.hidden = false;
    nameForm.hidden = true;
    options.report('');
    done.focus();
  }

  function showName(color: HexColor, favorite?: FavoriteColor): void {
    draft = { color, ...(favorite && { favorite }) };
    manage.hidden = true;
    nameForm.hidden = false;
    labelText.replaceChildren(colorSwatch(document, color), favorite ? t('重命名常用色', 'Rename favorite') : t('常用色名称', 'Favorite name'));
    name.value = favorite?.name ?? '';
    name.removeAttribute('aria-invalid');
    options.report('');
    name.focus();
    name.select();
  }

  function render(next: FavoriteColor[]): void {
    favorites = next.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    list.replaceChildren();
    if (!favorites.length) {
      const empty = document.createElement('p');
      empty.className = 'favorite-empty';
      empty.textContent = emptyMessage;
      list.append(empty);
    }
    for (const favorite of favorites) {
      const row = document.createElement('div');
      row.className = 'favorite-row';
      const summary = document.createElement('div');
      const title = document.createElement('span');
      title.textContent = title.title = favorite.name;
      summary.append(colorSwatch(document, favorite.color), title);
      const rename = button(t('重命名', 'Rename'));
      const remove = button(t('删除', 'Delete'));
      rename.setAttribute('aria-label', t(`重命名 ${favorite.name}`, `Rename ${favorite.name}`));
      remove.setAttribute('aria-label', t(`删除 ${favorite.name}`, `Delete ${favorite.name}`));
      rename.addEventListener('click', () => showName(favorite.color, favorite));
      remove.addEventListener('click', () => {
        void update(async () => {
          await deleteFavoriteColor(favorite.id);
          return () => {
            render(favorites.filter((item) => item.id !== favorite.id));
            done.focus();
          };
        }, remove);
      });
      row.append(summary, rename, remove);
      list.append(row);
    }
    options.onChange(favorites);
    options.onResize();
  }

  async function update(operation: () => Promise<() => void>, trigger: HTMLButtonElement): Promise<void> {
    const controls = [...panel.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button, input')];
    for (const control of controls) control.disabled = true;
    options.report('');
    let complete: (() => void) | undefined;
    try {
      await initialRead;
      if (panel.isConnected) complete = await operation();
    } catch {
      if (panel.isConnected) options.report(t('更新常用色失败，请重试。', 'Could not update favorites. Please try again.'));
    } finally {
      for (const control of controls) control.disabled = false;
      if (panel.isConnected) complete ? complete() : trigger.focus();
    }
  }

  add.addEventListener('click', options.editColor);
  done.addEventListener('click', options.back);
  cancel.addEventListener('click', () => draft?.favorite ? showManage() : options.cancelSave());
  name.addEventListener('input', () => {
    name.removeAttribute('aria-invalid');
    options.report('');
  });
  nameForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!draft || save.disabled) return;
    const trimmed = name.value.trim();
    if (!trimmed || trimmed.length > FAVORITE_NAME_LIMIT) {
      name.setAttribute('aria-invalid', 'true');
      options.report(t(`请输入不超过 ${FAVORITE_NAME_LIMIT} 个字符的名称。`, `Enter a name of up to ${FAVORITE_NAME_LIMIT} characters.`));
      name.focus();
      return;
    }
    const { color, favorite } = draft;
    void update(async () => {
      const item = favorite ? await renameFavoriteColor(favorite.id, trimmed) : await saveFavoriteColor(trimmed, color);
      return () => {
        const id = favorite?.id ?? item?.id;
        render([...favorites.filter((entry) => entry.id !== id), ...(item ? [item] : [])]);
        if (favorite) {
          showManage();
          if (!item) options.report(t('此常用色已在其他标签页删除。', 'This favorite was removed in another tab.'));
        } else {
          options.back();
          options.report(t('已保存为常用色。', 'Saved to favorites.'));
        }
      };
    }, save);
  });

  function load(): void {
    render([]);
    initialRead = loadFavoriteColors().then((loaded) => {
      emptyMessage = t('暂无常用色。', 'No favorites yet.');
      if (panel.isConnected) render(loaded);
    }).catch(() => {
      emptyMessage = t('无法读取常用色，请重新打开菜单。', 'Could not load favorites. Reopen the menu to retry.');
      if (panel.isConnected) render([]);
    });
  }

  return { panel, load, showManage, showName };
}
