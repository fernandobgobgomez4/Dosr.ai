// MyVials — the calculator's second tab (vial lab rounds 2–8, approved 11-03).
// A fridge shelf of the user's vials: the liquid drops one hairline per dose,
// tags under each compound say how long it lasts, the big number up top is the
// next restock. Tap a vial for its detail sheet; "Log a dose" opens the app's
// real Log Dose (components/LogModal), which takes the dose from the vial.
import React, { useMemo, useState } from 'react';
import { MOTION } from '../lib/motion';
import { sprung } from '../lib/motionAnims';
import { Modal, ScrollView, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { Pressable } from './Pressable';
import { Icon } from './Icon';
import { VialGlyph } from './VialGlyph';
import { vialDrawText } from './SyringeBody';
import { Toggle } from './Toggle';
import { useWinFeedback } from './winFeedback';
import { useFirstDosePaywall } from '../lib/useFirstDosePaywall';
import { LogModal } from './LogModal';
import { useTheme, PartScope } from '../lib/ThemeContext';
import { fonts, partColors, RADIUS, SIZE, SPACE, TYPE } from '../lib/theme';
import { useLessons } from '../lib/learn/content';
import { haptic } from '../lib/haptics';
import { undoable } from '../lib/dialogs';
import { useDoses, useStack } from '../lib/AppDataContext';
import { useRecordDose } from '../lib/useRecordDose';
import { useVials } from '../lib/useVials';
import { localDateStr, parseLocalDate } from '../lib/dates';
import { MIXED_DAYS, daysBetween, doseText, drawOrder, left, outlivesMix, routeOf, runway, shelfCompounds, storageOf, upcomingDoseDays, type Runway, type Vial } from '../lib/vials';
import { useOnAccent } from './nutrition/kit';

const fmtDay = (day: string) => parseLocalDate(day).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const daysAgo = (day: string) => daysBetween(day, localDateStr());

// The short forms people write on vials: "Testosterone Cypionate" -> TEST CYP.
const ABBR: Record<string, string> = {
  testosterone: 'TEST', cypionate: 'CYP', enanthate: 'ENAN', propionate: 'PROP', undecanoate: 'UNDEC', suspension: 'SUSP',
  nandrolone: 'NAND', decanoate: 'DEC', phenylpropionate: 'NPP', trenbolone: 'TREN', acetate: 'ACE', drostanolone: 'MAST', boldenone: 'EQ',
};
export function shortName(c: string) {
  const words = c.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '';
  const full = words.map((w) => ABBR[w.toLowerCase()] ?? w).join(' ').toUpperCase();
  if (full.length <= 12) return full;
  const first = (ABBR[words[0].toLowerCase()] ?? words[0]).toUpperCase();
  return first.length <= 12 ? first : first.slice(0, 12);
}

function tagLine(r: Runway) {
  if (r.status === 'red') return 'Out · restock';
  if (r.days === null) return `${r.left} ${r.left === 1 ? 'dose' : 'doses'} left`;
  return r.status === 'amber' ? `Restock · ${r.days}d` : `${r.days} days left`;
}

// My vials wear dose green (E21, C47).
export function MyVials(props: React.ComponentProps<typeof MyVialsInner>) {
  return (
    <PartScope part="dose">
      <MyVialsInner {...props} />
    </PartScope>
  );
}
function MyVialsInner({ onAddVial }: { onAddVial: () => void }) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills, by contrast (E14)
  const { doses } = useDoses();
  const { protocols, customCompounds } = useStack();
  const recordDose = useRecordDose();
  // The same ending as Sites' Log Dose (C8 #51): the "Dose logged" toast and the first-dose paywall.
  const win = useWinFeedback();
  const showFirstDosePaywall = useFirstDosePaywall();
  const { vials, used, remove, restore, update, clearUsed } = useVials();
  const [openId, setOpenId] = useState<string | null>(null);
  const [showUsed, setShowUsed] = useState(false);
  const [logFor, setLogFor] = useState<Vial | null>(null);

  const compounds = useMemo(() => shelfCompounds(vials), [vials]);
  // Fridge or shelf: oils (testosterone) stay at room temperature, peptides go cold (Alex 1.0.5).
  const kept = useMemo(() => {
    const k = new Set(vials.map((v) => storageOf(v, customCompounds || [])));
    return k.size > 1 ? 'both' : k.has('room') ? 'room' : 'fridge';
  }, [vials, customCompounds]);
  const runways = useMemo(() => {
    const m = new Map<string, Runway>();
    compounds.forEach((c) => m.set(c, runway(vials, c, protocols || [], doses || [])));
    return m;
  }, [compounds, vials, protocols, doses]);

  // The most urgent compound sets the big number.
  const urgent = useMemo(() => {
    let best: { c: string; r: Runway } | null = null;
    for (const [c, r] of runways) {
      const score = r.status === 'red' ? -1 : (r.days ?? 9999);
      const bestScore = best ? (best.r.status === 'red' ? -1 : (best.r.days ?? 9999)) : Infinity;
      if (score < bestScore) best = { c, r };
    }
    return best;
  }, [runways]);

  // Which vial each upcoming dose comes from, across the shelf.
  const nextUp = useMemo(() => {
    const rows: { day: string; c: string; vial?: Vial; from: number; spare: boolean }[] = [];
    for (const c of compounds) {
      const order = drawOrder(vials, c);
      const every = order[0]?.everyDays ?? 1;
      const days = upcomingDoseDays(c, protocols || [], doses || [], every, 4);
      // walk the draw order dose by dose
      let vi = 0;
      let used = 0;
      for (const day of days) {
        while (vi < order.length && left(order[vi]) - used <= 0) {
          vi++;
          used = 0;
        }
        const v = order[vi];
        rows.push({ day, c, vial: v, from: v ? left(v) - used : 0, spare: !!v && v.opened === null && used === 0 });
        used++;
      }
    }
    return rows.sort((a, b) => a.day.localeCompare(b.day)).slice(0, 5);
  }, [compounds, vials, protocols, doses]);

  const open = vials.find((v) => v.id === openId) ?? null;

  if (vials.length === 0) {
    return (
      <View style={{ gap: SPACE.md }}>
        <View style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.lg, gap: SPACE.sm }}>
          <Text style={{ ...TYPE.rowTitle, color: colors.ink, fontSize: SIZE.lg }}>Your fridge is empty</Text>
          <Text style={{ ...TYPE.body, color: colors.mutedHi }}>
            Work out a vial under Math, then tap Save as my vial. DOSR-AI counts down every dose you log from it and warns you 7 days
            before you run out.
          </Text>
          <Pressable onPress={onAddVial} style={{ alignSelf: 'flex-start', marginTop: SPACE.sm, backgroundColor: colors.em, borderRadius: RADIUS.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg }}>
            <Text style={{ color: onAccent, fontFamily: fonts.extrabold, fontWeight: '800', fontSize: SIZE.md }}>Add a vial</Text>
          </Pressable>
        </View>
        <LessonLink />
        {used.length > 0 && <UsedList used={used} open={showUsed} toggle={() => setShowUsed((s) => !s)} clear={clearUsed} />}
      </View>
    );
  }

  return (
    <View style={{ gap: SPACE.md }}>
      {/* The big number: the next restock */}
      <Animated.View entering={FadeInDown.duration(MOTION.duration.nav)} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: SPACE.md }}>
        <View style={{ flex: 1 }}>
          {urgent && urgent.r.status === 'red' ? (
            <Text style={{ fontFamily: fonts.mono, fontSize: 52, /* own geometry: the restock hero number */ color: colors.red, letterSpacing: -2 }}>Out</Text>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.sm }}>
              <Text style={{ fontFamily: fonts.mono, fontSize: 52, /* own geometry: the restock hero number */ color: urgent?.r.status === 'amber' ? colors.amber : colors.em, letterSpacing: -2 }}>
                {urgent?.r.days ?? '—'}
              </Text>
              <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.md, color: colors.mutedHi }}>days</Text>
            </View>
          )}
          <Text style={{ fontFamily: fonts.regular, fontSize: SIZE.sm, color: colors.mutedHi }}>
            {urgent ? (urgent.r.status === 'red' ? `${urgent.c} needs restocking now` : `until you restock ${urgent.c}`) : ''}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: SPACE.sm }}>
          <View style={{ borderWidth: 1, borderColor: colors.emLine, borderRadius: RADIUS.sm, paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs, alignItems: 'center' }}>
            <Text style={{ fontFamily: fonts.mono, fontSize: 9.5, /* own geometry: storage badge */ color: colors.mutedHi }}>{kept === 'room' ? 'Room temp' : kept === 'both' ? 'Peptides cold' : 'Fridge'}</Text>
            <Text style={{ fontFamily: fonts.mono, fontSize: SIZE.sm, color: colors.ink }}>{kept === 'room' ? '20–25°C' : '2–8°C'}</Text>
            {kept === 'both' && <Text style={{ fontFamily: fonts.mono, fontSize: 9.5, /* own geometry: storage badge */ color: colors.mutedHi }}>oils 20–25°C</Text>}
            <Text style={{ fontFamily: fonts.mono, fontSize: 9.5, /* own geometry: storage badge */ color: colors.mutedHi }}>
              {vials.length} vial{vials.length === 1 ? '' : 's'}
            </Text>
          </View>
          <Pressable onPress={onAddVial} hitSlop={8} accessibilityRole="button" accessibilityLabel="Add a vial">
            <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.sm, color: colors.em }}>+ Add vial</Text>
          </Pressable>
        </View>
      </Animated.View>

      {/* The shelf: wraps onto a second shelf, never scrolls sideways */}
      <View style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: RADIUS.lg, paddingTop: SPACE.lg, paddingBottom: SPACE.md, paddingHorizontal: SPACE.md }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: SPACE.lg, columnGap: SPACE.md, justifyContent: 'center' }}>
          {compounds.map((c, gi) => {
            const r = runways.get(c)!;
            const order = drawOrder(vials, c);
            // A vial mixed 28+ days ago is past the standard use-by (the reconstitute lesson, card 7).
            const old = order.some((v) => v.opened && daysAgo(v.opened) >= MIXED_DAYS);
            const warn = r.status !== 'ok' || old;
            const tone = r.status === 'red' ? colors.red : colors.amber;
            return (
              <View key={c} style={{ alignItems: 'center' }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: SPACE.xs, paddingHorizontal: SPACE.xs }}>
                  {order.map((v, i) => (
                    <Animated.View key={v.id} entering={sprung(FadeInDown.delay(80 * (gi + i)).springify(), MOTION.spring.snappy)}>
                      <Pressable
                        onPress={() => {
                          haptic('light');
                          setOpenId(v.id);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`${c} vial, ${v.opened ? `${left(v)} of ${v.per} doses left` : 'sealed spare'}`}
                      >
                        <VialGlyph vial={v} height={88} short={shortName(c)} />
                      </Pressable>
                    </Animated.View>
                  ))}
                </View>
                {/* glass shelf */}
                <View style={{ alignSelf: 'stretch', height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.12)', marginTop: 2 }} />
                <View
                  style={{
                    marginTop: SPACE.sm,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: SPACE.xs,
                    borderWidth: 1,
                    borderStyle: warn ? 'dashed' : 'solid',
                    borderColor: warn ? tone : colors.border,
                    borderRadius: RADIUS.sm,
                    paddingHorizontal: SPACE.sm,
                    paddingVertical: SPACE.xs,
                  }}
                >
                  {warn && (
                    <View style={{ width: 13, height: 13, borderRadius: RADIUS.pill, backgroundColor: tone, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ color: '#000', fontSize: 9, /* own geometry: 13px badge */ fontWeight: '900', fontFamily: fonts.black }}>!</Text>
                    </View>
                  )}
                  <View>
                    <Text style={{ fontFamily: fonts.bold, fontSize: 11.5, /* own geometry: shelf tag */ color: colors.ink }} numberOfLines={1}>
                      {c}
                    </Text>
                    <Text style={{ fontFamily: fonts.mono, fontSize: 9.5, /* own geometry: shelf tag */ color: warn ? tone : colors.mutedHi }}>
                      {r.status === 'ok' && old ? `${order.some((v) => v.form === 'powder') ? 'Mixed' : 'Opened'} ${MIXED_DAYS}+ days` : tagLine(r)}
                    </Text>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      </View>

      {/* Next from your shelf */}
      {nextUp.length > 0 && (
        <View style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: RADIUS.lg, paddingVertical: SPACE.sm }}>
          <Text style={{ ...TYPE.kicker, color: colors.mutedHi, paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm, paddingBottom: SPACE.xs }}>Next from your shelf</Text>
          {nextUp.map((row, i) => (
            <View
              key={`${row.c}-${row.day}-${i}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.sm, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}
            >
              <Text style={{ width: 74, fontFamily: fonts.mono, fontSize: SIZE.xs, color: colors.mutedHi }}>{fmtDay(row.day)}</Text>
              <Text style={{ flex: 1, fontFamily: fonts.bold, fontSize: SIZE.sm, color: colors.ink }} numberOfLines={1}>
                {row.c}
                {row.vial ? <Text style={{ fontFamily: fonts.regular, color: colors.mutedHi }}>{`  ${doseText(row.vial)}`}</Text> : null}
              </Text>
              {row.vial ? (
                <Text style={{ fontFamily: fonts.mono, fontSize: 12 /* own geometry: count in a one-line row beside name + dose */, color: colors.text }}>
                  {row.spare ? 'opens a spare' : `${row.from} → ${row.from - 1}`}
                </Text>
              ) : (
                <Text style={{ fontFamily: fonts.mono, fontSize: 12 /* own geometry: one-line row */, color: colors.red }}>Out</Text>
              )}
            </View>
          ))}
        </View>
      )}

      <LessonLink vials={vials} />
      {used.length > 0 && <UsedList used={used} open={showUsed} toggle={() => setShowUsed((s) => !s)} clear={clearUsed} />}

      {/* Vial detail */}
      {open && (
        <VialSheet
          vial={open}
          late={outlivesMix(open, vials, protocols || [], doses || [])}
          r={runways.get(open.compound) ?? runway(vials, open.compound, protocols || [], doses || [])}
          onClose={() => setOpenId(null)}
          onLog={() => {
            setOpenId(null);
            setLogFor(open);
          }}
          onToggleLock={() => update(open.id, { locked: !open.locked })}
          onSetLeft={(n) => update(open.id, { taken: Math.max(0, open.per - n) })}
          onRemove={() => {
            // One tap, then Undo for 5 s (Fernando 11-18, "1-B"). Logged doses never change.
            const v = open;
            remove(v.id);
            setOpenId(null);
            haptic('light');
            undoable({ label: 'Vial removed', restore: () => restore(v) });
          }}
        />
      )}

      {/* The app's real Log Dose, filled from the vial */}
      {logFor && (
        <LogModal
          prefill={{ compound: logFor.compound, dose: `${logFor.dose}${logFor.doseUnit}` }}
          customCompounds={customCompounds}
          protocols={protocols}
          onClose={() => setLogFor(null)}
          onSave={(d) => {
            recordDose({ id: d.id, peptide: d.peptide, amount: d.amount, unit: d.unit, date: d.date, time: d.time, route: d.route, notes: d.notes, siteId: d.siteId });
            win.small({ title: 'Dose logged', icon: 'body' });
            showFirstDosePaywall();
          }}
        />
      )}
    </View>
  );
}

// The compound path is still held in Learn, so its lessons open from here.
// Only the lessons the shelf needs (Alex 1.0.5): no "how to reconstitute" for a testosterone
// vial (it comes as a liquid), and the pin lesson matches the route: into the muscle for IM.
// Title, minutes and step count come from the lesson data (C5 #19), so a remote lesson edit shows here too.
type Lesson = { id: string; lead?: string; icon: 'flask' | 'droplet' };
const MIX: Lesson = { id: 'how-to-reconstitute', lead: 'New to mixing? ', icon: 'flask' };
const PIN_SUBQ: Lesson = { id: 'how-to-pin', icon: 'droplet' };
const PIN_IM: Lesson = { id: 'how-to-pin-im', icon: 'droplet' };

function LessonLink({ vials = [] }: { vials?: Vial[] }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { customCompounds } = useStack();
  const all = useLessons();
  const picks = useMemo(() => {
    if (!vials.length) return [MIX, PIN_SUBQ];
    const routes = new Set(vials.map((v) => routeOf(v.compound, customCompounds || [])));
    const out: Lesson[] = [];
    if (vials.some((v) => v.form === 'powder')) out.push(MIX);
    if (routes.has('SubQ')) out.push(PIN_SUBQ);
    if (routes.has('IM')) out.push(PIN_IM);
    return out;
  }, [vials, customCompounds]);
  const lessons = picks.flatMap((pick) => {
    const l = all.find((x) => x.id === pick.id);
    if (!l) return [];
    const steps = l.cards.filter((c) => c.type === 'text' || c.type === 'slider' || c.type === 'scale').length;
    return [{ id: l.id, icon: pick.icon, title: `${pick.lead ?? ''}${l.title}`, meta: `Learn · ${l.minutes} min · ${steps} steps` }];
  });
  if (!lessons.length) return null;
  return (
    <View style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: RADIUS.lg }}>
      {lessons.map((l, i) => (
        <Pressable
          key={l.id}
          onPress={() => {
            haptic('light');
            router.push({ pathname: '/learn/[id]', params: { id: l.id } });
          }}
          accessibilityLabel={l.title}
          style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, padding: SPACE.md, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}
        >
          <View style={{ width: 32, height: 32, borderRadius: RADIUS.md, backgroundColor: `${partColors().dose}1a`, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={l.icon} size={15} color={partColors().dose} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ ...TYPE.rowTitle, color: colors.ink, fontSize: SIZE.md }}>{l.title}</Text>
            <Text style={{ ...TYPE.rowSub, color: colors.mutedHi }}>{l.meta}</Text>
          </View>
          <Icon name="chevR" size={14} color={colors.mutedHi} />
        </Pressable>
      ))}
    </View>
  );
}

function UsedList({ used, open, toggle, clear }: { used: Vial[]; open: boolean; toggle: () => void; clear: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: RADIUS.lg }}>
      <Pressable onPress={toggle} style={{ flexDirection: 'row', alignItems: 'center', padding: SPACE.md }}>
        <Text style={{ flex: 1, ...TYPE.rowTitle, fontSize: SIZE.sm, color: colors.text }}>Used · {used.length}</Text>
        <Icon name={open ? 'chevU' : 'chevD'} size={14} color={colors.mutedHi} />
      </Pressable>
      {open && (
        <View style={{ paddingHorizontal: SPACE.md, paddingBottom: SPACE.md, gap: SPACE.sm }}>
          {[...used]
            .sort((a, b) => (b.emptied ?? '').localeCompare(a.emptied ?? ''))
            .slice(0, 12)
            .map((v) => (
              <Text key={v.id} style={{ fontFamily: fonts.mono, fontSize: SIZE.sm, color: colors.mutedHi }}>
                {v.compound} · {v.label} · {v.per} {v.per === 1 ? 'dose' : 'doses'} · emptied {v.emptied ? fmtDay(v.emptied) : ''}
              </Text>
            ))}
          <Pressable onPress={clear} hitSlop={6} style={{ alignSelf: 'flex-start', marginTop: SPACE.xs }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.sm, color: colors.mutedHi }}>Clear used</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function VialSheet({
  vial,
  late,
  r,
  onClose,
  onLog,
  onToggleLock,
  onRemove,
  onSetLeft,
}: {
  vial: Vial;
  /** Its last dose falls after day 28. */
  late: boolean;
  r: Runway;
  onClose: () => void;
  onLog: () => void;
  onToggleLock: () => void;
  onRemove: () => void;
  /** Set how many doses are left (a vial added part-used, or a count that drifted). */
  onSetLeft: (n: number) => void;
}) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills, by contrast (E14)
  const sealed = vial.opened === null;
  const n = left(vial);
  const pill = r.status === 'red' ? { t: 'Out', c: colors.red } : r.status === 'amber' ? { t: 'Restock soon', c: colors.amber } : { t: 'On track', c: colors.em };
  const say =
    r.status === 'red'
      ? 'Nothing left for your next dose.'
      : r.out
        ? r.status === 'amber'
          ? `You're inside the 7-day window. Restock now so ${fmtDay(r.out)} isn't a missed dose.`
          : `Lasts until ${fmtDay(r.out)}. The reminder comes 7 days before.`
        : '';
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }} onPress={onClose} feel="none">
        <Pressable
          onPress={(e) => e.stopPropagation()}
          feel="none"
          style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, padding: SPACE.lg, paddingBottom: 34 /* own geometry: scroll-end clearance */ }}
        >
          <ScrollView bounces={false}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.md }}>
              <View style={{ flex: 1 }}>
                <Text style={{ ...TYPE.sheetTitle, color: colors.ink }}>{vial.compound}</Text>
                <Text style={{ ...TYPE.rowSub, color: colors.mutedHi, marginTop: 2 }}>
                  {vial.label}
                  {vial.bac ? ` · ${vial.bac} mL BAC` : ''} ·{' '}
                  {sealed ? 'sealed spare' : `opened ${fmtDay(vial.opened!)} · ${daysAgo(vial.opened!) ? `${daysAgo(vial.opened!)}d ago` : 'today'}`}
                </Text>
              </View>
              <View style={{ borderWidth: 1, borderColor: pill.c, borderRadius: RADIUS.pill, paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.xs, color: pill.c }}>{pill.t}</Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xl, marginVertical: SPACE.lg, paddingHorizontal: SPACE.md }}>
              <VialGlyph vial={vial} height={160} short={shortName(vial.compound)} />
              <View style={{ flex: 1 }}>
                {sealed ? (
                  <>
                    <Text style={{ fontFamily: fonts.mono, fontSize: SIZE.display, color: colors.ink, letterSpacing: -1.5 }}>
                      {vial.per}
                      <Text style={{ fontSize: SIZE.md, color: colors.mutedHi, fontFamily: fonts.regular }}> doses</Text>
                    </Text>
                    <Text style={{ ...TYPE.caption, color: colors.mutedHi }}>Sealed. Opened for you when the current vial runs dry.</Text>
                  </>
                ) : (
                  <>
                    <Text style={{ fontFamily: fonts.mono, fontSize: SIZE.display, color: colors.ink, letterSpacing: -1.5 }}>
                      {n}
                      <Text style={{ fontSize: SIZE.md, color: colors.mutedHi, fontFamily: fonts.regular }}> / {vial.per}</Text>
                    </Text>
                    <Text style={{ ...TYPE.caption, color: colors.mutedHi }}>dose{n === 1 ? '' : 's'} left in this vial</Text>
                    <View style={{ flexDirection: 'row', gap: SPACE.lg, marginTop: SPACE.md }}>
                      <View>
                        <Text style={{ fontFamily: fonts.mono, fontSize: SIZE.md, color: colors.ink }}>{(n * vial.ml).toFixed(2)}</Text>
                        <Text style={{ ...TYPE.caption, color: colors.mutedHi }}>mL left</Text>
                      </View>
                      <View>
                        <Text style={{ fontFamily: fonts.mono, fontSize: SIZE.md, color: colors.ink }}>
                          {doseText(vial)}
                        </Text>
                        <Text style={{ ...TYPE.caption, color: colors.mutedHi }}>each dose · {vialDrawText(vial.ml, vial.syringeId)}</Text>
                      </View>
                    </View>
                    {/* Already used some? (Alex 1.0.5) A new vial starts full; this sets what's really left. */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginTop: SPACE.md }}>
                      {([['−', -1], ['+', 1]] as const).map(([t, d]) => {
                        const next = n + d;
                        const ok = next >= 1 && next <= vial.per;
                        return (
                          <Pressable
                            key={t}
                            disabled={!ok}
                            onPress={() => {
                              haptic('tick');
                              onSetLeft(next);
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={d < 0 ? 'One dose fewer left' : 'One dose more left'}
                            hitSlop={4}
                            style={{ width: 36, height: 32, borderRadius: RADIUS.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.sub, alignItems: 'center', justifyContent: 'center', opacity: ok ? 1 : 0.4 }}
                          >
                            <Text style={{ fontFamily: fonts.bold, fontSize: 17, /* own geometry: glyph in a 36x32 stepper */ color: colors.ink }}>{t}</Text>
                          </Pressable>
                        );
                      })}
                      <Text style={{ ...TYPE.caption, color: colors.mutedHi, flex: 1 }}>Used some already? Set what&apos;s left</Text>
                    </View>
                  </>
                )}
              </View>
            </View>

            {!sealed && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginBottom: SPACE.md }}>
                {daysAgo(vial.opened!) >= MIXED_DAYS && (
                  <View style={{ width: 15, height: 15, borderRadius: RADIUS.pill, backgroundColor: colors.amber, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: '#000', fontSize: 10, /* own geometry: 15px badge */ fontWeight: '900', fontFamily: fonts.black }}>!</Text>
                  </View>
                )}
                <Text style={{ ...TYPE.caption, color: daysAgo(vial.opened!) >= MIXED_DAYS ? colors.amber : colors.mutedHi, flex: 1 }}>
                  {daysAgo(vial.opened!) >= MIXED_DAYS
                    ? `${vial.form === 'powder' ? 'Mixed' : 'Opened'} ${daysAgo(vial.opened!)} days ago. The standard rule for a punctured vial is ${MIXED_DAYS} days unless its label says otherwise.`
                    : `Day ${daysAgo(vial.opened!) + 1} of ${MIXED_DAYS} since ${vial.form === 'powder' ? 'mixing' : 'opening'}. Some compounds go bad sooner, so follow your label.${late ? ` At your pace, ${left(vial) === 1 ? 'the last dose falls' : 'some doses fall'} after day ${MIXED_DAYS}.` : ''}`}
                </Text>
              </View>
            )}
            {!!say && <Text style={{ ...TYPE.body, color: colors.text, marginBottom: SPACE.lg }}>{say} Counts every vial of {vial.compound}, sealed spares too.</Text>}

            <Pressable onPress={onToggleLock} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md }}>
              <Icon name="lock" size={14} color={vial.locked ? colors.em : colors.mutedHi} />
              <View style={{ flex: 1 }}>
                <Text style={{ ...TYPE.rowTitle, fontSize: SIZE.md, color: colors.ink }}>Lock this dose</Text>
                <Text style={{ ...TYPE.rowSub, color: colors.mutedHi }}>Log Dose fills it in for you. Tap it there to change it once.</Text>
              </View>
              <Toggle on={vial.locked} onToggle={onToggleLock} />
            </Pressable>

            {r.left > 0 && (
              <Pressable onPress={onLog} style={{ marginTop: SPACE.md, backgroundColor: colors.em, borderRadius: RADIUS.md, paddingVertical: SPACE.lg, alignItems: 'center' }}>
                <Text style={{ color: onAccent, fontFamily: fonts.extrabold, fontWeight: '800', fontSize: SIZE.md }}>Log a dose from this vial</Text>
              </Pressable>
            )}
            <Pressable onPress={onRemove} hitSlop={6} style={{ alignSelf: 'center', marginTop: SPACE.lg }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.sm, color: colors.mutedHi }}>Remove vial</Text>
            </Pressable>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

