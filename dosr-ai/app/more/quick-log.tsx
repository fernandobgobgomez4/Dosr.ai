// Quick log as a route: the one food logger (components/nutrition/QuickLogSheet.tsx) over
// the backdrop, for links that can only name a screen (the "Try Quick log" lesson).
// Every in-app button opens the sheet in place instead.
// ?meal=<plan meal id>&date=<YYYY-MM-DD, past days>
import React from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useKit } from '../../components/nutrition/kit';
import { QuickLogSheet } from '../../components/nutrition/QuickLogSheet';
import { Backdrop } from '../../components/Backdrop';

export default function QuickLogScreen() {
  const router = useRouter();
  const k = useKit();
  const params = useLocalSearchParams<{ date?: string; meal?: string }>();
  return (
    // k.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop shows behind the sheet.
    <View style={{ flex: 1, backgroundColor: k.bg }}>
      <Backdrop />
      <QuickLogSheet date={params.date || undefined} meal={params.meal || undefined} onClose={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
    </View>
  );
}
