// Lift player — the 3D lift animation (Documents/DOSR-AI-3D/player) inside a
// WebView. The player is a three.js page; React Native can't draw WebGL in a
// plain view, so it runs in a small embedded browser and we talk to it with
// JSON messages: in, { cmd: 'load' | 'accent' | 'angle' | 'speed' | 'path' |
// 'paused' | 'bg' }; out, { ev: 'ready' | 'loading' | 'loaded' | 'phase' |
// 'error' | 'stats' }.
//
// The script and models are hosted (Supabase Storage, bucket lift-player, or
// EXPO_PUBLIC_LIFT_PLAYER_URL), not bundled, so new lifts ship without a store
// build. The page itself is the few lines below, handed to the WebView with the
// host as its base URL: Storage won't serve an .html file as a page, and this
// keeps the script and models same-origin.
//
// No `lift` means no animation yet: the player shows a standing body with
// `muscles` lit in the accent, turning slowly. react-native-webview is native code, so it has to
// be in the store build; everything that uses it can then ship by OTA.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { useTheme } from '../lib/ThemeContext';

export const LIFT_PLAYER_URL: string =
  process.env.EXPO_PUBLIC_LIFT_PLAYER_URL || 'https://jkyqoatqlfdmfvhnebfj.supabase.co/storage/v1/object/public/lift-player/';

const PAGE = `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<style>html,body{margin:0;height:100%;background:#0d0d10;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none}
#stage{position:fixed;inset:0}#stage canvas{display:block;width:100%;height:100%}</style></head>
<body><div id="stage"></div><script src="player.js"></script></body></html>`;

type PlayerEvent =
  | { ev: 'ready' }
  | { ev: 'loading'; lift: string }
  | { ev: 'loaded'; lift: string }
  | { ev: 'phase'; name: string }
  | { ev: 'error'; message?: string }
  | { ev: 'stats'; [k: string]: unknown };

export function LiftPlayer({
  lift,
  muscles,
  body = 'm',
  accent,
  speed = 1,
  path = true,
  paused = false,
  onPhase,
  onError,
  style,
}: {
  /** Animation id from the player's lifts.json (content/lifts/anim.json maps app lift ids to these). Null: muscle view. */
  lift: string | null;
  /** Muscle view only: the player's muscle names to light (Chest, Lats, Front delts…). */
  muscles?: string[];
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
  const fig = body === 'f' ? 'F' : 'M';
  const muscleKey = (muscles || []).join(',');
  useEffect(() => {
    if (!ready) return;
    if (lift) send({ cmd: 'load', lift, fig });
    else send({ cmd: 'muscles', groups: muscleKey ? muscleKey.split(',') : [], fig });
  }, [ready, lift, muscleKey, fig, send]);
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

  return (
    <View style={[styles.wrap, { backgroundColor: colors.bg }, style]}>
      <WebView
        ref={ref}
        source={{ html: PAGE, baseUrl: LIFT_PLAYER_URL }}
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
