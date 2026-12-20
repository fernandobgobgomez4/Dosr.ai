// One lesson at the end of a card's logger (Learn families, option B, his 12-05 pick): the next
// unread lesson on that card's home path. Gone once the path is finished. Drawn as a Moment card
// (D6, 12-18): its cover first, in the home's colour, so it reads as a lesson, not a list row.
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { haptic } from '../../lib/haptics';
import { useLessons } from '../../lib/learn/content';
import { familyById, nextGuided } from '../../lib/learn/families';
import { useLearnProgress } from '../../lib/learn/progress';
import type { Family } from '../../lib/learn/types';
import { MomentCard } from './MomentCard';

// The sheet's close animation, then the lesson (WaterLite's "Other" does the same).
const LEAVE_MS = 300;

/** `onLeave` closes the sheet it sits in before the lesson opens; leave it out on a full screen. `style` places it (margins). */
export function FamilyLessonRow({ family, onLeave, style }: { family: Family; onLeave?: () => void; style?: StyleProp<ViewStyle> }) {
  const router = useRouter();
  const lessons = useLessons();
  const { stateOf } = useLearnProgress();
  const home = familyById(family);
  const lesson = home ? nextGuided(lessons, home, stateOf) : undefined;
  if (!lesson) return null;
  // A read lesson still waiting on its action opens on its end screen, as on the path screen.
  const open = () => router.push({ pathname: '/learn/[id]', params: stateOf(lesson) === 'half' ? { id: lesson.id, at: 'end' } : { id: lesson.id } });
  return (
    <View style={style}>
      <MomentCard
        lesson={lesson}
        cover={36}
        onPress={() => {
          haptic('light');
          if (onLeave) {
            onLeave();
            setTimeout(open, LEAVE_MS);
          } else open();
        }}
      />
    </View>
  );
}
