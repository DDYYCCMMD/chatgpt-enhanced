export const COLOR_ITEM_DETAILS_PREFIX = 'sidebar.color-item.v1.';

export interface ColorItemDetails {
  title?: string;
  path?: string;
}

export function parseColorItemDetails(value: unknown): ColorItemDetails {
  if (!value || typeof value !== 'object') return {};
  const candidate = value as Record<string, unknown>;
  const title = typeof candidate.title === 'string' ? candidate.title.replace(/\s+/gu, ' ').trim().slice(0, 160) : '';
  const path = typeof candidate.path === 'string' && candidate.path.length <= 1024 ? candidate.path : '';
  return { ...(title && { title }), ...(path && { path }) };
}
