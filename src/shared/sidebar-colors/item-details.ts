import { chatIdFromUrl } from '../../features/chat-colors/detection.ts';
import { codexCloudTaskIdFromUrl } from '../../features/codex-cloud-colors/detection.ts';
import { projectIdFromUrl } from '../../features/project-colors/detection.ts';
import { parseColorItemDetails } from '../../storage/color-item-details.ts';
import type { ColorItemDetails } from '../../storage/color-item-details.ts';
import { includingRoot, localPath, MESSAGE_SELECTOR, NATIVE_OVERLAY_SELECTOR, NAVIGATION_SELECTOR, navigationValue } from './dom.ts';
import type { ColorKind, SidebarRow } from './types.ts';

const idFromUrl = { project: projectIdFromUrl, chat: chatIdFromUrl, 'codex-cloud': codexCloudTaskIdFromUrl };

export function colorItemPath(kind: ColorKind, id: string, savedPath = ''): string {
  const path = localPath(savedPath);
  if (path && idFromUrl[kind](path) === id) return path;
  if (kind === 'project') return `/g/${id}/project`;
  if (kind === 'chat') return `/c/${id}`;
  return id.startsWith('task_') ? `/codex/cloud/tasks/${id}` : `/local/${id}`;
}

export function describeColorRow(kind: ColorKind, row: SidebarRow): ColorItemDetails {
  const link = includingRoot<HTMLElement>(row.element, NAVIGATION_SELECTOR).find((candidate) =>
    !candidate.closest(`${NATIVE_OVERLAY_SELECTOR}, ${MESSAGE_SELECTOR}`)
    && idFromUrl[kind](navigationValue(candidate) ?? '') === row.id);
  const header = row.primary ?? row.element;
  const projectTitle = kind === 'project' && (header.getAttribute('data-app-action-sidebar-project-label')
    || header.querySelector('[data-app-action-sidebar-project-label]')?.getAttribute('data-app-action-sidebar-project-label'));
  const title = [projectTitle, link?.querySelector('[data-thread-title], [data-marquee-content]')?.textContent,
    link?.getAttribute('aria-label'), link?.textContent,
    header.matches('[data-sidebar-archive-chatgpt-id]') && header.getAttribute('aria-label'),
    kind === 'project' && header.querySelector('[data-marquee-content]')?.textContent,
  ].find((value) => value && value.trim());
  const path = link ? localPath(navigationValue(link) ?? '') : null;
  return parseColorItemDetails({ title, path });
}
