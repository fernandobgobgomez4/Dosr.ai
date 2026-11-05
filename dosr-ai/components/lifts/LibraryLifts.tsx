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
import { Animated, BackHandler, Easing, FlatList, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useAppData } from '../../lib/AppDataContext';
import { LIFT_EQUIP_LABEL, LIFT_EXERCISES, type LiftExercise } from '../../lib/lifts';
import { liftPoster } from '../../lib/liftAnim';
import { LiftGuideView } from './LiftGuideView';
import { useHideMascotCorner } from '../Mascot';
import { useIsFocused } from '@react-navigation/native';

const CATS = [
  { id: 'all', l: 'All' },
  { id: 'push', l: 'Push' },
  { id: 'pull', l: 'Pull' },
  { id: 'legs', l: 'Legs' },
  { id: 'core', l: 'Core' },
] as const;

export function LibraryLifts({ switcher }: { switcher: React.ReactNode }) {
  const { colors } = useTheme();
  const { liftSessions, customExercises } = useAppData();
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
  useEffect(() => {
    if (!openId) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeLift();
      return true;
    });
    return () => sub.remove();
  }, [openId, closeLift]);
  useHideMascotCorner(openId !== null);
  // Another tab on screen: the kept player stops drawing (battery, and no lag elsewhere).
  const focused = useIsFocused();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<(typeof CATS)[number]['id']>('all');

  const logged = useMemo(() => {
    const n = new Map<string, number>();
    for (const s of liftSessions) n.set(s.exerciseId, (n.get(s.exerciseId) ?? 0) + 1);
    return n;
  }, [liftSessions]);

  const all = useMemo(() => [...LIFT_EXERCISES, ...customExercises], [customExercises]);
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all
      .filter((e) => cat === 'all' || e.cat === cat)
      .filter((e) => !needle || `${e.l} ${e.muscle} ${LIFT_EQUIP_LABEL[e.equip] ?? ''}`.toLowerCase().includes(needle))
      .sort((a, b) => (logged.get(b.id) ?? 0) - (logged.get(a.id) ?? 0));
  }, [all, cat, q, logged]);

  const header = (
    <View style={{ gap: 11, marginBottom: 2 }}>
      <View>
        <Text style={{ fontSize: 11, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.semibold, letterSpacing: 1.1, textTransform: 'uppercase' }}>
          Reference
        </Text>
        <Text style={{ fontSize: 28, fontWeight: '800', color: colors.white, fontFamily: fonts.extrabold, lineHeight: 30.8, marginTop: 3, letterSpacing: -0.84 }}>
          Library
        </Text>
      </View>
      {switcher}
      <View style={{ position: 'relative' }}>
        <View style={{ position: 'absolute', left: 12, top: 0, bottom: 0, justifyContent: 'center', zIndex: 1 }}>
          <Icon name="search" size={14} color={colors.mutedHi} />
        </View>
        <TextInput
          maxLength={80}
          value={q}
          onChangeText={setQ}
          placeholder="Search lifts, muscles, equipment…"
          placeholderTextColor={colors.muted}
          style={{
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 11,
            paddingVertical: 11,
            paddingLeft: 36,
            paddingRight: 12,
            color: colors.white,
            fontSize: 13,
            fontFamily: fonts.medium,
            fontWeight: '500',
          }}
        />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 5, paddingHorizontal: 16 }} keyboardShouldPersistTaps="handled">
        {CATS.map((c) => {
          const active = cat === c.id;
          return (
            <Pressable
              key={c.id}
              onPress={() => {
                haptic('light');
                setCat(c.id);
              }}
              hitSlop={6}
              style={{
                backgroundColor: active ? colors.em : colors.card,
                borderWidth: 1,
                borderColor: active ? 'transparent' : colors.border,
                borderRadius: 9,
                paddingVertical: 9,
                paddingHorizontal: 14,
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', fontFamily: fonts.bold, color: active ? '#000' : colors.text }}>{c.l}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <Text style={{ fontSize: 10, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.semibold, letterSpacing: 0.5, paddingHorizontal: 2 }}>
        {list.length} {list.length === 1 ? 'lift' : 'lifts'}
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <FlatList
        data={list}
        keyExtractor={(e) => e.id}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 120, gap: 8 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        initialNumToRender={14}
        renderItem={({ item }) => <LiftRow lift={item} logged={logged.get(item.id) ?? 0} onPress={() => openLift(item.id)} />}
        ListEmptyComponent={
          <Text style={{ fontSize: 13, color: colors.muted, textAlign: 'center', paddingVertical: 32, fontFamily: fonts.regular }}>No lifts match that</Text>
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
        gap: 12,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 14,
        padding: 8,
        paddingRight: 14,
      }}
    >
      <View style={{ width: 52, height: 52, borderRadius: 10, overflow: 'hidden', backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        {poster ? (
          <Image source={{ uri: poster }} style={{ width: 52, height: 52 }} contentFit="cover" transition={150} />
        ) : (
          <View style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.emDim }}>
            <Icon name="body" size={22} color={colors.em} strokeWidth={1.8} />
          </View>
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 14, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.white, letterSpacing: -0.2 }} numberOfLines={1}>
          {lift.l}
        </Text>
        <Text style={{ fontSize: 11, color: colors.mutedHi, fontFamily: fonts.regular }} numberOfLines={1}>
          {lift.muscle} · {LIFT_EQUIP_LABEL[lift.equip] ?? lift.equip}
        </Text>
      </View>
      {logged > 0 && (
        <View style={{ backgroundColor: colors.emDim, borderWidth: 1, borderColor: colors.emLine, borderRadius: 6, paddingVertical: 3, paddingHorizontal: 7 }}>
          <Text style={{ fontSize: 9.5, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>
            {logged}× logged
          </Text>
        </View>
      )}
      <Icon name="chevR" size={13} color={colors.mutedHi} />
    </Pressable>
  );
}
