import { createBedroomEnvironment, BEDROOM_ANCHORS } from './bedroom.js';
import { createCafeEnvironment, CAFE_ANCHORS } from './cafe.js';
import { createBrainArchiveEnvironment, BRAIN_ARCHIVE_ANCHORS } from './brainArchive.js';

export const ENVIRONMENT_NAMES = ['bedroom', 'cafe', 'brainArchive'];

export const ENVIRONMENT_ANCHORS = {
  bedroom: BEDROOM_ANCHORS,
  cafe: CAFE_ANCHORS,
  brainArchive: BRAIN_ARCHIVE_ANCHORS,
};

export async function createEnvironmentByName(name, assetLoader) {
  switch (name) {
    case 'bedroom':
      return createBedroomEnvironment(assetLoader);
    case 'cafe':
      return createCafeEnvironment(assetLoader);
    case 'brainArchive':
      return createBrainArchiveEnvironment(assetLoader);
    default:
      throw new Error(`Unknown environment "${name}". Available: ${ENVIRONMENT_NAMES.join(', ')}`);
  }
}
