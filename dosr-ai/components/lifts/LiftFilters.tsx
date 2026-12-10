// D28 (12-10, his pick F2 from the D26 lab): the lift filter sheet and the tags it filters on. Every tag comes from data
// the app already has: equipment and muscle are fields on each lift; compound vs isolation is the
// rest timer's own rule (lib/restTimer.ts defaultRestFor: single-joint by name or muscle); explosive
// is a hand-tagged list of the Olympic and ballistic lifts in the library (named below, no guessing).
import React from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SCRIM, SIZE, SPACE } from '../../lib/theme';
import { Icon } from '../Icon';
import { LIFT_EQUIP_LABEL, type LiftExercise } from '../../lib/lifts';
import { defaultRestFor } from '../../lib/restTimer';
import { Btn, Chip, useOnAccent } from '../nutrition/kit';

const EXPLOSIVE = new Set(['plyopush', 'powerclean', 'hangclean', 'powersnatch', 'pushpress', 'cleanjerk', 'kbswing', 'kbsnatch', 'burpee', 'sprints']);
export const MOVES = [
  { id: 'push', l: 'Push' },
  { id: 'pull', l: 'Pull' },
  { id: 'legs', l: 'Legs' },
  { id: 'core', l: 'Core' },
] as const;
const MUSCLES = ['Chest', 'Back', 'Shoulders', 'Quads', 'Hamstrings', 'Glutes', 'Biceps', 'Triceps', 'Core', 'Calves', 'Forearms', 'Cardio'];
const EQUIP = ['barbell', 'dumbbell', 'cable', 'machine', 'bw'];

export type Group = { id: string; title: string; note?: string; opts: { k: string; l: string }[] };
export const GROUPS: Group[] = [
  { id: 'move', title: 'Movement', opts: MOVES.map((m) => ({ k: `move:${m.id}`, l: m.l })) },
  { id: 'type', title: 'Type', note: 'Explosive: the Olympic lifts, push press, swings, plyo push-ups, burpees and sprints.', opts: [{ k: 'type:compound', l: 'Compound lift' }, { k: 'type:isolation', l: 'Isolation' }, { k: 'type:explosive', l: 'Explosive' }] },
  { id: 'equip', title: 'Equipment', opts: EQUIP.map((e) => ({ k: `equip:${e}`, l: LIFT_EQUIP_LABEL[e] ?? e })) },
  // "Core" is also a movement: the muscle reads "Core muscles" so two chips never look the same.
  { id: 'muscle', title: 'Muscle', opts: MUSCLES.map((m) => ({ k: `muscle:${m}`, l: m === 'Core' ? 'Core muscles' : m })) },
];
export const labelOf = (k: string) => GROUPS.flatMap((g) => g.opts).find((o) => o.k === k)?.l ?? k;

function has(e: LiftExercise, k: string) {
  const [g, v] = k.split(':');
  if (g === 'move') return e.cat === v;
  if (g === 'equip') return e.equip === v;
  if (g === 'muscle') return e.muscle === v;
  if (v === 'explosive') return EXPLOSIVE.has(e.id);
  const rest = defaultRestFor(e);
  return rest != null && (v === 'compound' ? rest >= 120 : rest < 120);
}
/** OR inside a group, AND across groups. */
export function matches(e: LiftExercise, picked: string[]) {
  const by = new Map<string, string[]>();
  for (const k of picked) by.set(k.split(':')[0], [...(by.get(k.split(':')[0]) ?? []), k]);
  for (const ks of by.values()) if (!ks.some((k) => has(e, k))) return false;
  return true;
}

export function LiftFilterSheet({ visible, picked, onChange, count, onClose }: { visible: boolean; picked: string[]; onChange: (p: string[]) => void; count: number; onClose: () => void }) {
  const { colors } = useTheme();
  const flip = (k: string) => onChange(picked.includes(k) ? picked.filter((x) => x !== k) : [...picked, k]);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: SCRIM, justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} feel="none" accessibilityLabel="Close" />
        <View style={{ maxHeight: '82%', backgroundColor: colors.surface, borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, borderWidth: 1, borderColor: colors.border, paddingTop: SPACE.md, paddingBottom: 34 /* own geometry: scroll-end clearance */ }}>
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center' }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md }}>
            <Text style={{ flex: 1, fontSize: SIZE.md, fontFamily: fonts.bold, color: colors.white }}>Filter lifts</Text>
            {picked.length > 0 && (
              <Pressable onPress={() => onChange([])} hitSlop={12} accessibilityRole="button" accessibilityLabel="Clear filters">
                <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.em }}>Clear</Text>
              </Pressable>
            )}
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: SPACE.lg, gap: SPACE.lg, paddingBottom: SPACE.lg }}>
            {GROUPS.map((g) => (
              <View key={g.id} style={{ gap: SPACE.sm }}>
                <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.semibold, letterSpacing: 0.5, color: colors.mutedHi }}>{g.title.toUpperCase()}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
                  {g.opts.map((o) => (
                    <Chip key={o.k} label={o.l} on={picked.includes(o.k)} onPress={() => flip(o.k)} height={44} style={{ flexGrow: 1 }} />
                  ))}
                </View>
                {g.note ? <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.medium, color: colors.mutedHi }}>{g.note}</Text> : null}
              </View>
            ))}
          </ScrollView>
          <View style={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm }}>
            <Btn kind="primary" size="lg" label={count === 1 ? 'Show 1 lift' : `Show ${count} lifts`} accessibilityLabel={count === 1 ? 'Show 1 lift' : `Show ${count} lifts`} onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** The Filter key (Lifts and Compounds): 44 pt, with the count of picked filters on it. */
export function FilterKey({ n, onPress, label }: { n: number; onPress: () => void; label: string }) {
  const { colors } = useTheme();
  const onAccent = useOnAccent();
  const on = n > 0;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={n > 0 ? `${label}, ${n} on` : label}
      style={{ height: 44, minWidth: 44, paddingHorizontal: on ? SPACE.sm : 0, flexDirection: 'row', gap: SPACE.sm, alignItems: 'center', justifyContent: 'center', borderRadius: RADIUS.md, borderWidth: 1, borderColor: on ? colors.em : colors.border, backgroundColor: on ? colors.emDim : colors.card }}
    >
      <Icon name="filter" size={18} color={on ? colors.em : colors.text} strokeWidth={2.4} />
      {on ? (
        <View style={{ minWidth: 18, height: 18, paddingHorizontal: SPACE.xs, borderRadius: RADIUS.pill, backgroundColor: colors.em, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: onAccent }}>{n}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
