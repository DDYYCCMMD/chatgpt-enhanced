import { isCodexCloudTaskId } from '../features/codex-cloud-colors/detection.ts';
import { createColorStore } from './color-store.ts';

export const codexCloudColorStore = createColorStore('codexCloudColors.v1.', isCodexCloudTaskId);
