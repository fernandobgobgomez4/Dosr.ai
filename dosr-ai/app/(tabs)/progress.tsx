// The Progress tab (v2, 11-05): the shutter home. Six parts of your health
// scored from what you log (lib/progress/score.ts), with section pages, the
// stack timeline, photos and a share card behind it. The old body/photos
// screen still lives at app/more/progress.tsx for the Lifts wedge.
import React from 'react';
import { View } from 'react-native';
import { ProgressHome } from '../../components/progress/ProgressHome';
import { Backdrop } from '../../components/Backdrop';
import { useTheme } from '../../lib/ThemeContext';

export default function ProgressTab() {
  const { colors } = useTheme();
  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the fixed
    // Obsidian backdrop sits over it, outside ProgressHome's ScrollView, so it never scrolls or
    // re-renders with it. ProgressHome's own SafeAreaView is transparent so this shows through.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop />
      <ProgressHome />
    </View>
  );
}
