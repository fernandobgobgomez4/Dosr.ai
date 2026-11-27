// App guide reader: one of the older text guides (lib/learnGuides.ts), pushed
// over the tabs like a lesson, so Learn keeps its scroll and Android back
// closes the guide instead of leaving the tab (C5 #4).
import React from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SPACE, TYPE } from '../../../lib/theme';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { GuideDetail } from '../../../components/LearnGuides';
import { Backdrop } from '../../../components/Backdrop';
import { useTheme } from '../../../lib/ThemeContext';
import { LEARN_GUIDES } from '../../../lib/learnGuides';

export default function GuideScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const guide = LEARN_GUIDES.find((g) => g.id === id);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/social'));

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the fixed
    // Obsidian backdrop sits over it, outside the guide's ScrollView, like the lesson screens.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop />
      {guide ? (
        <GuideDetail guide={guide} onBack={close} />
      ) : (
        // A bad link gets a way out, like the path and lesson screens (C5 #25).
        <SafeAreaView style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACE.md }}>
          <Text style={{ ...TYPE.sheetTitle, color: colors.white }}>Guide not found</Text>
          <Pressable onPress={close} accessibilityRole="button" hitSlop={12}>
            <Text style={{ ...TYPE.body, color: colors.em }}>Back to Learn</Text>
          </Pressable>
        </SafeAreaView>
      )}
    </View>
  );
}
