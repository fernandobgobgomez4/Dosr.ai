// Calculator — ported from the web build's CalcScreen (App.jsx.txt:5375–6118),
// reorganised 10/07: Reconstitution and Premixed up top, Cost built into both,
// Blend and Convert under More tools. Unit <select> dropdowns become inline
// segmented controls on mobile.
import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Pressable } from '../../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { ClipPath, Defs, G, Line, Rect, Text as SvgText } from 'react-native-svg';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH, heroGlow } from '../../lib/depth';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { haptic } from '../../lib/haptics';
import { undoable } from '../../lib/dialogs';
import { MOTION } from '../../lib/motion';
import { usePersistentState } from '../../lib/storage';
import { scopedKey, useLocalUserId } from '../../lib/localUserId';
import { Icon } from '../../components/Icon';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { INK, OUTLINE, SY, SYRINGES, SyringeBody, fmtReading, readingOf, type SyringeSpec } from '../../components/SyringeBody';
import { MyVials } from '../../components/MyVials';
import { SaveVialSheet, type VialDraft } from '../../components/SaveVialSheet';
import { useVials } from '../../lib/useVials';
import { wholeDoses } from '../../lib/vials';
import { parseNum } from '../../lib/numericField';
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

// ── Syringes ───────────────────────────────────────────────────────────────
// Real barrel markings, so the drawing can be held up against the syringe in
// your hand. Insulin syringes are named by concentration (U-100 = 100 units per
// mL) and sized by capacity: a 0.3 mL U-100 holds 30 units. There is no U-50 or
// U-30 — the old labels mixed the two up, which is the classic syringe error.
// The syringe itself (specs, geometry, SyringeBody) lives in
// components/SyringeBody.tsx so the Pro welcome draws the same one.


// Whether a reading lands on a printed mark, and if not, which two it falls between.
function markFit(s: SyringeSpec, v: number): { on: true } | { on: false; lo: string; hi: string } {
  const k = v / s.step;
  if (Math.abs(k - Math.round(k)) < 0.1) return { on: true };
  const dec = s.perMl ? 0 : 2;
  return { on: false, lo: (Math.floor(k) * s.step).toFixed(dec), hi: (Math.ceil(k) * s.step).toFixed(dec) };
}

// The syringe ("C4 bold", picked 10/07 from the syringe lab): thick outlines,
// flat fills and a solid offset shadow, drawn needle-left so the scale reads
// left to right from 0. The stopper's white front edge sits on the draw, and a
// lens above it shows the nearby marks at reading size, because on the 0.3 and
const SY_SHIFT = 66; // the syringe sits under the lens
// Centring (his 12-10 note: "the only screen that isn't centred"): the drawing runs from the needle tip
// (x 3) to the plunger rod, which slides out with the draw (empty ends at 326, full at 356, shadow
// included). Shifted 13 right and framed in a viewBox centred on 180, it sits centred at a typical
// quarter-syringe draw; the box reaches 372 so the lens (shadow at 359 + 13) never clips at a full one.
const SY_DX = 13;
const SY_VIEW = { x: -12, w: 384 };
const LENS = { w: 168, h: 82, cy: 46, zoom: 2.6 };
// Memoised (audit C8 #24): ~250 SVG nodes, twice (body + lens). It redraws only when the
// syringe or the draw changes, not on every keystroke that leaves the reading where it is.
const SyringeSVG = React.memo(function SyringeSVG({ spec, mlDraw }: { spec: SyringeSpec; mlDraw: number }) {
  const { colors } = useTheme();
  const reading = readingOf(spec, mlDraw);
  const over = reading > spec.cap + 1e-9;
  const frac = Math.max(0, Math.min(1, reading / spec.cap));
  const fx = SY.L + frac * (SY.R - SY.L);
  const showLens = frac > 0 && !over;
  // Keep the lens on screen at either end of the scale.
  const cx = Math.max(SY.L + 22, Math.min(SY.R - 20, fx));
  const lx = cx - LENS.w / 2;
  const ly = LENS.cy - LENS.h / 2;
  const focusY = SY.top + 15; // between the marks and their numbers
  // The reading under the plunger. At a full draw it sat centred on the finger-grip wings (D32), so
  // its right edge stops at the barrel's end: mono 13 is ~7.8 per character.
  const readingLabel = `${fmtReading(spec, reading)} ${spec.perMl ? 'u' : 'mL'}`;
  const readingX = Math.min(fx, SY.R + 2 - (readingLabel.length * 7.8) / 2);

  return (
    <View style={{ width: '100%', aspectRatio: SY_VIEW.w / 182 }}>
      <Svg viewBox={`${SY_VIEW.x} 0 ${SY_VIEW.w} 182`} width="100%" height="100%">
        <G transform={`translate(${SY_DX} 0)`}>
        <Defs>
          <ClipPath id="calcLens">
            <Rect x={lx} y={ly} width={LENS.w} height={LENS.h} rx={16} />
          </ClipPath>
        </Defs>
        <G transform={`translate(0 ${SY_SHIFT})`}>
          <SyringeBody spec={spec} frac={frac} over={over} fill={colors.em} />
        </G>
        {showLens && (
          <>
            <Rect x={lx + 3} y={ly + 3} width={LENS.w} height={LENS.h} rx={16} fill={INK} />
            <Line x1={fx} y1={SY.top + SY_SHIFT - 2} x2={fx} y2={LENS.cy + LENS.h / 2} stroke={INK} strokeWidth={OUTLINE} />
            <Rect x={lx} y={ly} width={LENS.w} height={LENS.h} rx={16} fill="#2d2d36" />
            <G clipPath="url(#calcLens)">
              <G transform={`translate(${cx} ${LENS.cy}) scale(${LENS.zoom}) translate(${-fx} ${-focusY})`}>
                <SyringeBody spec={spec} frac={frac} over={over} fill={colors.em} />
              </G>
            </G>
            <Rect x={lx} y={ly} width={LENS.w} height={LENS.h} rx={16} fill="none" stroke={INK} strokeWidth={2.6} />
            <SvgText
              x={readingX}
              y={SY.bot + SY_SHIFT + 24}
              fontSize={13}
              fill={colors.em}
              fontFamily={fonts.mono}
              textAnchor="middle"
            >
              {readingLabel}
            </SvgText>
          </>
        )}
        </G>
      </Svg>
    </View>
  );
});

// ── Layout A pieces (10/12) ────────────────────────────────────────────────
// Picked from the layout canvas: the inputs share one compact card (label ·
// number · unit per row), syringes are one swipeable row inside the answer,
// Cost folds to a single line, and the answer pins to the top while a number
// is being typed, because the keyboard otherwise hides it.

// One input row: label on the left, the number, then its unit control.
function InputRow({
  label,
  first,
  trailing,
  trailingWidth = 96,
  ...input
}: {
  label: string;
  first?: boolean;
  trailing: React.ReactNode;
  trailingWidth?: number;
} & React.ComponentProps<typeof TextInput>) {
  const { colors } = useTheme();
  const { IS } = useCalcStyles();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.sm,
        paddingVertical: SPACE.sm,
        paddingHorizontal: SPACE.md,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: colors.sub,
      }}
    >
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.sm, fontWeight: '600', color: colors.text, fontFamily: fonts.semibold }} numberOfLines={1}>
        {label}
      </Text>
      <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP}
        maxLength={8}
        keyboardType="decimal-pad"
        placeholderTextColor={colors.muted}
        {...input}
        style={[IS, { width: 84, textAlign: 'right', fontSize: SIZE.md, paddingVertical: SPACE.sm, paddingHorizontal: 10 /* own geometry: fixed 84 px number field */, fontFamily: fonts.regular }]}
      />
      <View style={{ width: trailingWidth }}>{trailing}</View>
    </View>
  );
}

// A fixed unit next to an input ("mL"), sized like a Seg.
function UnitTag({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.mutedHi, fontSize: SIZE.sm, fontWeight: '600', fontFamily: fonts.semibold, paddingLeft: SPACE.md }}>
      {children}
    </Text>
  );
}

// The card the input rows share; `header` sits above the first row.
function InputCard({ header, children }: { header?: React.ReactNode; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: RADIUS.lg,
        paddingVertical: SPACE.xs,
      }}
    >
      {header}
      {children}
    </View>
  );
}

// Every syringe in one swipeable row, each showing what it would read.
// Ones too small for the dose fade, but can still be picked.
// Memoised (audit C8 #24): it reads only mlDraw / valid / value, so a keystroke elsewhere
// (cost, label) no longer redraws all seven chips.
const SyringeRow = React.memo(function SyringeRow({
  mlDraw,
  valid,
  value,
  onChange,
}: {
  mlDraw: number;
  valid: boolean;
  value: string;
  onChange: (id: string) => void;
}) {
  const { colors } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={{ alignSelf: 'stretch', marginHorizontal: -14 /* own geometry: bleeds through the hero's paddingHorizontal 14; change both together */, marginTop: SPACE.md }}
      contentContainerStyle={{ gap: SPACE.sm, paddingHorizontal: SPACE.lg }}
    >
      {SYRINGES.map((s) => {
        const sel = s.id === value;
        const v = readingOf(s, mlDraw);
        const ok = v <= s.cap + 1e-9;
        return (
          <Pressable
            key={s.id}
            onPress={() => {
              haptic('light');
              onChange(s.id);
            }}
            accessibilityLabel={`${s.name} syringe`}
            style={{
              backgroundColor: sel ? colors.emDim : colors.bg,
              borderWidth: 1,
              borderColor: sel ? colors.em : !ok && valid ? colors.redLine : colors.border,
              borderRadius: RADIUS.sm,
              paddingVertical: SPACE.sm,
              paddingHorizontal: SPACE.md,
              opacity: !ok && valid && !sel ? 0.55 : 1,
            }}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                fontSize: SIZE.xs,
                fontWeight: '700',
                fontFamily: fonts.bold,
                color: sel ? colors.em : s.dif ? colors.amber : colors.mutedHi,
              }}
            >
              {s.name}
            </Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.white, fontWeight: '700', fontFamily: fonts.mono, marginTop: 1 }}>
              {valid ? `${fmtReading(s, v)} ${s.perMl ? 'u' : 'mL'}` : '—'}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
});

// What the pinned answer shows. `frac` fills its little barrel; leave it out
// where there is no syringe drawing (Liquid vial).
type PinInfo = { text: string; unit: string; frac?: number; over: boolean };

// Reports the answer to the screen while one of this calculator's inputs is
// focused, and clears it when typing stops or the calculator unmounts.
function usePin(setPin: (p: PinInfo | null) => void, typing: boolean, info: PinInfo | null) {
  const key = info ? `${info.text}|${info.unit}|${info.frac ?? ''}|${info.over}` : '';
  useEffect(() => {
    setPin(typing ? info : null);
    // `key` stands in for `info`, which is a new object every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typing, key, setPin]);
  useEffect(() => () => setPin(null), [setPin]);
}

// The slim answer bar pinned over the top of the page while typing.
function PinnedAnswer({ pin }: { pin: PinInfo }) {
  const { colors } = useTheme();
  return (
    <Animated.View
      entering={FadeIn.duration(MOTION.duration.fast)}
      exiting={FadeOut.duration(MOTION.duration.fast)}
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: SPACE.sm,
        left: SPACE.lg,
        right: SPACE.lg,
        zIndex: 5,
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.md,
        backgroundColor: colors.cardHi,
        borderWidth: 1,
        borderColor: pin.over ? colors.redLine : colors.emLine,
        ...heroGlow(pin.over ? colors.red : colors.em),
        borderRadius: RADIUS.lg,
        paddingVertical: SPACE.md,
        paddingHorizontal: SPACE.lg,
      }}
    >
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.em }}>
        Draw to
      </Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xxl, fontWeight: '800', color: colors.white, fontFamily: fonts.extrabold, letterSpacing: -1 }}>
        {pin.text}
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.mutedHi, letterSpacing: 0, fontFamily: fonts.regular }}> {pin.unit}</Text>
      </Text>
      {pin.frac !== undefined && (
        <View style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: colors.borderHi, overflow: 'hidden' }}>
          <View style={{ width: `${Math.round(pin.frac * 100)}%`, height: 10, backgroundColor: pin.over ? colors.red : colors.em }} />
        </View>
      )}
    </Animated.View>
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
    { l: 'Per dose', v: `$${costPerDose.toFixed(2)}`, c: colors.white },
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
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowTitle, color: colors.white, flex: 1 }}>Cost</Text>
        {open ? (
          dosesPerVial > 0 && (
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
              {dosesPerVial} {dosesPerVial === 1 ? 'dose' : 'doses'}/vial
              {daysPerVial > 0 ? ` · lasts ${Math.round(daysPerVial)}d` : ''}
            </Text>
          )
        ) : valid ? (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.white, fontFamily: fonts.mono, fontWeight: '700' }}>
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
              Enter what you paid for the vial to see cost per dose, per month and per cycle.
            </Text>
          )}
        </View>
      )}
    </Animated.View>
  );
}

// ── Reconstitution ─────────────────────────────────────────────────────────
type Preset = {
  name: string;
  /** Set when the preset came from a saved vial; Log Dose shows these. */
  compound?: string;
  vialSize: string;
  vialUnit: string;
  bac: string;
  dose: string;
  doseUnit: string;
};

type ReconInputs = Omit<Preset, 'name' | 'compound'>;
// Opens empty: nothing pre-filled, and no dose the user didn't type (Fernando 11-18; CLAUDE.md rules).
// Someone who used it before gets their own last numbers back (reconLast).
const RECON_DEFAULT: ReconInputs = { vialSize: '', vialUnit: 'mg', bac: '', dose: '', doseUnit: 'mcg' };

function ReconCalc({
  userId,
  presets,
  savePreset,
  deletePreset,
  cost,
  setCost,
  setPin,
  onSaveVial,
}: {
  userId: string;
  onSaveVial: (d: VialDraft) => void;
  presets: Preset[];
  savePreset: (p: Preset) => void;
  deletePreset: (i: number) => void;
  cost: CostInputs;
  setCost: (c: CostInputs) => void;
  setPin: (p: PinInfo | null) => void;
}) {
  const { colors } = useTheme();
  const { IS, LS } = useCalcStyles();
  // The last inputs and syringe are kept, so coming back shows your vial
  // instead of resetting to the defaults.
  // SyringeBody reads the same key with a null default, so a user who opened
  // Log Dose / My vials before ever using the calculator has null cached here
  // ("cannot read property 'vialSize' of null", 11-04). Fill any gap from the
  // defaults so a missing or partial saved value can never crash the page.
  const [stored, setR] = usePersistentState<ReconInputs | null>(scopedKey('reconLast', userId), RECON_DEFAULT);
  const r: ReconInputs = { ...RECON_DEFAULT, ...(stored ?? {}) };
  const [syrId, setSyrId] = usePersistentState<string>(scopedKey('reconSyringe', userId), 'u100');
  const [name, setName] = useState('');
  const [showSave, setShowSave] = useState(false);
  const set = (k: keyof ReconInputs, v: string) => setR({ ...r, [k]: v });

  const vialMcg = parseNum(r.vialSize) * (r.vialUnit === 'mg' ? 1000 : 1);
  const doseMcg = parseNum(r.dose) * (r.doseUnit === 'mg' ? 1000 : 1);
  const bacMl = parseNum(r.bac);
  const valid = vialMcg > 0 && doseMcg > 0 && bacMl > 0;
  const concPerMl = valid ? vialMcg / bacMl : 0;
  const mlDraw = valid ? doseMcg / concPerMl : 0;
  const dosesPerVial = valid ? wholeDoses(vialMcg, doseMcg) : 0;

  const spec = SYRINGES.find((s) => s.id === syrId) ?? SYRINGES[0];
  const reading = readingOf(spec, mlDraw);
  const fits = reading <= spec.cap + 1e-9;
  const fit = markFit(spec, reading);
  const bigNum = { fontSize: 54 /* own geometry: the hero dose number, never shrinks */, fontWeight: '800' as const, color: colors.white, fontFamily: fonts.extrabold, letterSpacing: -2 };

  const chip = (sel: boolean) => ({
    backgroundColor: sel ? colors.emDim : colors.card,
    borderWidth: 1,
    borderColor: sel ? colors.emLine : colors.border,
    borderRadius: RADIUS.md,
    paddingVertical: 8,
    paddingLeft: SPACE.md,
    paddingRight: 8,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: SPACE.sm,
  });

  // Pin the answer to the top while a number is being typed.
  const [typing, setTyping] = useState(false);
  usePin(
    setPin,
    typing,
    valid
      ? { text: fmtReading(spec, reading), unit: spec.perMl ? 'units' : 'mL', frac: Math.max(0, Math.min(1, reading / spec.cap)), over: !fits }
      : null,
  );
  const focus = { onFocus: () => setTyping(true), onBlur: () => setTyping(false) };

  return (
    <View style={{ gap: SPACE.md }}>
      {/* The answer, first: the mark to draw to on the syringe in your hand */}
      <Animated.View
        entering={stagger(0)}
        style={{
          backgroundColor: colors.cardHi,
          borderWidth: 1,
          borderColor: valid && !fits ? colors.redLine : colors.emLine,
          // The screen's hero: the answer glows, red when it won't fit.
          ...heroGlow(valid && !fits ? colors.red : colors.em),
          borderRadius: RADIUS.lg,
          paddingTop: SPACE.lg,
          paddingHorizontal: 14, // own geometry: pairs with SyringeRow's -14 bleed
          paddingBottom: SPACE.md,
          alignItems: 'center',
        }}
      >
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
          style={{ ...TYPE.kicker, color: colors.em }}
        >
          Draw to
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.sm }}>
          {valid ? (
            <AnimatedNumber value={reading} format={(n) => fmtReading(spec, n)} style={bigNum} />
          ) : (
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={bigNum}>—</Text>
          )}
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontWeight: '700', color: colors.mutedHi, fontFamily: fonts.bold }}>
            {spec.perMl ? 'units' : 'mL'}
          </Text>
        </View>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.semibold, letterSpacing: 0.3, textAlign: 'center' }}>
          {valid
            ? [spec.perMl ? `${mlDraw.toFixed(3)} mL` : null, `${(concPerMl / 1000).toFixed(2)} mg/mL`, `${dosesPerVial} ${dosesPerVial === 1 ? 'dose' : 'doses'}/vial`]
                .filter(Boolean)
                .join('  ·  ')
            : `on a ${spec.name} syringe`}
        </Text>

        <View style={{ width: '100%', marginTop: SPACE.xs }}>
          <SyringeSVG spec={spec} mlDraw={mlDraw} />
        </View>

        {valid && !fits && (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.red, fontFamily: fonts.semibold, fontWeight: '600', marginTop: SPACE.xs, textAlign: 'center' }}>
            More than this syringe holds. Pick a bigger one.
          </Text>
        )}
        {valid && fits && !fit.on && (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.amber, fontFamily: fonts.semibold, fontWeight: '600', marginTop: SPACE.xs, textAlign: 'center' }}>
            Falls between the {fit.lo} and {fit.hi} marks.
          </Text>
        )}
        {spec.dif && (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.amber, fontFamily: fonts.semibold, fontWeight: '600', marginTop: SPACE.xs, textAlign: 'center' }}>
            U-40 marks are a different scale from U-100. Match the syringe in your hand.
          </Text>
        )}

        <SyringeRow mlDraw={mlDraw} valid={valid} value={spec.id} onChange={setSyrId} />
      </Animated.View>

      {/* Inputs: one card, presets in its header */}
      <Animated.View entering={stagger(1)}>
        <InputCard
          header={
            <View style={{ paddingTop: SPACE.sm, paddingBottom: SPACE.xs }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingLeft: SPACE.md }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...LS, marginBottom: 0 }}>Your vial</Text>
                {/* Wraps, never scrolls sideways ("annoying and buggy", Fernando 11-03) */}
                <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm, paddingRight: SPACE.md }}>
                  {presets.map((p, i) => (
                    <Pressable
                      key={occurrenceKey(presets, i, (x) => x.name)}
                      onPress={() => {
                        haptic('light');
                        setR({ vialSize: p.vialSize, vialUnit: p.vialUnit, bac: p.bac, dose: p.dose, doseUnit: p.doseUnit });
                      }}
                      style={chip(false)}
                    >
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 12 /* own geometry: preset pill */, color: colors.white, fontWeight: '700', fontFamily: fonts.bold }}>{p.name}</Text>
                      <Pressable
                        onPress={() => deletePreset(i)}
                        hitSlop={8}
                        accessibilityLabel={`Delete preset ${p.name}`}
                        style={{ width: 18, height: 18, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Icon name="x" size={11} color={colors.muted} />
                      </Pressable>
                    </Pressable>
                  ))}
                  <Pressable onPress={() => setShowSave((s) => !s)} style={chip(showSave)}>
                    <Icon name="save" size={12} color={colors.em} />
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 12 /* own geometry: preset pill */, color: colors.em, fontWeight: '700', fontFamily: fonts.bold, paddingRight: 4 }}>
                      Save
                    </Text>
                  </Pressable>
                </View>
              </View>
              {showSave && (
                <View style={{ flexDirection: 'row', gap: SPACE.sm, marginTop: SPACE.sm, paddingHorizontal: SPACE.md }}>
                  <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    maxLength={80}
                    value={name}
                    onChangeText={setName}
                    placeholder="Name it, e.g. BPC-157 10mg"
                    placeholderTextColor={colors.muted}
                    autoFocus
                    style={[IS, { flex: 1, fontFamily: fonts.regular }]}
                  />
                  <Pressable
                    disabled={!name || !valid}
                    onPress={() => {
                      if (!name || !valid) return;
                      haptic('success');
                      savePreset({ name, ...r });
                      setShowSave(false);
                      setName('');
                    }}
                    style={{
                      backgroundColor: name && valid ? colors.em : colors.sub,
                      paddingHorizontal: SPACE.lg,
                      borderRadius: RADIUS.md,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: name && valid ? '#000' : colors.muted, fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold }}>
                      Save
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          }
        >
          <InputRow
            first
            label="Vial strength"
            value={r.vialSize}
            onChangeText={(v) => set('vialSize', v)}
            placeholder="0"
            {...focus}
            trailing={
              <Seg
                value={r.vialUnit}
                onChange={(v) => set('vialUnit', v)}
                options={[
                  { v: 'mg', l: 'mg' },
                  { v: 'mcg', l: 'mcg' },
                ]}
              />
            }
          />
          <InputRow
            label="Water added"
            value={r.bac}
            onChangeText={(v) => set('bac', v)}
            placeholder="0"
            {...focus}
            trailing={<UnitTag>mL</UnitTag>}
          />
          <InputRow
            label="Dose"
            value={r.dose}
            onChangeText={(v) => set('dose', v)}
            placeholder="0"
            {...focus}
            trailing={
              <Seg
                value={r.doseUnit}
                onChange={(v) => set('doseUnit', v)}
                options={[
                  { v: 'mcg', l: 'mcg' },
                  { v: 'mg', l: 'mg' },
                ]}
              />
            }
          />
        </InputCard>
      </Animated.View>

      {valid && fits && (
        <SaveVialButton
          onPress={() =>
            onSaveVial({ form: 'powder', label: `${r.vialSize} ${r.vialUnit}`, dose: r.dose, doseUnit: r.doseUnit, ml: mlDraw, per: dosesPerVial, bac: bacMl, syringeId: spec.id })
          }
        />
      )}
      <CostCard dosesPerVial={dosesPerVial} cost={cost} setCost={setCost} />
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
  Wolverine: [
    { n: 'BPC-157', mg: 10 },
    { n: 'TB-500', mg: 10 },
    { n: 'GHK-Cu', mg: 50 },
  ],
};

type BlendComp = { n: string; mg: string };
const BLEND_DEFAULT: { bac: string; draw: string; comps: BlendComp[] } = {
  bac: '',
  draw: '',
  comps: [
    { n: '', mg: '' },
    { n: '', mg: '' },
    { n: '', mg: '' },
    { n: '', mg: '' },
  ],
};
const blendOf = (v: Partial<typeof BLEND_DEFAULT> | null) => {
  const b = { ...BLEND_DEFAULT, ...(v ?? {}) };
  return Array.isArray(b.comps) && b.comps.length === 4 ? b : { ...b, comps: BLEND_DEFAULT.comps };
};

function BlendCalc() {
  const { colors } = useTheme();
  const { IS, LS } = useCalcStyles();
  const { userId } = useLocalUserId();
  // Opens empty. A preset chip fills the compounds; water and draw are always theirs to type.
  // Remembered per user like Powder's reconLast (C8 #30).
  const [stored, setStored] = usePersistentState<typeof BLEND_DEFAULT | null>(scopedKey('blendLast', userId), BLEND_DEFAULT);
  const { bac, draw, comps } = blendOf(stored);
  const setBac = (v: string) => setStored((prev) => ({ ...blendOf(prev), bac: v }));
  const setDraw = (v: string) => setStored((prev) => ({ ...blendOf(prev), draw: v }));
  const setComps = (next: BlendComp[] | ((c: BlendComp[]) => BlendComp[])) =>
    setStored((prev) => {
      const cur = blendOf(prev);
      return { ...cur, comps: typeof next === 'function' ? next(cur.comps) : next };
    });

  const bacN = parseNum(bac);
  const drawN = parseNum(draw);
  const valid = bacN > 0 && drawN > 0;

  const setComp = (i: number, k: 'n' | 'mg', v: string) =>
    setComps((p) => p.map((c, j) => (j === i ? { ...c, [k]: v } : c)));

  const loadPreset = (name: string) => {
    const p = BLEND_PRESETS[name];
    if (!p) return;
    haptic('light');
    const padded = [...p, ...Array(4 - p.length).fill({ n: '', mg: '' })].slice(0, 4);
    setComps(padded.map((c) => ({ n: c.n, mg: String(c.mg) })));
  };

  const filled = comps.filter((c) => c.n && parseNum(c.mg) > 0);

  return (
    <View style={{ gap: SPACE.md }}>
      {/* Quick load */}
      <Animated.View entering={stagger(0)}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Quick load</Text>
        <View style={{ flexDirection: 'row', gap: SPACE.sm, flexWrap: 'wrap' }}>
          {Object.keys(BLEND_PRESETS).map((name) => (
            <Pressable
              key={name}
              onPress={() => loadPreset(name)}
              hitSlop={6}
              style={{
                backgroundColor: 'rgba(167,139,250,0.1)',
                borderWidth: 1,
                borderColor: 'rgba(167,139,250,0.35)',
                paddingVertical: SPACE.sm,
                paddingHorizontal: SPACE.md,
                borderRadius: RADIUS.sm,
              }}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  color: colors.violet,
                  fontSize: SIZE.xs,
                  fontWeight: '700',
                  fontFamily: fonts.bold,
                  letterSpacing: 0.44,
                }}
              >
                {name}
              </Text>
            </Pressable>
          ))}
        </View>
      </Animated.View>

      {/* Vial config */}
      <View style={{ flexDirection: 'row', gap: SPACE.md }}>
        <View style={{ flex: 1 }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Bac Water (mL)</Text>
          <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP}
            maxLength={8}
            value={bac}
            onChangeText={setBac}
            placeholder="0"
            placeholderTextColor={colors.muted}
            keyboardType="decimal-pad"
            style={IS}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Draw per dose (mL)</Text>
          <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP}
            maxLength={8}
            value={draw}
            onChangeText={setDraw}
            placeholder="0"
            placeholderTextColor={colors.muted}
            keyboardType="decimal-pad"
            style={IS}
          />
        </View>
      </View>

      {/* Components */}
      <View>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Compounds in vial · up to 4</Text>
        <View style={{ gap: SPACE.sm }}>
          {comps.map((c, i) => { // index key: static list (four fixed slots)
            const mgN = parseNum(c.mg);
            const dosePerInjMcg = mgN > 0 && valid ? ((mgN * 1000) / bacN) * drawN : 0;
            const isPrimary = i === 0;
            return (
              <View
                key={i}
                style={{
                  backgroundColor: isPrimary ? colors.cardHi : colors.card,
                  borderWidth: 1,
                  borderColor: isPrimary && c.n ? colors.emLine : colors.border,
                  borderRadius: RADIUS.md,
                  paddingVertical: SPACE.md,
                  paddingHorizontal: SPACE.md,
                }}
              >
                <View style={{ flexDirection: 'row', gap: SPACE.sm, alignItems: 'center' }}>
                  <View
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: RADIUS.sm,
                      backgroundColor: isPrimary ? colors.em : colors.sub,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                      style={{
                        color: isPrimary ? '#000' : colors.muted,
                        fontSize: 10, // own geometry: number in the fixed 18pt badge
                        fontWeight: '800',
                        fontFamily: fonts.extrabold,
                      }}
                    >
                      {i + 1}
                    </Text>
                  </View>
                  <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    maxLength={80}
                    value={c.n}
                    onChangeText={(v) => setComp(i, 'n', v)}
                    placeholder={isPrimary ? 'Primary compound' : `Compound ${i + 1}`}
                    placeholderTextColor={colors.muted}
                    style={[IS, { flex: 2, fontFamily: fonts.regular, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, fontSize: SIZE.sm }]}
                  />
                  <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    maxLength={8}
                    value={c.mg}
                    onChangeText={(v) => setComp(i, 'mg', v)}
                    placeholder="mg"
                    placeholderTextColor={colors.muted}
                    keyboardType="decimal-pad"
                    style={[IS, { flex: 1, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, fontSize: SIZE.sm, fontFamily: fonts.regular }]}
                  />
                </View>
                {!!c.n && mgN > 0 && valid && (
                  <View
                    style={{
                      marginTop: SPACE.sm,
                      paddingTop: SPACE.sm,
                      borderTopWidth: 1,
                      borderTopColor: colors.sub,
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                      style={{
                        fontSize: SIZE.xs,
                        color: colors.mutedHi,
                        fontWeight: '600',
                        fontFamily: fonts.semibold,
                        letterSpacing: 0.6,
                        textTransform: 'uppercase',
                      }}
                    >
                      per draw
                    </Text>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                      style={{
                        fontSize: SIZE.sm,
                        color: isPrimary ? colors.em : colors.white,
                        fontWeight: '800',
                        fontFamily: fonts.mono,
                      }}
                    >
                      {dosePerInjMcg >= 1000
                        ? `${(dosePerInjMcg / 1000).toFixed(2)} mg`
                        : `${Math.round(dosePerInjMcg)} mcg`}
                    </Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </View>

      {filled.length > 0 && valid && (
        <Animated.View
          entering={stagger(1)}
          style={{
            backgroundColor: colors.cardHi,
            borderWidth: 1,
            borderColor: 'rgba(167,139,250,0.35)',
            borderRadius: RADIUS.lg,
            paddingVertical: SPACE.lg,
            paddingHorizontal: SPACE.lg,
          }}
        >
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
            style={{ ...TYPE.kicker, color: colors.violet, marginBottom: SPACE.sm }}
          >
            Single Injection Delivers
          </Text>
          <View style={{ gap: SPACE.sm }}>
            {filled.map((c, i) => { // index key: items have no identity (filled slots, names can repeat)
              const mgN = parseNum(c.mg);
              const mcg = ((mgN * 1000) / bacN) * drawN;
              const inMg = mcg >= 1000;
              return (
                <View
                  key={i}
                  style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
                >
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, flexShrink: 1, color: colors.text, fontWeight: '600', fontFamily: fonts.semibold }}>
                    {c.n}
                  </Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.white, fontWeight: '700', fontFamily: fonts.mono }}>
                    <AnimatedNumber
                      value={inMg ? mcg / 1000 : mcg}
                      format={(n) => (inMg ? n.toFixed(2) : Math.round(n))}
                    />
                    {inMg ? ' mg' : ' mcg'}
                  </Text>
                </View>
              );
            })}
          </View>
        </Animated.View>
      )}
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
    color: colors.white,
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
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={heroLabel}>HGH Equivalent</Text>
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
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={heroLabel}>Syringe Reading</Text>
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
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Target Dose (IU)</Text>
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
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Syringe Type</Text>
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
              U-40 has different calibration. Always match syringe type to your protocol.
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

function PremixCalc({
  cost,
  setCost,
  setPin,
  onSaveVial,
}: {
  onSaveVial: (d: VialDraft) => void;
  cost: CostInputs;
  setCost: (c: CostInputs) => void;
  setPin: (p: PinInfo | null) => void;
}) {
  const { colors } = useTheme();
  const { LS } = useCalcStyles();
  const { userId } = useLocalUserId();
  // Liquid vials get the same drawn syringe as powder ones (Alex 1.0.5), with their own remembered pick.
  const [syrId, setSyrId] = usePersistentState<string>(scopedKey('premixSyringe', userId), 'u100');
  // Opens empty: no example concentration or dose. Remembers the user's own last numbers, like
  // Powder's reconLast (C8 #30: switching mode or leaving the screen wiped them).
  const [storedP, setStoredP] = usePersistentState<typeof PREMIX_DEFAULT | null>(scopedKey('premixLast', userId), PREMIX_DEFAULT);
  const p = { ...PREMIX_DEFAULT, ...(storedP ?? {}) };
  // Functional updates read the stored value, so two quick edits never drop one.
  const setP = (next: typeof PREMIX_DEFAULT | ((cur: typeof PREMIX_DEFAULT) => typeof PREMIX_DEFAULT)) =>
    setStoredP((prev) => {
      const cur = { ...PREMIX_DEFAULT, ...(prev ?? {}) };
      return typeof next === 'function' ? next(cur) : next;
    });

  const factor = (u: string) => (u === 'mg' ? 1000 : u === 'g' ? 1000000 : 1);
  const concMcgMl = parseNum(p.conc) * factor(p.concUnit);
  const doseMcg = parseNum(p.dose) * factor(p.doseUnit);
  const mlDraw = doseMcg / concMcgMl;
  const valid = isFinite(mlDraw) && mlDraw > 0;
  const dosesPerVial =
    parseNum(p.vialSize) > 0 && mlDraw > 0 ? wholeDoses(parseNum(p.vialSize), mlDraw) : 0;
  const spec = SYRINGES.find((s) => s.id === syrId) ?? SYRINGES[0];
  const reading = valid ? readingOf(spec, mlDraw) : 0;
  const fits = reading <= spec.cap + 1e-9;
  const fit = markFit(spec, reading);

  const unitOpts = [
    { v: 'mg', l: 'mg' },
    { v: 'mcg', l: 'mcg' },
    { v: 'g', l: 'g' },
  ];

  // Pin the answer to the top while a number is being typed.
  const [typing, setTyping] = useState(false);
  usePin(
    setPin,
    typing,
    valid ? { text: fmtReading(spec, reading), unit: spec.perMl ? 'units' : 'mL', frac: Math.max(0, Math.min(1, reading / spec.cap)), over: !fits } : null,
  );
  const focus = { onFocus: () => setTyping(true), onBlur: () => setTyping(false) };

  return (
    <View style={{ gap: SPACE.md }}>
      {/* Hero */}
      <Animated.View
        entering={stagger(0)}
        style={{
          backgroundColor: colors.cardHi,
          borderWidth: 1,
          borderColor: valid && !fits ? colors.redLine : colors.emLine,
          ...heroGlow(valid && !fits ? colors.red : colors.em),
          borderRadius: RADIUS.lg,
          paddingTop: SPACE.lg,
          paddingHorizontal: 14, // own geometry: pairs with SyringeRow's -14 bleed
          paddingBottom: SPACE.md,
          alignItems: 'center',
        }}
      >
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
          style={{ ...TYPE.kicker, color: colors.em }}
        >
          Draw to
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.sm }}>
          {valid ? (
            <AnimatedNumber
              value={reading}
              format={(n) => fmtReading(spec, n)}
              style={{ fontSize: 50 /* own geometry: hero dose number, never shrinks */, fontWeight: '800', color: colors.white, fontFamily: fonts.extrabold, letterSpacing: -2 }}
            />
          ) : (
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 50 /* own geometry: hero dose number, never shrinks */, fontWeight: '800', color: colors.white, fontFamily: fonts.extrabold, letterSpacing: -2 }}>—</Text>
          )}
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontWeight: '700', color: colors.mutedHi, fontFamily: fonts.bold }}>
            {spec.perMl ? 'units' : 'mL'}
          </Text>
        </View>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.semibold, letterSpacing: 0.3, textAlign: 'center' }}>
          {valid
            ? [spec.perMl ? `${mlDraw.toFixed(3)} mL` : null, dosesPerVial > 0 ? `${dosesPerVial} ${dosesPerVial === 1 ? 'dose' : 'doses'}/vial` : null].filter(Boolean).join('  ·  ') || `on a ${spec.name} syringe`
            : `on a ${spec.name} syringe`}
        </Text>

        <View style={{ width: '100%', marginTop: SPACE.xs }}>
          <SyringeSVG spec={spec} mlDraw={valid ? mlDraw : 0} />
        </View>

        {valid && !fits && (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.red, fontFamily: fonts.semibold, fontWeight: '600', marginTop: SPACE.xs, textAlign: 'center' }}>
            More than this syringe holds. Pick a bigger one.
          </Text>
        )}
        {valid && fits && !fit.on && (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.amber, fontFamily: fonts.semibold, fontWeight: '600', marginTop: SPACE.xs, textAlign: 'center' }}>
            Falls between the {fit.lo} and {fit.hi} marks.
          </Text>
        )}
        {spec.dif && (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.amber, fontFamily: fonts.semibold, fontWeight: '600', marginTop: SPACE.xs, textAlign: 'center' }}>
            U-40 marks are a different scale from U-100. Match the syringe in your hand.
          </Text>
        )}

        <SyringeRow mlDraw={mlDraw} valid={valid} value={spec.id} onChange={setSyrId} />
      </Animated.View>

      {/* Inputs: one card, common premixed vials in its header */}
      <Animated.View entering={stagger(1)}>
        <InputCard
          header={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingLeft: SPACE.md, paddingTop: SPACE.sm, paddingBottom: SPACE.xs }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...LS, marginBottom: 0 }}>Common</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                style={{ flex: 1 }}
                contentContainerStyle={{ gap: SPACE.sm, paddingRight: SPACE.md }}
              >
                {PREMIX_QUICK.map((q) => (
                  <Pressable
                    key={q.l}
                    onPress={() => {
                      haptic('light');
                      setP((cur) => ({ ...cur, conc: q.conc, concUnit: q.concUnit, vialSize: q.vialSize }));
                    }}
                    hitSlop={6}
                    style={{
                      backgroundColor: 'rgba(34,211,238,0.08)',
                      borderWidth: 1,
                      borderColor: 'rgba(34,211,238,0.3)',
                      paddingVertical: SPACE.sm,
                      paddingHorizontal: SPACE.md,
                      borderRadius: RADIUS.sm,
                    }}
                  >
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.cyan, fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.44 }}>
                      {q.l}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          }
        >
          <InputRow
            first
            label="Strength per mL"
            value={p.conc}
            placeholder="0"
            onChangeText={(v) => setP({ ...p, conc: v })}
            {...focus}
            trailingWidth={124}
            trailing={<Seg value={p.concUnit} onChange={(v) => setP({ ...p, concUnit: v })} options={unitOpts} />}
          />
          <InputRow
            label="Dose"
            value={p.dose}
            placeholder="0"
            onChangeText={(v) => setP({ ...p, dose: v })}
            {...focus}
            trailingWidth={124}
            trailing={<Seg value={p.doseUnit} onChange={(v) => setP({ ...p, doseUnit: v })} options={unitOpts} />}
          />
          <InputRow
            label="Vial size"
            value={p.vialSize}
            placeholder="0"
            onChangeText={(v) => setP({ ...p, vialSize: v })}
            {...focus}
            trailingWidth={124}
            trailing={<UnitTag>mL</UnitTag>}
          />
        </InputCard>
      </Animated.View>

      {valid && dosesPerVial > 0 && (
        <SaveVialButton
          onPress={() =>
            onSaveVial({ form: 'liquid', label: `${p.conc} ${p.concUnit}/mL · ${p.vialSize} mL`, dose: p.dose, doseUnit: p.doseUnit, ml: mlDraw, per: dosesPerVial, syringeId: spec.id })
          }
        />
      )}
      <CostCard dosesPerVial={dosesPerVial} cost={cost} setCost={setCost} />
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

export default function CalcScreen() {
  const { colors } = useTheme();
  const { LS } = useCalcStyles();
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
  const [presets, setPresets] = usePersistentState<Preset[]>(scopedKey('reconPresets', userId), []);
  const [cost, setCost] = usePersistentState<CostInputs>(scopedKey('calcCost', userId), COST_DEFAULT);
  // The answer pinned over the page while a number is being typed.
  const [pin, setPin] = useState<PinInfo | null>(null);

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
                color: colors.white,
                fontFamily: fonts.extrabold,
                letterSpacing: -0.7,
              }}
            >
              Calculator
            </Text>
          </View>

          <View style={{ marginBottom: SPACE.md }}>
            <Seg
              value={tab}
              onChange={(v) => goTab(v as Tab)}
              options={[
                { v: 'calc', l: 'Calculate' },
                { v: 'vials', l: vials.length ? `My vials · ${vials.length}` : 'My vials' },
              ]}
            />
          </View>

          {tab === 'vials' ? (
            <MyVials onAddVial={() => goTab('calc')} />
          ) : (
            <>
              <View style={{ marginBottom: SPACE.md, flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...LS, marginBottom: 0 }}>Vial</Text>
                <View style={{ flex: 1 }}>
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
                  setPin={setPin}
                  onSaveVial={setVialDraft}
                />
              )}
              {mode === 'premix' && <PremixCalc cost={cost} setCost={setCost} setPin={setPin} onSaveVial={setVialDraft} />}
              {mode === 'blend' && <BlendCalc />}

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
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowTitle, fontSize: SIZE.sm, color: colors.white, flex: 1 }}>Quick convert</Text>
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
        {pin && tab === 'calc' && <PinnedAnswer pin={pin} />}
        {vialDraft && (
          <SaveVialSheet
            draft={vialDraft}
            onClose={() => setVialDraft(null)}
            onSave={(v, spares) => {
              addVial(v, spares);
              // Saving a vial saves its recipe too, so the next vial is one tap.
              if (v.form === 'powder') {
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
