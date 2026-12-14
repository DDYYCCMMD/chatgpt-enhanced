import { codexCloudColorStore } from '../../storage/codex-cloud-colors.ts';
import { colorFeature, enableSidebarColors } from '../../shared/sidebar-colors/lifecycle.ts';
import { discoverCodexCloudTasks } from './detection.ts';

const adapter = {
  kind: 'codex-cloud' as const,
  discover: discoverCodexCloudTasks,
  store: codexCloudColorStore,
};
export const codexCloudColors = colorFeature('codexCloudColors', adapter);
export const enableCodexCloudColors = (document: Document, window: Window): (() => void) => enableSidebarColors(document, window, adapter);
