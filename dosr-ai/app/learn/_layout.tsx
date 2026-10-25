// Learn stack — the lesson player and path screens, pushed over the tabs.
// Platform-default animation, like onboarding: an explicit slide animation
// hits the SDK 54 react-native-screens freeze (see app/_layout.tsx).
import { Stack } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';

export default function LearnLayout() {
  const { colors } = useTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />;
}
