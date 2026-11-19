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
import { LogModal } from './LogModal';
import { useTheme } from '../lib/ThemeContext';
import { fonts, TYPE } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { undoable } from '../lib/dialogs';
import { useAppData } from '../lib/AppDataContext';
import { useRecordDose } from '../lib/useRecordDose';
import { useVials } from '../lib/useVials';
import { parseLocalDate } from '../lib/dates';
import { MIXED_DAYS, drawOrder, left, routeOf, runway, shelfCompounds, storageOf, upcomingDoseDays, type Runway, type Vial } from '../lib/vials';

const fmtDay = (day: string) => parseLocalDate(day).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const daysAgo = (day: string) => Math.max(0, Math.round((Date.now() - parseLocalDate(day).getTime()) / 86_400_000));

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
  if (r.days === null) return `${r.left} doses left`;
  return r.status === 'amber' ? `Restock · ${r.days}d` : `${r.days} days left`;
}

export function MyVials({ onAddVial }: { onAddVial: () => void }) {
  const { colors } = useTheme();
  const { protocols, doses, customCompounds } = useAppData();
  const recordDose = useRecordDose();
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
      <View style={{ gap: 12 }}>
        <View style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 18, gap: 8 }}>
          <Text style={{ ...TYPE.rowTitle, color: colors.white, fontSize: 17 }}>Your fridge is empty</Text>
          <Text style={{ ...TYPE.body, color: colors.mutedHi }}>
            Work out a vial in Calculate, then tap Save as my vial. DOSR-AI counts down every dose you log from it and warns you 7 days
            before you run out.
          </Text>
          <Pressable onPress={onAddVial} style={{ alignSelf: 'flex-start', marginTop: 6, backgroundColor: colors.em, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 16 }}>
            <Text style={{ color: '#000', fontFamily: fonts.extrabold, fontWeight: '800', fontSize: 14 }}>Add a vial</Text>
          </Pressable>
        </View>
        <LessonLink />
        {used.length > 0 && <UsedList used={used} open={showUsed} toggle={() => setShowUsed((s) => !s)} clear={clearUsed} />}
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      {/* The big number: the next restock */}
      <Animated.View entering={FadeInDown.duration(MOTION.duration.nav)} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
        <View style={{ flex: 1 }}>
          {urgent && urgent.r.status === 'red' ? (
            <Text style={{ fontFamily: fonts.mono, fontSize: 52, color: colors.red, letterSpacing: -2 }}>Out</Text>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
              <Text style={{ fontFamily: fonts.mono, fontSize: 52, color: urgent?.r.status === 'amber' ? colors.amber : colors.em, letterSpacing: -2 }}>
                {urgent?.r.days ?? '—'}
              </Text>
              <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.mutedHi }}>days</Text>
            </View>
          )}
          <Text style={{ fontFamily: fonts.regular, fontSize: 12.5, color: colors.mutedHi }}>
            {urgent ? (urgent.r.status === 'red' ? `${urgent.c} needs restocking now` : `until you restock ${urgent.c}`) : ''}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 6 }}>
          <View style={{ borderWidth: 1, borderColor: colors.emLine, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5, alignItems: 'center' }}>
            <Text style={{ fontFamily: fonts.mono, fontSize: 9.5, color: colors.mutedHi }}>{kept === 'room' ? 'Room temp' : kept === 'both' ? 'Peptides cold' : 'Fridge'}</Text>
            <Text style={{ fontFamily: fonts.mono, fontSize: 13, color: colors.white }}>{kept === 'room' ? '20–25°C' : '2–8°C'}</Text>
            {kept === 'both' && <Text style={{ fontFamily: fonts.mono, fontSize: 9.5, color: colors.mutedHi }}>oils 20–25°C</Text>}
            <Text style={{ fontFamily: fonts.mono, fontSize: 9.5, color: colors.mutedHi }}>
              {vials.length} vial{vials.length === 1 ? '' : 's'}
            </Text>
          </View>
          <Pressable onPress={onAddVial} hitSlop={8} accessibilityLabel="Add a vial">
            <Text style={{ fontFamily: fonts.bold, fontSize: 12.5, color: colors.em }}>+ Add vial</Text>
          </Pressable>
        </View>
      </Animated.View>

      {/* The shelf: wraps onto a second shelf, never scrolls sideways */}
      <View style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 16, paddingTop: 14, paddingBottom: 12, paddingHorizontal: 10 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, columnGap: 12, justifyContent: 'center' }}>
          {compounds.map((c, gi) => {
            const r = runways.get(c)!;
            const order = drawOrder(vials, c);
            // A vial mixed 28+ days ago is past the standard use-by (the reconstitute lesson, card 7).
            const old = order.some((v) => v.opened && daysAgo(v.opened) >= MIXED_DAYS);
            const warn = r.status !== 'ok' || old;
            const tone = r.status === 'red' ? colors.red : colors.amber;
            return (
              <View key={c} style={{ alignItems: 'center' }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, paddingHorizontal: 4 }}>
                  {order.map((v, i) => (
                    <Animated.View key={v.id} entering={sprung(FadeInDown.delay(80 * (gi + i)).springify(), MOTION.spring.snappy)}>
                      <Pressable
                        onPress={() => {
                          haptic('light');
                          setOpenId(v.id);
                        }}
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
                    marginTop: 7,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    borderWidth: 1,
                    borderStyle: warn ? 'dashed' : 'solid',
                    borderColor: warn ? tone : colors.border,
                    borderRadius: 7,
                    paddingHorizontal: 7,
                    paddingVertical: 4,
                  }}
                >
                  {warn && (
                    <View style={{ width: 13, height: 13, borderRadius: 7, backgroundColor: tone, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ color: '#000', fontSize: 9, fontWeight: '900', fontFamily: fonts.black }}>!</Text>
                    </View>
                  )}
                  <View>
                    <Text style={{ fontFamily: fonts.bold, fontSize: 11.5, color: colors.white }} numberOfLines={1}>
                      {c}
                    </Text>
                    <Text style={{ fontFamily: fonts.mono, fontSize: 9.5, color: warn ? tone : colors.mutedHi }}>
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
        <View style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 16, paddingVertical: 6 }}>
          <Text style={{ ...TYPE.kicker, color: colors.mutedHi, paddingHorizontal: 14, paddingTop: 8, paddingBottom: 4 }}>Next from your shelf</Text>
          {nextUp.map((row, i) => (
            <View
              key={`${row.c}-${row.day}-${i}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}
            >
              <Text style={{ width: 74, fontFamily: fonts.mono, fontSize: 11, color: colors.mutedHi }}>{fmtDay(row.day)}</Text>
              <Text style={{ flex: 1, fontFamily: fonts.bold, fontSize: 13, color: colors.white }} numberOfLines={1}>
                {row.c}
                {row.vial ? <Text style={{ fontFamily: fonts.regular, color: colors.mutedHi }}>{`  ${row.vial.dose} ${row.vial.doseUnit}`}</Text> : null}
              </Text>
              {row.vial ? (
                <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: colors.text }}>
                  {row.spare ? 'opens a spare' : `${row.from} → ${row.from - 1}`}
                </Text>
              ) : (
                <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: colors.red }}>Out</Text>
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
          }}
        />
      )}
    </View>
  );
}

// The compound path is still held in Learn, so its lessons open from here.
// Only the lessons the shelf needs (Alex 1.0.5): no "how to reconstitute" for a testosterone
// vial (it comes as a liquid), and the pin lesson matches the route: into the muscle for IM.
type Lesson = { id: string; title: string; icon: 'flask' | 'droplet'; meta: string };
const MIX: Lesson = { id: 'how-to-reconstitute', title: 'New to mixing? How to reconstitute', icon: 'flask', meta: 'Learn · 4 min · 8 steps' };
const PIN_SUBQ: Lesson = { id: 'how-to-pin', title: 'How to pin under the skin', icon: 'droplet', meta: 'Learn · 4 min · 8 steps' };
const PIN_IM: Lesson = { id: 'how-to-pin-im', title: 'How to pin into the muscle', icon: 'droplet', meta: 'Learn · 5 min · 9 steps' };

function LessonLink({ vials = [] }: { vials?: Vial[] }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { customCompounds } = useAppData();
  const lessons = useMemo(() => {
    if (!vials.length) return [MIX, PIN_SUBQ];
    const routes = new Set(vials.map((v) => routeOf(v.compound, customCompounds || [])));
    const out: Lesson[] = [];
    if (vials.some((v) => v.form === 'powder')) out.push(MIX);
    if (routes.has('SubQ')) out.push(PIN_SUBQ);
    if (routes.has('IM')) out.push(PIN_IM);
    return out;
  }, [vials, customCompounds]);
  if (!lessons.length) return null;
  return (
    <View style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 14 }}>
      {lessons.map((l, i) => (
        <Pressable
          key={l.id}
          onPress={() => {
            haptic('light');
            router.push({ pathname: '/learn/[id]', params: { id: l.id } } as never);
          }}
          accessibilityLabel={l.title}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}
        >
          <View style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: colors.emDim, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={l.icon} size={15} color={colors.em} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ ...TYPE.rowTitle, color: colors.white, fontSize: 13.5 }}>{l.title}</Text>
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
    <View style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 14 }}>
      <Pressable onPress={toggle} style={{ flexDirection: 'row', alignItems: 'center', padding: 12 }}>
        <Text style={{ flex: 1, ...TYPE.rowTitle, fontSize: 13, color: colors.text }}>Used · {used.length}</Text>
        <Icon name={open ? 'chevU' : 'chevD'} size={14} color={colors.mutedHi} />
      </Pressable>
      {open && (
        <View style={{ paddingHorizontal: 12, paddingBottom: 10, gap: 6 }}>
          {[...used]
            .sort((a, b) => (b.emptied ?? '').localeCompare(a.emptied ?? ''))
            .slice(0, 12)
            .map((v) => (
              <Text key={v.id} style={{ fontFamily: fonts.mono, fontSize: 11.5, color: colors.mutedHi }}>
                {v.compound} · {v.label} · {v.per} doses · emptied {v.emptied ? fmtDay(v.emptied) : ''}
              </Text>
            ))}
          <Pressable onPress={clear} hitSlop={6} style={{ alignSelf: 'flex-start', marginTop: 4 }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: colors.mutedHi }}>Clear used</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function VialSheet({
  vial,
  r,
  onClose,
  onLog,
  onToggleLock,
  onRemove,
  onSetLeft,
}: {
  vial: Vial;
  r: Runway;
  onClose: () => void;
  onLog: () => void;
  onToggleLock: () => void;
  onRemove: () => void;
  /** Set how many doses are left (a vial added part-used, or a count that drifted). */
  onSetLeft: (n: number) => void;
}) {
  const { colors } = useTheme();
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
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }} onPress={onClose} feel="none">
        <Pressable
          onPress={(e) => e.stopPropagation()}
          feel="none"
          style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18, paddingBottom: 34 }}
        >
          <ScrollView bounces={false}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ ...TYPE.sheetTitle, color: colors.white }}>{vial.compound}</Text>
                <Text style={{ ...TYPE.rowSub, color: colors.mutedHi, marginTop: 2 }}>
                  {vial.label}
                  {vial.bac ? ` · ${vial.bac} mL BAC` : ''} ·{' '}
                  {sealed ? 'sealed spare' : `opened ${fmtDay(vial.opened!)} · ${daysAgo(vial.opened!)}d ago`}
                </Text>
              </View>
              <View style={{ borderWidth: 1, borderColor: pill.c, borderRadius: 99, paddingHorizontal: 9, paddingVertical: 3 }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 11, color: pill.c }}>{pill.t}</Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 22, marginVertical: 18, paddingHorizontal: 10 }}>
              <VialGlyph vial={vial} height={160} short={shortName(vial.compound)} />
              <View style={{ flex: 1 }}>
                {sealed ? (
                  <>
                    <Text style={{ fontFamily: fonts.mono, fontSize: 40, color: colors.white, letterSpacing: -1.5 }}>
                      {vial.per}
                      <Text style={{ fontSize: 15, color: colors.mutedHi, fontFamily: fonts.regular }}> doses</Text>
                    </Text>
                    <Text style={{ ...TYPE.caption, color: colors.mutedHi }}>Sealed. Opened for you when the current vial runs dry.</Text>
                  </>
                ) : (
                  <>
                    <Text style={{ fontFamily: fonts.mono, fontSize: 40, color: colors.white, letterSpacing: -1.5 }}>
                      {n}
                      <Text style={{ fontSize: 15, color: colors.mutedHi, fontFamily: fonts.regular }}> / {vial.per}</Text>
                    </Text>
                    <Text style={{ ...TYPE.caption, color: colors.mutedHi }}>dose{n === 1 ? '' : 's'} left in this vial</Text>
                    <View style={{ flexDirection: 'row', gap: 18, marginTop: 10 }}>
                      <View>
                        <Text style={{ fontFamily: fonts.mono, fontSize: 15, color: colors.white }}>{(n * vial.ml).toFixed(2)}</Text>
                        <Text style={{ ...TYPE.caption, color: colors.mutedHi }}>mL left</Text>
                      </View>
                      <View>
                        <Text style={{ fontFamily: fonts.mono, fontSize: 15, color: colors.white }}>
                          {vial.dose} {vial.doseUnit}
                        </Text>
                        <Text style={{ ...TYPE.caption, color: colors.mutedHi }}>each dose · {+(vial.ml * 100).toFixed(1)} units</Text>
                      </View>
                    </View>
                    {/* Already used some? (Alex 1.0.5) A new vial starts full; this sets what's really left. */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 }}>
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
                            style={{ width: 36, height: 32, borderRadius: 9, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.sub, alignItems: 'center', justifyContent: 'center', opacity: ok ? 1 : 0.4 }}
                          >
                            <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: colors.white }}>{t}</Text>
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
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                {daysAgo(vial.opened!) >= MIXED_DAYS && (
                  <View style={{ width: 15, height: 15, borderRadius: 8, backgroundColor: colors.amber, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: '#000', fontSize: 10, fontWeight: '900', fontFamily: fonts.black }}>!</Text>
                  </View>
                )}
                <Text style={{ ...TYPE.caption, color: daysAgo(vial.opened!) >= MIXED_DAYS ? colors.amber : colors.mutedHi, flex: 1 }}>
                  {daysAgo(vial.opened!) >= MIXED_DAYS
                    ? `${vial.form === 'powder' ? 'Mixed' : 'Opened'} ${daysAgo(vial.opened!)} days ago. The standard rule for a punctured vial is ${MIXED_DAYS} days unless its label says otherwise.`
                    : `Day ${daysAgo(vial.opened!) + 1} of ${MIXED_DAYS} since ${vial.form === 'powder' ? 'mixing' : 'opening'}. Some compounds go bad sooner, so follow your label.`}
                </Text>
              </View>
            )}
            {!!say && <Text style={{ ...TYPE.body, color: colors.text, marginBottom: 14 }}>{say} Counts every vial of {vial.compound}, sealed spares too.</Text>}

            <Pressable onPress={onToggleLock} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 }}>
              <Icon name="lock" size={14} color={vial.locked ? colors.em : colors.mutedHi} />
              <View style={{ flex: 1 }}>
                <Text style={{ ...TYPE.rowTitle, fontSize: 13.5, color: colors.white }}>Lock this dose</Text>
                <Text style={{ ...TYPE.rowSub, color: colors.mutedHi }}>Log Dose fills it in for you. Tap it there to change it once.</Text>
              </View>
              <View style={{ width: 40, height: 24, borderRadius: 12, padding: 3, backgroundColor: vial.locked ? colors.em : colors.sub, alignItems: vial.locked ? 'flex-end' : 'flex-start' }}>
                <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: vial.locked ? '#000' : colors.mutedHi }} />
              </View>
            </Pressable>

            {r.left > 0 && (
              <Pressable onPress={onLog} style={{ marginTop: 10, backgroundColor: colors.em, borderRadius: 12, paddingVertical: 14, alignItems: 'center' }}>
                <Text style={{ color: '#000', fontFamily: fonts.extrabold, fontWeight: '800', fontSize: 15 }}>Log a dose from this vial</Text>
              </Pressable>
            )}
            <Pressable onPress={onRemove} hitSlop={6} style={{ alignSelf: 'center', marginTop: 14 }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 12.5, color: colors.mutedHi }}>Remove vial</Text>
            </Pressable>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

