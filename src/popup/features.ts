import { t } from '../shared/language.ts';
import { FEATURE_IDS, FEATURE_LABELS } from '../shared/settings.ts';
import { observeSettings, setFeatureEnabled } from '../storage/settings.ts';
import { dismissGuide, shouldShowGuide } from '../storage/popup-guide.ts';

function bindGuide(fieldset: HTMLFieldSetElement): void {
  const toggle = fieldset.querySelector<HTMLButtonElement>('#guide-toggle')!;
  const intro = fieldset.querySelector<HTMLElement>('#guide-intro')!;
  const tip = fieldset.querySelector<HTMLElement>('#guide-tip')!;
  const legend = fieldset.querySelector('legend')!;

  function show(expanded: boolean): void {
    fieldset.classList.toggle('guided', expanded);
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.querySelector('span')!.textContent = expanded ? t('收起指南', 'Hide guide') : t('使用指南', 'Guide');
    legend.textContent = expanded ? t('快速上手', 'Quick start') : t('功能', 'Features');
    intro.hidden = tip.hidden = !expanded;
  }

  let interacted = false;
  toggle.addEventListener('click', () => {
    interacted = true;
    const expanding = intro.hidden;
    show(expanding);
    if (!expanding) void dismissGuide().catch(() => {
      // The guide can still be collapsed for this popup session.
    });
  });
  void shouldShowGuide().then((expanded) => {
    if (!interacted) show(expanded);
  }).catch(() => {
    // Leave the manual guide available even if the initial read fails.
  });
}

export function bindFeatures(fieldset: HTMLFieldSetElement, status: HTMLElement, pageStatus: HTMLElement): () => void {
  bindGuide(fieldset);
  const inputs = Object.fromEntries(
    FEATURE_IDS.map((id) => [id, fieldset.querySelector<HTMLInputElement>(`#${id}`)!]),
  ) as Record<(typeof FEATURE_IDS)[number], HTMLInputElement>;

  const unsubscribe = observeSettings((settings) => {
    for (const id of FEATURE_IDS) inputs[id].checked = settings[id];
    fieldset.disabled = false;
    status.textContent = t('设置自动保存', 'Settings save automatically');
  }, () => {
    fieldset.disabled = true;
    status.textContent = t('无法读取设置，请重新打开弹窗。', 'Could not read settings. Reopen the popup.');
  });

  for (const id of FEATURE_IDS) {
    const input = inputs[id];
    input.addEventListener('change', () => {
      const enabled = input.checked;
      input.disabled = true;
      status.textContent = t('正在保存…', 'Saving…');
      void setFeatureEnabled(id, enabled).then(() => {
        status.textContent = t(`${FEATURE_LABELS[id]} 设置已保存`, `${FEATURE_LABELS[id]} settings saved`);
        pageStatus.textContent = t('设置已保存，请点击“检查当前页”查看更新后的页面状态。', 'Settings saved. Select “Check current page” to update the status.');
      }).catch(() => {
        input.checked = !enabled;
        status.textContent = t('设置保存失败，请重试。', 'Could not save settings. Try again.');
      }).finally(() => {
        input.disabled = false;
      });
    });
  }

  return unsubscribe;
}
