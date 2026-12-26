// Vial math. Powder, Liquid and Blend are one card (components/calc/VialCard, his design kit 12-26) over one
// set of sums (lib/vialMath.ts); Cost sits under it and Convert folds away at the bottom.
import React, { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Pressable } from '../../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { PartScope, useTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH } from '../../lib/depth';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { haptic } from '../../lib/haptics';
import { undoable } from '../../lib/dialogs';
import { MOTION } from '../../lib/motion';
import { usePersistentState } from '../../lib/storage';
import { scopedKey, useLocalUserId } from '../../lib/localUserId';
import { Icon } from '../../components/Icon';
import { VialCard, useSyringe } from '../../components/calc/VialCard';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { SYRINGES, fmtReading, readingOf } from '../../lib/syringes';
import { blendDraw, mgText, plain, solveVial, type VialInputs } from '../../lib/vialMath';
import { MyVials } from '../../components/MyVials';
import { SaveVialSheet, type VialDraft } from '../../components/SaveVialSheet';
import { settleMixes, useVials } from '../../lib/useVials';
import { decimalInput, parseNum } from '../../lib/numericField';
import { useOnAccent } from '../../components/nutrition/kit';
import { occurrenceKey } from '../../lib/listKeys';

import { AppTextInput, fieldStyle, fieldLabel } from '../../components/Input';
// Stagger helper for top-level calculator sections. Small delays so the whole
// reveal lands in well under ~400ms.
const stagger = (i: number) => FadeInDown.duration(MOTION.duration.base).delay(i * 55);

// Shared label / input styles — the web build's calcLS / calcIS.
function useCalcStyles() {
  const { colors } = useTheme();
  const IS = { ...fieldStyle(colors, 'number'), width: '100%' as const };
  // The app-wide kicker style (lib/theme.ts TYPE), so labels match every other screen.
  const LS = fieldLabel(colors);
  return { IS, LS };
}

// Segmented control — replaces the web build's unit <select> dropdowns.
function Seg({
  options,
  value,
  onChange,
  flex,
}: {
  options: { v: string; l: string }[];
  value: string;
  onChange: (v: string) => void;
  flex?: number;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: SPACE.xs,
        backgroundColor: colors.bg,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: RADIUS.md,
        padding: SPACE.xs,
        flex,
      }}
    >
      {options.map((o) => {
        const sel = value === o.v;
        return (
          <Pressable
            key={o.v}
            onPress={() => onChange(o.v)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityState={{ selected: sel }}
            style={{
              flex: 1,
              backgroundColor: sel ? colors.em : 'transparent',
              borderRadius: RADIUS.sm,
              paddingVertical: SPACE.md,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                fontSize: 12, // own geometry: Seg labels stay 12 everywhere (unit slots 96/124pt beside inputs, and the full-width switches)
                fontWeight: '700',
                fontFamily: fonts.bold,
                color: sel ? '#000' : colors.mutedHi,
              }}
            >
              {o.l}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ── Cost ───────────────────────────────────────────────────────────────────
// Was its own tab at the far end of the strip, where nobody found it, and it
// re-asked every Reconstitution input. Now a card under the answer that reads
// doses-per-vial from whichever calculator it sits in.
type CostInputs = { price: string; perWeek: string; cycleWeeks: string };
const COST_DEFAULT: CostInputs = { price: '', perWeek: '', cycleWeeks: '' };

function CostCard({
  dosesPerVial,
  cost,
  setCost,
}: {
  dosesPerVial: number;
  cost: CostInputs;
  setCost: (c: CostInputs) => void;
}) {
  const { colors } = useTheme();
  const { IS, LS } = useCalcStyles();
  // Folded to one line by default (layout A, 10/12): per dose and per month
  // are what people check; the inputs and the other two numbers open on tap.
  const [open, setOpen] = useState(false);
  const price = parseNum(cost.price);
  const dosesPerWeek = parseNum(cost.perWeek);
  const cycleWeeks = parseNum(cost.cycleWeeks);
  const valid = price > 0 && dosesPerVial > 0;
  const costPerDose = valid ? price / dosesPerVial : 0;
  const costPerWeek = dosesPerWeek > 0 ? costPerDose * dosesPerWeek : 0;
  const costPerMonth = costPerWeek * 4.33;
  const costPerCycle = cycleWeeks > 0 ? costPerWeek * cycleWeeks : 0;
  const daysPerVial = dosesPerVial > 0 && dosesPerWeek > 0 ? dosesPerVial / (dosesPerWeek / 7) : 0;
  const inputStyle = [IS, { paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md }];

  const stats = [
    { l: 'Per dose', v: `$${costPerDose.toFixed(2)}`, c: colors.ink },
    { l: 'Per month', v: dosesPerWeek > 0 ? `$${costPerMonth.toFixed(0)}` : '—', c: colors.em },
    { l: 'Per week', v: dosesPerWeek > 0 ? `$${costPerWeek.toFixed(2)}` : '—', c: colors.cyan },
    { l: 'Per cycle', v: costPerCycle > 0 ? `$${costPerCycle.toFixed(0)}` : '—', c: colors.violet },
  ];

  return (
    <Animated.View
      entering={stagger(3)}
      style={{
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: RADIUS.lg,
      }}
    >
      <Pressable
        feel="dim"
        onPress={() => {
          haptic('light');
          setOpen((o) => !o);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.lg, paddingHorizontal: SPACE.lg }}
      >
        <Icon name="chart" size={14} color={colors.em} />
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowTitle, color: colors.ink, flex: 1 }}>Cost</Text>
        {open ? (
          dosesPerVial > 0 && (
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
              {dosesPerVial} {dosesPerVial === 1 ? 'dose' : 'doses'}/vial
              {daysPerVial > 0 ? ` · lasts ${Math.round(daysPerVial)}d` : ''}
            </Text>
          )
        ) : valid ? (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.ink, fontFamily: fonts.mono, fontWeight: '700' }}>
            ${costPerDose.toFixed(2)}
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.semibold }}> /dose  </Text>
            {/* No "$0 /mo" before doses/week is typed (C8 #31): it read like a result. */}
            {dosesPerWeek > 0 ? (
              <>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.em }}>${costPerMonth.toFixed(0)}</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.semibold }}> /mo</Text>
              </>
            ) : (
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.em, fontFamily: fonts.bold, fontWeight: '700' }}>Add doses/week</Text>
            )}
          </Text>
        ) : (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.em, fontFamily: fonts.bold, fontWeight: '700' }}>Add vial price</Text>
        )}
        <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
          <Icon name="chevR" size={13} color={colors.muted} />
        </View>
      </Pressable>
      {open && (
        <View style={{ paddingHorizontal: SPACE.lg, paddingBottom: SPACE.lg, gap: SPACE.md }}>
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            <View style={{ flex: 1.2 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Vial price $</Text>
              <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP}
                maxLength={8}
                value={cost.price}
                onChangeText={(v) => setCost({ ...cost, price: v })}
                placeholder="0"
                placeholderTextColor={colors.muted}
                keyboardType="decimal-pad"
                style={inputStyle}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Doses/wk</Text>
              <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP}
                maxLength={8}
                value={cost.perWeek}
                onChangeText={(v) => setCost({ ...cost, perWeek: v })}
                placeholder="0"
                placeholderTextColor={colors.muted}
                keyboardType="decimal-pad"
                style={inputStyle}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Cycle wks</Text>
              <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP}
                maxLength={8}
                value={cost.cycleWeeks}
                onChangeText={(v) => setCost({ ...cost, cycleWeeks: v })}
                placeholder="0"
                placeholderTextColor={colors.muted}
                keyboardType="decimal-pad"
                style={inputStyle}
              />
            </View>
          </View>
          {valid ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
              {stats.map((s) => (
                <View
                  key={s.l}
                  style={{
                    flexGrow: 1,
                    flexBasis: '45%',
                    backgroundColor: colors.bg,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: RADIUS.md,
                    paddingVertical: SPACE.sm,
                    paddingHorizontal: SPACE.md,
                  }}
                >
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...LS, marginBottom: 2 }}>{s.l}</Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontWeight: '800', color: s.c, fontFamily: fonts.extrabold, letterSpacing: -0.3 }}>{s.v}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.regular, lineHeight: 16 }}>
              Add the vial price to see cost per dose.
            </Text>
          )}
        </View>
      )}
    </Animated.View>
  );
}

// ── Powder ─────────────────────────────────────────────────────────────────
type ReconInputs = { vialSize: string; vialUnit: string; bac: string; dose: string; doseUnit: string };
// Opens empty: nothing pre-filled, and no dose the user didn't type (Fernando 11-18; CLAUDE.md rules).
// Someone who used it before gets their own last numbers back (reconLast).
const RECON_DEFAULT: ReconInputs = { vialSize: '', vialUnit: 'mg', bac: '', dose: '', doseUnit: 'mcg' };

type Preset = ReconInputs & {
  name: string;
  /** Set when the preset came from a saved vial; Log Dose shows these. */
  compound?: string;
};

/** Saved mixes, one tap each. Shown only once there is one to tap or something worth saving. */
function Mixes({ presets, canSave, onPick, onDelete, onSave }: { presets: Preset[]; canSave: boolean; onPick: (p: Preset) => void; onDelete: (i: number) => void; onSave: (name: string) => void }) {
  const { colors } = useTheme();
  const { IS } = useCalcStyles();
  const onAccent = useOnAccent();
  const [name, setName] = useState('');
  const [naming, setNaming] = useState(false);
  if (!presets.length && !canSave) return null;
  const chip = (sel: boolean) => ({
    backgroundColor: sel ? colors.emDim : colors.card,
    borderWidth: 1,
    borderColor: sel ? colors.emLine : colors.border,
    borderRadius: RADIUS.md,
    minHeight: 44,
    paddingLeft: SPACE.md,
    paddingRight: SPACE.sm,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: SPACE.sm,
  });
  const label = { fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700' as const };
  return (
    <View style={{ gap: SPACE.sm }}>
      {/* Wraps, never scrolls sideways ("annoying and buggy", Fernando 11-03) */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
        {presets.map((p, i) => (
          <Pressable key={occurrenceKey(presets, i, (x) => x.name)} onPress={() => { haptic('light'); onPick(p); }} accessibilityRole="button" accessibilityLabel={`Use ${p.name}`} style={chip(false)}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...label, color: colors.ink }}>{p.name}</Text>
            <Pressable onPress={() => onDelete(i)} hitSlop={13} accessibilityRole="button" accessibilityLabel={`Delete ${p.name}`} style={{ width: 18, height: 18, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="x" size={11} color={colors.muted} />
            </Pressable>
          </Pressable>
        ))}
        {canSave && (
          <Pressable onPress={() => setNaming((s) => !s)} accessibilityRole="button" style={chip(naming)}>
            <Icon name="save" size={12} color={colors.em} />
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...label, color: colors.em, paddingRight: SPACE.xs }}>Save this mix</Text>
          </Pressable>
        )}
      </View>
      {naming && canSave && (
        <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
          <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP} maxLength={80} value={name} onChangeText={setName} placeholder="Name it" autoFocus style={[IS, { flex: 1, fontFamily: fonts.regular }]} />
          <Pressable
            disabled={!name.trim()}
            onPress={() => { haptic('success'); onSave(name.trim()); setNaming(false); setName(''); }}
            style={{ backgroundColor: name.trim() ? colors.em : colors.sub, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: name.trim() ? onAccent : colors.muted, fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold }}>Save</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const canDraw = (code: string) => code === 'ok' || code === 'between';

function ReconCalc({
  userId,
  presets,
  savePreset,
  deletePreset,
  cost,
  setCost,
  onSaveVial,
}: {
  userId: string;
  onSaveVial: (d: VialDraft) => void;
  presets: Preset[];
  savePreset: (p: Preset) => void;
  deletePreset: (i: number) => void;
  cost: CostInputs;
  setCost: (c: CostInputs) => void;
}) {
  // SyringeBody reads the same key with a null default, so a user who opened
  // Log Dose / My vials before ever using the calculator has null cached here
  // ("cannot read property 'vialSize' of null", 11-04). Fill any gap from the
  // defaults so a missing or partial saved value can never crash the page.
  const [stored, setStored] = usePersistentState<ReconInputs | null>(scopedKey('reconLast', userId), RECON_DEFAULT);
  const r: ReconInputs = { ...RECON_DEFAULT, ...(stored ?? {}) };
  const syr = useSyringe('reconSyringe');
  const q: VialInputs = { form: 'powder', amount: r.vialSize, amountUnit: r.vialUnit, volume: r.bac, dose: r.dose, doseUnit: r.doseUnit };
  const patch = (p: Partial<VialInputs>) =>
    setStored((prev) => {
      const c = { ...RECON_DEFAULT, ...(prev ?? {}) };
      return { vialSize: p.amount ?? c.vialSize, vialUnit: p.amountUnit ?? c.vialUnit, bac: p.volume ?? c.bac, dose: p.dose ?? c.dose, doseUnit: p.doseUnit ?? c.doseUnit };
    });
  const a = solveVial(q, syr.spec);

  return (
    <View style={{ gap: SPACE.md }}>
      <VialCard q={q} patch={patch} syr={syr} />
      {canDraw(a.code) && (
        <SaveVialButton
          onPress={() => onSaveVial({ form: 'powder', label: `${plain(parseNum(r.vialSize))} ${r.vialUnit}`, dose: plain(parseNum(r.dose), 6), doseUnit: r.doseUnit, ml: a.ml, per: a.doses, bac: parseNum(r.bac), syringeId: syr.spec.id })}
        />
      )}
      <Mixes
        presets={presets}
        canSave={canDraw(a.code)}
        onPick={(p) => setStored({ vialSize: p.vialSize, vialUnit: p.vialUnit, bac: p.bac, dose: p.dose, doseUnit: p.doseUnit })}
        onDelete={deletePreset}
        onSave={(name) => savePreset({ name, ...r })}
      />
      <CostCard dosesPerVial={a.doses} cost={cost} setCost={setCost} />
    </View>
  );
}

// ── Blend ──────────────────────────────────────────────────────────────────
const BLEND_PRESETS: Record<string, { n: string; mg: number }[]> = {
  GLOW: [
    { n: 'GHK-Cu', mg: 50 },
    { n: 'BPC-157', mg: 10 },
    { n: 'TB-500', mg: 10 },
  ],
  KLOW: [
    { n: 'GHK-Cu', mg: 50 },
    { n: 'KPV', mg: 10 },
    { n: 'BPC-157', mg: 10 },
    { n: 'TB-500', mg: 10 },
  ],
  // Two compounds: with GHK-Cu in it, it was GLOW under another name.
  Wolverine: [
    { n: 'BPC-157', mg: 10 },
    { n: 'TB-500', mg: 10 },
  ],
};

type BlendComp = { n: string; mg: string };
// `draw` (mL) is how it was asked before 12-26; the dose of the first compound replaces it.
type BlendSaved = { bac: string; draw?: string; dose?: string; doseUnit?: string; name?: string; comps: BlendComp[] };
const BLEND_DEFAULT: BlendSaved = { bac: '', dose: '', doseUnit: 'mg', comps: [0, 1, 2, 3].map(() => ({ n: '', mg: '' })) };
const blendOf = (v: Partial<BlendSaved> | null) => {
  const b = { ...BLEND_DEFAULT, ...(v ?? {}) };
  const comps = Array.isArray(b.comps) && b.comps.length === 4 ? b.comps : BLEND_DEFAULT.comps;
  let dose = b.dose ?? '';
  if (v && v.dose === undefined && parseNum(b.draw) > 0 && parseNum(b.bac) > 0 && parseNum(comps[0].mg) > 0) dose = plain((parseNum(comps[0].mg) / parseNum(b.bac)) * parseNum(b.draw), 3);
  return { bac: b.bac, dose, doseUnit: b.doseUnit === 'mcg' ? 'mcg' : 'mg', name: b.name ?? '', comps };
};

// A blend is a powder vial whose dose is counted by its first compound; the others come along in the same draw.
function BlendCalc({ onSaveVial, cost, setCost }: { onSaveVial: (d: VialDraft) => void; cost: CostInputs; setCost: (c: CostInputs) => void }) {
  const { colors } = useTheme();
  const { IS } = useCalcStyles();
  const { userId } = useLocalUserId();
  const syr = useSyringe('reconSyringe');
  // Opens empty. A preset chip fills the compounds; water and dose are always theirs to type.
  // Remembered per user like Powder's reconLast (C8 #30).
  const [stored, setStored] = usePersistentState<BlendSaved | null>(scopedKey('blendLast', userId), BLEND_DEFAULT);
  const b = blendOf(stored);
  const edit = (fn: (c: ReturnType<typeof blendOf>) => BlendSaved) => setStored((prev) => fn(blendOf(prev)));
  const setComp = (i: number, k: 'n' | 'mg', v: string) => edit((c) => ({ ...c, name: '', comps: c.comps.map((x, j) => (j === i ? { ...x, [k]: v } : x)) }));

  const q: VialInputs = { form: 'powder', amount: b.comps[0].mg, amountUnit: 'mg', volume: b.bac, dose: b.dose, doseUnit: b.doseUnit };
  const a = solveVial(q, syr.spec);
  const parts = blendDraw(b.comps, parseNum(b.bac), a.ml);
  const ready = canDraw(a.code);
  const first = b.comps[0].n.trim();

  return (
    <View style={{ gap: SPACE.md }}>
      <View style={{ flexDirection: 'row', gap: SPACE.sm, flexWrap: 'wrap' }}>
        {Object.entries(BLEND_PRESETS).map(([name, list]) => {
          const on = b.name === name;
          return (
            <Pressable
              key={name}
              onPress={() => {
                haptic('light');
                edit((c) => ({ ...c, name, comps: [0, 1, 2, 3].map((i) => (list[i] ? { n: list[i].n, mg: String(list[i].mg) } : { n: '', mg: '' })) }));
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: SPACE.lg, borderRadius: RADIUS.md, borderWidth: on ? 2 : 1, borderColor: on ? colors.em : colors.border, backgroundColor: colors.card }}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.ink, fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold }}>{name}</Text>
            </Pressable>
          );
        })}
      </View>

      <VialCard
        q={q}
        syr={syr}
        amountUnits={['mg']}
        amountLabel={first || 'First compound'}
        doseLabel={first ? `${first} dose` : 'Its dose'}
        patch={(p) => edit((c) => ({ ...c, name: p.amount === undefined ? c.name : '', bac: p.volume ?? c.bac, dose: p.dose ?? c.dose, doseUnit: p.doseUnit ?? c.doseUnit, comps: p.amount === undefined ? c.comps : c.comps.map((x, i) => (i ? x : { ...x, mg: p.amount! })) }))}
      />

      {/* What's in it, and what one draw brings of each */}
      <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, padding: SPACE.md, gap: SPACE.sm }}>
        <View style={{ flexDirection: 'row' }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.sm, fontFamily: fonts.medium, color: colors.mutedHi }}>In the vial</Text>
          {ready ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.medium, color: colors.mutedHi }}>Each draw</Text> : null}
        </View>
        {b.comps.map((c, i) => { // index key: static list (four fixed slots)
          const mg = parseNum(c.mg);
          return (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
              <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP} maxLength={80} value={c.n} onChangeText={(v) => setComp(i, 'n', v)} placeholder={i ? `Compound ${i + 1}` : 'First compound'} accessibilityLabel={`Compound ${i + 1} name`} style={[IS, { flex: 1, width: undefined, minWidth: 0, fontFamily: fonts.medium }]} />
              <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP} maxLength={8} value={c.mg} onChangeText={(v) => setComp(i, 'mg', decimalInput(v))} placeholder="mg" accessibilityLabel={`Compound ${i + 1} amount in mg`} keyboardType="decimal-pad" style={[IS, { width: 68 }]} />
              {ready ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ width: 72, textAlign: 'right', fontSize: SIZE.sm, fontFamily: fonts.bold, color: i ? colors.ink : colors.em }}>{mg > 0 ? mgText((mg / parseNum(b.bac)) * a.ml) : ''}</Text> : null}
            </View>
          );
        })}
      </View>

      {ready && parts.length > 1 && (
        // Kept and logged as the blend itself: the dose on the vial is everything in one draw.
        <SaveVialButton
          onPress={() => onSaveVial({ form: 'powder', blend: true, compound: b.name ? `${b.name} blend` : '', label: b.comps.filter((c) => parseNum(c.mg) > 0).map((c) => `${c.n || 'Compound'} ${plain(parseNum(c.mg))}`).join(' + ') + ' mg', dose: plain(parts.reduce((n, x) => n + x.mg, 0), 3), doseUnit: 'mg', ml: a.ml, per: a.doses, bac: parseNum(b.bac), syringeId: syr.spec.id })}
        />
      )}
      <CostCard dosesPerVial={a.doses} cost={cost} setCost={setCost} />
    </View>
  );
}

// ── Convert ────────────────────────────────────────────────────────────────
const MASS_CONV: Record<string, number> = { mg: 1, mcg: 0.001, ng: 0.000001, pg: 0.000000001, g: 1000 };

function ConvertCalc() {
  const { colors } = useTheme();
  const { IS, LS } = useCalcStyles();
  const [mode, setMode] = useState('mass');
  // Opens empty: no example amounts (several of these are prescription drugs).
  const [m, setM] = useState({ val: '', from: 'mg', to: 'mcg' });
  const [hgh, setHgh] = useState({ val: '', from: 'iu' });
  const [hcg, setHcg] = useState({ vialIU: '', bac: '', dose: '' });
  const [ins, setIns] = useState({ ml: '', syr: 'u100' });

  const massResult =
    m.val && MASS_CONV[m.from] && MASS_CONV[m.to]
      ? (parseNum(m.val) * MASS_CONV[m.from]) / MASS_CONV[m.to]
      : null;
  // WHO standard: 1 mg somatropin = 3 IU exactly (0.333 drifted: 10 mg read 30.03 IU).
  const hghMg = hgh.from === 'iu' ? parseNum(hgh.val) / 3 : parseNum(hgh.val) * 3;
  const hcgConcPerMl = parseNum(hcg.bac) > 0 ? parseNum(hcg.vialIU) / parseNum(hcg.bac) : NaN;
  // No answer until vial, water and dose are all typed (never NaN units or 0.000 mL).
  const hcgMl = hcgConcPerMl > 0 && parseNum(hcg.dose) > 0 ? parseNum(hcg.dose) / hcgConcPerMl : NaN;
  const insMl = parseNum(ins.ml);
  const insUnits = ins.syr === 'u40' ? insMl * 40 : insMl * 100;

  const MODES = [
    { id: 'mass', l: 'Mass' },
    { id: 'hgh', l: 'HGH' },
    { id: 'hcg', l: 'HCG' },
    { id: 'insulin', l: 'Syringe' },
  ];
  const massUnits = Object.keys(MASS_CONV).map((k) => ({ v: k, l: k }));

  const heroLabel = {
    ...TYPE.kicker,
    color: colors.em,
    marginBottom: SPACE.sm,
  };
  const heroSub = {
    fontSize: SIZE.sm,
    color: colors.mutedHi,
    marginTop: SPACE.sm,
    fontWeight: '600' as const,
    fontFamily: fonts.semibold,
    letterSpacing: 0.72,
  };
  const bigNum = (size: number) => ({
    fontSize: size,
    fontWeight: '800' as const,
    color: colors.ink,
    fontFamily: fonts.extrabold,
    letterSpacing: -0.03 * size,
    textAlign: 'center' as const,
  });

  return (
    <View style={{ gap: SPACE.md }}>
      {/* Mode tabs */}
      <Animated.View
        entering={stagger(0)}
        style={{
          flexDirection: 'row',
          gap: SPACE.xs,
          backgroundColor: colors.card,
          ...CARD_DEPTH,
          padding: SPACE.xs,
          borderRadius: RADIUS.md,
          borderWidth: 1,
          borderColor: colors.border,
        }}
      >
        {MODES.map((x) => {
          const sel = mode === x.id;
          return (
            <Pressable
              key={x.id}
              onPress={() => setMode(x.id)}
              hitSlop={6}
              style={{
                flex: 1,
                backgroundColor: sel ? colors.em : 'transparent',
                borderRadius: RADIUS.sm,
                paddingVertical: SPACE.sm,
                alignItems: 'center',
              }}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.xs,
                  fontWeight: '700',
                  fontFamily: fonts.bold,
                  color: sel ? '#000' : colors.mutedHi,
                }}
              >
                {x.l}
              </Text>
            </Pressable>
          );
        })}
      </Animated.View>

      {/* Result hero */}
      <Animated.View
        entering={stagger(1)}
        style={{
          backgroundColor: colors.cardHi,
          borderWidth: 1,
          borderColor: colors.emLine,
          borderRadius: RADIUS.lg,
          paddingVertical: SPACE.xl,
          paddingHorizontal: SPACE.lg,
          alignItems: 'center',
        }}
      >
        {mode === 'mass' && (
          <>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={heroLabel}>Result</Text>
            {massResult !== null ? (
              <AnimatedNumber
                value={massResult}
                format={(n) => n.toLocaleString(undefined, { maximumFractionDigits: 6 })}
                style={bigNum(42) /* own geometry: hero result, never shrinks */}
              />
            ) : (
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={bigNum(42)}>—</Text>
            )}
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={heroSub}>{m.to}</Text>
          </>
        )}
        {mode === 'hgh' && (
          <>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={heroLabel}>HGH equivalent</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={bigNum(38) /* own geometry: hero result, never shrinks */}>
              {/* "—" until a value is typed (C8 #48): parseNum('') is 0, so this read "0.00 mg". */}
              {hgh.val.trim() && isFinite(hghMg) ? (
                <AnimatedNumber value={hghMg} format={(n) => n.toFixed(2)} />
              ) : (
                '—'
              )}
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, color: colors.mutedHi, fontFamily: fonts.regular }}>
                {' '}
                {hgh.from === 'iu' ? 'mg' : 'IU'}
              </Text>
            </Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, marginTop: SPACE.sm, fontFamily: fonts.medium, fontWeight: '500' }}>
              Standard: 1 IU ≈ 0.333 mg somatropin
            </Text>
          </>
        )}
        {mode === 'hcg' && (
          <>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={heroLabel}>{hcg.dose ? `Draw for ${hcg.dose} IU` : 'Draw'}</Text>
            {isFinite(hcgMl) ? (
              <AnimatedNumber value={hcgMl} format={(n) => n.toFixed(3)} style={bigNum(42)} />
            ) : (
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={bigNum(42)}>—</Text>
            )}
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={heroSub}>mL</Text>
            {isFinite(hcgMl) && (
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.em, marginTop: SPACE.sm, fontWeight: '600', fontFamily: fonts.semibold }}>
                <AnimatedNumber value={hcgConcPerMl} /> IU/mL ·{' '}
                {/* The calculator's own reading format (C8 #27): 7.5 units, not a rounded 8 (+6.7%). */}
                <AnimatedNumber value={readingOf(SYRINGES[0], hcgMl)} format={(n) => fmtReading(SYRINGES[0], n)} /> units on U-100
              </Text>
            )}
          </>
        )}
        {mode === 'insulin' && (
          <>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={heroLabel}>Syringe reading</Text>
            {ins.ml.trim() && isFinite(insUnits) ? (
              <AnimatedNumber
                value={insUnits}
                format={(n) => n.toFixed(insUnits < 10 ? 2 : 1)}
                style={bigNum(50) /* own geometry: hero result, never shrinks */}
              />
            ) : (
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={bigNum(50)}>—</Text>
            )}
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={heroSub}>units</Text>
          </>
        )}
      </Animated.View>

      {/* Inputs */}
      {mode === 'mass' && (
        <>
          <View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Value</Text>
            <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP}
              maxLength={8}
              value={m.val}
              placeholder="0"
              onChangeText={(v) => setM({ ...m, val: v })}
              keyboardType="decimal-pad"
              placeholderTextColor={colors.muted}
              style={IS}
            />
          </View>
          <View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>From</Text>
            <Seg value={m.from} onChange={(v) => setM({ ...m, from: v })} options={massUnits} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
            <Pressable
              onPress={() => setM({ val: String(massResult ?? ''), from: m.to, to: m.from })}
              style={{
                width: 40,
                height: 40,
                borderRadius: RADIUS.md,
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: colors.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="rotate" size={14} color={colors.em} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>To</Text>
              <Seg value={m.to} onChange={(v) => setM({ ...m, to: v })} options={massUnits} />
            </View>
          </View>
        </>
      )}

      {mode === 'hgh' && (
        <>
          <View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Value</Text>
            <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP}
              maxLength={8}
              value={hgh.val}
              placeholder="0"
              onChangeText={(v) => setHgh({ ...hgh, val: v })}
              keyboardType="decimal-pad"
              placeholderTextColor={colors.muted}
              style={IS}
            />
          </View>
          <View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Convert from</Text>
            <Seg
              value={hgh.from}
              onChange={(v) => setHgh({ ...hgh, from: v })}
              options={[
                { v: 'iu', l: 'IU → mg' },
                { v: 'mg', l: 'mg → IU' },
              ]}
            />
          </View>
        </>
      )}

      {mode === 'hcg' && (
        <>
          <View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Vial Strength (IU)</Text>
            <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP}
              maxLength={8}
              value={hcg.vialIU}
              placeholder="0"
              onChangeText={(v) => setHcg({ ...hcg, vialIU: v })}
              keyboardType="decimal-pad"
              placeholderTextColor={colors.muted}
              style={IS}
            />
          </View>
          <View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Bac Water (mL)</Text>
            <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP}
              maxLength={8}
              value={hcg.bac}
              placeholder="0"
              onChangeText={(v) => setHcg({ ...hcg, bac: v })}
              keyboardType="decimal-pad"
              placeholderTextColor={colors.muted}
              style={IS}
            />
          </View>
          <View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Amount (IU)</Text>
            <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP}
              maxLength={8}
              value={hcg.dose}
              placeholder="0"
              onChangeText={(v) => setHcg({ ...hcg, dose: v })}
              keyboardType="decimal-pad"
              placeholderTextColor={colors.muted}
              style={IS}
            />
          </View>
        </>
      )}

      {mode === 'insulin' && (
        <>
          <View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Volume (mL)</Text>
            <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP}
              maxLength={8}
              value={ins.ml}
              placeholder="0"
              onChangeText={(v) => setIns({ ...ins, ml: v })}
              keyboardType="decimal-pad"
              placeholderTextColor={colors.muted}
              style={IS}
            />
          </View>
          <View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Syringe</Text>
            <Seg
              value={ins.syr}
              onChange={(v) => setIns({ ...ins, syr: v })}
              options={[
                { v: 'u100', l: 'U-100' },
                { v: 'u40', l: 'U-40' },
              ]}
            />
          </View>
          <View
            style={{
              backgroundColor: colors.card,
              ...CARD_DEPTH,
              borderWidth: 1,
              borderColor: colors.amberLine,
              borderRadius: RADIUS.md,
              paddingVertical: SPACE.md,
              paddingHorizontal: SPACE.md,
              flexDirection: 'row',
              gap: SPACE.sm,
              alignItems: 'flex-start',
            }}
          >
            <Icon name="warn" size={14} color={colors.amber} />
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{ flex: 1, fontSize: SIZE.xs, color: colors.amber, fontFamily: fonts.medium, fontWeight: '500', lineHeight: 15.4 }}
            >
              U-40 marks are a different scale. Match the syringe in your hand.
            </Text>
          </View>
        </>
      )}
    </View>
  );
}

// ── Premixed ───────────────────────────────────────────────────────────────
// A chip fills what's printed on the vial (strength and size). The dose is always the user's own:
// the app never suggests one (CLAUDE.md never-violate; Fernando 11-18, nothing pre-filled).
const PREMIX_DEFAULT = { conc: '', concUnit: 'mg', dose: '', doseUnit: 'mg', vialSize: '' };
const PREMIX_QUICK = [
  { l: 'Lipo-C', conc: '250', concUnit: 'mg', vialSize: '30' },
  { l: 'Lipo-B12', conc: '5', concUnit: 'mg', vialSize: '30' },
  { l: 'Test Cyp 200', conc: '200', concUnit: 'mg', vialSize: '10' },
  { l: 'Test E 250', conc: '250', concUnit: 'mg', vialSize: '10' },
  // No "Mounjaro 5mg" (audit C8 #11): it filled 5 mg/mL x 3 mL, but Mounjaro is a single-dose
  // pen / vial (FDA label: 5 mg per 0.5 mL = 10 mg/mL), so its units came out 2x. A branded
  // single-dose product has no doses-per-vial to work out; type what's on your vial instead.
];

function PremixCalc({ cost, setCost, onSaveVial }: { onSaveVial: (d: VialDraft) => void; cost: CostInputs; setCost: (c: CostInputs) => void }) {
  const { colors } = useTheme();
  const { userId } = useLocalUserId();
  // Its own remembered syringe (Alex 1.0.5) and its own last numbers, like Powder's reconLast
  // (C8 #30: switching mode or leaving the screen wiped them). Opens empty: no example dose.
  const syr = useSyringe('premixSyringe');
  const [stored, setStored] = usePersistentState<typeof PREMIX_DEFAULT | null>(scopedKey('premixLast', userId), PREMIX_DEFAULT);
  const p = { ...PREMIX_DEFAULT, ...(stored ?? {}) };
  // Functional updates read the stored value, so two quick edits never drop one.
  const patch = (n: Partial<VialInputs>) =>
    setStored((prev) => {
      const c = { ...PREMIX_DEFAULT, ...(prev ?? {}) };
      return { conc: n.amount ?? c.conc, concUnit: n.amountUnit ?? c.concUnit, vialSize: n.volume ?? c.vialSize, dose: n.dose ?? c.dose, doseUnit: n.doseUnit ?? c.doseUnit };
    });
  const q: VialInputs = { form: 'liquid', amount: p.conc, amountUnit: p.concUnit, volume: p.vialSize, dose: p.dose, doseUnit: p.doseUnit };
  const a = solveVial(q, syr.spec);

  return (
    <View style={{ gap: SPACE.md }}>
      <VialCard q={q} patch={patch} syr={syr} />
      {canDraw(a.code) && a.doses > 0 && (
        <SaveVialButton
          onPress={() => onSaveVial({ form: 'liquid', label: `${plain(parseNum(p.conc))} ${p.concUnit}/mL · ${plain(parseNum(p.vialSize))} mL`, dose: plain(parseNum(p.dose), 6), doseUnit: p.doseUnit, ml: a.ml, per: a.doses, syringeId: syr.spec.id })}
        />
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
        {PREMIX_QUICK.map((x) => (
          <Pressable
            key={x.l}
            onPress={() => { haptic('light'); patch({ amount: x.conc, amountUnit: x.concUnit, volume: x.vialSize, ...(p.doseUnit === 'IU' ? { doseUnit: 'mg' } : null) }); }}
            accessibilityRole="button"
            accessibilityLabel={`${x.l} vial, ${x.conc} ${x.concUnit} per mL, ${x.vialSize} mL`}
            style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.ink, fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold }}>{x.l}</Text>
          </Pressable>
        ))}
      </View>
      <CostCard dosesPerVial={a.doses} cost={cost} setCost={setCost} />
    </View>
  );
}

// ── Save as my vial ────────────────────────────────────────────────────────
function SaveVialButton({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptic('light');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel="Save as my vial"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: SPACE.sm,
        borderWidth: 1,
        borderColor: colors.emLine,
        backgroundColor: colors.emDim,
        borderRadius: RADIUS.md,
        paddingVertical: SPACE.md,
      }}
    >
      <Icon name="vial" size={15} color={colors.em} />
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowTitle, color: colors.em }}>Save as my vial</Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowSub, color: colors.mutedHi }}>counts down as you log</Text>
    </Pressable>
  );
}

// ── Shell ──────────────────────────────────────────────────────────────────
// Two pages, not four (Fernando 11-03, vial lab round 3): Calculate | My vials.
// Calculate keeps every tool: Powder / Liquid / Blend on one switch, Convert in
// a drawer at the bottom, Cost inside each calculator as before.
type Mode = 'recon' | 'premix' | 'blend';
type Tab = 'calc' | 'vials';

// The page belongs to the dose, so it wears the dose colour (12-15: a domain owns its colour).
export default function CalcScreen() {
  return (
    <PartScope part="dose">
      <Calc />
    </PartScope>
  );
}

function Calc() {
  const { colors } = useTheme();
  const router = useRouter();
  const scrollRef = useRef<ScrollView>(null);
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'vials' ? 'vials' : 'calc');
  const [mode, setMode] = useState<Mode>('recon');
  const [convertOpen, setConvertOpen] = useState(false);
  const [vialDraft, setVialDraft] = useState<VialDraft | null>(null);
  const { vials, add: addVial } = useVials();
  // Presets persist per account so they survive leaving the screen (tester
  // report 9/30: saved presets vanished on navigating away). Scoped keys, so
  // account deletion wipes them with the rest of this user's local data.
  const { userId } = useLocalUserId();
  const [presets, setPresetsRaw] = usePersistentState<Preset[]>(scopedKey('reconPresets', userId), []);
  const setPresets = (fn: (p: Preset[]) => Preset[]) => setPresetsRaw((p) => settleMixes(userId, p, fn(p)));
  const [cost, setCost] = usePersistentState<CostInputs>(scopedKey('calcCost', userId), COST_DEFAULT);

  const go = (m: Mode) => {
    haptic('light');
    setMode(m);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };
  const goTab = (t: Tab) => {
    haptic('light');
    setTab(t);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the fixed
    // Obsidian backdrop sits over it, outside the ScrollView, so it never scrolls or re-renders with it.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      {/* iOS: the ScrollView itself lifts the box being typed in above the keyboard
          (padding alone shrank the page but left low boxes covered, 11-06).
          Android keeps the height behaviour. */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? undefined : 'height'}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg, paddingBottom: 138 /* own geometry: scroll-end clearance */ }}
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, marginBottom: SPACE.md }}>
            <Pressable
              onPress={() => router.back()}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              style={{
                width: 36,
                height: 36,
                borderRadius: RADIUS.md,
                backgroundColor: colors.sub,
                borderWidth: 1,
                borderColor: colors.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="chevL" size={16} color={colors.muted} strokeWidth={2} />
            </Pressable>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                fontSize: SIZE.xl,
                fontWeight: '800',
                color: colors.ink,
                fontFamily: fonts.extrabold,
                letterSpacing: -0.7,
              }}
            >
              Vial math
            </Text>
          </View>

          <View style={{ marginBottom: SPACE.md }}>
            <Seg
              value={tab}
              onChange={(v) => goTab(v as Tab)}
              options={[
                { v: 'calc', l: 'Math' },
                { v: 'vials', l: vials.length ? `My vials · ${vials.length}` : 'My vials' },
              ]}
            />
          </View>

          {tab === 'vials' ? (
            <MyVials onAddVial={() => goTab('calc')} />
          ) : (
            <>
              <View style={{ marginBottom: SPACE.md }}>
                <View>
                  <Seg
                    value={mode}
                    onChange={(v) => go(v as Mode)}
                    options={[
                      { v: 'recon', l: 'Powder' },
                      { v: 'premix', l: 'Liquid' },
                      { v: 'blend', l: 'Blend' },
                    ]}
                  />
                </View>
              </View>

              {mode === 'recon' && (
                <ReconCalc
                  userId={userId}
                  presets={presets}
                  savePreset={(p) => setPresets((s) => [...s, p])}
                  deletePreset={(i) => {
                    // 5 s Undo (C8 #32): the x sits inside the chip, so a near-miss deleted a
                    // recipe Log Dose also shows as a preset tile.
                    const gone = presets[i];
                    if (!gone) return;
                    haptic('light');
                    setPresets((s) => s.filter((_, j) => j !== i));
                    undoable({
                      label: 'Preset deleted',
                      restore: () => setPresets((s) => (s.some((x) => JSON.stringify(x) === JSON.stringify(gone)) ? s : [...s.slice(0, i), gone, ...s.slice(i)])),
                    });
                  }}
                  cost={cost}
                  setCost={setCost}
                  onSaveVial={setVialDraft}
                />
              )}
              {mode === 'premix' && <PremixCalc cost={cost} setCost={setCost} onSaveVial={setVialDraft} />}
              {mode === 'blend' && <BlendCalc cost={cost} setCost={setCost} onSaveVial={setVialDraft} />}

              {/* Convert, folded into a drawer instead of its own page */}
              <View style={{ marginTop: SPACE.lg, backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg }}>
                <Pressable
                  onPress={() => {
                    haptic('light');
                    setConvertOpen((o) => !o);
                  }}
                  accessibilityLabel="Quick convert"
                  style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg }}
                >
                  <Icon name="calc" size={13} color={colors.em} />
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowTitle, fontSize: SIZE.sm, color: colors.ink, flex: 1 }}>Quick convert</Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowSub, color: colors.mutedHi }}>mg ↔ mcg · IU · units</Text>
                  <Icon name={convertOpen ? 'chevU' : 'chevD'} size={13} color={colors.mutedHi} />
                </Pressable>
                {convertOpen && (
                  <View style={{ paddingHorizontal: SPACE.md, paddingBottom: SPACE.md }}>
                    <ConvertCalc />
                  </View>
                )}
              </View>
            </>
          )}
        </ScrollView>
        {vialDraft && (
          <SaveVialSheet
            draft={vialDraft}
            onClose={() => setVialDraft(null)}
            onSave={(v, spares) => {
              addVial(v, spares);
              // Saving a vial saves its recipe too, so the next vial is one tap.
              if (v.form === 'powder' && !v.blend) {
                const [vialSize, vialUnit] = v.label.split(' ');
                const known = presets.some((p) => p.compound === v.compound && p.vialSize === vialSize && p.dose === v.dose);
                if (!known)
                  setPresets((s) => [
                    ...s,
                    { name: `${v.compound} ${vialSize}${vialUnit}`, compound: v.compound, vialSize, vialUnit, bac: String(v.bac ?? ''), dose: v.dose, doseUnit: v.doseUnit },
                  ]);
              }
              setVialDraft(null);
              setTab('vials');
              scrollRef.current?.scrollTo({ y: 0, animated: false });
            }}
          />
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
    </View>
  );
}
