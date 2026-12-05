// Water settings as a route (canvas "Water settings" is a sheet over the Water
// screen; the Water screen opens the same body in a sheet). Kept so any old
// link to /more/water-settings still lands somewhere that looks the same.
import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { Backdrop } from '../../components/Backdrop';
import { RADIUS, SIZE, SPACE } from '../../lib/theme';
import { WaterSettingsBody } from '../../components/water/WaterSettings';
import { A, BOLD, useKit } from '../../components/nutrition/kit';

export default function WaterSettingsScreen() {
  const router = useRouter();
  const k = useKit();
  return (
    // k.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop shows in the strip above the sheet.
    <View style={{ flex: 1, backgroundColor: k.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <Pressable onPress={() => router.back()} accessibilityLabel="Close water settings" feel="none" style={{ height: 30 }} />
      <View style={{ flex: 1, backgroundColor: k.card, borderWidth: 2, borderBottomWidth: 0, borderColor: k.line, borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet }}>
        <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: k.line, alignSelf: 'center', marginTop: SPACE.md }} />
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20 /* own geometry: screen gutter */, paddingTop: SPACE.md, paddingBottom: 40 /* own geometry: scroll-end clearance */, gap: SPACE.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ gap: 2 }}>
              <Text style={{ fontSize: SIZE.xl, ...BOLD, color: k.white, letterSpacing: -0.7 }}>Water settings</Text>
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>goal · units · buttons · reminders</Text>
            </View>
            <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Close" hitSlop={6} style={{ width: 38, height: 38, borderRadius: RADIUS.md, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="x" size={14} color={k.white} strokeWidth={3} />
            </Pressable>
          </View>
          <WaterSettingsBody onDone={() => router.back()} />
        </ScrollView>
      </View>
    </SafeAreaView>
    </View>
  );
}
