// Error boundary — catches render/runtime crashes anywhere in the tree and
// shows a friendly recovery screen instead of a white crash. Colors are
// hardcoded (not themed) so the fallback still renders even if the theme
// provider itself is what failed.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import * as Sentry from '@sentry/react-native';
import * as Updates from 'expo-updates';
import { goTab } from '../lib/navigation';
import { RADIUS, SIZE, SPACE, fonts, DARK_PALETTE } from '../lib/theme';

type Props = { children: React.ReactNode };
type State = { hasError: boolean; message: string };

// Fixed palette values (lib/theme C is a plain constant, not the theme provider).
const FB = {
  bg: DARK_PALETTE.bg,
  card: DARK_PALETTE.card,
  border: '#22222a',
  text: DARK_PALETTE.text,
  muted: DARK_PALETTE.mutedHi,
  // Neutral on purpose (C217): this screen sits outside the theme, so it can't know the accent.
  button: DARK_PALETTE.ink,
};

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message ?? 'Something went wrong' };
  }

  componentDidCatch(error: Error) {
    // Report the crash to Sentry, then keep the local warning for dev logs.
    Sentry.captureException(error);
    console.warn('ErrorBoundary caught:', error);
  }

  reset = () => this.setState({ hasError: false, message: '' });

  // "Try again" re-renders the same tree, so a crash caused by data loops straight back here.
  // Restart reloads the app from scratch (C9 #28). In development there is no update to reload.
  restart = () => {
    Updates.reloadAsync().catch(() => this.reset());
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <View style={styles.root}>
        <View style={styles.card}>
          <Text style={styles.title}>Something went wrong</Text>
          <Text style={styles.body}>
            The app hit an unexpected error. Your logged data is safe — tap below to recover.
          </Text>
          <Text style={styles.detail} numberOfLines={3}>
            {this.state.message}
          </Text>
          <Pressable style={styles.button} onPress={this.restart}>
            <Text style={styles.buttonText}>Restart the app</Text>
          </Pressable>
          <Pressable style={styles.quiet} onPress={this.reset}>
            <Text style={styles.quietText}>Try again</Text>
          </Pressable>
        </View>
      </View>
    );
  }
}

/**
 * Per-route fallback (C9 #28): exported as `ErrorBoundary` from app/more/_layout and
 * app/(tabs)/_layout, so a crash in one tool replaces that tool only and the tab bar (rendered
 * at the root) stays. Sentry still hears about it.
 */
export function RouteErrorFallback({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  React.useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <View style={styles.root}>
      <View style={styles.card}>
        <Text style={styles.title}>This screen hit a problem</Text>
        <Text style={styles.body}>Your logged data is safe. Go back to Home, or try this screen again.</Text>
        <Text style={styles.detail} numberOfLines={2}>
          {error?.message ?? ''}
        </Text>
        <Pressable
          style={styles.button}
          onPress={() => {
            // expo-router's boundary only resets on retry(); without it Home stays on this card.
            goTab('/');
            void retry();
          }}
        >
          <Text style={styles.buttonText}>Go to Home</Text>
        </Pressable>
        <Pressable style={styles.quiet} onPress={() => void retry()}>
          <Text style={styles.quietText}>Try again</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: FB.bg, alignItems: 'center', justifyContent: 'center', padding: 28 /* own geometry: above the scale */ },
  card: { width: '100%', maxWidth: 360, backgroundColor: FB.card, borderColor: FB.border, borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.xl, gap: SPACE.md },
  title: { color: FB.text, fontSize: SIZE.lg, fontWeight: '800', fontFamily: fonts.extrabold },
  body: { color: FB.muted, fontSize: SIZE.sm, lineHeight: 19, fontFamily: fonts.regular },
  detail: { color: FB.muted, fontSize: SIZE.xs, fontStyle: 'italic', marginTop: 2, fontFamily: fonts.regular },
  button: { backgroundColor: FB.button, borderRadius: RADIUS.md, paddingVertical: SPACE.md, alignItems: 'center', marginTop: SPACE.sm },
  buttonText: { color: '#000', fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold },
  quiet: { paddingVertical: SPACE.md, alignItems: 'center' },
  quietText: { color: FB.muted, fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold },
});
