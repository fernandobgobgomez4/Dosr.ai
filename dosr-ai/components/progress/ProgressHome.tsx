// Progress (1.1.2, his pick 12-26): four shelves, one per part. Each shelf holds the part's own object at
// five points from the first log to today, the latest one big, so "is it going up?" is one look. A tap opens
// that part's then and now (/more/progress-area). Under them: weight, Kuma's recap, photos, the three doors.
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, type Href } from 'expo-router';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { Pip } from '../home/TodayHand';
import { useHideMascotCorner } from '../Mascot';
import { useIsFocused } from '@react-navigation/native';
import { BOLD, useKit } from '../nutrition/kit';
import { artGround } from '../parts/PartArt';
import { ART_RATIO, GainArt } from './GainArt';
import { LogPart, type LogKind } from './LogPart';
import { PhotoStrip } from './PhotoStrip';
import { ProgressLocked } from './ProgressLocked';
import { PhotoSheet } from './Sheets';
import { CheckInBox, CheckInRecapSheet } from './CheckInRecap';
import { DARK_PALETTE, fonts, PART_ART, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { useTextScale } from '../../lib/useTextScale';
import { haptic } from '../../lib/haptics';
import { kumaScrolled } from '../../lib/kumaTuck';
import { photoAddedDay } from '../../lib/lifts';
import { dayOffset } from '../../lib/progress/useProgress';
import { dateLabel, leadOf, readText, useGains, type Gain } from '../../lib/progress/gains';
import { useBodyLogs } from '../../lib/AppDataContext';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { useSession } from '../../lib/SessionContext';
import { useProgressGrace } from '../../lib/progressGrace';
import type { PlateUnit } from '../../lib/plates';
import type { HistoryPart } from '../../lib/history';

const PARTS: HistoryPart[] = ['dose', 'lift', 'food', 'water'];
/** A part with nothing logged: its name, and the one tap that starts it. */
export const EMPTY: Record<HistoryPart, { name: string; log: string }> = {
  dose: { name: 'Doses', log: 'Log a dose' }, lift: { name: 'Training', log: 'Log a lift' }, food: { name: 'Food', log: 'Log a meal' }, water: { name: 'Water', log: 'Log water' },
};
// The photo sheet slides away before the paywall comes up (two modals at once drop the second on iOS).
const MODAL_HANDOFF_MS = 450;
/** The free photo row rests for this many days after a photo. */
const PHOTO_REST_DAYS = 10;
const TAB_BAR = 84;
const cap = { maxFontSizeMultiplier: TEXT_SCALE_CAP };
const tnum = { fontVariant: ['tabular-nums' as const] };
const T = DARK_PALETTE; // the shelf is dark on every look (see artGround), so its words are too

const Shelf = memo(function Shelf({ p, gain, unit, h, W, onOpen, onLog }: { p: HistoryPart; gain: Gain | null; unit: PlateUnit; h: number; W: number; onOpen: (p: HistoryPart) => void; onLog: (p: HistoryPart) => void }) {
  const c = PART_ART[p];
  const scale = useTextScale();
  const inner = W - 2 * SPACE.md - 2;
  const steps = gain ? gain.steps : [null, null, null, null, null];
  let last = -1; steps.forEach((s, i) => { if (s) last = i; });
  const big = gain && gain.days < 35 ? Math.max(0, last) : 4; // the latest step is always the big one, wherever the record has got to
  const artH = h - 48 - 9;
  // Height sets the big one; the other four share what is left of the shelf.
  const ratio = ART_RATIO[p];
  const bigW = Math.min(artH * ratio, inner * 0.31);
  const smallW = Math.min((inner - bigW - 4 * 7) / 4, artH * 0.74 * ratio);
  const gap = (inner - bigW - 4 * smallW) / 4;
  const name = gain?.name ?? EMPTY[p].name;
  const now = gain ? readText(gain, gain.now ?? gain.then) : '';
  const both = !!gain?.now && W >= 330 && W / scale >= 300 && readText(gain, gain.then) !== now; // a small phone, or large text, has room for one number
  const u = gain?.unit ? ` ${gain.unit}` : '';
  return (
    <Pressable
      onPress={() => { haptic('light'); if (gain) onOpen(p); else onLog(p); }}
      accessibilityRole="button"
      accessibilityLabel={gain ? `${name}: ${gain.now ? `${readText(gain, gain.then)} at the start, ${now}${u} now` : `${now}${u}`}. Open` : `${name}: nothing logged yet. ${EMPTY[p].log}`}
      style={{ height: h, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: `${c}66`, backgroundColor: artGround(p), overflow: 'hidden', paddingHorizontal: SPACE.md }}
    >
      <View style={{ height: 40, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
        <Pip k={p} size={15} filled color={c} />
        <Text {...cap} numberOfLines={1} style={{ flex: 1, fontSize: SIZE.md, fontFamily: fonts.bold, letterSpacing: -0.2, color: T.ink }}>{name}</Text>
        {gain ? (
          <Text {...cap} numberOfLines={1} style={{ fontSize: SIZE.xl, fontFamily: fonts.extrabold, letterSpacing: -0.7, color: T.ink, ...tnum }}>
            {both && <Text style={{ fontSize: SIZE.md, fontFamily: fonts.semibold, letterSpacing: -0.2, color: T.mutedHi }}>{`${readText(gain, gain.then)} → `}</Text>}
            {now}
            <Text style={{ fontSize: SIZE.sm, letterSpacing: 0, fontFamily: fonts.semibold, color: T.mutedHi }}>{u}</Text>
          </Text>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, borderRadius: RADIUS.md, borderWidth: 1, borderColor: c, paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs }}>
            <Icon name="plus" size={12} color={c} strokeWidth={2.6} />
            <Text {...cap} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: c }}>{EMPTY[p].log}</Text>
          </View>
        )}
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: SPACE.md, right: SPACE.md, bottom: 9, flexDirection: 'row', alignItems: 'flex-end', gap }}>
        {steps.map((s, i) => { // index key: five fixed steps
          const r = (i === big && gain?.now) || s; // the big one is drawn from the number above it
          return <View key={i} style={{ opacity: r ? 1 : gain ? 0.16 : 0.34 }}><GainArt p={p} w={i === big ? bigW : smallW} gain={gain} r={r} unit={unit} /></View>;
        })}
      </View>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 9, backgroundColor: artGround(p, 0.34), borderTopWidth: 1.5, borderTopColor: c }} />
    </Pressable>
  );
});

/** Body weight, plainly: no colour and no verdict. Opens the Body page. */
export function WeightRow({ weight }: { weight: ReturnType<typeof useGains>['weight'] }) {
  const kit = useKit();
  const router = useRouter();
  return (
    <Pressable onPress={() => { haptic('light'); router.push('/more/blade?id=body' as Href); }} accessibilityRole="button" accessibilityLabel={weight ? `Weight: ${weight.now != null ? `${weight.then} at the start, ` : ''}${weight.now ?? weight.then} ${weight.unit}. Open` : 'Weight. Add your first weigh-in'}
      style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: kit.line2, backgroundColor: kit.card, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.sm }}>
      {/* The number sits by its name, on the left: the right end is where Kuma rests. */}
      <Text {...cap} style={{ marginRight: SPACE.sm, fontSize: SIZE.md, fontFamily: fonts.bold, color: kit.white }}>Weight</Text>
      {weight ? (
        <Text {...cap} style={{ fontSize: SIZE.xl, fontFamily: fonts.bold, color: kit.white, letterSpacing: -0.6, ...tnum }}>
          {weight.now != null && weight.now !== weight.then && <Text style={{ fontSize: SIZE.md, letterSpacing: 0, fontFamily: fonts.medium, color: kit.colors.mutedHi }}>{`${weight.then} → `}</Text>}
          {weight.now ?? weight.then}<Text style={{ fontSize: SIZE.sm, letterSpacing: 0, color: kit.colors.mutedHi }}> {weight.unit}</Text>
        </Text>
      ) : <Text {...cap} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: kit.colors.mutedHi }}>Add a weigh-in</Text>}
      <View style={{ flex: 1 }} />
      <Icon name="chevR" size={14} color={kit.colors.mutedHi} strokeWidth={2.2} />
    </Pressable>
  );
}

export function ProgressHome() {
  const kit = useKit();
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  // Free = known and not Pro (past the 7-day trial, no subscription). While the entitlement is still
  // loading the full page shows, so a subscriber never sees the Pro card flash on a cold start.
  // No session = an email sign-up still waiting on its link (day 0, trial not started yet): never locked
  // (same guard as onboarding's Pro rows).
  const { isPro, entitlementsKnown, presentPaywall } = useRevenueCat();
  const { session } = useSession();
  // A 1.0.x account (Progress was free there) keeps it open 7 more days from its first 1.1 open (C12).
  const grace = useProgressGrace();
  const locked = entitlementsKnown && !isPro && !!session && !grace.active;
  const unlock = () => presentPaywall('default', { placement: 'progress' });
  const { progressPhotos } = useBodyLogs();
  const g = useGains();
  const { P, today } = g;
  const [checkin, setCheckin] = useState(false);
  const [log, setLog] = useState<LogKind | null>(null);
  // Free: a photo can still be taken and saved; the time-lapse (then and now) is Pro (D10, C21).
  const [photoSheet, setPhotoSheet] = useState(false);
  // Compare waits for the sheet to slide away; decided when it fires (a purchase mid-sheet opens the time-lapse).
  const handoff = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lockedNow = useRef(false);
  useEffect(() => { lockedNow.current = locked; }, [locked]);
  useEffect(() => () => { if (handoff.current) clearTimeout(handoff.current); }, []);
  const lastCheck = P.checkins[P.checkins.length - 1];
  // The photo row rests from the day the last photo was ADDED (C25), not the day in it.
  const lastPhoto = (progressPhotos || []).reduce((m, p) => { const d = photoAddedDay(p); return d > m ? d : m; }, '');
  const photoDue = !lastPhoto || lastPhoto < dayOffset(today, -PHOTO_REST_DAYS);
  const photos = () => router.push('/more/progress-photos' as Href);
  // On a short phone the shelves run past the fold and Kuma would sit on one: he steps out here.
  const focused = useIsFocused();
  const short = height < 700;
  useHideMascotCorner(short && focused);

  // Free: a tap on a shelf is the "click on it": the paywall, not the part. Logging stays free.
  const open = useRef<(p: HistoryPart) => void>(() => {});
  open.current = (p) => (locked ? presentPaywall('default', { placement: 'progress_card' }) : router.push(`/more/progress-area?part=${p}` as Href));
  const onOpen = useCallback((p: HistoryPart) => open.current(p), []);
  const onLog = useCallback((p: HistoryPart) => (p === 'water' ? router.push('/more/water' as Href) : setLog(p)), [router]);

  const W = Math.min(width, 480) - 2 * SPACE.lg;
  // All four fit above the tab bar, with Kuma's corner clear of the last one.
  const h = Math.max(short ? 116 : 134, Math.min(176, (height - TAB_BAR - 64 - 3 * SPACE.sm - (short ? 24 : 72)) / 4));
  const checkInRow = <CheckInBox checkins={P.checkins} done={P.checkedInThisWeek} onOpen={() => setCheckin(true)} />;
  const doors: { l: string; icon: React.ComponentProps<typeof Icon>['name']; go: Href }[] = [
    { l: 'Timeline', icon: 'clock', go: '/more/progress-timeline' as Href },
    { l: 'Photos', icon: 'camera', go: '/more/progress-photos' as Href },
    { l: 'Share', icon: 'share', go: '/more/progress-share' as Href },
  ];
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.md, paddingBottom: 172 /* own geometry: clears the tab bar */, gap: SPACE.md }} showsVerticalScrollIndicator={false}
        // Kuma tucks away while this scrolls (C175 A, lib/kumaTuck).
        onScroll={kumaScrolled}
        scrollEventThrottle={48}
      >
        <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
          <Text {...cap} accessibilityRole="header" style={{ flex: 1, fontSize: SIZE.xxl, ...BOLD, color: kit.white, letterSpacing: -0.8 }}>Progress</Text>
          {P.hydrated && g.start && <Text {...cap} style={{ fontSize: SIZE.sm, fontFamily: fonts.medium, color: kit.colors.mutedHi }}>{g.start === today ? 'Day 1' : `Since ${dateLabel(g.start, today)}`}</Text>}
        </View>

        <View style={{ gap: SPACE.sm }}>
          {PARTS.map((p) => (P.hydrated ? <Shelf key={p} p={p} gain={leadOf(g, p)} unit={g.unit} h={h} W={W} onOpen={onOpen} onLog={onLog} /> : <View key={p} style={{ height: h }} />))}
        </View>

        {/* The weekly check-in is free (C10): for a free account it sits above the Pro card, not dimmed under it. */}
        {locked && checkInRow}
        {locked && photoDue && (
          <Pressable onPress={() => { haptic('light'); if (handoff.current) clearTimeout(handoff.current); setPhotoSheet(true); }} accessibilityRole="button" style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: kit.line2, backgroundColor: kit.card, paddingHorizontal: SPACE.lg }}>
            <Icon name="camera" size={18} color={kit.white} strokeWidth={2} />
            <Text {...cap} style={{ flex: 1, fontSize: SIZE.md, ...BOLD, color: kit.white }}>Take a progress photo</Text>
            <Icon name="chevR" size={14} color={kit.colors.mutedHi} strokeWidth={2.2} />
          </Pressable>
        )}
        {locked && <ProgressLocked onUnlock={unlock} />}

        {/* Free: what Pro adds, dimmed. Its own rows take no taps and are hidden from screen readers; a tap
            anywhere on it opens the paywall ("when they click on it they find out"). Always mounted, so the
            lock flipping (a purchase, the trial ending) never resets the scroll. */}
        <Pressable onPress={unlock} disabled={!locked} feel="none" accessible={false}>
          <View
            pointerEvents={locked ? 'none' : 'auto'}
            accessibilityElementsHidden={locked}
            importantForAccessibility={locked ? 'no-hide-descendants' : 'auto'}
            style={{ gap: SPACE.md, opacity: locked ? 0.28 : 1 }}
          >
            <WeightRow weight={g.weight} />
            {!locked && checkInRow}
            <PhotoStrip onAdd={photos} />
            <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
              {doors.map((d) => (
                <Pressable key={d.l} onPress={() => { haptic('light'); router.push(d.go); }} accessibilityRole="button" style={{ flex: 1, alignItems: 'center', gap: SPACE.sm, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: kit.line2, backgroundColor: kit.card, paddingVertical: SPACE.md }}>
                  <Icon name={d.icon} size={18} color={kit.white} strokeWidth={2} />
                  <Text {...cap} style={{ fontSize: SIZE.xs, ...BOLD, color: kit.text }}>{d.l}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </Pressable>
      </ScrollView>

      {log && <LogPart part={log} onClose={() => setLog(null)} />}
      {checkin && (
        <CheckInRecapSheet checkins={P.checkins} editing={P.checkedInThisWeek ? lastCheck : undefined} onSave={(c) => P.saveCheckIn(c)} onClose={() => setCheckin(false)} />
      )}
      {photoSheet && <PhotoSheet onCompare={() => { if (handoff.current) clearTimeout(handoff.current); handoff.current = setTimeout(() => (lockedNow.current ? unlock() : photos()), MODAL_HANDOFF_MS); }} onClose={() => setPhotoSheet(false)} />}
    </SafeAreaView>
  );
}
