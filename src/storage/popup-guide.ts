import { FEATURE_IDS } from '../shared/settings.ts';
import { featureSettingKey } from './settings.ts';

const dismissedKey = 'popup.v1.guideDismissed';

export async function shouldShowGuide(): Promise<boolean> {
  const keys = FEATURE_IDS.map(featureSettingKey);
  const stored = await chrome.storage.local.get([dismissedKey, ...keys]);
  // An explicitly disabled feature also indicates an existing configuration.
  return stored[dismissedKey] !== true && !keys.some((key) => typeof stored[key] === 'boolean');
}

export async function dismissGuide(): Promise<void> {
  await chrome.storage.local.set({ [dismissedKey]: true });
}
