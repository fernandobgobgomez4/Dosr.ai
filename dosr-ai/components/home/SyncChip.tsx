// Home's "Not synced" chip (E33; lab sync-chip-v1, his pick 12-10: option A, Home only, 12 h offline).
// A small amber pill left of the streak chip, the same 34 pt height, so the top bar never shifts.
// It shows only while a change really can't reach the account (lib/syncHealth.ts useSyncNotice):
// 3 server or sign-in failures in a row, or offline changes that have waited 12 h. Being offline at
// the gym never shows it. Tap: a sheet that says nothing is lost, why, and one button. When every
// change is through it turns into "Synced" for 2 s, then it's gone.
import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { A, BOLD, Btn, Sheet, SheetTitle, useKit, useSheetHandle } from '../nutrition/kit';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { retryNow, useSyncNotice, type FailKind } from '../../lib/syncHealth';

const WHY: Record<FailKind, { title: string; line: string }> = {
  auth: { title: 'Your sign-in expired', line: 'Sign in again and everything waiting sends on its own.' },
  server: { title: 'Our side, not yours', line: 'Your logs are safe here. It keeps retrying.' },
  network: { title: 'No connection for a while', line: 'It sends the moment you’re back online.' },
};

// What's waiting, in plain words, from the failing sync tags (lib/SessionContext.tsx noteSync).
const NAME: Record<string, string> = {
  doseLogs: 'Doses', siteLogs: 'Doses', stacks: 'Stack', customCompounds: 'Stack',
  nutritionLogs: 'Meals', customFoods: 'Meals', kitchen: 'Meals', nutritionPrefs: 'Food plan',
  liftSessions: 'Lifts', customExercises: 'Lifts', gymPlan: 'Lift plan', restPeriods: 'Lifts',
  weights: 'Weight', progressPhotos: 'Photos', bloodworkDraws: 'Blood work',
  symptomEntries: 'Symptoms', customSymptoms: 'Symptoms',
  nutritionV2: 'Water', learnProgress: 'Learn', progressCheckins: 'Check-ins', vialShelf: 'Vials',
  profile: 'Profile', demographics: 'Profile', settings: 'Settings',
  posts: 'Posts', postComments: 'Posts', threads: 'Messages', socialFriends: 'Friends',
};
const waitingOf = (tags: string[]) => [...new Set(tags.map((t) => NAME[t] ?? 'Other'))];

function ago(since: number) {
  const m = Math.max(1, Math.round((Date.now() - since) / 60000));
  return m < 60 ? `${m} MIN` : m < 48 * 60 ? `${Math.round(m / 60)} H` : `${Math.round(m / 1440)} DAYS`;
}

function SyncSheet({ reason, tags, since, onClose }: { reason: FailKind; tags: string[]; since: number; onClose: () => void }) {
  const k = useKit();
  const sheetH = useSheetHandle(); // Try again falls the sheet away (E5 confirm moments)
  const { colors } = useTheme();
  const router = useRouter();
  const w = WHY[reason];
  return (
    <Sheet onClose={onClose} top="half" handle={sheetH}>
      <SheetTitle title="Not synced yet" sub={w.title} onClose={onClose} />
      <View style={{ borderRadius: RADIUS.lg, borderWidth: 1, borderColor: k.line, backgroundColor: k.bg, padding: SPACE.md, gap: SPACE.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
          <Icon name="shield" size={16} color={colors.em} strokeWidth={2.2} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.sm, ...BOLD, color: k.white }}>Saved on this phone. Nothing is lost.</Text>
        </View>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: k.text, fontFamily: fonts.regular, lineHeight: 19 }}>{w.line}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs }}>
          {waitingOf(tags).map((x) => (
            <View key={x} style={{ borderRadius: RADIUS.sm, borderWidth: 1, borderColor: k.line, paddingHorizontal: SPACE.sm, paddingVertical: 2 /* own geometry: chip */ }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: k.text }}>{x.charAt(0).toUpperCase() + x.slice(1)} waiting</Text>
            </View>
          ))}
        </View>
      </View>
      {reason === 'auth' ? (
        <Btn kind="primary" size="lg" label="Sign in again" onPress={() => { haptic('light'); onClose(); router.push('/sign-in' as Href); }} />
      ) : (
        <Btn kind="primary" size="lg" label="Try again now" left={<Icon name="rotate" size={16} color={k.onAccent} strokeWidth={2.4} />} onPress={() => { if (sheetH.closing) return; haptic('light'); retryNow(true); sheetH.drop(onClose); }} />
      )}
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: A.muted, textAlign: 'center' }}>{reason === 'auth' ? `Waiting ${ago(since)} · sends once you sign in` : `Waiting ${ago(since)} · retries on its own`}</Text>
    </Sheet>
  );
}

export function SyncChip() {
  const { colors } = useTheme();
  const n = useSyncNotice();
  const [open, setOpen] = useState(false);
  // "Synced" for 2 s, only when a notice that was showing cleared because every change went through:
  // not when a table merely went quiet (offline under 12 h), and never after a sign-out / account switch.
  const [synced, setSynced] = useState(false);
  const was = useRef<number | null>(null);
  const through = !n.show && !n.pending;
  useEffect(() => {
    if (n.show) { was.current = n.gen; setSynced(false); return; }
    setOpen(false);
    // Something new failed while "Synced" was up (or the notice dropped to a quiet offline table): take it down.
    if (!through) { setSynced(false); return; }
    if (was.current === null) return;
    const sameAccount = was.current === n.gen;
    was.current = null;
    setSynced(sameAccount);
  }, [n.show, n.gen, through]);
  // The 2 s hide lives on its own, so no other change can cancel it and leave "Synced" up.
  useEffect(() => {
    if (!synced) return;
    const t = setTimeout(() => setSynced(false), 2000);
    return () => clearTimeout(t);
  }, [synced]);
  if (!n.show && !synced) return null;
  const c = n.show ? colors.amber : colors.em;
  return (
    <>
      <Pressable
        onPress={() => { if (n.show) { haptic('light'); setOpen(true); } }}
        disabled={!n.show}
        hitSlop={{ top: 5, bottom: 5 }}
        accessibilityRole="button"
        accessibilityLabel={n.show ? 'Not synced yet. Your logs are saved on this phone. Open to see why' : 'Synced'}
        style={{ height: 34, flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, paddingHorizontal: SPACE.md, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: `${c}55`, backgroundColor: `${c}14` }}
      >
        <Icon name={n.show ? 'upload' : 'check'} size={13} color={c} strokeWidth={2.4} />
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.semibold, color: c }}>{n.show ? 'Not synced' : 'Synced'}</Text>
      </Pressable>
      {open && n.show && <SyncSheet reason={n.reason} tags={n.tags} since={n.since} onClose={() => setOpen(false)} />}
    </>
  );
}
