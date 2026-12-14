import { t } from '../shared/language.ts';
import { isPageStatus, PAGE_STATUS_REQUEST } from '../shared/page-status.ts';
import type { PageStatus } from '../shared/page-status.ts';
import type { NavigationStatus } from '../shared/navigation-status.ts';

export function describeNavigation(status: NavigationStatus): string {
  const count = t(`已识别当前会话累计 ${status.questions} 条用户问题`, `${status.questions} questions found in this chat`);
  switch (status.phase) {
    case 'disabled': return t('问题导航：关闭。', 'Chat Navigation is off.');
    case 'waiting-conversation': return t('问题导航：未识别到会话地址，请打开一个已有聊天。', 'Chat Navigation needs an existing chat. Open a conversation first.');
    case 'waiting-container': return t('问题导航：没有识别到当前会话容器，可能是页面结构不兼容。', 'Chat Navigation could not find the conversation. The page layout may have changed.');
    case 'empty': return t('问题导航：已找到会话容器，但没有识别到已渲染的用户消息。', 'Chat Navigation found the conversation but no rendered questions.');
    case 'measuring': return t(`问题导航：${count}，正在测量布局。`, `Chat Navigation · ${count}. Measuring layout.`);
    case 'visible': return t(`问题导航：${count}，面板已显示。`, `Chat Navigation · ${count}. List visible.`);
    case 'collapsed': return t(`问题导航：${count}，刻度模式已显示。`, `Chat Navigation · ${count}. Ticks visible.`);
    case 'hidden': {
      const reason = {
        narrow: t(`窗口宽度 ${status.viewportWidth}px 不足 960px`, `The window is ${status.viewportWidth}px wide. Widen it to at least 960px`),
        gutter: t(`左侧空隙 ${status.gutter}px 不足以显示导航（刻度需 60px，列表需 200px），请收起 ChatGPT 侧边栏或放大窗口`, `The left margin is ${status.gutter}px. Ticks need 60px and the list needs 200px. Collapse the ChatGPT sidebar or widen the window`),
        height: t('输入框或顶部区域占用较多空间，可用高度不足', 'Not enough space between the header and composer'),
        'unknown-column': t('无法确定消息列的位置', 'Could not locate the message column'), none: t('尚未得到安全的显示位置', 'Waiting for enough space'),
      }[status.reason];
      return t(`问题导航：${count}，当前隐藏：${reason}。`, `Chat Navigation · ${count}. Hidden. ${reason}.`);
    }
  }
}

export function describePageStatus(status: PageStatus, popupVersion: string): string {
  const lines = [t(`页面脚本：${status.version}（已连接）`, `Content script ${status.version} connected`)];
  if (status.version !== popupVersion) lines.push(t('页面版本与扩展不一致，请刷新 ChatGPT。', 'Version mismatch. Refresh ChatGPT.'));
  if (status.phase === 'error') lines.push(t('设置读取失败，请刷新 ChatGPT 后重试。', 'Could not read settings. Refresh ChatGPT and try again.'));
  else if (status.phase === 'loading') lines.push(t('页面设置仍在加载，请稍后重试。', 'Settings are still loading. Try again shortly.'));
  function featureStatus(enabled: boolean, ready: boolean): string {
    return !enabled ? t('关闭', 'Off') : ready ? t('已开启', 'On') : t('正在加载/读取失败', 'Loading or unavailable');
  }
  const separator = t('：', ' · ');
  lines.push(`Project Colors${separator}${featureStatus(status.settings.projectColors, status.projectReady)}`);
  lines.push(`Chat Colors${separator}${featureStatus(status.settings.chatColors, status.chatReady)}`);
  lines.push(`Codex Cloud Colors${separator}${featureStatus(status.settings.codexCloudColors, status.codexCloudReady)}`);
  lines.push(describeNavigation(status.navigation));
  lines.push(t(`识别到 ${status.projects} 个项目、${status.chats} 个聊天、${status.codexCloudTasks} 个 Codex 云端任务（${status.roots} 个侧边栏区域）。`, `Projects ${status.projects} · Chats ${status.chats} · Codex Cloud tasks ${status.codexCloudTasks} · Sidebars ${status.roots}`));
  if (!status.settings.projectColors && !status.settings.chatColors && !status.settings.codexCloudColors) lines.push(t('颜色开关均关闭，右键会保留浏览器菜单。', 'All colors are off. Right-click opens the browser menu.'));
  else if (!status.roots) lines.push(t('未发现侧边栏，请展开 ChatGPT 侧边栏再检查。', 'No sidebar found. Expand the ChatGPT sidebar and check again.'));
  const last = {
    none: t('尚未收到右键；请在侧边栏条目上直接右键后再点检查。', 'Right-click a sidebar item, then check again.'),
    project: t('最近右键：已接管项目菜单。', 'Last right-click opened the project color menu.'), chat: t('最近右键：已接管聊天菜单。', 'Last right-click opened the chat color menu.'),
    'codex-cloud': t('最近右键：已接管 Codex 云端任务菜单。', 'Last right-click opened the Codex Cloud color menu.'),
    unrecognized: t('最近右键：未识别目标，保留原生菜单。', 'Last right-click used the browser menu. Item not recognized.'),
    'not-ready': t('最近右键：颜色设置尚未读取成功。', 'Color settings were unavailable at the last right-click.'), ambiguous: t('最近右键：身份冲突，保留原生菜单。', 'Last right-click used the browser menu. Conflicting item IDs.'),
  };
  lines.push(last[status.lastContext]);
  return lines.join('\n');
}

export async function checkCurrentPage(): Promise<string> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    // No tabs/activeTab permission: read only the active tab ID, not its URL/title.
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id === undefined) return t('找不到当前标签页，请切回 ChatGPT 后重试。', 'No active tab found. Switch to ChatGPT and try again.');
    const response: unknown = await Promise.race([
      chrome.tabs.sendMessage(tab.id, { type: PAGE_STATUS_REQUEST }, { frameId: 0 }),
      new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error('Page status timeout')), 3000); }),
    ]);
    if (!isPageStatus(response)) return t('当前页脚本不支持连接检查。请在扩展管理页 Reload，再刷新 ChatGPT。', 'This tab cannot run diagnostics. Reload the extension, then refresh ChatGPT.');
    return describePageStatus(response, chrome.runtime.getManifest().version);
  } catch {
    return t('未连接到当前页脚本。请在实际 ChatGPT 标签页打开弹窗；若已在 ChatGPT，请先在 chrome://extensions 点击 Reload，再刷新该标签页。旧标签页或旧版脚本也会显示此结果。', 'No connection to this tab. Open the popup on ChatGPT. If already there, reload the extension at chrome://extensions and refresh the tab.');
  } finally {
    clearTimeout(timeout);
  }
}
