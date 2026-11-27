// SaveVialSheet — "Save as my vial" from the calculator (vial lab round 3).
// The calculator already knows the vial and the dose; this asks only what it
// can't know: which compound, how many sealed spares, and (for a compound in no
// stack) how often you take it. Lock this dose is on by default.
import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Text,
  View,
} from 'react-native';
import { Pressable } from './Pressable';
import { Icon } from './Icon';
import { useTheme } from '../lib/ThemeContext';
import { fonts, RADIUS, SCRIM, SIZE, SPACE, TYPE } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { useAppData } from '../lib/AppDataContext';
import { EVERY_OPTIONS, sameCompound, type Vial } from '../lib/vials';
import { LIBRARY, categoryMeta, compoundAliases } from '../lib/compounds';
import { parseLocalDate } from '../lib/dates';

import { AppTextInput } from './Input';
export type VialDraft = Pick<Vial, 'form' | 'label' | 'dose' | 'doseUnit' | 'ml' | 'per' | 'bac'> & { compound?: string };

export function SaveVialSheet({
  draft,
  onClose,
  onSave,
}: {
  draft: VialDraft;
  onClose: () => void;
  onSave: (v: Omit<Vial, 'id' | 'taken' | 'opened' | 'createdAt'>, spares: number) => void;
}) {
  const { colors } = useTheme();
  const { protocols, doses, customCompounds } = useAppData();
  const [compound, setCompound] = useState(draft.compound ?? '');
  const [spares, setSpares] = useState(0);
  // No default schedule: a pre-picked "Daily" would suggest a dose pattern we
  // don't know (e.g. Retatrutide). It's read from the user's own logs or they pick.
  const [every, setEvery] = useState<number | null>(null);
  const [everyFromLogs, setEveryFromLogs] = useState(false);
  const [locked, setLocked] = useState(true);

  // Suggestions: compounds in the user's stacks, then recently logged ones.
  const picks = useMemo(() => {
    const out: string[] = [];
    (protocols || []).forEach((p) => (p.items || []).forEach((it) => it?.compound && !out.some((o) => sameCompound(o, it.compound)) && out.push(it.compound)));
    [...(doses || [])]
      .sort((a, b) => b.date.localeCompare(a.date))
      .forEach((d) => d.peptide && out.length < 8 && !out.some((o) => sameCompound(o, d.peptide)) && out.push(d.peptide));
    return out.slice(0, 8);
  }, [protocols, doses]);
  // Library search: catalogue + the user's custom compounds, by name or alias.
  const catalogue = useMemo(
    () => [...LIBRARY.map((c) => ({ name: c.name, cat: c.cat })), ...(customCompounds || []).map((c) => ({ name: c.name, cat: c.cat || 'other' }))],
    [customCompounds],
  );
  const q = compound.trim().toLowerCase();
  const exact = catalogue.find((c) => sameCompound(c.name, compound));
  const matches = useMemo(() => {
    if (!q || exact) return [];
    return catalogue
      .filter((c) => c.name.toLowerCase().includes(q) || compoundAliases(c.name).some((a) => a.toLowerCase().includes(q)))
      .sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)))
      .slice(0, 6);
  }, [q, exact, catalogue]);

  // The user's own rhythm for this compound: median gap between logged days,
  // snapped to the nearest option. Needs 3+ logged days, else no guess.
  const pickCompound = (n: string) => {
    haptic('light');
    setCompound(n);
    const days = [...new Set((doses || []).filter((d) => sameCompound(d.peptide, n)).map((d) => d.date))].sort();
    if (days.length >= 3) {
      const gaps = days.slice(1).map((d, i) => Math.round((parseLocalDate(d).getTime() - parseLocalDate(days[i]).getTime()) / 86_400_000));
      gaps.sort((a, b) => a - b);
      const med = gaps[Math.floor(gaps.length / 2)];
      const best = EVERY_OPTIONS.reduce((a, o) => (Math.abs(o.v - med) < Math.abs(a.v - med) ? o : a));
      setEvery(best.v);
      setEveryFromLogs(true);
    } else {
      setEvery(null);
      setEveryFromLogs(false);
    }
  };

  const inStack = (protocols || []).some((p) => (p.items || []).some((it) => sameCompound(it.compound, compound)));
  const name = compound.trim();
  const ok = name.length > 0 && draft.per > 0 && (inStack || every !== null);

  const chip = (on: boolean) => ({
    borderWidth: 1,
    borderColor: on ? colors.em : colors.border,
    backgroundColor: on ? colors.emDim : colors.card,
    borderRadius: RADIUS.md,
    paddingVertical: SPACE.sm,
    paddingHorizontal: SPACE.md,
  });

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      {/* The keyboard pushes the sheet up instead of covering the Compound box. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Pressable style={{ flex: 1, backgroundColor: SCRIM, justifyContent: 'flex-end' }} onPress={onClose} feel="none">
        <Pressable
          onPress={(e) => e.stopPropagation()}
          feel="none"
          style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, padding: 18, paddingBottom: 34, gap: 14 }}
        >
          <View>
            <Text style={{ ...TYPE.sheetTitle, color: colors.white }}>Save as my vial</Text>
            <Text style={{ ...TYPE.rowSub, color: colors.mutedHi, marginTop: 2 }}>
              {draft.label}
              {draft.bac ? ` · ${draft.bac} mL BAC` : ''} · {draft.dose} {draft.doseUnit} a dose · {draft.per} doses
            </Text>
          </View>

          <View style={{ gap: SPACE.sm }}>
            <Text style={{ ...TYPE.kicker, color: colors.mutedHi }}>Compound</Text>
            <AppTextInput
              maxLength={60}
              value={compound}
              onChangeText={(t) => {
                setCompound(t);
                setEveryFromLogs(false);
              }}
              placeholder="Search the library"
              placeholderTextColor={colors.muted}
              autoCorrect={false}
              style={{ backgroundColor: colors.bg, borderColor: exact ? colors.em : colors.border, borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, paddingVertical: SPACE.md, color: colors.white, fontFamily: fonts.regular, fontSize: SIZE.md }}
            />
            {matches.length > 0 && (
              <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md, overflow: 'hidden' }}>
                {matches.map((m, i) => (
                  <Pressable
                    key={m.name}
                    onPress={() => pickCompound(m.name)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: SPACE.md, paddingVertical: 10, backgroundColor: colors.card, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}
                  >
                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: categoryMeta(m.cat).c }} />
                    <Text style={{ flex: 1, fontFamily: fonts.bold, fontSize: SIZE.md, color: colors.white }}>{m.name}</Text>
                    <Text style={{ ...TYPE.caption, color: colors.mutedHi }}>{categoryMeta(m.cat).l}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            {q.length > 0 && !exact && matches.length === 0 && (
              <Text style={{ ...TYPE.caption, color: colors.mutedHi }}>Not in the library. It saves as typed.</Text>
            )}
            {!q && picks.length > 0 && (
              <View style={{ gap: 6 }}>
                <Text style={{ ...TYPE.caption, color: colors.mutedHi }}>Suggested, from your stacks and logs</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {picks.map((p) => (
                    <Pressable key={p} onPress={() => pickCompound(p)} style={chip(false)}>
                      <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.sm, color: colors.white }}>{p}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
            <View style={{ flex: 1 }}>
              <Text style={{ ...TYPE.rowTitle, fontSize: SIZE.md, color: colors.white }}>Sealed spares</Text>
              <Text style={{ ...TYPE.rowSub, color: colors.mutedHi }}>Same vial, still in the box. Counted in your restock date.</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs }}>
              <Pressable onPress={() => setSpares((n) => Math.max(0, n - 1))} hitSlop={6} style={{ ...chip(false), paddingHorizontal: SPACE.md }} accessibilityLabel="One fewer spare">
                <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.md, color: colors.white }}>−</Text>
              </Pressable>
              <Text style={{ width: 30, textAlign: 'center', fontFamily: fonts.mono, fontSize: 17, /* own geometry: count in a 30-wide cell */ color: colors.white }}>{spares}</Text>
              <Pressable onPress={() => setSpares((n) => Math.min(20, n + 1))} hitSlop={6} style={{ ...chip(false), paddingHorizontal: SPACE.md }} accessibilityLabel="One more spare">
                <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.md, color: colors.white }}>+</Text>
              </Pressable>
            </View>
          </View>

          {name.length > 0 && !inStack && (
            <View style={{ gap: SPACE.sm }}>
              <Text style={{ ...TYPE.kicker, color: colors.mutedHi }}>How often</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {EVERY_OPTIONS.map((o) => (
                  <Pressable
                    key={o.v}
                    onPress={() => {
                      haptic('light');
                      setEvery(o.v);
                      setEveryFromLogs(false);
                    }}
                    style={chip(every === o.v)}
                  >
                    <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.sm, color: colors.white }}>{o.l}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={{ ...TYPE.caption, color: colors.mutedHi }}>
                {everyFromLogs
                  ? 'Read from how you have logged it. Change it if that is wrong.'
                  : 'Pick yours. Not in a stack yet, so we need it for the restock date.'}
              </Text>
            </View>
          )}
          {inStack && <Text style={{ ...TYPE.caption, color: colors.mutedHi }}>The restock date follows your stack&apos;s schedule.</Text>}

          <Pressable onPress={() => setLocked((l) => !l)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Icon name="lock" size={14} color={locked ? colors.em : colors.mutedHi} />
            <View style={{ flex: 1 }}>
              <Text style={{ ...TYPE.rowTitle, fontSize: SIZE.md, color: colors.white }}>Lock this dose</Text>
              <Text style={{ ...TYPE.rowSub, color: colors.mutedHi }}>Log Dose fills it in for you.</Text>
            </View>
            <View style={{ width: 40, height: 24, borderRadius: RADIUS.pill, padding: 3, backgroundColor: locked ? colors.em : colors.sub, alignItems: locked ? 'flex-end' : 'flex-start' }}>
              <View style={{ width: 18, height: 18, borderRadius: RADIUS.pill, backgroundColor: locked ? '#000' : colors.mutedHi }} />
            </View>
          </Pressable>

          <Pressable
            disabled={!ok}
            onPress={() => {
              if (!ok) return;
              haptic('success');
              onSave({ ...draft, compound: exact?.name ?? name, everyDays: every ?? 1, locked }, spares);
            }}
            style={{ backgroundColor: ok ? colors.em : colors.sub, borderRadius: RADIUS.md, paddingVertical: 14, alignItems: 'center' }}
          >
            <Text style={{ color: ok ? '#000' : colors.muted, fontFamily: fonts.extrabold, fontWeight: '800', fontSize: SIZE.md }}>
              {spares ? `Save ${spares + 1} vials` : 'Save vial'}
            </Text>
          </Pressable>
        </Pressable>
      </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}
