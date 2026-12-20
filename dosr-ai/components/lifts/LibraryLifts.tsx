// Library → Lifts (lab F3vXRMtEtLFFLJr2Ymy2CF, approved 10-28): every lift in
// the app, searchable, filtered by push / pull / legs / core. Lifts you've
// logged float to the top. A row shows the lift's poster frame; a lift with no
// animation yet shows a body glyph instead, and its page opens the muscle view.
//
// A lift's page slides in OVER the list instead of being pushed as a route
// (11-02): one LiftGuideView stays mounted after the first open and only its
// `id` changes, so the 3D player's WebView (browser start, 600 KB script, WebGL,
// body model) boots once per Library visit. Later lifts only fetch their motion.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { useTheme } from '../../lib/ThemeContext';
import { Chip, useOnAccent } from '../nutrition/kit';
import { fonts, RADIUS, SIZE, SPACE } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useLiftSessions, useGymSetup } from '../../lib/AppDataContext';
import { LIFT_EQUIP_LABEL, LIFT_EXERCISES, type LiftExercise } from '../../lib/lifts';
import { liftPoster } from '../../lib/liftAnim';
import { LiftGuideView } from './LiftGuideView';
import { useHideMascotCorner } from '../Mascot';
import { useIsFocused } from '@react-navigation/native';

import { AppTextInput } from '../Input';
import { FilterKey, LiftFilterSheet, labelOf, matches, MOVES } from './LiftFilters';
import { Backdrop } from '../Backdrop';

import { kumaScrolled } from '../../lib/kumaTuck';
export function LibraryLifts({ switcher, hidden = false }: { switcher: React.ReactNode; hidden?: boolean }) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C2 #8)
  const { customExercises } = useGymSetup();
  const { liftSessions } = useLiftSessions();
  const { width } = useWindowDimensions();
  // openId: the page on screen now. shownId: the page kept mounted (the last one opened).
  const [openId, setOpenId] = useState<string | null>(null);
  const [shownId, setShownId] = useState<string | null>(null);
  const slide = useRef(new Animated.Value(0)).current;
  const openLift = (id: string) => {
    setShownId(id);
    setOpenId(id);
    Animated.timing(slide, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  };
  const closeLift = useCallback(() => {
    setOpenId(null);
    Animated.timing(slide, { toValue: 0, duration: 220, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start();
  }, [slide]);
  // Another tab on screen: the kept player stops drawing (battery, and no lag elsewhere).
  // `hidden`: the Library is showing Compounds; this half stays mounted (C7 #7) but idle.
  const focused = useIsFocused() && !hidden;
  useEffect(() => {
    if (!openId || !focused) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeLift();
      return true;
    });
    return () => sub.remove();
  }, [openId, focused, closeLift]);
  // Only while this tab is on screen: the hide is shared with the Gym and rest pills, and a lift page
  // left open behind another tab must not take the rest timer off every screen (Home audit 11-21).
  useHideMascotCorner(openId !== null && focused);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [sheet, setSheet] = useState(false);

  const logged = useMemo(() => {
    const n = new Map<string, number>();
    for (const s of liftSessions) n.set(s.exerciseId, (n.get(s.exerciseId) ?? 0) + 1);
    return n;
  }, [liftSessions]);

  const all = useMemo(() => [...LIFT_EXERCISES.filter((e) => e.id !== 'cardio_other'), ...customExercises], [customExercises]);
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all
      .filter((e) => matches(e, picked))
      .filter((e) => !needle || `${e.l} ${e.muscle} ${LIFT_EQUIP_LABEL[e.equip] ?? ''}`.toLowerCase().includes(needle))
      .sort((a, b) => (logged.get(b.id) ?? 0) - (logged.get(a.id) ?? 0));
  }, [all, q, logged, picked]);
  // D28 (his pick F2, 12-10): one Filter key; the row beside it is what you've picked, each pick a
  // chip with ×. Nothing picked: the four movements fill the row as quick picks, so it's never half
  // empty. Movement, type, equipment and muscle all live in `picked` (lib: ./LiftFilters).
  // Kit Chip buzzes on its own: no second haptic here.
  const addMove = (id: string) => setPicked([`move:${id}`]);
  const drop = (k: string) => setPicked((p) => p.filter((x) => x !== k));
  const filterRow = (
    <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
      <FilterKey
        n={picked.length}
        label="Filter lifts"
        onPress={() => {
          haptic('light');
          setSheet(true);
        }}
      />
      {picked.length === 0 ? (
        MOVES.map((m) => <Chip key={m.id} label={m.l} onPress={() => addMove(m.id)} height={44} style={{ flex: 1, paddingHorizontal: 0 }} />)
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, gap: SPACE.sm }}>
          {picked.map((k) => (
            <Chip
              key={k}
              label={labelOf(k)}
              on
              onPress={() => drop(k)}
              height={44}
              accessibilityLabel={`Remove ${labelOf(k)}`}
              right={<Icon name="x" size={11} color={onAccent} strokeWidth={2.6} />}
              style={{ flexGrow: 1 }}
            />
          ))}
        </ScrollView>
      )}
    </View>
  );

  const header = (
    <View style={{ gap: SPACE.md, marginBottom: 2 }}>
      {switcher}
      <View style={{ position: 'relative' }}>
        <View style={{ position: 'absolute', left: 12, top: 0, bottom: 0, justifyContent: 'center', zIndex: 1 }}>
          <Icon name="search" size={14} color={colors.mutedHi} />
        </View>
        <AppTextInput
          maxLength={80}
          value={q}
          onChangeText={setQ}
          placeholder="Search lifts, muscles, equipment…"
          placeholderTextColor={colors.muted}
          style={{
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: RADIUS.md,
            paddingVertical: SPACE.md,
            paddingLeft: 36, // own geometry: above the scale
            paddingRight: SPACE.md,
            color: colors.ink,
            fontSize: SIZE.sm,
            fontFamily: fonts.medium,
            fontWeight: '500',
          }}
        />
      </View>
      {filterRow}
      <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.semibold, letterSpacing: 0.5, paddingHorizontal: 2 }}>
        {list.length} {list.length === 1 ? 'lift' : 'lifts'}
      </Text>
      <LiftFilterSheet visible={sheet} picked={picked} onChange={setPicked} count={list.length} onClose={() => setSheet(false)} />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    {/* The same backdrop as the Compounds half, so the look doesn't change on the switch (E14). */}
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <FlatList
        data={list}
        keyExtractor={(e) => e.id}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg, paddingBottom: 120 /* own geometry: scroll-end clearance */, gap: SPACE.sm }}
        // Kuma tucks away while this scrolls (C175 A, lib/kumaTuck).
        onScroll={kumaScrolled}
        scrollEventThrottle={48}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        initialNumToRender={14}
        // Hidden (pre-mounted behind Compounds, D24): keep only the first rows, so the rest of the list
        // and its posters don't load for someone who never opens Lifts. Only the shown list takes the
        // iOS status-bar tap.
        windowSize={hidden ? 1 : undefined}
        scrollsToTop={!hidden}
        renderItem={({ item }) => <LiftRow lift={item} logged={logged.get(item.id) ?? 0} onPress={() => openLift(item.id)} />}
        ListEmptyComponent={
          <Text style={{ fontSize: SIZE.sm, color: colors.muted, textAlign: 'center', paddingVertical: 32 /* own geometry: above the scale */, fontFamily: fonts.regular }}>No lifts match that</Text>
        }
      />
    </SafeAreaView>
      {shownId && (
        <Animated.View
          pointerEvents={openId ? 'auto' : 'none'}
          accessibilityElementsHidden={!openId}
          importantForAccessibility={openId ? 'auto' : 'no-hide-descendants'}
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg, transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [width, 0] }) }] }]}
        >
          <LiftGuideView id={shownId} onBack={closeLift} active={openId !== null && focused} />
        </Animated.View>
      )}
    </View>
  );
}

function LiftRow({ lift, logged, onPress }: { lift: LiftExercise; logged: number; onPress: () => void }) {
  const { colors } = useTheme();
  const poster = liftPoster(lift.id);
  return (
    <Pressable
      onPress={() => {
        haptic('light');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${lift.l}, open`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.md,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: RADIUS.lg,
        padding: SPACE.sm,
        paddingRight: SPACE.lg,
      }}
    >
      <View style={{ width: 52, height: 52, borderRadius: RADIUS.md, overflow: 'hidden', backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        {poster ? (
          <Image source={{ uri: poster }} style={{ width: 52, height: 52 }} contentFit="cover" transition={150} />
        ) : (
          <View style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.emDim }}>
            <Icon name="body" size={22} color={colors.em} strokeWidth={1.8} />
          </View>
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: -0.2 }} numberOfLines={1}>
          {lift.l}
        </Text>
        <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.regular }} numberOfLines={1}>
          {lift.muscle} · {LIFT_EQUIP_LABEL[lift.equip] ?? lift.equip}
        </Text>
      </View>
      {logged > 0 && (
        <View style={{ backgroundColor: colors.emDim, borderWidth: 1, borderColor: colors.emLine, borderRadius: RADIUS.sm, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm }}>
          <Text style={{ fontSize: 9.5 /* own geometry: small badge */, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>
            {logged}× logged
          </Text>
        </View>
      )}
      <Icon name="chevR" size={13} color={colors.mutedHi} />
    </Pressable>
  );
}
