import { createBedroomEnvironment, BEDROOM_ANCHORS } from './bedroom.js';
import { createCafeEnvironment, CAFE_ANCHORS } from './cafe.js';
import { createBrainArchiveEnvironment, BRAIN_ARCHIVE_ANCHORS } from './brainArchive.js';
import { createOfficeEnvironment, OFFICE_ANCHORS } from './office.js';
import { createLivingRoomEnvironment, LIVING_ROOM_ANCHORS } from './livingRoom.js';

export const ENVIRONMENT_NAMES = ['bedroom', 'cafe', 'brainArchive', 'office', 'livingRoom'];

export const ENVIRONMENT_ANCHORS = {
  bedroom: BEDROOM_ANCHORS,
  cafe: CAFE_ANCHORS,
  brainArchive: BRAIN_ARCHIVE_ANCHORS,
  office: OFFICE_ANCHORS,
  livingRoom: LIVING_ROOM_ANCHORS,
};

export async function createEnvironmentByName(name, assetLoader) {
  switch (name) {
    case 'bedroom':
      return createBedroomEnvironment(assetLoader);
    case 'cafe':
      return createCafeEnvironment(assetLoader);
    case 'brainArchive':
      return createBrainArchiveEnvironment(assetLoader);
    case 'office':
      return createOfficeEnvironment(assetLoader);
    case 'livingRoom':
      return createLivingRoomEnvironment(assetLoader);
    default:
      throw new Error(`Unknown environment "${name}". Available: ${ENVIRONMENT_NAMES.join(', ')}`);
  }
}
