// The Progress tab (1.1.2: four shelves, components/progress/ProgressHome.tsx). A tap on a shelf opens that
// part's then and now (/more/progress-area). Section pages, the timeline, photos and a share card sit behind
// it. The old body/photos screen still lives at app/more/progress.tsx for the Lifts wedge.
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
