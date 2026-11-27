// Error boundary — catches render/runtime crashes anywhere in the tree and
// shows a friendly recovery screen instead of a white crash. Colors are
// hardcoded (not themed) so the fallback still renders even if the theme
// provider itself is what failed.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import * as Sentry from '@sentry/react-native';
import { C, RADIUS, SIZE, SPACE, fonts } from '../lib/theme';

type Props = { children: React.ReactNode };
type State = { hasError: boolean; message: string };

// Fixed palette values (lib/theme C is a plain constant, not the theme provider).
const FB = {
  bg: C.bg,
  card: C.card,
  border: '#22222a',
  text: C.text,
  muted: C.mutedHi,
  em: C.em,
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
          <Pressable style={styles.button} onPress={this.reset}>
            <Text style={styles.buttonText}>Try again</Text>
          </Pressable>
        </View>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: FB.bg, alignItems: 'center', justifyContent: 'center', padding: 28 },
  card: { width: '100%', maxWidth: 360, backgroundColor: FB.card, borderColor: FB.border, borderWidth: 1, borderRadius: RADIUS.lg, padding: 20, gap: SPACE.md },
  title: { color: FB.text, fontSize: SIZE.lg, fontWeight: '800', fontFamily: fonts.extrabold },
  body: { color: FB.muted, fontSize: SIZE.sm, lineHeight: 19, fontFamily: fonts.regular },
  detail: { color: FB.muted, fontSize: SIZE.xs, fontStyle: 'italic', marginTop: 2, fontFamily: fonts.regular },
  button: { backgroundColor: FB.em, borderRadius: RADIUS.md, paddingVertical: 13, alignItems: 'center', marginTop: SPACE.sm },
  buttonText: { color: '#000', fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold },
});
