// Lift player — the 3D lift animation (Documents/DOSR-AI-3D/player) inside a
// WebView. The player is a three.js page; React Native can't draw WebGL in a
// plain view, so it runs in a small embedded browser and we talk to it with
// JSON messages: in, { cmd: 'load' | 'accent' | 'angle' | 'speed' | 'path' |
// 'paused' | 'bg' }; out, { ev: 'ready' | 'loading' | 'loaded' | 'phase' |
// 'error' | 'stats' }.
//
// The page and its models are hosted (EXPO_PUBLIC_LIFT_PLAYER_URL), not
// bundled, so new lifts ship without a store build. Without that URL the
// component renders nothing. react-native-webview is native code, so it has to
// be in the store build; everything that uses it can then ship by OTA.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { useTheme } from '../lib/ThemeContext';

export const LIFT_PLAYER_URL: string | null = process.env.EXPO_PUBLIC_LIFT_PLAYER_URL || null;

type PlayerEvent =
  | { ev: 'ready' }
  | { ev: 'loading'; lift: string }
  | { ev: 'loaded'; lift: string }
  | { ev: 'phase'; name: string }
  | { ev: 'error'; message?: string }
  | { ev: 'stats'; [k: string]: unknown };

export function LiftPlayer({
  lift,
  body = 'm',
  accent,
  speed = 1,
  path = true,
  paused = false,
  onPhase,
  onError,
  style,
}: {
  /** Animation id from the player's lifts.json (meta/app_ids.json maps app lift ids to these). */
  lift: string;
  body?: 'm' | 'f';
  accent?: string;
  speed?: number;
  path?: boolean;
  paused?: boolean;
  onPhase?: (name: string) => void;
  onError?: (message?: string) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const ref = useRef<WebView>(null);
  const [ready, setReady] = useState(false);
  const send = useCallback((m: Record<string, unknown>) => ref.current?.postMessage(JSON.stringify(m)), []);

  // Every prop maps to one command; each is re-sent when it changes, once the page is ready.
  useEffect(() => { if (ready) send({ cmd: 'bg', hex: colors.bg }); }, [ready, colors.bg, send]);
  useEffect(() => { if (ready && accent) send({ cmd: 'accent', hex: accent }); }, [ready, accent, send]);
  useEffect(() => { if (ready) send({ cmd: 'load', lift, fig: body }); }, [ready, lift, body, send]);
  useEffect(() => { if (ready) send({ cmd: 'speed', x: speed }); }, [ready, speed, send]);
  useEffect(() => { if (ready) send({ cmd: 'path', on: path }); }, [ready, path, send]);
  useEffect(() => { if (ready) send({ cmd: 'paused', on: paused }); }, [ready, paused, send]);

  const onMessage = useCallback(
    (e: WebViewMessageEvent) => {
      let m: PlayerEvent;
      try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
      if (m.ev === 'ready') setReady(true);
      else if (m.ev === 'phase') onPhase?.(m.name);
      else if (m.ev === 'error') onError?.(m.message);
    },
    [onPhase, onError],
  );

  if (!LIFT_PLAYER_URL) return null;
  return (
    <View style={[styles.wrap, { backgroundColor: colors.bg }, style]}>
      <WebView
        ref={ref}
        source={{ uri: LIFT_PLAYER_URL }}
        onMessage={onMessage}
        originWhitelist={['https://*']}
        javaScriptEnabled
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        allowsInlineMediaPlayback
        setSupportMultipleWindows={false}
        style={{ backgroundColor: 'transparent' }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden', borderRadius: 18 },
});
