// A compound's Library page, opened from its row in Stacks (tunneling lab P1QA1Rh4tMyHhc3vUCNgwd):
// the very same page the Library tab draws (DetailView), pushed over Stacks so Back returns
// there with its scroll kept. ?name=<compound name as the stack stores it>.
import React, { useCallback, useMemo } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';
import { useStack } from '../../lib/AppDataContext';
import { findCompound } from '../../lib/compounds';
import { SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { Pressable } from '../../components/Pressable';
import { goTab } from '../../lib/navigation';
import { DetailView } from '../(tabs)/library';

export default function CompoundScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { name } = useLocalSearchParams<{ name?: string }>();
  const { customCompounds } = useStack();
  const compound = useMemo(() => (name ? findCompound(name, customCompounds) : undefined), [name, customCompounds]);
  const back = useCallback(() => (router.canGoBack() ? router.back() : goTab('/library')), [router]);

  // A stale link, or a custom compound deleted since: say so instead of an empty page.
  if (!compound) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Backdrop />
        <SafeAreaView style={{ flex: 1, padding: SPACE.lg, gap: SPACE.md }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.sheetTitle, color: colors.white }}>Compound not found</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.body, color: colors.mutedHi }}>It may have been removed from your library.</Text>
          <Pressable onPress={back} accessibilityRole="button" style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.body, color: colors.em }}>Back</Text>
          </Pressable>
        </SafeAreaView>
      </View>
    );
  }
  return <DetailView compound={compound} onBack={back} />;
}
