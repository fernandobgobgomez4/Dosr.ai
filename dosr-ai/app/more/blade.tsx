// One part of Progress (tab v2): /more/blade?id=body|strength|fuel|recovery|consistency|health.
// Score + what it's made of, its own chart, and "Missing something?" that opens
// the app's real log sheet so a back-dated entry counts on its real day.
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { useOnAccent } from '../../components/nutrition/kit';
import { haptic } from '../../lib/haptics';
import { localDateStr } from '../../lib/dates';
import { useAppData, useFoodSetup, useGymSetup, useLiftSessions, usePrefs, useStack } from '../../lib/AppDataContext';
import { useRecordDose } from '../../lib/useRecordDose';
import { useWinFeedback } from '../../components/winFeedback';
import { dayOffset } from '../../lib/progress/useProgress';
import { BLADE_ORDER, statusWord, type BladeId } from '../../lib/progress/score';
import { BLADE_BLURB, FIX_LABEL, FOCUS_TIP } from '../../lib/progress/copy';
import { BLADE_NAME, bladeColor } from '../../components/progress/Shutter';
import { arrow, NAME, useDeck, type Area } from '../../components/progress/ProgressDeck';
import { BodyChart, ConsistencyChart, FuelChart, HealthChart, RecoveryChart, StrengthChart } from '../../components/progress/BladeCharts';
import { BodyMeasuresSheet, PastWeighInSheet, PSheet } from '../../components/progress/Sheets';
import { CheckInRecapSheet } from '../../components/progress/CheckInRecap';
import { DemographicsSheet } from '../../components/DemographicsSheet';
import { useBodyMeasures } from '../../lib/progress/checkins';
import { LogLiftSheet } from '../../components/lifts/LogLiftSheet';
import { LogModal } from '../../components/LogModal';
import { BPSheet } from '../../components/BPSheet';
import { DatePickerField } from '../../components/DatePickerField';
import type { LiftSession } from '../../lib/lifts';
import { QuickLogSheet } from '../../components/nutrition/QuickLogSheet';

// The deck card each part opens from (E15): its name, colour and number lead this page, so a tap on
// "92% on time" lands on 92% on time. Recovery has no card since the deck (E27) and keeps its own.
const AREA_OF: Record<BladeId, Area | null> = { strength: 'strength', body: 'body', fuel: 'fuel', consistency: 'stack', health: 'stack', recovery: null };
const TITLE: Partial<Record<BladeId, string>> = { consistency: 'Doses on time', health: 'Blood work' };
const DOSES_BLURB = 'Doses taken on schedule over the last four weeks.';
const DOSES_NO_STACK = 'Add a stack to track doses on time.';
const DOSES_NO_DOSE = 'Log a dose from your stack to start this.';

type Fix = null | 'weigh' | 'lift' | 'meal' | 'checkin' | 'checkin-waist' | 'dose' | 'bp' | 'measures' | 'stats';
// iOS won't present a Modal while another is still dismissing: the day picker drops, then Quick log opens.
const MODAL_HANDOFF_MS = 450;

export default function BladePage() {
  const { colors, accentKey } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C6 #6)
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const id: BladeId = (BLADE_ORDER as readonly string[]).includes(params.id ?? '') ? (params.id as BladeId) : 'body';
  const { P, cards } = useDeck();
  const app = { ...useAppData(), ...useStack(), ...useGymSetup(), ...usePrefs(), ...useFoodSetup() };
  const { liftSessions } = useLiftSessions();
  const recordDose = useRecordDose();
  const win = useWinFeedback();
  const [fix, setFix] = useState<Fix>(null);
  const [mealDate, setMealDate] = useState(localDateStr());
  // The one Quick log sheet, on the past day picked above.
  const [quickDate, setQuickDate] = useState<string | null>(null);
  const handoff = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (handoff.current) clearTimeout(handoff.current);
  }, []);
  const b = P.now.blades.find((x) => x.id === id)!;
  const delta = P.blades[id];
  const on = b.state !== 'off' && b.score != null;
  const area = AREA_OF[id];
  const card = area ? cards.find((x) => x.id === area) ?? null : null;
  // Doses on time IS the Stack card's number (a share of doses, not a /100 blend); the other deck parts
  // read their card's score, status and change, which come from the same engine.
  const doses = id === 'consistency';
  const heroOn = doses ? card?.score != null : on;
  const hero = doses ? card?.score ?? null : on ? Math.round(b.score!) : null;
  const heroDelta = doses || (card && id !== 'health') ? card?.delta ?? null : delta != null ? Math.round(delta) : null;
  const c = card?.color ?? bladeColor(id, colors.em, accentKey);
  const word = !heroOn ? 'Not tracked' : b.state === 'stale' && !doses ? 'Out of date' : (doses || (card && id !== 'health') ? card?.status : null) ?? statusWord(b.score!);
  const title = TITLE[id] ?? (area && id !== 'health' ? NAME[area] : BLADE_NAME[id]);
  const lastCheck = P.checkins[P.checkins.length - 1];
  const { measures } = useBodyMeasures();

  // Body-fat estimate (US Navy tape method): what it still needs, in order.
  const demo = app.demographics;
  const female = demo?.gender === 'female';
  const hasWaist = P.checkins.some((x) => x.waistIn);
  const neckOld = !!measures.neckDate && measures.neckDate < dayOffset(P.input.today!, -90);
  const bf: { value: string | null; line: string; action: string | null; go: Fix } =
    !demo?.heightCm || !demo?.gender ? { value: null, line: 'Needs your height and sex.', action: 'Add height and sex', go: 'stats' }
    : !hasWaist ? { value: null, line: 'Needs a waist measurement. Add it at a check-in.', action: 'Do a check-in', go: 'checkin-waist' }
    : !measures.neckIn || (female && !measures.hipsIn) ? { value: null, line: female ? 'Needs your neck and hips.' : 'Needs your neck.', action: female ? 'Add neck and hips' : 'Add neck', go: 'measures' }
    : P.signals.bodyFat == null ? { value: null, line: 'Those numbers don’t add up. Check your measurements.', action: 'Update measurements', go: 'measures' }
    : { value: `${P.signals.bodyFat.toFixed(1)}%`, line: neckOld ? 'Neck measured over 3 months ago.' : 'US Navy tape method · usually within a few percent of a scan.', action: neckOld ? 'Re-measure' : 'Update measurements', go: 'measures' };

  const fixes: { label: string; go: Fix }[] =
    id === 'body' ? [{ label: FIX_LABEL.body, go: 'weigh' }, { label: 'Update waist (check-in)', go: 'checkin-waist' }, { label: female ? 'Update neck and hips' : 'Update neck', go: 'measures' }]
    : id === 'strength' ? [{ label: FIX_LABEL.strength, go: 'lift' }]
    : id === 'fuel' ? [{ label: FIX_LABEL.fuel, go: 'meal' }]
    : id === 'recovery' ? [{ label: P.checkedInThisWeek ? 'Edit this week’s check-in' : 'Do this week’s check-in', go: 'checkin' }]
    : id === 'consistency' ? [{ label: FIX_LABEL.consistency, go: 'dose' }]
    : [{ label: 'Add a blood-pressure reading', go: 'bp' }];

  // The sheet saved the lift set by set (one lift logger, 12-06); this only confirms it.
  const saveLift = (session: Omit<LiftSession, 'id'>) => {
    win.small({ title: 'Lift logged', body: session.date });
    setFix(null);
  };

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop sits over it, outside the ScrollView.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: SPACE.lg, paddingBottom: 120 /* own geometry: scroll-end clearance */, gap: SPACE.md }} showsVerticalScrollIndicator={false}>
        <Pressable onPress={() => router.back()} hitSlop={8} accessibilityRole="button" accessibilityLabel="Back" style={{ alignSelf: 'flex-start', paddingVertical: SPACE.xs }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.mutedHi, fontFamily: fonts.semibold, fontSize: SIZE.sm }}>‹ Progress</Text>
        </Pressable>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
          {/* The deck's colour dot, not the old shutter blade (E12). Back is the ‹ Progress link above, like Timeline and Photos. */}
          <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: heroOn ? c : colors.muted }} />
          <View style={{ flex: 1 }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.white, fontFamily: fonts.extrabold, fontSize: SIZE.xxl, letterSpacing: -0.5 }}>{title}</Text>
            {/* No "this week's focus" (E15): the deck has no focus, and it could point at the hidden Recovery. */}
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: !heroOn ? colors.muted : b.state === 'stale' && !doses ? colors.amber : c, fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 0.8 }}>
              {word.toUpperCase()}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            {/* own geometry: the part's hero score numeral */}
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: heroOn ? colors.white : colors.muted, fontFamily: fonts.mono, fontSize: 32, fontWeight: '700' }}>{hero == null ? '—' : doses ? `${hero}%` : hero}</Text>
            {heroOn && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: heroDelta && heroDelta > 0 ? c : colors.mutedHi, fontFamily: fonts.mono, fontSize: SIZE.xs }}>{arrow(heroDelta, doses ? ' pts' : '')}</Text>}
          </View>
        </View>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.body, { color: colors.mutedHi }]}>{doses ? DOSES_BLURB : BLADE_BLURB[id]}</Text>

        {b.cap && (
          <View style={[s.card, { backgroundColor: colors.amberDim, borderColor: colors.amberLine }]}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.amber, fontFamily: fonts.semibold, fontSize: SIZE.sm }}>{b.cap.why}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.body, { color: colors.text }]}>The score is held at {b.cap.at} until this is back in range. This is not a diagnosis.</Text>
          </View>
        )}
        {/* Doses on time speaks only about doses (E15): the consistency blade's own invite ("log anything on 7 days") never lights it. */}
        {doses ? (
          !heroOn && (
            <View style={[s.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.text, fontFamily: fonts.semibold, fontSize: SIZE.sm }}>{P.input.protocols.some((p) => (p.items || []).length > 0) ? DOSES_NO_DOSE : DOSES_NO_STACK}</Text>
            </View>
          )
        ) : (b.note || (!on && b.invite)) && (
          <View style={[s.card, { backgroundColor: colors.card, borderColor: b.state === 'stale' ? colors.amberLine : colors.border }]}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: b.state === 'stale' ? colors.amber : colors.text, fontFamily: fonts.semibold, fontSize: SIZE.sm }}>{b.note ?? b.invite}</Text>
          </View>
        )}

        <View style={[s.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {id === 'body' && <BodyChart input={P.input} goalKg={P.goalWeightKg} />}
          {id === 'strength' && <StrengthChart input={P.input} />}
          {id === 'fuel' && <FuelChart input={P.input} />}
          {id === 'recovery' && <RecoveryChart input={P.input} />}
          {id === 'consistency' && <ConsistencyChart input={P.input} dosesOnly />}
          {id === 'health' && <HealthChart input={P.input} />}
        </View>

        {id === 'body' && (
          <View style={[s.card, { backgroundColor: colors.card, borderColor: neckOld ? colors.amberLine : colors.border }]}>
            <View style={s.rowBetween}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.kicker, { color: colors.mutedHi }]}>BODY-FAT ESTIMATE</Text>
              {bf.value && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.white, fontFamily: fonts.mono, fontSize: SIZE.xl, fontWeight: '700' }}>{bf.value}</Text>}
            </View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.body, { color: neckOld ? colors.amber : colors.mutedHi }]}>{bf.line}</Text>
            {bf.action && (
              <Pressable onPress={() => { haptic('light'); setFix(bf.go); }} hitSlop={6} style={{ alignSelf: 'flex-start', marginTop: SPACE.sm }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.em, fontFamily: fonts.semibold, fontSize: SIZE.sm }}>{bf.action} ›</Text>
              </Pressable>
            )}
          </View>
        )}

        {on && !doses && b.parts.length > 0 && (
          <View style={[s.card, { backgroundColor: colors.card, borderColor: colors.border, gap: SPACE.md }]}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.kicker, { color: colors.mutedHi }]}>WHAT THE SCORE IS MADE OF</Text>
            {b.parts.map((p) => (
              <View key={p.label}>
                <View style={s.rowBetween}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.text, fontFamily: fonts.semibold, fontSize: SIZE.sm, flexShrink: 1 }}>{p.label}</Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.mutedHi, fontFamily: fonts.mono, fontSize: SIZE.xs }}>{Math.round(p.score)} · {p.weight}%</Text>
                </View>
                <View style={[s.bar, { backgroundColor: colors.sub }]}>
                  <View style={{ width: `${Math.max(2, p.score)}%`, height: '100%', borderRadius: 2, backgroundColor: p.score >= 70 ? c : colors.amber }} />
                </View>
              </View>
            ))}
          </View>
        )}

        {(doses ? heroOn : on) && (
          <View style={[s.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.kicker, { color: colors.mutedHi }]}>ONE MOVE</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.body, { color: colors.text }]}>{FOCUS_TIP[id]}</Text>
          </View>
        )}

        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.kicker, { color: colors.mutedHi, marginTop: SPACE.sm }]}>MISSING SOMETHING?</Text>
        {fixes.map((f) => (
          <Pressable key={f.label} onPress={() => { haptic('light'); setFix(f.go); }} style={[s.card, s.rowBetween, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.white, fontFamily: fonts.semibold, fontSize: SIZE.md, flexShrink: 1 }}>{f.label}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.em, fontFamily: fonts.semibold, fontSize: SIZE.lg }}>+</Text>
          </Pressable>
        ))}
        {id === 'health' && (
          <Pressable onPress={() => router.push('/more/labs')} style={[s.card, s.rowBetween, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.white, fontFamily: fonts.semibold, fontSize: SIZE.md, flexShrink: 1 }}>Add bloodwork</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.mutedHi, fontSize: SIZE.lg }}>›</Text>
          </Pressable>
        )}
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.body, { color: colors.muted, fontSize: SIZE.xs }]}>Back-dated entries count on their real day. Fixing or deleting an old entry anywhere in the app updates this score.</Text>
      </ScrollView>

      {fix === 'weigh' && <PastWeighInSheet onClose={() => setFix(null)} />}
      {/* One check-in in the app: Kuma's recap, the same sheet Progress opens (E23b). The waist fixes open it
          with the waist field showing; Recovery's check-in opens it as Progress does. */}
      {(fix === 'checkin' || fix === 'checkin-waist') && <CheckInRecapSheet measureOpen={fix === 'checkin-waist'} checkins={P.checkins} editing={P.checkedInThisWeek ? lastCheck : undefined} onSave={(c) => P.saveCheckIn(c)} onClose={() => setFix(null)} />}
      {fix === 'bp' && <BPSheet onClose={() => setFix(null)} />}
      {fix === 'measures' && <BodyMeasuresSheet onClose={() => setFix(null)} />}
      {fix === 'stats' && <DemographicsSheet initial={demo} onClose={() => setFix(null)} onSave={(d) => { app.setDemographics(d); setFix(null); }} />}
      {fix === 'lift' && (
        <LogLiftSheet
          unitSystem={app.unitSystem}
          customExercises={app.customExercises}
          addCustomExercise={(ex) => app.setCustomExercises((prev) => [...prev, ex])}
          sessions={liftSessions}
          onClose={() => setFix(null)}
          onSave={saveLift}
        />
      )}
      {fix === 'dose' && (
        <LogModal
          customCompounds={app.customCompounds}
          protocols={app.protocols}
          onClose={() => setFix(null)}
          onSave={(dose) => { recordDose(dose); win.small({ title: 'Dose logged', body: dose.date }); setFix(null); }}
        />
      )}
      {fix === 'meal' && (
        <PSheet title="Add a past meal" sub="Pick the day, then log it like any meal." onClose={() => setFix(null)}>
          <View style={{ marginTop: SPACE.lg }}>
            <DatePickerField value={mealDate} onChange={setMealDate} />
          </View>
          <Pressable onPress={() => { setFix(null); if (handoff.current) clearTimeout(handoff.current); handoff.current = setTimeout(() => setQuickDate(mealDate), MODAL_HANDOFF_MS); }} style={[s.btn, { backgroundColor: colors.em }]}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: onAccent, fontFamily: fonts.extrabold, fontWeight: '800', fontSize: SIZE.md }}>Continue</Text>
          </Pressable>
        </PSheet>
      )}
      {quickDate && <QuickLogSheet date={quickDate} onClose={() => setQuickDate(null)} />}
    </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: RADIUS.lg, padding: 14 /* own geometry: pairs with the chart width math (width - 32 - 28) */ },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md },
  kicker: { fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 1.1 },
  body: { fontFamily: fonts.regular, fontSize: SIZE.sm, lineHeight: 19, marginTop: SPACE.xs },
  bar: { height: 4, borderRadius: 2, marginTop: SPACE.sm, overflow: 'hidden' },
  btn: { marginTop: SPACE.lg, height: 50, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center' },
});
