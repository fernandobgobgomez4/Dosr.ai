// Water, lite — the Water screen's hero card (app/more/water.tsx) in a sheet:
// the 44 pt cyan total, the On pace / behind / Goal hit pill, the bar with the
// pace tick, "One bottle puts you back on pace", the drink buttons with the
// 4 px edge, and the drinks logged while it's open as undo chips. Each tap logs
// straight away, the way the Water screen does. Water wears its part colour (Cyan; Violet for a Cyan-accent user).
import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from '../../Pressable';
import { Icon } from '../../Icon';
import { Vessel } from '../../water/parts';
import { A, BOLD, MONO, Rule, useKit } from '../../nutrition/kit';
import { PourBar, PourCount, useDrinkPress, type Pour } from '../../water/pour';
import { LiteSheet } from '../LiteSheet';
import { FamilyLessonRow } from '../../learn/FamilyLessonRow';
import { haptic } from '../../../lib/haptics';
import { RADIUS, SIZE, SPACE } from '../../../lib/theme';
import { DEFAULT_BED, DEFAULT_WAKE, dayFraction, fmt, shapeFor, shortClock, useWater } from '../../../lib/water';

const timeOf = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/** `pour` is Home's (the played J card above the sheet fills from the same level). */
export function WaterLite({ onClose, above, pour }: { onClose: () => void; above?: React.ReactNode; pour: Pour }) {
  const k = useKit();
  const router = useRouter();
  const w = useWater();
  const { plan, totalOz, goalOz, behindOz } = w;
  const u = plan.units;
  const now = new Date();
  const pace = dayFraction(now, plan);
  const shape = shapeFor(plan, now);
  const done = totalOz >= goalOz && goalOz > 0;
  const behind = !done && behindOz >= 8;
  const cover = [...plan.buttons].sort((a, b) => a.oz - b.oz).find((b) => b.oz >= behindOz);
  // Drinks logged from this sheet (their entry times), so a mis-tap undoes here.
  const [mine, setMine] = useState<number[]>([]);
  const added = w.entries.filter((e) => mine.includes(e.t));

  const { log } = w;
  const drink = useCallback(
    (oz: number) => {
      haptic('medium');
      const t = log(oz, Date.now()); // the stored time, bumped if it collided (C3 #43)
      setMine((m) => [...m, t]);
    },
    [log],
  );
  // M2 (12-03): the level leaves as the finger lands; the drink is saved on the tap.
  const pressFor = useDrinkPress(pour, drink);

  return (
    <LiteSheet
      look="kit"
      title="Water"
      sub={`Awake ${shortClock(shape.wake, DEFAULT_WAKE)} → ${shortClock(shape.bed, DEFAULT_BED)} · tap what you drank`}
      onClose={onClose}
      above={above}
      footer={
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          style={{ height: 54, borderRadius: RADIUS.lg, backgroundColor: k.accent, borderBottomWidth: 5, borderBottomColor: k.accentEdge, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.onAccent }}>
            {added.length ? `Done · +${fmt(added.reduce((s, e) => s + e.oz, 0), u)}` : 'Done'}
          </Text>
        </Pressable>
      }
    >
      <View style={{ backgroundColor: k.tile, borderWidth: 2, borderColor: k.line, borderRadius: RADIUS.lg, padding: SPACE.lg, gap: SPACE.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ gap: 2 }}>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Today</Text>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.sm }}>
              <PourCount level={pour.level} initialOz={totalOz} units={u} style={{ fontSize: SIZE.display, ...BOLD, color: A.water, letterSpacing: -2, lineHeight: 46 }} />
              <Text style={{ fontSize: SIZE.md, ...BOLD, color: A.muted }}>/ {fmt(goalOz, u)}</Text>
            </View>
          </View>
          <View style={{ paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: behind ? A.red : k.accent }}>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: behind ? '#ffffff' : k.onAccent }}>{done ? 'Goal hit' : behind ? `${fmt(behindOz, u)} behind` : 'On pace'}</Text>
          </View>
        </View>
        <View style={{ gap: SPACE.sm }}>
          <PourBar pour={pour} goalOz={goalOz} color={A.water} height={26} pace={done ? null : pace} done={done} />
          <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.accent }}>
            {done ? 'Goal hit · nice' : behind ? (cover ? `One ${cover.label.toLowerCase()} puts you back on pace` : `${fmt(behindOz, u)} to catch up`) : 'On pace'}
          </Text>
        </View>
        <Rule />
        <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
          {plan.buttons.slice(0, 3).map((b) => (
            <Pressable
              key={b.id}
              {...pressFor(b.oz)}
              accessibilityRole="button"
              accessibilityLabel={`Log ${b.label}, ${fmt(b.oz, u)}`}
              style={{ flex: 1, height: 76, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, borderBottomWidth: 4, alignItems: 'center', justifyContent: 'center', gap: SPACE.xs }}
            >
              <Vessel kind={b.kind} size={26} />
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }} numberOfLines={1}>{b.label}</Text>
              <Text style={{ fontSize: SIZE.xs, ...MONO, color: A.water }}>{fmt(b.oz, u)}</Text>
            </Pressable>
          ))}
          <Pressable
            onPress={() => {
              onClose();
              setTimeout(() => router.push('/more/water' as never), 300);
            }}
            accessibilityRole="button"
            accessibilityLabel="Another amount, coffee or an earlier drink: open Water"
            style={{ flex: 1, height: 76, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, borderBottomWidth: 4, alignItems: 'center', justifyContent: 'center', gap: SPACE.xs }}
          >
            <Text style={{ fontSize: SIZE.xl, ...BOLD, color: k.white, lineHeight: 24 }}>+</Text>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>Other</Text>
            <Text style={{ fontSize: SIZE.xs, ...MONO, color: A.muted }}>Water ›</Text>
          </Pressable>
        </View>
      </View>
      {added.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
          {added.map((e) => (
            <Pressable
              key={e.t}
              onPress={() => {
                haptic('light');
                w.remove(e.t);
                setMine((m) => m.filter((x) => x !== e.t));
              }}
              accessibilityRole="button"
              accessibilityLabel={`Undo ${fmt(e.oz, u)} at ${timeOf(e.t)}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, height: 30, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: k.tile }}
            >
              <Text style={{ fontSize: SIZE.xs, ...MONO, color: A.water }}>{fmt(e.oz, u)}</Text>
              <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>{timeOf(e.t)}</Text>
              <Icon name="x" size={11} color={A.dim} strokeWidth={2.6} />
            </Pressable>
          ))}
        </View>
      )}
      {/* The Water / Recover home's next lesson, last and quiet (Learn families B, 12-05) */}
      <FamilyLessonRow family="water" onLeave={onClose} />
    </LiteSheet>
  );
}
