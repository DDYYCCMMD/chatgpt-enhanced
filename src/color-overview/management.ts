import type { Color } from '../shared/sidebar-colors/palette.ts';
import { changeExistingColors } from '../storage/color-store.ts';
import type { ColorHistoryStep } from '../storage/color-undo.ts';
import type { FavoriteColor } from '../storage/favorite-colors.ts';
import { bindColorEditor } from './editor.ts';
import type { ColoredItem } from './items.ts';

type HistoryDirection = 'undo' | 'redo';

export function bindColorManagement(document: Document, favorites: () => FavoriteColor[], rerender: () => void) {
  const manage = document.querySelector<HTMLButtonElement>('#manage')!;
  const message = document.getElementById('manage-status')!;
  const toolbar = document.getElementById('batch-controls')!;
  const count = document.getElementById('batch-count')!;
  const selectAll = document.querySelector<HTMLInputElement>('#select-visible')!;
  const batchEdit = document.querySelector<HTMLButtonElement>('#batch-edit')!;
  const batchRemove = document.querySelector<HTMLButtonElement>('#batch-remove')!;
  const historyControls = document.getElementById('batch-history')!;
  const undoButton = document.querySelector<HTMLButtonElement>('#batch-undo')!;
  const redoButton = document.querySelector<HTMLButtonElement>('#batch-redo')!;
  const confirmation = document.querySelector<HTMLDialogElement>('#batch-remove-dialog')!;
  const confirmationSummary = document.getElementById('batch-remove-summary')!;
  const confirmationError = document.getElementById('batch-remove-error')!;
  const cancel = document.querySelector<HTMLButtonElement>('#batch-remove-cancel')!;
  const confirm = document.querySelector<HTMLButtonElement>('#batch-remove-confirm')!;
  const editor = bindColorEditor(document);
  const controller = new document.defaultView!.AbortController();
  const { signal } = controller;
  const selected = new Set<string>();
  const controls = new Map<string, { checkbox: HTMLInputElement; edit: HTMLButtonElement; remove: HTMLButtonElement }>();
  let visible: readonly ColoredItem[] = [];
  let targets: readonly ColoredItem[] = [];
  let managing = false;
  let busy = false;
  let history: { step: ColorHistoryStep; direction: HistoryDirection } | undefined;

  function updateControls(): void {
    toolbar.hidden = !managing || (!visible.length && !busy);
    count.textContent = `已选 ${selected.size} 项`;
    selectAll.checked = visible.length > 0 && selected.size === visible.length;
    selectAll.indeterminate = selected.size > 0 && !selectAll.checked;
    selectAll.disabled = busy || !visible.length;
    batchEdit.disabled = batchRemove.disabled = busy || !selected.size;
    historyControls.hidden = !managing && !history;
    undoButton.disabled = busy || history?.direction !== 'undo';
    redoButton.disabled = busy || history?.direction !== 'redo';
    manage.disabled = cancel.disabled = confirm.disabled = busy;
    for (const [key, { checkbox, edit, remove }] of controls) {
      checkbox.checked = selected.has(key);
      checkbox.disabled = edit.disabled = remove.disabled = busy;
    }
  }

  async function apply(items: readonly ColoredItem[], color: Color | null, batch: boolean): Promise<void> {
    busy = true;
    message.textContent = '';
    updateControls();
    try {
      const { changed, skipped, undo: nextUndo } = await changeExistingColors(items, color, batch);
      if (signal.aborted) { nextUndo?.dispose(); return; }
      if (nextUndo) {
        history?.step.dispose();
        history = { step: nextUndo, direction: 'undo' };
      }
      if (batch) selected.clear();
      const result = color ? `已改色 ${changed} 项。` : `已取消 ${changed} 项标色。`;
      const skippedNote = skipped ? `${skipped} 项已更新并跳过。` : '';
      message.textContent = changed ? `${result}${skippedNote}` : skippedNote || '没有需要更新的条目。';
    } finally {
      busy = false;
      if (!signal.aborted) updateControls();
    }
  }

  async function reverseHistory(direction: HistoryDirection): Promise<void> {
    if (history?.direction !== direction || busy) return;
    busy = true;
    updateControls();
    try {
      const { changed, skipped, next } = await history.step.reverse();
      if (signal.aborted) { next?.dispose(); return; }
      history = next ? { step: next, direction: direction === 'undo' ? 'redo' : 'undo' } : undefined;
      const action = direction === 'undo' ? '恢复' : '重做';
      message.textContent = `已${action} ${changed} 项。${skipped ? ` ${skipped} 项后来已修改，已跳过。` : ''}`;
    } catch {
      if (!signal.aborted) message.textContent = `${direction === 'undo' ? '撤销' : '重做'}失败，请重试。`;
    } finally {
      busy = false;
      if (!signal.aborted) {
        updateControls();
        (history ? (history.direction === 'undo' ? undoButton : redoButton) : manage.hidden ? message : manage).focus();
      }
    }
  }

  undoButton.addEventListener('click', () => { void reverseHistory('undo'); }, { signal });
  redoButton.addEventListener('click', () => { void reverseHistory('redo'); }, { signal });

  function action(text: string, label: string): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'control';
    button.textContent = text;
    button.setAttribute('aria-label', label);
    return button;
  }

  function attachRow(row: HTMLElement, item: ColoredItem): void {
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'row-select';
    checkbox.setAttribute('aria-label', `选择 ${item.title}`);
    checkbox.checked = selected.has(item.key);
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) selected.add(item.key);
      else selected.delete(item.key);
      updateControls();
    });
    const edit = action('改色', `修改 ${item.title} 的颜色`);
    const remove = action('取消标色', `取消 ${item.title} 的标色`);
    checkbox.disabled = edit.disabled = remove.disabled = busy;
    controls.set(item.key, { checkbox, edit, remove });
    const restoreRowFocus = () => {
      const order = [...controls.keys()];
      const position = order.indexOf(item.key);
      const alternate = order[position + 1] ?? order[position - 1];
      return () => (controls.get(item.key)?.edit ?? (alternate ? controls.get(alternate)?.edit : undefined) ?? manage).focus();
    };
    edit.addEventListener('click', () => {
      message.textContent = '';
      editor.open(item.title, item.savedColor, favorites(), { apply: (color) => apply([item], color, false), restoreFocus: restoreRowFocus() });
    });
    remove.addEventListener('click', () => {
      const restore = restoreRowFocus();
      void apply([item], null, false).catch(() => {
        if (!signal.aborted) message.textContent = '取消标色失败，请重试。';
      }).finally(() => {
        if (!signal.aborted && (document.activeElement === remove || document.activeElement === document.body)) restore();
      });
    });
    const actions = document.createElement('div');
    actions.className = 'row-actions';
    actions.append(edit, remove);
    row.prepend(checkbox);
    row.append(actions);
  }

  manage.addEventListener('click', () => {
    managing = !managing;
    selected.clear();
    manage.setAttribute('aria-pressed', String(managing));
    manage.textContent = managing ? '完成' : '管理';
    if (!history) message.textContent = '';
    rerender();
  }, { signal });
  selectAll.addEventListener('change', () => {
    selected.clear();
    if (selectAll.checked) for (const { key } of visible) selected.add(key);
    updateControls();
  }, { signal });

  const selectedItems = () => visible.filter(({ key }) => selected.has(key));
  const restoreBatchFocus = (button: HTMLButtonElement) => {
    if (!button.disabled && !toolbar.hidden) button.focus();
    else (toolbar.hidden ? manage : selectAll).focus();
  };
  batchEdit.addEventListener('click', () => {
    const items = selectedItems();
    const first = items[0];
    if (!first) return;
    const color = items.every(({ savedColor }) => savedColor === first.savedColor) ? first.savedColor : null;
    editor.open(`已选 ${items.length} 项`, color, favorites(), {
      apply: (next) => apply(items, next, true), restoreFocus: () => restoreBatchFocus(batchEdit),
    });
  }, { signal });
  batchRemove.addEventListener('click', () => {
    targets = selectedItems();
    if (!targets.length) return;
    confirmationSummary.textContent = `恢复 ${targets.length} 项的默认颜色。`;
    confirmationError.textContent = '';
    confirmation.showModal();
  }, { signal });
  cancel.addEventListener('click', () => confirmation.close(), { signal });
  confirmation.addEventListener('cancel', (event) => { if (busy) event.preventDefault(); }, { signal });
  confirmation.addEventListener('close', () => { targets = []; restoreBatchFocus(batchRemove); }, { signal });
  confirm.addEventListener('click', () => {
    if (!targets.length || busy) return;
    confirmationError.textContent = '';
    void apply(targets, null, true).then(() => {
      if (confirmation.open) confirmation.close();
    }).catch(() => {
      if (!signal.aborted) confirmationError.textContent = '取消标色失败，请重试。';
    });
  }, { signal });

  return {
    managing: () => managing,
    resetRows: () => controls.clear(),
    attachRow,
    updateVisible(items: readonly ColoredItem[], hasItems: boolean): void {
      visible = items;
      if (selected.size) {
        const keys = new Set(items.map(({ key }) => key));
        for (const key of selected) if (!keys.has(key)) selected.delete(key);
      }
      manage.hidden = !managing && !hasItems;
      updateControls();
    },
    dispose(): void {
      controller.abort();
      history?.step.dispose();
      history = undefined;
      historyControls.hidden = true;
      controls.clear();
      selected.clear();
      visible = [];
      targets = [];
      editor.dispose();
      if (confirmation.open) confirmation.close();
      manage.textContent = '管理';
      manage.setAttribute('aria-pressed', 'false');
      manage.disabled = false;
      toolbar.hidden = true;
      message.textContent = '';
    },
  };
}
