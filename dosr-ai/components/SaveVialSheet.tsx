// SaveVialSheet — "Save as my vial" from the calculator (vial lab round 3).
// The calculator already knows the vial and the dose; this asks only what it
// can't know: which compound, how many sealed spares, and (for a compound in no
// stack) how often you take it. Lock this dose is on by default.
import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Text, TextInput, View } from 'react-native';
import { Pressable } from './Pressable';
import { Icon } from './Icon';
import { useTheme } from '../lib/ThemeContext';
import { fonts, TYPE } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { useAppData } from '../lib/AppDataContext';
import { EVERY_OPTIONS, sameCompound, type Vial } from '../lib/vials';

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
  const { protocols, doses } = useAppData();
  const [compound, setCompound] = useState(draft.compound ?? '');
  const [spares, setSpares] = useState(0);
  const [every, setEvery] = useState(1);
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
  const inStack = (protocols || []).some((p) => (p.items || []).some((it) => sameCompound(it.compound, compound)));
  const name = compound.trim();
  const ok = name.length > 0 && draft.per > 0;

  const chip = (on: boolean) => ({
    borderWidth: 1,
    borderColor: on ? colors.em : colors.border,
    backgroundColor: on ? colors.emDim : colors.card,
    borderRadius: 9,
    paddingVertical: 8,
    paddingHorizontal: 11,
  });

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      {/* The keyboard pushes the sheet up instead of covering the Compound box. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }} onPress={onClose} feel="none">
        <Pressable
          onPress={(e) => e.stopPropagation()}
          feel="none"
          style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18, paddingBottom: 34, gap: 14 }}
        >
          <View>
            <Text style={{ ...TYPE.sheetTitle, color: colors.white }}>Save as my vial</Text>
            <Text style={{ ...TYPE.rowSub, color: colors.mutedHi, marginTop: 2 }}>
              {draft.label}
              {draft.bac ? ` · ${draft.bac} mL BAC` : ''} · {draft.dose} {draft.doseUnit} a dose · {draft.per} doses
            </Text>
          </View>

          <View style={{ gap: 8 }}>
            <Text style={{ ...TYPE.kicker, color: colors.mutedHi }}>Compound</Text>
            <TextInput
              maxLength={60}
              value={compound}
              onChangeText={setCompound}
              placeholder="e.g. BPC-157"
              placeholderTextColor={colors.muted}
              style={{ backgroundColor: colors.bg, borderColor: colors.border, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, color: colors.white, fontFamily: fonts.regular, fontSize: 15 }}
            />
            {picks.length > 0 && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {picks.map((p) => (
                  <Pressable
                    key={p}
                    onPress={() => {
                      haptic('light');
                      setCompound(p);
                    }}
                    style={chip(sameCompound(p, compound))}
                  >
                    <Text style={{ fontFamily: fonts.bold, fontSize: 12.5, color: colors.white }}>{p}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ ...TYPE.rowTitle, fontSize: 14, color: colors.white }}>Sealed spares</Text>
              <Text style={{ ...TYPE.rowSub, color: colors.mutedHi }}>Same vial, still in the box. Counted in your restock date.</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Pressable onPress={() => setSpares((n) => Math.max(0, n - 1))} hitSlop={6} style={{ ...chip(false), paddingHorizontal: 12 }} accessibilityLabel="One fewer spare">
                <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.white }}>−</Text>
              </Pressable>
              <Text style={{ width: 30, textAlign: 'center', fontFamily: fonts.mono, fontSize: 17, color: colors.white }}>{spares}</Text>
              <Pressable onPress={() => setSpares((n) => Math.min(20, n + 1))} hitSlop={6} style={{ ...chip(false), paddingHorizontal: 12 }} accessibilityLabel="One more spare">
                <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.white }}>+</Text>
              </Pressable>
            </View>
          </View>

          {name.length > 0 && !inStack && (
            <View style={{ gap: 8 }}>
              <Text style={{ ...TYPE.kicker, color: colors.mutedHi }}>How often</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {EVERY_OPTIONS.map((o) => (
                  <Pressable key={o.v} onPress={() => setEvery(o.v)} style={chip(every === o.v)}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: 12.5, color: colors.white }}>{o.l}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={{ ...TYPE.caption, color: colors.mutedHi }}>Not in a stack yet. Add it to one and the restock date follows your schedule.</Text>
            </View>
          )}
          {inStack && <Text style={{ ...TYPE.caption, color: colors.mutedHi }}>The restock date follows your stack&apos;s schedule.</Text>}

          <Pressable onPress={() => setLocked((l) => !l)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Icon name="lock" size={14} color={locked ? colors.em : colors.mutedHi} />
            <View style={{ flex: 1 }}>
              <Text style={{ ...TYPE.rowTitle, fontSize: 14, color: colors.white }}>Lock this dose</Text>
              <Text style={{ ...TYPE.rowSub, color: colors.mutedHi }}>Log Dose fills it in for you.</Text>
            </View>
            <View style={{ width: 40, height: 24, borderRadius: 12, padding: 3, backgroundColor: locked ? colors.em : colors.sub, alignItems: locked ? 'flex-end' : 'flex-start' }}>
              <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: locked ? '#000' : colors.mutedHi }} />
            </View>
          </Pressable>

          <Pressable
            disabled={!ok}
            onPress={() => {
              if (!ok) return;
              haptic('success');
              onSave({ ...draft, compound: name, everyDays: every, locked }, spares);
            }}
            style={{ backgroundColor: ok ? colors.em : colors.sub, borderRadius: 12, paddingVertical: 14, alignItems: 'center' }}
          >
            <Text style={{ color: ok ? '#000' : colors.muted, fontFamily: fonts.extrabold, fontWeight: '800', fontSize: 15 }}>
              {spares ? `Save ${spares + 1} vials` : 'Save vial'}
            </Text>
          </Pressable>
        </Pressable>
      </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}
