// Water, lite — the Water screen's hero card (app/more/water.tsx) in a sheet:
// the 44 pt cyan total, the On pace / behind / Goal hit pill, the bar with the
// pace tick, "One bottle puts you back on pace", the drink buttons with the
// 4 px edge, and the drinks logged while it's open as undo chips. Each tap logs
// straight away, the way the Water screen does. Water wears its part colour (Cyan; Violet for a Cyan-accent user).
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from '../../Pressable';
import { Icon } from '../../Icon';
import { Vessel } from '../../water/parts';
import { A, Bar, BOLD, MONO, Rule, useKit } from '../../nutrition/kit';
import { LiteSheet } from '../LiteSheet';
import { haptic } from '../../../lib/haptics';
import { DEFAULT_BED, DEFAULT_WAKE, dayFraction, fmt, shapeFor, shortClock, toUnit, useWater } from '../../../lib/water';

const timeOf = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

export function WaterLite({ onClose, above }: { onClose: () => void; above?: React.ReactNode }) {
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

  const drink = (oz: number) => {
    haptic('medium');
    const t = Date.now();
    w.log(oz, t);
    setMine((m) => [...m, t]);
  };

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
          style={{ height: 54, borderRadius: 16, backgroundColor: k.accent, borderBottomWidth: 5, borderBottomColor: k.accentEdge, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontSize: 16, ...BOLD, color: k.onAccent }}>
            {added.length ? `Done · +${fmt(added.reduce((s, e) => s + e.oz, 0), u)}` : 'Done'}
          </Text>
        </Pressable>
      }
    >
      <View style={{ backgroundColor: k.tile, borderWidth: 2, borderColor: k.line, borderRadius: 24, padding: 18, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ gap: 2 }}>
            <Text style={{ fontSize: 13, ...BOLD, color: A.muted }}>Today</Text>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <Text style={{ fontSize: 44, ...BOLD, color: A.water, letterSpacing: -2, lineHeight: 46 }}>{toUnit(totalOz, u).toLocaleString()}</Text>
              <Text style={{ fontSize: 15, ...BOLD, color: A.muted }}>/ {fmt(goalOz, u)}</Text>
            </View>
          </View>
          <View style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14, backgroundColor: behind ? A.red : k.accent }}>
            <Text style={{ fontSize: 14, ...BOLD, color: behind ? '#ffffff' : k.onAccent }}>{done ? 'Goal hit' : behind ? `${fmt(behindOz, u)} behind` : 'On pace'}</Text>
          </View>
        </View>
        <View style={{ gap: 8 }}>
          <Bar pct={goalOz > 0 ? totalOz / goalOz : 0} color={A.water} height={26} pace={done ? null : pace} />
          <Text style={{ fontSize: 12, ...BOLD, color: k.accent }}>
            {done ? 'Goal hit · nice' : behind ? (cover ? `One ${cover.label.toLowerCase()} puts you back on pace` : `${fmt(behindOz, u)} to catch up`) : 'On pace'}
          </Text>
        </View>
        <Rule />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {plan.buttons.slice(0, 3).map((b) => (
            <Pressable
              key={b.id}
              onPress={() => drink(b.oz)}
              accessibilityRole="button"
              accessibilityLabel={`Log ${b.label}, ${fmt(b.oz, u)}`}
              style={{ flex: 1, height: 76, borderRadius: 16, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, borderBottomWidth: 4, alignItems: 'center', justifyContent: 'center', gap: 4 }}
            >
              <Vessel kind={b.kind} size={26} />
              <Text style={{ fontSize: 12, ...BOLD, color: k.white }} numberOfLines={1}>{b.label}</Text>
              <Text style={{ fontSize: 10.5, ...MONO, color: A.water }}>{fmt(b.oz, u)}</Text>
            </Pressable>
          ))}
          <Pressable
            onPress={() => {
              onClose();
              setTimeout(() => router.push('/more/water' as never), 300);
            }}
            accessibilityRole="button"
            accessibilityLabel="Another amount, coffee or an earlier drink: open Water"
            style={{ flex: 1, height: 76, borderRadius: 16, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, borderBottomWidth: 4, alignItems: 'center', justifyContent: 'center', gap: 4 }}
          >
            <Text style={{ fontSize: 22, ...BOLD, color: k.white, lineHeight: 24 }}>+</Text>
            <Text style={{ fontSize: 12, ...BOLD, color: k.white }}>Other</Text>
            <Text style={{ fontSize: 10.5, ...MONO, color: A.muted }}>Water ›</Text>
          </Pressable>
        </View>
      </View>
      {added.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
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
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 30, paddingHorizontal: 10, borderRadius: 9, backgroundColor: k.tile }}
            >
              <Text style={{ fontSize: 11.5, ...MONO, color: A.water }}>{fmt(e.oz, u)}</Text>
              <Text style={{ fontSize: 11, ...BOLD, color: A.muted }}>{timeOf(e.t)}</Text>
              <Icon name="x" size={11} color={A.dim} strokeWidth={2.6} />
            </Pressable>
          ))}
        </View>
      )}
    </LiteSheet>
  );
}
