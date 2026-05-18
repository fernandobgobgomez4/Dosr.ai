// Root layout — error boundary, launch splash, providers, the top-level
// stack, and a first-launch gate (disclaimer → onboarding).
import React, { useEffect, useState } from 'react';
import { Stack, useRouter } from 'expo-router';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from '../lib/ThemeContext';
import { AppDataProvider } from '../lib/AppDataContext';
import { usePersistentState } from '../lib/storage';
import { MascotProvider } from '../components/Mascot';
import { GlossaryProvider } from '../components/Glossary';
import { CelebrationProvider } from '../components/Celebration';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { Splash } from '../components/Splash';

function RootStack() {
  const { colors } = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="more" />
      <Stack.Screen name="disclaimer" />
      <Stack.Screen name="onboarding" />
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="sign-up" />
    </Stack>
  );
}

// First-launch routing — once persisted flags hydrate, send new users to the
// medical disclaimer, then onboarding. Renders nothing.
function StartupGate() {
  const router = useRouter();
  const [disclaimerAccepted, , disclaimerHydrated] = usePersistentState<boolean>(
    'disclaimerAccepted',
    false,
  );
  const [onboarded, , onboardedHydrated] = usePersistentState<boolean>('onboarded', false);

  useEffect(() => {
    if (!disclaimerHydrated || !onboardedHydrated) return;
    if (!disclaimerAccepted) router.replace('/disclaimer');
    else if (!onboarded) router.replace('/onboarding');
  }, [disclaimerHydrated, onboardedHydrated, disclaimerAccepted, onboarded, router]);

  return null;
}

export default function RootLayout() {
  const [splashDone, setSplashDone] = useState(false);

  // Geist / Geist Mono — bundled in assets/fonts. Hold behind the native splash
  // until they resolve so text never renders in a fallback face then pops.
  const [fontsLoaded, fontError] = useFonts({
    'Geist-Regular': require('../assets/fonts/Geist-Regular.ttf'),
    'Geist-Bold': require('../assets/fonts/Geist-Bold.ttf'),
    'GeistMono-Regular': require('../assets/fonts/GeistMono-Regular.ttf'),
  });
  if (!fontsLoaded && !fontError) return null;

  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <ThemeProvider>
            <AppDataProvider>
              <MascotProvider>
                <GlossaryProvider>
                  <CelebrationProvider>
                    <StatusBar style="light" />
                    <RootStack />
                    <StartupGate />
                  </CelebrationProvider>
                </GlossaryProvider>
              </MascotProvider>
            </AppDataProvider>
          </ThemeProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
      {!splashDone && <Splash onDone={() => setSplashDone(true)} />}
    </ErrorBoundary>
  );
}
