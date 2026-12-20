// Lesson cover art (vault WIKI/Dosr-AI/Learn-Cover-Prompts-12-18.md). Each image is 1024×1536
// (2:3), saved as assets/learn/cover-<lesson id>.png. To add one: drop the file in, add a line
// below, and every place a cover shows (shelf, Today's minute, Moment cards) uses it. A lesson
// with no line keeps its drawn placeholder (components/learn/LessonCover.tsx).
// Covers are bundled assets, so a new one ships with a build or an OTA.
import type { ImageSourcePropType } from 'react-native';

const COVERS: Record<string, ImageSourcePropType> = {
  // 'how-to-pin': require('../../assets/learn/cover-how-to-pin.png'),
};

export const coverFor = (id: string): ImageSourcePropType | undefined => COVERS[id];
