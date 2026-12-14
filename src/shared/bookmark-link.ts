import { isStoredMessageKey } from '../features/chat-navigation/identity.ts';

const HASH_PREFIX = '#cge-bookmark=';

export const isBookmarkConversationId = (id: string): boolean => /^[a-z0-9-]{1,128}$/.test(id);

export function bookmarkLink(conversation: string, key?: string): string {
  if (!isBookmarkConversationId(conversation)) throw new Error('Invalid bookmark conversation');
  const url = new URL(`/c/${conversation}`, 'https://chatgpt.com');
  if (isStoredMessageKey(key)) url.hash = new URLSearchParams({ 'cge-bookmark': key }).toString();
  return url.href;
}

export function bookmarkKeyFromHash(hash: string): string | undefined {
  if (!hash.startsWith(HASH_PREFIX)) return;
  const key = new URLSearchParams(hash.slice(1)).get('cge-bookmark');
  if (isStoredMessageKey(key)) return key;
}
