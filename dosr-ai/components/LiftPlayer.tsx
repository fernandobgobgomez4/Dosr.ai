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
//
// The first open downloads the body, the motion and the script (~2 MB) and boots
// the WebView, so the Library keeps one player mounted and swaps lifts in it. So
// `poster`, the lift's still frame, covers the player until the page says
// 'loaded', then fades out. The list rows already cached it, so it's instant.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { ShutterLoader } from './ShutterLoader';
import { Pressable } from './Pressable';
import { Image } from 'expo-image';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { useTheme } from '../lib/ThemeContext';
import { RADIUS, SIZE, SPACE, fonts } from '../lib/theme';

export const LIFT_PLAYER_URL: string =
  process.env.EXPO_PUBLIC_LIFT_PLAYER_URL || 'https://jkyqoatqlfdmfvhnebfj.supabase.co/storage/v1/object/public/lift-player/';

const PAGE = `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<style>html,body{margin:0;height:100%;background:#0d0d10;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none}
#stage{position:fixed;inset:0}#stage canvas{display:block;width:100%;height:100%}</style></head>
<body><div id="stage"></div><script src="player.js"></script></body></html>`;

// The pose the player stands in for the muscle view (player.js STILL_POSE).
const STILL_POSE = 'jumping_jack';
// No 'loaded' by then (bad signal, stalled download): offer a retry instead of an endless spinner.
const LOAD_TIMEOUT_MS = 20000;

type PlayerEvent =
  | { ev: 'ready' }
  | { ev: 'loading'; lift: string }
  | { ev: 'loaded'; lift: string }
  | { ev: 'phase'; name: string }
  | { ev: 'error'; msg?: string; message?: string }
  | { ev: 'stats'; [k: string]: unknown };

export function LiftPlayer({
  lift,
  muscles,
  poster,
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
  /** The still frame shown until the 3D view has loaded. None: a quiet spinner. */
  poster?: string | null;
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
  const [covered, setCovered] = useState(true);
  const [failed, setFailed] = useState(false);
  const [boot, setBoot] = useState(0); // bumped to reload the page after iOS/Android kills it
  const fade = useRef(new Animated.Value(1)).current;
  const send = useCallback((m: Record<string, unknown>) => ref.current?.postMessage(JSON.stringify(m)), []);

  // Every prop maps to one command; each is re-sent when it changes, once the page is ready.
  useEffect(() => { if (ready) send({ cmd: 'bg', hex: colors.bg }); }, [ready, colors.bg, send]);
  useEffect(() => { if (ready && accent) send({ cmd: 'accent', hex: accent }); }, [ready, accent, send]);
  const fig = body === 'f' ? 'F' : 'M';
  const muscleKey = (muscles || []).join(',');
  // The Library keeps one player alive and swaps lifts in it (11-02): a new lift
  // brings the still-frame cover back until that lift says 'loaded'. A body
  // swap (M/F) keeps the current picture, as before.
  const shownKey = lift ?? `muscles:${muscleKey}`;
  const lastKey = useRef(shownKey);
  // The lift id the player will answer 'loaded' with; a late 'loaded' for another lift is ignored.
  const waitingFor = useRef<string>(lift ?? STILL_POSE);
  const fadeArmed = useRef(false);
  // The 450 ms reveal fallback, cleared on lift change and unmount (C7 #39).
  const revealTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearRevealTimer = () => {
    if (revealTimer.current) clearTimeout(revealTimer.current);
    revealTimer.current = null;
  };
  useEffect(() => clearRevealTimer, []);
  // Layout effect, not effect: the cover is back BEFORE the first frame of the new lift's page is
  // drawn, so the previous lift never flashes while the page slides in.
  useLayoutEffect(() => {
    if (lastKey.current === shownKey) return;
    lastKey.current = shownKey;
    clearRevealTimer();
    fade.stopAnimation();
    fade.setValue(1);
    setCovered(true);
    setFailed(false);
  }, [shownKey, fade]);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!ready) return;
    waitingFor.current = lift ?? STILL_POSE;
    fadeArmed.current = false;
    if (lift) send({ cmd: 'load', lift, fig });
    else send({ cmd: 'muscles', groups: muscleKey ? muscleKey.split(',') : [], fig });
  }, [ready, lift, muscleKey, fig, send, attempt]);
  // While the cover is up, a load that never answers turns into "Try again".
  useEffect(() => {
    if (!covered || failed) return;
    const t = setTimeout(() => setFailed(true), LOAD_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [covered, failed, shownKey, attempt, boot]);
  const retry = () => {
    setFailed(false);
    // An error after the lift was showing: reload under the cover, like a first load.
    if (!covered) {
      fade.stopAnimation();
      fade.setValue(1);
      setCovered(true);
    }
    if (ready) setAttempt((n) => n + 1);
    else setBoot((n) => n + 1);
  };
  // The page was killed (iOS drops a background WebView under memory pressure): boot it again,
  // under the cover, instead of leaving a black box.
  const restart = useCallback(() => {
    setReady(false);
    fade.stopAnimation();
    fade.setValue(1);
    setCovered(true);
    setBoot((n) => n + 1);
  }, [fade]);
  const reveal = useCallback(() => {
    if (!fadeArmed.current) return;
    fadeArmed.current = false;
    Animated.timing(fade, { toValue: 0, duration: 260, useNativeDriver: true }).start(({ finished }) => finished && setCovered(false));
  }, [fade]);
  useEffect(() => { if (ready) send({ cmd: 'speed', x: speed }); }, [ready, speed, send]);
  useEffect(() => { if (ready) send({ cmd: 'path', on: path }); }, [ready, path, send]);
  useEffect(() => { if (ready) send({ cmd: 'paused', on: paused }); }, [ready, paused, send]);

  const onMessage = useCallback(
    (e: WebViewMessageEvent) => {
      let m: PlayerEvent;
      try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
      if (m.ev === 'ready') setReady(true);
      else if (m.ev === 'loaded') {
        if (m.lift !== waitingFor.current) return; // a lift we already left
        setFailed(false);
        // 'loaded' lands before the first frame is drawn, and on a phone that frame compiles the
        // shaders. Fade once the player reports its first phase (sent from inside a drawn frame);
        // the muscle view has no phases, so a short fallback covers it.
        fadeArmed.current = true;
        clearRevealTimer();
        revealTimer.current = setTimeout(reveal, 450);
      } else if (m.ev === 'phase') {
        reveal();
        onPhase?.(m.name);
      } else if (m.ev === 'error') {
        setFailed(true);
        onError?.(m.msg ?? m.message);
      }
    },
    [onPhase, onError, reveal],
  );

  return (
    <View style={[styles.wrap, { backgroundColor: colors.bg }, style]}>
      <WebView
        key={boot}
        ref={ref}
        onContentProcessDidTerminate={restart}
        onRenderProcessGone={restart}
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
      {covered && (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.cover, { backgroundColor: colors.bg, opacity: fade }]}>
          {poster ? <Image source={{ uri: poster }} style={styles.poster} contentFit="contain" /> : null}
          {!failed && (
            <View style={styles.spinner}>
              <ShutterLoader size={20} label="Loading the 3D view" />
            </View>
          )}
        </Animated.View>
      )}
      {/* Whenever it failed, also after the lift was showing (C7 #39). */}
      {failed && (
        <Pressable onPress={retry} accessibilityRole="button" accessibilityLabel="Couldn't load the 3D view. Try again" style={[styles.retry, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.retryText, { color: colors.text, flexShrink: 1 }]}>Couldn&apos;t load the 3D view</Text>
          <Text style={[styles.retryText, { color: colors.em }]}>Try again</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden', borderRadius: RADIUS.lg },
  cover: { alignItems: 'center', justifyContent: 'center' },
  poster: { width: '100%', height: '100%' },
  spinner: { position: 'absolute', bottom: 14, right: 14 },
  retry: { position: 'absolute', left: SPACE.md, right: SPACE.md, bottom: SPACE.md, borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  retryText: { fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold },
});
