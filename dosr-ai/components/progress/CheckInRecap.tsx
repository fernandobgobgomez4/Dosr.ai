// The weekly check-in as Kuma's recap (L3 option B, E23): the week's wins lead, then the photo. Waist is
// "+ Add a measurement", not a default field. Saving shows an earned moment in the sheet (the week stamped into
// the row of weeks, Kuma proud): no confetti, no glow. It counts weeks KEPT, never a streak you can lose (C61),
// and a zero is never shown as a win (C62). Free, as before; photos too. Kuma wears the user's outfit (E10 art).
import React, { useMemo, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { Mascot } from '../Mascot';
import { useKumaWearing } from '../KumaCloset';
import { outfitArt } from '../../lib/kumaArt';
import { useTheme } from '../../lib/ThemeContext';
import { A, BOLD, Btn, inkOn, useKit } from '../nutrition/kit';
import { fonts, partColors, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, TYPE } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useBodyLogs, useLiftSessions, usePrefs } from '../../lib/AppDataContext';
import { useStreak } from '../../lib/useStreak';
import { prsWithin, summarise } from '../../lib/liftStats';
import { useToday } from '../../lib/useToday';
import { FEEL_LABEL } from '../../lib/progress/copy';
import type { CheckIn, Feel } from '../../lib/progress/score';
import type { CheckInPatch } from '../../lib/progress/checkins';
import { PSheet, pickProgressPhoto, useSaveWeight, weightOnDay } from './Sheets';
import { AppTextInput, FocusBox } from '../Input';
import { commaToDot, parseNum } from '../../lib/numericField';
import { useWinFeedback } from '../winFeedback';

const LB = 2.20462;
const minus = (d: string, n: number) => { const [y, m, dd] = d.split('-').map(Number); const t = new Date(y, m - 1, dd - n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
const short = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };

/** What came back since the last check-in: photos then/now, workouts, PRs, the flame, weight moved. */
function useWeek(checkins: CheckIn[]) {
  const { progressPhotos, weights } = useBodyLogs();
  const { liftSessions } = useLiftSessions();
  const { streak } = useStreak();
  const { unitSystem } = usePrefs();
  const today = useToday();
  const imp = unitSystem === 'imperial';
  return useMemo(() => {
    const last = checkins[checkins.length - 1];
    const since = last?.date ?? minus(today, 7);
    const photos = [...(progressPhotos || [])].sort((a, b) => a.date.localeCompare(b.date));
    const thenPhoto = [...photos].reverse().find((p) => p.date <= since) ?? photos.filter((p) => p.date < today).pop();
    const nowPhoto = photos.filter((p) => p.date > since).pop();
    const workouts = new Set(liftSessions.filter((s) => s.date > since && !s.cardio).map((s) => s.date)).size;
    const prs = prsWithin(summarise(liftSessions), 7, today);
    const lastKg = weights.length ? weights[weights.length - 1].kg : null;
    const fromKg = last?.weightKg ?? weightOnDay(weights, since);
    const moved = lastKg != null && fromKg != null ? (lastKg - fromKg) * (imp ? LB : 1) : null;
    return { last, since, thenPhoto, nowPhoto, workouts, prs, streak, moved, unit: imp ? 'lb' : 'kg', imp, lastKg, week: checkins.length + 1, today };
  }, [checkins, progressPhotos, weights, liftSessions, streak, imp, today]);
}
type Week = ReturnType<typeof useWeek>;

function PhotoFrame({ uri, label, empty, h = 150, onPress }: { uri?: string; label: string; empty?: string; h?: number; onPress?: () => void }) {
  const k = useKit();
  const body = uri ? (
    <Image source={{ uri }} style={{ width: '100%', height: h, borderRadius: RADIUS.md }} resizeMode="cover" />
  ) : (
    <View style={{ height: h, borderRadius: RADIUS.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: k.line2, alignItems: 'center', justifyContent: 'center', gap: SPACE.sm, backgroundColor: k.tile }}>
      <Icon name="camera" size={22} color={k.white} strokeWidth={2} />
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, ...BOLD, color: k.white, textAlign: 'center', paddingHorizontal: SPACE.sm }}>{empty}</Text>
    </View>
  );
  return (
    <View style={{ flex: 1, gap: SPACE.sm }}>
      {onPress ? <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={empty ?? label}>{body}</Pressable> : body}
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: A.muted, textAlign: 'center' }}>{label}</Text>
    </View>
  );
}

/** The week's wins as three plain tiles: workouts and PRs in lift red, the flame in amber. */
function Wins({ W }: { W: Week }) {
  const k = useKit();
  const { accentKey, colors } = useTheme();
  const lift = partColors(accentKey).lift;
  const tiles: [string, string, string][] = [
    [String(W.workouts), W.workouts === 1 ? 'workout' : 'workouts', lift],
    [String(W.prs), W.prs === 1 ? 'new PR' : 'new PRs', lift],
    [String(W.streak), 'day flame', colors.amber],
  ].filter(([v]) => v !== '0') as [string, string, string][];
  // Only what came back: a zero is never shown as a "win" (it reads as a failure).
  if (!tiles.length) return null;
  return (
    <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
      {tiles.map(([v, l, c]) => (
        <View key={l} style={{ flex: 1, borderRadius: RADIUS.md, backgroundColor: k.tile, paddingVertical: SPACE.sm, alignItems: 'center' }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xl, color: c }}>{v}</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>{l}</Text>
        </View>
      ))}
    </View>
  );
}

/** The row of check-in weeks: each kept week a filled square, this one stamped on save. */
function WeekRow({ n, stamped }: { n: number; stamped: boolean }) {
  const k = useKit();
  const cells = Math.max(8, n);
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {Array.from({ length: cells }, (_, i) => {
        const kept = i < n - 1 || (i === n - 1 && stamped);
        const cur = i === n - 1;
        return <View key={i} style={{ flex: 1, height: 10, borderRadius: 3, backgroundColor: kept ? k.white : 'transparent', borderWidth: 1, borderColor: kept ? k.white : cur ? k.white : k.line2, opacity: kept && !cur ? 0.55 : 1 }} />;
      })}
    </View>
  );
}

// ── The box on Progress (the "selection box") ──
const winsLine = (W: Week) => [W.workouts ? `${W.workouts} workout${W.workouts === 1 ? '' : 's'}` : '', W.prs ? `${W.prs} PR${W.prs === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ');

export function CheckInBox({ checkins, done, onOpen }: { checkins: CheckIn[]; done: boolean; onOpen: () => void }) {
  const k = useKit();
  const W = useWeek(checkins);
  const wins = winsLine(W);
  return (
    <Pressable onPress={() => { haptic('light'); onOpen(); }} accessibilityRole="button" accessibilityLabel={done ? `Week ${W.week - 1} kept. Open your recap` : 'Recap your week'} style={{ borderRadius: RADIUS.lg, borderWidth: 1, borderColor: k.line2, backgroundColor: k.card, padding: SPACE.md, gap: SPACE.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
        {/* The resting pose wears his outfit (Mascot dresses it); plain panda with none */}
        <Mascot pose="encouraging" size={56} />
        <View style={{ flex: 1 }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: A.muted }}>{done ? `Week ${W.week - 1} · kept` : `Weekly check-in · 30 sec`}</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, ...BOLD, color: k.white, marginTop: 2 }}>{done ? 'Nice. See you next week.' : 'Recap your week?'}</Text>
          {!done && wins ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: A.muted, marginTop: 2 }}>{wins}</Text> : null}
        </View>
        <Icon name="chevR" size={14} color={A.muted} strokeWidth={2.4} />
      </View>
      {!done && <Wins W={W} />}
    </Pressable>
  );
}

/** What Kuma says over the recap: the best thing that came back, never a zero. */
function kumaLine(W: Week) {
  const head =
    W.prs > 0 ? `${W.prs} PR${W.prs === 1 ? '' : 's'} this week. That's the work showing up.`
    : W.workouts > 0 ? `${W.workouts} workout${W.workouts === 1 ? '' : 's'} in. Let's put this week on the record.`
    : "Let's put this week on the record.";
  const moved = W.moved != null && Math.abs(W.moved) >= 0.2 ? ` Weight ${W.moved < 0 ? 'down' : 'up'} ${Math.abs(W.moved).toFixed(1)} ${W.unit}.` : '';
  return head + moved;
}

// ── The sheet ──
export function CheckInRecapSheet({ checkins, editing, onSave, onClose }: { checkins: CheckIn[]; editing?: CheckIn; onSave: (c: CheckInPatch) => void; onClose: () => void }) {
  const k = useKit();
  const { colors } = useTheme();
  const W = useWeek(checkins.filter((c) => c !== editing));
  const { setProgressPhotos, weights } = useBodyLogs();
  const saveWeight = useSaveWeight();
  const win = useWinFeedback();
  const proudArt = outfitArt(useKumaWearing(), 'proud');
  const [w, setW] = useState('');
  const [measure, setMeasure] = useState(false);
  const [waist, setWaist] = useState('');
  const [feel, setFeel] = useState<Feel | null>(null);
  const [photoId, setPhotoId] = useState<string | null>(null);
  // The week number is frozen at save: the saved check-in joins `checkins`, which would bump it by one.
  const [done, setDone] = useState<number | null>(null);
  const kg = parseNum(w) > 0 ? (W.imp ? parseNum(w) / LB : parseNum(w)) : null;
  const waistIn = parseNum(waist) > 0 ? (W.imp ? parseNum(waist) : parseNum(waist) / 2.54) : null;
  const photoKg = (d: string) => (d === W.today ? kg ?? W.lastKg : weightOnDay(weights, d));
  const takePhoto = async () => { const got = await pickProgressPhoto(setProgressPhotos, W.today, photoKg, 'camera'); if (got) setPhotoId(got.id); };
  const save = () => {
    if (kg != null) saveWeight(kg, W.today);
    onSave({ date: W.today, weightKg: kg ?? undefined, waistIn: waistIn ? Math.round(waistIn * 10) / 10 : undefined, feel: feel ?? undefined, photoId: photoId ?? undefined });
    haptic('success');
    win.small({ title: `Week ${W.week} kept`, body: 'Your Progress just updated' });
    setDone(W.week);
  };

  const unit = W.imp ? 'lb' : 'kg';
  const weightField = (
    <View style={{ gap: SPACE.sm }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: A.muted }}>Weight · optional</Text>
      <FocusBox style={{ flexDirection: 'row', alignItems: 'center', height: 52, borderRadius: RADIUS.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, paddingHorizontal: SPACE.md }}>
        <AppTextInput value={w} onChangeText={(t) => setW(commaToDot(t).replace(/[^0-9.]/g, '').slice(0, 6))} keyboardType="decimal-pad" placeholder={W.lastKg ? (W.imp ? W.lastKg * LB : W.lastKg).toFixed(1) : '—'} placeholderTextColor={colors.muted} style={{ flex: 1, color: colors.white, fontFamily: fonts.mono, fontSize: SIZE.xl }} />
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.mutedHi, fontFamily: fonts.mono, fontSize: SIZE.xs }}>{unit}</Text>
      </FocusBox>
    </View>
  );
  const measureRow = measure ? (
    <View style={{ gap: SPACE.sm }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: A.muted }}>Waist · at the belly button, relaxed</Text>
      <FocusBox style={{ flexDirection: 'row', alignItems: 'center', height: 52, borderRadius: RADIUS.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, paddingHorizontal: SPACE.md }}>
        <AppTextInput value={waist} onChangeText={(t) => setWaist(commaToDot(t).replace(/[^0-9.]/g, '').slice(0, 6))} keyboardType="decimal-pad" placeholder={W.last?.waistIn ? (W.imp ? W.last.waistIn : W.last.waistIn * 2.54).toFixed(1) : '—'} placeholderTextColor={colors.muted} style={{ flex: 1, color: colors.white, fontFamily: fonts.mono, fontSize: SIZE.xl }} />
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.mutedHi, fontFamily: fonts.mono, fontSize: SIZE.xs }}>{W.imp ? 'in' : 'cm'}</Text>
      </FocusBox>
    </View>
  ) : (
    <Pressable onPress={() => { haptic('tick'); setMeasure(true); }} accessibilityRole="button" style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
      <Icon name="plus" size={14} color={k.white} strokeWidth={2.6} />
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>Add a measurement</Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>waist, if you track it</Text>
    </Pressable>
  );
  const feelRow = (
    <View style={{ gap: SPACE.sm }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: A.muted }}>How did the week feel?</Text>
      <View style={{ flexDirection: 'row', gap: SPACE.xs }}>
        {FEEL_LABEL.map((l, i) => {
          const f = (i + 1) as Feel, on = feel === f;
          return (
            <Pressable key={l} onPress={() => { haptic('tick'); setFeel(on ? null : f); }} style={{ flex: 1, height: 44, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: on ? k.white : colors.border, backgroundColor: on ? k.white : colors.card }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, ...BOLD, color: on ? inkOn(k.white) : colors.text }}>{l}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  // The earned moment: the week stamped into the row of weeks, Kuma flexing, then and now side by side.
  if (done != null) {
    return (
      <PSheet title={`Week ${done} kept`} sub="That's one more week on the record. We hold it for you." onClose={onClose}>
        <View style={{ gap: SPACE.lg, marginTop: SPACE.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
            {proudArt ? <Image source={proudArt} style={{ width: 84, height: 84 }} resizeMode="contain" accessibilityIgnoresInvertColors /> : <Mascot pose="proud" size={84} />}
            <View style={{ flex: 1, gap: SPACE.sm }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.display, lineHeight: 44, color: k.white, letterSpacing: -1.5 }}>{done}<Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, color: A.muted }}>{done === 1 ? ' week kept' : ' weeks kept'}</Text></Text>
              <WeekRow n={done} stamped />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            <PhotoFrame uri={W.thenPhoto?.dataUrl} label={W.thenPhoto ? short(W.thenPhoto.date) : '—'} empty="No photo" h={170} />
            <PhotoFrame uri={W.nowPhoto?.dataUrl} label="today" empty="No photo this week" h={170} />
          </View>
          <Btn kind="primary" size="xl" label="Done" onPress={onClose} />
        </View>
      </PSheet>
    );
  }

  const photoBlock = (
    <View style={{ gap: SPACE.sm }}>
      {!W.thenPhoto ? (
        <PhotoFrame uri={undefined} label="week 1 · the start of your time-lapse" empty={photoId ? 'Photo added' : 'Take your first photo'} h={150} onPress={takePhoto} />
      ) : (
      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
        <PhotoFrame uri={W.thenPhoto?.dataUrl} label={W.thenPhoto ? `last · ${short(W.thenPhoto.date)}` : 'your first one'} empty="Your first photo starts the time-lapse" h={120} />
        <PhotoFrame uri={photoId ? undefined : W.nowPhoto?.dataUrl} label="this week" empty={photoId ? 'Photo added' : 'Take this week\'s'} h={120} onPress={takePhoto} />
      </View>
      )}
    </View>
  );

  return (
    <PSheet
      title={`Week ${W.week} recap`}
      sub={W.week > 1 ? `${W.week - 1} week${W.week === 2 ? '' : 's'} kept. Photos stay private to you.` : 'Your first recap. Photos stay private to you.'}
      onClose={onClose}
    >
      <View style={{ gap: SPACE.md, marginTop: SPACE.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
          <Mascot pose="explaining" size={64} />
          <View style={{ flex: 1, borderRadius: RADIUS.md, backgroundColor: k.tile, padding: SPACE.md }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: k.white, lineHeight: 19 }}>
              {kumaLine(W)}
            </Text>
          </View>
        </View>
        <Wins W={W} />
        {photoBlock}
        {weightField}
        {measureRow}
        {feelRow}
        <Btn kind="primary" size="xl" label={`Keep week ${W.week}`} onPress={save} />
      </View>
    </PSheet>
  );
}
