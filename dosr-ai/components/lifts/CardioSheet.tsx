// Log cardio (D19, his C11 yes): type + minutes, both pre-set from last time, so the shortest path is
// open → Log. "Repeat last" logs the last entry again in one tap (same line as the K card's Repeat
// last lift, E11). Distance, speed, incline and effort sit behind "Add details". No calories: the app
// only shows a burn figure from a cited MET table, and there isn't one wired yet.
// Opens inside the K card (card), from the Lifts page (a LiteSheet) and inside Gym Mode (inline).
import React, { useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Btn, Chev, Chip, Chips, Label, Stepper } from '../nutrition/kit';
import { LiteSheet } from '../home/LiteSheet';
import { InSheet } from '../gym/InSheet';
import { Pressable } from '../Pressable';
import { AppTextInput, fieldStyle } from '../Input';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, partColors, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { useLiftSessions, usePrefs } from '../../lib/AppDataContext';
import { localDateStr } from '../../lib/dates';
import { removeHealthWorkout, writeHealthCardio } from '../../lib/health';
import { haptic } from '../../lib/haptics';
import { flushPersistentWrites } from '../../lib/storage';
import { track } from '../../lib/analytics';
import type { LiftSession } from '../../lib/lifts';
import {
  CARDIO_KINDS, EFFORTS, HAS_DISTANCE, HAS_INCLINE, cardioEntries, cardioLine, cardioName, cardioSession,
  type Cardio, type CardioEffort, type CardioKind,
} from '../../lib/cardio';

const MI = 1.60934;
const QUICK = [10, 20, 30, 45, 60];
/** A typed number, or undefined when the box is empty or not a number. */
const parse = (t: string) => {
  const n = Number(t.replace(',', '.'));
  return t.trim() && Number.isFinite(n) && n > 0 ? n : undefined;
};

/** onDone: after a log (defaults to onClose). */
export function CardioSheet({ card, inline, enter, onClose, onBack, onDone }: { /** Inside the open lift card (E3). */ card?: boolean; inline?: boolean; enter?: boolean; onClose: () => void; onBack?: () => void; onDone?: () => void }) {
  const { colors, accentKey } = useTheme();
  const { unitSystem } = usePrefs();
  const { setLiftSessions, liftSessions } = useLiftSessions();
  const imp = unitSystem === 'imperial';
  const liftColor = partColors(accentKey).lift;
  const today = localDateStr();
  const entries = useMemo(() => cardioEntries(liftSessions), [liftSessions]);
  const last = entries[0];
  // Smart defaults: last time's type and minutes (the minutes of the last entry of the type picked).
  const [kind, setKind] = useState<CardioKind>(last?.kind ?? 'walk');
  const [min, setMin] = useState(last?.min ?? 30);
  const [more, setMore] = useState(false);
  const [dist, setDist] = useState('');
  const [speed, setSpeed] = useState('');
  const [incline, setIncline] = useState('');
  const [effort, setEffort] = useState<CardioEffort | undefined>(undefined);
  const [repeated, setRepeated] = useState<LiftSession | null>(null);
  const lastRepeatAt = useRef(0);

  const pickKind = (k: CardioKind) => {
    setKind(k);
    const prev = entries.find((e) => e.kind === k);
    if (prev) setMin(prev.min);
  };
  const save = (s: LiftSession) => {
    setLiftSessions((prev) => [...prev, s].sort((a, b) => a.date.localeCompare(b.date)));
    flushPersistentWrites();
    track('log_added', { kind: 'lift' }); // cardio counts as a lift log in the funnel
    // E24: into Apple Health / Health Connect when connected (ends now; the entry is today's).
    if (s.cardio) void writeHealthCardio({ id: s.id, exerciseId: s.exerciseId, minutes: s.cardio.min });
  };
  const repeat = () => {
    if (!last) return;
    // A double tap must not log and then undo straight away (as Repeat last lift).
    if (Date.now() - lastRepeatAt.current < 1500) return;
    lastRepeatAt.current = Date.now();
    if (repeated) {
      const id = repeated.id;
      haptic('light');
      setLiftSessions((prev) => prev.filter((x) => x.id !== id));
      flushPersistentWrites();
      void removeHealthWorkout(id);
      setRepeated(null);
      return;
    }
    const { id: _id, date: _d, exerciseId: _e, ...c } = last;
    const row = cardioSession(c, today);
    haptic('success');
    save(row);
    if (card) (onDone ?? onClose)(); // the lift card shows it, with its own Undo
    else setRepeated(row);
  };
  const log = () => {
    const c: Cardio = { kind, min };
    const d = parse(dist);
    const v = parse(speed);
    const inc = Number(incline.replace(',', '.'));
    if (HAS_DISTANCE.includes(kind) && d != null && d <= 500) c.km = Math.round((imp ? d * MI : d) * 100) / 100;
    if (HAS_DISTANCE.includes(kind) && v != null && v <= 80) c.kmh = Math.round((imp ? v * MI : v) * 10) / 10;
    if (HAS_INCLINE.includes(kind) && incline.trim() && Number.isFinite(inc) && inc >= 0 && inc <= 40) c.incline = Math.round(inc * 10) / 10;
    if (effort) c.effort = effort;
    haptic('success');
    save(cardioSession(c, today));
    (onDone ?? onClose)();
  };

  const field = (label: string, unit: string, value: string, set: (t: string) => void) => (
    <View style={{ flex: 1, gap: SPACE.xs }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.bold, color: colors.mutedHi }}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs }}>
        <AppTextInput
          value={value}
          onChangeText={(t) => set(t.replace(/[^0-9.,]/g, '').slice(0, 5))}
          keyboardType="decimal-pad"
          placeholder="–"
          accessibilityLabel={`${label} in ${unit}`}
          style={[fieldStyle(colors, 'number'), { flex: 1, height: 44, fontFamily: fonts.mono, fontSize: SIZE.md, textAlign: 'center' }]}
        />
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi, minWidth: 30 }}>{unit}</Text>
      </View>
    </View>
  );

  const body = (
    <>
      {last && (last.date !== today || repeated) && (
        <Pressable
          onPress={repeat}
          accessibilityRole="button"
          accessibilityLabel={repeated ? `Logged ${cardioName(last.kind)}. Undo` : `Repeat last ${cardioName(last.kind)}: ${cardioLine(last, imp)}`}
          feel="dim"
          style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 64, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: colors.card, borderWidth: 1, borderColor: repeated ? colors.emLine : colors.border }}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, fontFamily: fonts.bold, letterSpacing: 1.2, textTransform: 'uppercase', color: repeated ? colors.em : liftColor }}>
              {repeated ? `Logged · ${cardioName(last.kind)}` : `Repeat last ${cardioName(last.kind)}`}
            </Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.sm, fontFamily: fonts.mono, color: colors.ink }}>
              {cardioLine(last, imp)}
            </Text>
          </View>
          <View style={{ minHeight: 40, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', backgroundColor: repeated ? 'transparent' : colors.emDim, borderWidth: 1, borderColor: colors.emLine }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.extrabold, color: colors.em }}>{repeated ? 'Undo' : 'Repeat'}</Text>
          </View>
        </Pressable>
      )}

      <View style={{ gap: SPACE.sm }}>
        <Label text="What" />
        <Chips>
          {CARDIO_KINDS.map((k) => (
            <Chip key={k.id} label={k.l} on={kind === k.id} onPress={() => pickKind(k.id)} />
          ))}
        </Chips>
      </View>

      <View style={{ gap: SPACE.sm }}>
        <Label text="How long" />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} accessibilityLiveRegion="polite" style={{ fontFamily: fonts.mono, fontSize: SIZE.xxl, color: colors.ink }}>
            {min}
            <Text style={{ fontSize: SIZE.sm, color: colors.mutedHi }}> min</Text>
          </Text>
          <Stepper
            value=""
            minWidth={0}
            size={44}
            onMinus={() => setMin((m) => Math.max(1, m - 5))}
            onPlus={() => setMin((m) => Math.min(600, m + 5))}
            minusLabel="5 minutes less"
            plusLabel="5 minutes more"
          />
        </View>
        <Chips>
          {QUICK.map((q) => (
            <Chip key={q} label={`${q}`} on={min === q} onPress={() => setMin(q)} accessibilityLabel={`${q} minutes`} />
          ))}
        </Chips>
      </View>

      <Pressable
        onPress={() => setMore((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: more }}
        feel="dim"
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}
      >
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.text }}>
          Add details <Text style={{ color: colors.mutedHi, fontFamily: fonts.regular }}>· optional</Text>
        </Text>
        <Chev dir={more ? 'd' : 'r'} color={colors.mutedHi} />
      </Pressable>
      {more && (
        <View style={{ gap: SPACE.md }}>
          {HAS_DISTANCE.includes(kind) && (
            <View style={{ flexDirection: 'row', gap: SPACE.md }}>
              {field('Distance', imp ? 'mi' : 'km', dist, setDist)}
              {field('Speed', imp ? 'mph' : 'km/h', speed, setSpeed)}
            </View>
          )}
          {HAS_INCLINE.includes(kind) && <View style={{ flexDirection: 'row', gap: SPACE.md }}>{field('Incline', '%', incline, setIncline)}<View style={{ flex: 1 }} /></View>}
          <View style={{ gap: SPACE.sm }}>
            <Label text="Effort" />
            <Chips>
              {EFFORTS.map((e) => (
                <Chip key={e.id} label={e.l} on={effort === e.id} onPress={() => setEffort(effort === e.id ? undefined : e.id)} />
              ))}
            </Chips>
          </View>
        </View>
      )}
      <View />
    </>
  );

  const title = 'Log cardio';
  const sub = 'Saved to your history and streak';
  const footer = <Btn kind="primary" size="xl" label={`Log ${min} min ${kind === 'other' ? 'cardio' : cardioName(kind).toLowerCase()}`} style={{ height: 56 }} onPress={log} />;
  if (inline) return <InSheet title={title} sub={sub} enter={enter} onClose={onClose} onBack={onBack} footer={footer}>{body}</InSheet>;
  return <LiteSheet card={card ? 'lift' : undefined} title={title} sub={sub} onClose={onClose} footer={footer}>{body}</LiteSheet>;
}
