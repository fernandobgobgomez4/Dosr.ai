// Lesson cover art (vault WIKI/Dosr-AI/Learn-Cover-Prompts-12-18.md). Each image is 1024×1536
// (2:3), saved as assets/learn/cover-<lesson id>.png. To add one: drop the file in, add a line
// below, and every Moment card uses it. A lesson with no line wears its home's deck art
// (DECK_ART below, components/learn/LessonCover.tsx).
// Covers are bundled assets, so a new one ships with a build or an OTA.
import type { ImageSourcePropType } from 'react-native';
import type { Family } from './types';

/** Each home's deck art (his artwork, 360×540): the Hand's deck cards on Learn, and every lesson cover until it has its own. */
export const DECK_ART: Record<Family, number> = {
  dose: require('../../assets/learn/deck-dose.png'),
  lift: require('../../assets/learn/deck-lift.png'),
  food: require('../../assets/learn/deck-food.png'),
  water: require('../../assets/learn/deck-water.png'),
};

const COVERS: Record<string, ImageSourcePropType> = {
  // 'how-to-pin': require('../../assets/learn/cover-how-to-pin.png'),
};

export const coverFor = (id: string): ImageSourcePropType | undefined => COVERS[id];
