// Water, made from its Hand card, the Jack (water lab YAdTqPfXZ65QqLmhtXko5b, Fernando's picks 12-08, D5).
//
// A1 "One tap" (OneTapKeys): the drink you have most is the big key (Glass), the other sizes sit
// beside it as numbers, no drawings; each tap logs at once and an Undo line rises under them.
// B1 "Pace first" (JackTop): the Home J card opened up, built like the Food page's Queen top
// (components/nutrition/DayTop.tsx): inner frame, J over the drop pip in the corner and turned in the
// far corner, the mono total/goal, the tracked WATER label; under a hairline the pace in words, when
// the next glass is due, what pace says by now and the last drink.
// Cyan is water (partColors), white is "now", amber only when behind. No pill repeats a sentence.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Pressable } from '../Pressable';
import { Pip, onPartColor } from '../home/TodayHand';
import { PourCount, type Pour } from './pour';
import { A, BOLD, MONO, useKit } from '../nutrition/kit';
import { useTheme } from '../../lib/ThemeContext';
import { useCalmMotion } from '../../lib/useCalmMotion';
import { MOTION } from '../../lib/motion';
import { fonts, partColors, RADIUS, SIZE, SPACE, TYPE } from '../../lib/theme';
import { MAX_BUTTONS, fmt, toUnit, wakingDay, type WaterEntry, type WaterPlan } from '../../lib/water';

/** Behind by this much (oz) reads as behind: the same line the Water screens and the Food card used. */
const BEHIND_OZ = 8;

const timeOf = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const clockOf = (h: number) => {
  const d = new Date();
  d.setHours(Math.floor(h), Math.round((h % 1) * 60), 0, 0);
  return timeOf(d.getTime());
};

/** What useWater gives that these pieces read. */
type WaterDayView = { plan: WaterPlan; totalOz: number; goalOz: number; behindOz: number; expected: number; paced: boolean; entries: WaterEntry[] };

type Key = { oz: number; word: string };
/** The log keys: the user's own buttons (Water settings / onboarding: order, sizes, names, "first =
 *  main"), all of them (MAX_BUTTONS). New and untouched plans lead with the Glass (DEFAULT_PLAN). */
export function waterKeys(plan: WaterPlan): Key[] {
  return plan.buttons.slice(0, MAX_BUTTONS).map((b) => ({ oz: b.oz, word: b.label }));
}

/** The pace, said plainly: where you stand, then what's next. */
export function paceOf(w: WaterDayView) {
  const u = w.plan.units;
  if (w.goalOz > 0 && w.totalOz >= w.goalOz) {
    const over = w.totalOz - w.goalOz;
    return { lead: 'Goal hit', sub: over >= 1 ? `${fmt(over, u)} over · keep sipping` : 'Keep sipping', behind: false };
  }
  if (w.behindOz >= BEHIND_OZ) {
    // The smallest size that covers it, as the Water screens said it ("One bottle puts you back on pace").
    const cover = [...waterKeys(w.plan)].sort((a, b) => a.oz - b.oz).find((b) => b.oz >= w.behindOz);
    return { lead: `${fmt(w.behindOz, u)} behind`, sub: cover ? `${fmt(cover.oz, u)} now puts you back on pace` : 'Next glass: now', behind: true };
  }
  // The first day of water has no pace to be behind (E2).
  if (!w.paced && w.expected - w.totalOz >= BEHIND_OZ) return { lead: 'First day', sub: 'Next glass: now', behind: false };
  // On pace: the next glass is due when the even-sipping line reaches what you've had. Already
  // past (a few oz behind, under the behind line, or past bedtime short of the goal): it's now.
  // No wrap past midnight: like dayFraction, 00:30 belongs to a day whose wake is still ahead.
  const now = new Date();
  const { start, end } = wakingDay(w.plan, now);
  const due = start + (w.goalOz > 0 ? w.totalOz / w.goalOz : 0) * (end - start);
  const h = now.getHours() + now.getMinutes() / 60;
  return { lead: 'On pace', sub: due <= h ? 'Next glass: now' : `Next glass by ${clockOf(due)}`, behind: false };
}

/** An amount: the number in mono, the unit after it. */
export function Amt({ oz, u, size, color }: { oz: number; u: 'oz' | 'ml'; size: number; color: string }) {
  return (
    <Text style={{ fontSize: size, ...MONO, color }}>
      {toUnit(oz, u).toLocaleString()}
      <Text style={{ fontFamily: fonts.bold }}> {u}</Text>
    </Text>
  );
}

/** Rises in on the app's snappy spring each time `k` changes (still under Reduce Motion). */
function Rise({ children, k, still }: { children: React.ReactNode; k: string | number; still?: boolean }) {
  const calm = useCalmMotion();
  const t = useSharedValue(calm || still ? 1 : 0);
  const skip = useRef(!!still); // already seen: no second entrance
  useEffect(() => {
    if (skip.current) {
      skip.current = false;
      return;
    }
    if (calm) return;
    t.value = 0;
    t.value = withSpring(1, MOTION.spring.snappy);
  }, [k, t, calm]);
  const st = useAnimatedStyle(() => ({ opacity: t.value, transform: [{ translateY: (1 - t.value) * SPACE.sm }] }));
  return <Animated.View style={st}>{children}</Animated.View>;
}

/** Drinks logged from this screen or sheet (their stored times), so a mis-tap undoes right there. */
export function useDrinksHere(log: (oz: number, at?: number) => number, remove: (t: number) => void, entries: WaterEntry[]) {
  const [mine, setMine] = useState<number[]>([]);
  const add = useCallback((oz: number) => {
    const t = log(oz, Date.now()); // the stored time, bumped if it collided (C3 #43)
    setMine((m) => [...m, t]);
  }, [log]);
  const undo = useCallback((t: number) => {
    remove(t);
    setMine((m) => m.filter((x) => x !== t));
  }, [remove]);
  const added = entries.filter((e) => mine.includes(e.t));
  return { add, undo, added };
}

/** The Undo line: the last drink added here, one tap to take it back. Its room is kept, so nothing jumps. */
export function UndoLine({ added, units, onUndo, still }: { /** Back to a line already on screen before. */ still?: boolean; added: WaterEntry[]; units: 'oz' | 'ml'; onUndo: (t: number) => void }) {
  const k = useKit();
  const last = added[added.length - 1];
  if (!last) return <View style={{ height: 44 /* own geometry: the line's kept room */ }} />;
  return (
    <Rise k={last.t} still={still}>
      <View style={{ height: 44 /* own geometry: one 44 pt row */, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingLeft: SPACE.md, borderRadius: RADIUS.md, backgroundColor: k.tile }}>
        <Amt oz={last.oz} u={units} size={SIZE.sm} color={A.water} />
        <Text style={{ flex: 1, fontSize: SIZE.sm, ...BOLD, color: A.muted }} numberOfLines={1}>
          at {timeOf(last.t)}
          {added.length > 1 ? ` · ${added.length} added` : ''}
        </Text>
        <Pressable
          onPress={() => onUndo(last.t)}
          accessibilityRole="button"
          accessibilityLabel={`Undo ${fmt(last.oz, units)} at ${timeOf(last.t)}`}
          style={{ height: 44, paddingHorizontal: SPACE.lg, justifyContent: 'center' }}
        >
          <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>Undo</Text>
        </Pressable>
      </View>
    </Rise>
  );
}

type Press = (oz: number) => object;

function SizeKey({ oz, word, units, press }: { oz: number; word: string; units: 'oz' | 'ml'; press: Press }) {
  const k = useKit();
  return (
    <Pressable
      {...press(oz)}
      accessibilityRole="button"
      accessibilityLabel={`Log ${word}, ${fmt(oz, units)}`}
      style={{ flex: 1, height: 64 /* own geometry: the size keys */, borderRadius: RADIUS.md, backgroundColor: k.tile, borderWidth: 1, borderColor: k.line, alignItems: 'center', justifyContent: 'center', gap: 2 }}
    >
      <Text style={{ fontSize: SIZE.lg, ...MONO, color: k.white }}>{toUnit(oz, units).toLocaleString()}</Text>
      <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }} numberOfLines={1}>{word}</Text>
    </Pressable>
  );
}

/** The day's total counting up with the pour, the goal after it, the pace said under it (the J sheet's head). */
export function PourTotal({ w, pour }: { w: WaterDayView; pour: Pour }) {
  const k = useKit();
  const u = w.plan.units;
  const p = paceOf(w);
  return (
    <View style={{ gap: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.xs }}>
        <PourCount level={pour.level} initialOz={w.totalOz} units={u} style={{ fontSize: SIZE.display, ...MONO, color: A.water, letterSpacing: -2, lineHeight: 46 /* own geometry: the display numeral */ }} />
        <Text style={{ fontSize: SIZE.lg, ...MONO, color: A.muted }}>/{fmt(w.goalOz, u)}</Text>
      </View>
      <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>
        <Text style={{ color: p.behind ? A.amber : k.white }}>{p.lead}</Text> · {p.sub.charAt(0).toLowerCase() + p.sub.slice(1)}
      </Text>
    </View>
  );
}

/** A1 one tap: + Glass full width in cyan; Cup, Bottle and Other beside it as numbers. */
export function OneTapKeys({ plan, press, onOther, otherLabel }: { plan: WaterPlan; press: Press; onOther: () => void; otherLabel: string }) {
  const k = useKit();
  const u = plan.units;
  const [main, ...side] = waterKeys(plan);
  const on = onPartColor(A.water);
  return (
    <View style={{ gap: SPACE.sm }}>
      {main && (
      <Pressable
        {...press(main.oz)}
        accessibilityRole="button"
        accessibilityLabel={`Log ${main.word}, ${fmt(main.oz, u)}`}
        style={{ height: 64 /* own geometry: the size keys */, borderRadius: RADIUS.lg, backgroundColor: A.water, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACE.xl }}
      >
        <Text style={{ fontSize: SIZE.lg, ...BOLD, color: on }} numberOfLines={1}>+ {main.word}</Text>
        <Amt oz={main.oz} u={u} size={SIZE.lg} color={on} />
      </Pressable>
      )}
      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
        {side.map((x, i) => (
          <SizeKey key={i} oz={x.oz} word={x.word} units={u} press={press} />
        ))}
        <Pressable
          onPress={onOther}
          accessibilityRole="button"
          accessibilityLabel={otherLabel}
          style={{ flex: 1, height: 64 /* own geometry: the size keys */, borderRadius: RADIUS.md, backgroundColor: k.tile, borderWidth: 1, borderColor: k.line, alignItems: 'center', justifyContent: 'center', gap: 2 }}
        >
          <Text style={{ fontSize: SIZE.lg, ...MONO, color: k.white }}>+</Text>
          <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>Other</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** The card's corner index: J over the water drop. */
function Corner({ color, turned }: { color: string; turned?: boolean }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', alignItems: 'center', ...(turned ? { right: SPACE.lg, bottom: SPACE.lg, transform: [{ rotate: '180deg' }] } : { left: SPACE.lg, top: SPACE.lg }) }}>
      <Text style={{ fontSize: SIZE.xxl, lineHeight: 30 /* own geometry: rank sits tight on its pip */, fontFamily: fonts.extrabold, color }}>J</Text>
      <Pip k="water" size={14} filled color={color} />
    </View>
  );
}

type JackProps = {
  w: WaterDayView;
  /** A finished day: its total against the goal it had, no pace, no keys. `undefined` oz = not tracked. */
  pastDay?: { oz: number | undefined; goalOz: number };
  /** The face counts up with this pour (the Water page); plain numbers otherwise. */
  pour?: Pour;
  /** The Food page: + Glass / + Bottle under the pace. */
  onLog?: (oz: number) => void;
  /** The whole card opens the Water page (the Food page). */
  onOpen?: () => void;
};

/** B1 "Pace first": the Jack, opened up. */
export function JackTop({ w, pastDay, pour, onLog, onOpen }: JackProps) {
  const k = useKit();
  const { accentKey } = useTheme();
  const water = partColors(accentKey).water;
  const u = w.plan.units;
  const total = pastDay ? pastDay.oz ?? 0 : w.totalOz;
  const goal = pastDay ? pastDay.goalOz : w.goalOz;
  const untracked = pastDay && pastDay.oz === undefined;
  const left = goal - total;
  // Today's goal hit is said by the pace word under it, so the label doesn't say it twice.
  const label = untracked ? 'Water · not tracked' : left > 0 ? `Water · ${fmt(left, u)} ${pastDay ? 'short' : 'left'}` : pastDay ? 'Water · goal hit' : 'Water';
  const p = pastDay ? null : paceOf(w);
  const last = w.entries[w.entries.length - 1];
  // The Food page's two keys: the main one and the biggest other (Glass and Bottle by default).
  const [main, ...rest] = waterKeys(w.plan);
  const big = [...rest].sort((a, b) => b.oz - a.oz)[0];
  const keys = [main, big].filter((x): x is Key => !!x);
  const face = { fontFamily: fonts.mono, fontSize: 56 /* own geometry: the card's hero count */, lineHeight: 64, color: k.white, letterSpacing: -2 };

  const body = (
    <View style={{ borderRadius: RADIUS.lg, borderWidth: 1.5, borderColor: water, backgroundColor: k.card, paddingVertical: SPACE.xl, paddingHorizontal: 44 /* own geometry: clears the corner indices */ }}>
      {/* The card's inner frame, inset from the edge like the Hand's cards */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 7, top: 7, right: 7, bottom: 7, borderWidth: 1, borderColor: `${water}4d`, borderRadius: RADIUS.md }} />
      <Corner color={water} />
      <Corner color={water} turned />

      <Open onOpen={onOpen} label={`Water, ${p ? `${p.lead}, ` : ''}open`}>
      <View style={{ alignItems: 'center', gap: SPACE.xs }}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={face}>
          {untracked ? '—' : pour ? <PourCount level={pour.level} initialOz={total} units={u} style={face} /> : toUnit(total, u).toLocaleString()}
          <Text style={{ fontSize: SIZE.xl, letterSpacing: 0, color: A.muted }}>/{toUnit(goal, u).toLocaleString()}</Text>
        </Text>
        <Text style={{ ...TYPE.kicker, fontSize: SIZE.sm, letterSpacing: 1.6, color: water }} numberOfLines={1}>
          {label}
        </Text>
      </View>

      {p && (
        <>
          <View style={{ height: 1, backgroundColor: `${water}40`, marginVertical: SPACE.lg }} />
          <View style={{ gap: SPACE.xs }}>
            <Text style={{ fontSize: SIZE.xxl, lineHeight: 32 /* own geometry: the pace word */, fontFamily: fonts.extrabold, color: p.behind ? A.amber : water }}>{p.lead}</Text>
            <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white, marginBottom: SPACE.sm }}>{p.sub}</Text>
            {w.paced && (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: SPACE.sm }}>
                <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Pace says by now</Text>
                <Amt oz={w.expected} u={u} size={SIZE.sm} color={k.white} />
              </View>
            )}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: SPACE.sm }}>
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Last drink</Text>
              {last ? (
                <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>
                  <Amt oz={last.oz} u={u} size={SIZE.sm} color={last.kind === 'coffee' ? A.amber : k.white} /> · {timeOf(last.t)}
                </Text>
              ) : (
                <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>none yet</Text>
              )}
            </View>
          </View>
        </>
      )}
      </Open>

      {onLog && !pastDay && (
        <View style={{ flexDirection: 'row', gap: SPACE.sm, marginTop: SPACE.lg }}>
          {keys.map((x, i) => (
            <Pressable
              key={i}
              onPress={() => onLog(x.oz)}
              accessibilityRole="button"
              accessibilityLabel={`Log ${x.word}, ${fmt(x.oz, u)}`}
              style={{ flex: 1, height: 44, borderRadius: RADIUS.md, backgroundColor: i === 0 ? water : 'transparent', borderWidth: 1, borderColor: i === 0 ? water : k.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.sm }}
            >
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: i === 0 ? onPartColor(water) : k.white }}>+ {x.word}</Text>
              <Amt oz={x.oz} u={u} size={SIZE.sm} color={i === 0 ? onPartColor(water) : water} />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );

  return body;
}

/** The face and pace open the Water page (the Food page); the keys under them stay their own buttons. */
function Open({ onOpen, label, children }: { onOpen?: () => void; label: string; children: React.ReactNode }) {
  if (!onOpen) return <>{children}</>;
  return (
    <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={label}>
      {children}
    </Pressable>
  );
}
