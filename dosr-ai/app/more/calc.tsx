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
import Svg, { ClipPath, Defs, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH, heroGlow } from '../../lib/depth';
import { fonts, TYPE } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { MOTION } from '../../lib/motion';
import { usePersistentState } from '../../lib/storage';
import { scopedKey, useLocalUserId } from '../../lib/localUserId';
import { Icon, type IconName } from '../../components/Icon';
import { AnimatedNumber } from '../../components/AnimatedNumber';

// Stagger helper for top-level calculator sections. Small delays so the whole
// reveal lands in well under ~400ms.
const stagger = (i: number) => FadeInDown.duration(360).delay(i * 55);

// Shared label / input styles — the web build's calcLS / calcIS.
function useCalcStyles() {
  const { colors } = useTheme();
  const IS = {
    width: '100%' as const,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 9,
    paddingVertical: 11,
    paddingHorizontal: 13,
    color: colors.white,
    fontSize: 13,
    fontFamily: fonts.mono,
    fontWeight: '500' as const,
  };
  // The app-wide kicker style (lib/theme.ts TYPE), so labels match every other screen.
  const LS = { ...TYPE.kicker, color: colors.mutedHi, marginBottom: 6 };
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
        gap: 3,
        backgroundColor: colors.bg,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 9,
        padding: 3,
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
              borderRadius: 6,
              paddingVertical: 11,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text
              style={{
                fontSize: 12,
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
// `step` is the smallest mark; `mid` and `label` count steps between the longer
// and the numbered marks.
type SyringeSpec = {
  id: string;
  name: string;
  detail: string;
  perMl: number | null; // units per mL; null = a plain mL-scale syringe
  cap: number; // full scale, in units (or mL)
  step: number;
  mid?: number;
  label: number;
  dif?: boolean;
};

const SYRINGES: SyringeSpec[] = [
  { id: 'u100', name: 'U-100 · 1 mL', detail: '100 units', perMl: 100, cap: 100, step: 2, label: 5 },
  { id: 'u50', name: 'U-100 · 0.5 mL', detail: '50 units', perMl: 100, cap: 50, step: 1, mid: 5, label: 10 },
  { id: 'u30', name: 'U-100 · 0.3 mL', detail: '30 units', perMl: 100, cap: 30, step: 1, mid: 5, label: 5 },
  { id: 'u40', name: 'U-40 · 1 mL', detail: '40 units', perMl: 40, cap: 40, step: 1, mid: 5, label: 10, dif: true },
  { id: '1ml', name: '1 mL', detail: '0.01 mL marks', perMl: null, cap: 1, step: 0.01, mid: 5, label: 10 },
  { id: '3ml', name: '3 mL', detail: '0.1 mL marks', perMl: null, cap: 3, step: 0.1, label: 5 },
  { id: '5ml', name: '5 mL', detail: '0.2 mL marks', perMl: null, cap: 5, step: 0.2, label: 5 },
];

// What the barrel reads for a draw of `ml`: units on an insulin syringe, mL otherwise.
const readingOf = (s: SyringeSpec, ml: number) => (s.perMl ? ml * s.perMl : ml);

function fmtReading(s: SyringeSpec, v: number) {
  if (!s.perMl) return v.toFixed(2);
  const whole = Math.round(v);
  return Math.abs(v - whole) < 0.05 ? String(whole) : v.toFixed(1);
}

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
// 0.5 mL syringes one unit is about 6 px on a phone. Cap colour follows the
// real code: orange for U-100 insulin syringes, red for U-40.
const SY = { L: 66, R: 292, top: 40, bot: 76 }; // scale ends and barrel edges
const SY_MID = (SY.top + SY.bot) / 2;
const SY_SHIFT = 66; // the syringe sits under the lens
const LENS = { w: 168, h: 82, cy: 46, zoom: 2.6 };
const INK = '#000';
const OUTLINE = 2.2;

function capColor(s: SyringeSpec) {
  if (!s.perMl) return '#52525b';
  return s.perMl === 40 ? '#dc2626' : '#f97316';
}

// Finger-grip wings at the back of the barrel.
const wingsPath = (() => {
  const x = SY.R + 7;
  const t = SY.top - 16;
  const b = SY.bot + 16;
  return `M${x} ${t + 6} Q${x} ${t} ${x + 5} ${t} H${x + 8} V${b} H${x + 5} Q${x} ${b} ${x} ${b - 6} Z`;
})();

// Everything in the syringe's own coordinates. Drawn twice: once full size,
// once magnified inside the lens.
function SyringeBody({ spec, frac, over, fill }: { spec: SyringeSpec; frac: number; over: boolean; fill: string }) {
  const steps = Math.round(spec.cap / spec.step);
  const fx = SY.L + frac * (SY.R - SY.L);
  const rod = 316 + frac * 30;
  const cap = capColor(spec);
  const h = SY.bot - SY.top;
  return (
    <G>
      {/* Solid shadow, offset down-right */}
      <G transform="translate(3 3)">
        <Rect x={61} y={SY.top} width={SY.R - 53} height={h} rx={7} fill={INK} />
        <Rect x={50} y={SY_MID - 10} width={11} height={20} rx={3} fill={INK} />
        <Path d={wingsPath} fill={INK} />
        <Rect x={rod} y={SY.top - 4} width={7} height={h + 8} rx={3.5} fill={INK} />
      </G>
      {/* Needle, hub, cap-colour collar */}
      <Path d={`M3 ${SY_MID + 1} L9 ${SY_MID - 1} H44 V${SY_MID + 1} Z`} fill="#d4d4d8" stroke={INK} strokeWidth={1} />
      <Rect x={42} y={SY_MID - 4.5} width={9} height={9} rx={1.5} fill="#71717a" stroke={INK} strokeWidth={OUTLINE} />
      <Rect x={50} y={SY_MID - 10} width={11} height={20} rx={3} fill={cap} stroke={INK} strokeWidth={OUTLINE} />
      {/* Barrel and liquid */}
      <Rect x={61} y={SY.top} width={SY.R - 53} height={h} rx={7} fill="#2d2d36" stroke={INK} strokeWidth={OUTLINE} />
      {frac > 0 && <Rect x={SY.L - 1} y={SY.top + 3} width={fx - SY.L + 1} height={h - 6} rx={3} fill={over ? '#ef4444' : fill} />}
      {/* Plunger rod and thumb press */}
      <Rect x={fx + 15} y={SY_MID - 5} width={rod - fx - 15} height={10} fill="#52525b" stroke={INK} strokeWidth={OUTLINE} />
      <Line x1={fx + 15} y1={SY_MID} x2={rod} y2={SY_MID} stroke="#3f3f46" strokeWidth={1.4} />
      <Rect x={rod} y={SY.top - 4} width={7} height={h + 8} rx={3.5} fill="#a1a1aa" stroke={INK} strokeWidth={OUTLINE} />
      {/* Ribbed rubber stopper; its white front edge is the reading line */}
      <Rect x={fx} y={SY.top + 2} width={15} height={h - 4} rx={3} fill="#18181b" stroke={INK} strokeWidth={OUTLINE} />
      <Line x1={fx + 5} y1={SY.top + 3.5} x2={fx + 5} y2={SY.bot - 3.5} stroke="#3f3f46" strokeWidth={1.3} />
      <Line x1={fx + 10} y1={SY.top + 3.5} x2={fx + 10} y2={SY.bot - 3.5} stroke="#3f3f46" strokeWidth={1.3} />
      <Line x1={fx} y1={SY.top + 2} x2={fx} y2={SY.bot - 2} stroke="#ffffff" strokeWidth={2.4} />
      <Path d={wingsPath} fill="#a1a1aa" stroke={INK} strokeWidth={OUTLINE} />
      {/* Printed scale, last: it's on the outside of the barrel */}
      {Array.from({ length: steps + 1 }, (_, i) => {
        const x = SY.L + (i / steps) * (SY.R - SY.L);
        const big = i % spec.label === 0;
        const mid = !big && spec.mid !== undefined && i % spec.mid === 0;
        const v = i * spec.step;
        return (
          <G key={i}>
            <Line x1={x} y1={SY.top + 1} x2={x} y2={SY.top + (big ? 14 : mid ? 10 : 6.5)} stroke="#fafafa" strokeWidth={big ? 1.6 : 1} />
            {/* A number under the stopper's edge would be cut in half; the readout shows it. */}
            {big && Math.abs(x - fx) > 8 && (
              <SvgText x={x} y={SY.top + 25} fontSize={9} fill="#fafafa" fontFamily={fonts.mono} textAnchor="middle">
                {spec.perMl ? String(Math.round(v)) : String(parseFloat(v.toFixed(2)))}
              </SvgText>
            )}
          </G>
        );
      })}
    </G>
  );
}

function SyringeSVG({ spec, mlDraw }: { spec: SyringeSpec; mlDraw: number }) {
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

  return (
    <View style={{ width: '100%', aspectRatio: 360 / 182 }}>
      <Svg viewBox="0 0 360 182" width="100%" height="100%">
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
              x={fx}
              y={SY.bot + SY_SHIFT + 24}
              fontSize={13}
              fill={colors.em}
              fontFamily={fonts.mono}
              textAnchor="middle"
            >
              {`${fmtReading(spec, reading)} ${spec.perMl ? 'u' : 'mL'}`}
            </SvgText>
          </>
        )}
      </Svg>
    </View>
  );
}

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
        gap: 8,
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: colors.sub,
      }}
    >
      <Text style={{ flex: 1, fontSize: 13, fontWeight: '600', color: colors.text, fontFamily: fonts.bold }} numberOfLines={1}>
        {label}
      </Text>
      <TextInput
        keyboardType="decimal-pad"
        placeholderTextColor={colors.muted}
        {...input}
        style={[IS, { width: 84, textAlign: 'right', fontSize: 15, paddingVertical: 9, paddingHorizontal: 10 }]}
      />
      <View style={{ width: trailingWidth }}>{trailing}</View>
    </View>
  );
}

// A fixed unit next to an input ("mL"), sized like a Seg.
function UnitTag({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Text style={{ color: colors.mutedHi, fontSize: 13, fontWeight: '600', fontFamily: fonts.regular, paddingLeft: 10 }}>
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
        borderRadius: 14,
        paddingVertical: 4,
      }}
    >
      {header}
      {children}
    </View>
  );
}

// Every syringe in one swipeable row, each showing what it would read.
// Ones too small for the dose fade, but can still be picked.
function SyringeRow({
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
      style={{ alignSelf: 'stretch', marginHorizontal: -14, marginTop: 10 }}
      contentContainerStyle={{ gap: 6, paddingHorizontal: 14 }}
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
              borderRadius: 8,
              paddingVertical: 6,
              paddingHorizontal: 10,
              opacity: !ok && valid && !sel ? 0.55 : 1,
            }}
          >
            <Text
              style={{
                fontSize: 10.5,
                fontWeight: '700',
                fontFamily: fonts.bold,
                color: sel ? colors.em : s.dif ? colors.amber : colors.mutedHi,
              }}
            >
              {s.name}
            </Text>
            <Text style={{ fontSize: 12.5, color: colors.white, fontWeight: '700', fontFamily: fonts.mono, marginTop: 1 }}>
              {valid ? `${fmtReading(s, v)} ${s.perMl ? 'u' : 'mL'}` : '—'}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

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
        top: 8,
        left: 16,
        right: 16,
        zIndex: 5,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: colors.cardHi,
        borderWidth: 1,
        borderColor: pin.over ? colors.redLine : colors.emLine,
        ...heroGlow(pin.over ? colors.red : colors.em),
        borderRadius: 14,
        paddingVertical: 10,
        paddingHorizontal: 14,
      }}
    >
      <Text style={{ fontSize: 10, color: colors.em, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 1.2, textTransform: 'uppercase' }}>
        Draw to
      </Text>
      <Text style={{ fontSize: 28, fontWeight: '800', color: colors.white, fontFamily: fonts.bold, letterSpacing: -1 }}>
        {pin.text}
        <Text style={{ fontSize: 13, color: colors.mutedHi, letterSpacing: 0 }}> {pin.unit}</Text>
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
const COST_DEFAULT: CostInputs = { price: '', perWeek: '7', cycleWeeks: '8' };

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
  const price = parseFloat(cost.price);
  const dosesPerWeek = parseFloat(cost.perWeek);
  const cycleWeeks = parseFloat(cost.cycleWeeks);
  const valid = price > 0 && dosesPerVial > 0;
  const costPerDose = valid ? price / dosesPerVial : 0;
  const costPerWeek = dosesPerWeek > 0 ? costPerDose * dosesPerWeek : 0;
  const costPerMonth = costPerWeek * 4.33;
  const costPerCycle = cycleWeeks > 0 ? costPerWeek * cycleWeeks : 0;
  const daysPerVial = dosesPerVial > 0 && dosesPerWeek > 0 ? dosesPerVial / (dosesPerWeek / 7) : 0;
  const inputStyle = [IS, { paddingVertical: 9, paddingHorizontal: 10 }];

  const stats = [
    { l: 'Per dose', v: `$${costPerDose.toFixed(2)}`, c: colors.white },
    { l: 'Per month', v: `$${costPerMonth.toFixed(0)}`, c: colors.em },
    { l: 'Per week', v: `$${costPerWeek.toFixed(2)}`, c: colors.cyan },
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
        borderRadius: 14,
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
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14, paddingHorizontal: 14 }}
      >
        <Icon name="chart" size={14} color={colors.em} />
        <Text style={{ ...TYPE.rowTitle, color: colors.white, flex: 1 }}>Cost</Text>
        {open ? (
          dosesPerVial > 0 && (
            <Text style={{ fontSize: 11, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
              {dosesPerVial} doses/vial
              {daysPerVial > 0 ? ` · lasts ${Math.round(daysPerVial)}d` : ''}
            </Text>
          )
        ) : valid ? (
          <Text style={{ fontSize: 13, color: colors.white, fontFamily: fonts.mono, fontWeight: '700' }}>
            ${costPerDose.toFixed(2)}
            <Text style={{ color: colors.mutedHi, fontWeight: '600' }}> /dose  </Text>
            <Text style={{ color: colors.em }}>${costPerMonth.toFixed(0)}</Text>
            <Text style={{ color: colors.mutedHi, fontWeight: '600' }}> /mo</Text>
          </Text>
        ) : (
          <Text style={{ fontSize: 12, color: colors.em, fontFamily: fonts.bold, fontWeight: '700' }}>Add vial price</Text>
        )}
        <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
          <Icon name="chevR" size={13} color={colors.muted} />
        </View>
      </Pressable>
      {open && (
        <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 12 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1.2 }}>
              <Text style={LS}>Vial price $</Text>
              <TextInput
                value={cost.price}
                onChangeText={(v) => setCost({ ...cost, price: v })}
                placeholder="45"
                placeholderTextColor={colors.muted}
                keyboardType="decimal-pad"
                style={inputStyle}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={LS}>Doses/wk</Text>
              <TextInput
                value={cost.perWeek}
                onChangeText={(v) => setCost({ ...cost, perWeek: v })}
                placeholderTextColor={colors.muted}
                keyboardType="decimal-pad"
                style={inputStyle}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={LS}>Cycle wks</Text>
              <TextInput
                value={cost.cycleWeeks}
                onChangeText={(v) => setCost({ ...cost, cycleWeeks: v })}
                placeholderTextColor={colors.muted}
                keyboardType="decimal-pad"
                style={inputStyle}
              />
            </View>
          </View>
          {valid ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
              {stats.map((s) => (
                <View
                  key={s.l}
                  style={{
                    flexGrow: 1,
                    flexBasis: '45%',
                    backgroundColor: colors.bg,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 10,
                    paddingVertical: 9,
                    paddingHorizontal: 11,
                  }}
                >
                  <Text style={{ ...LS, marginBottom: 2 }}>{s.l}</Text>
                  <Text style={{ fontSize: 17, fontWeight: '800', color: s.c, fontFamily: fonts.bold, letterSpacing: -0.3 }}>{s.v}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={{ fontSize: 11.5, color: colors.mutedHi, fontFamily: fonts.regular, lineHeight: 16 }}>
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
  vialSize: string;
  vialUnit: string;
  bac: string;
  dose: string;
  doseUnit: string;
};

type ReconInputs = Omit<Preset, 'name'>;
const RECON_DEFAULT: ReconInputs = { vialSize: '10', vialUnit: 'mg', bac: '2', dose: '250', doseUnit: 'mcg' };

function ReconCalc({
  userId,
  presets,
  savePreset,
  deletePreset,
  cost,
  setCost,
  setPin,
}: {
  userId: string;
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
  const [r, setR] = usePersistentState<ReconInputs>(scopedKey('reconLast', userId), RECON_DEFAULT);
  const [syrId, setSyrId] = usePersistentState<string>(scopedKey('reconSyringe', userId), 'u100');
  const [name, setName] = useState('');
  const [showSave, setShowSave] = useState(false);
  const set = (k: keyof ReconInputs, v: string) => setR({ ...r, [k]: v });

  const vialMcg = parseFloat(r.vialSize) * (r.vialUnit === 'mg' ? 1000 : 1);
  const doseMcg = parseFloat(r.dose) * (r.doseUnit === 'mg' ? 1000 : 1);
  const bacMl = parseFloat(r.bac);
  const valid = vialMcg > 0 && doseMcg > 0 && bacMl > 0;
  const concPerMl = valid ? vialMcg / bacMl : 0;
  const mlDraw = valid ? doseMcg / concPerMl : 0;
  const dosesPerVial = valid ? Math.floor(vialMcg / doseMcg) : 0;

  const spec = SYRINGES.find((s) => s.id === syrId) ?? SYRINGES[0];
  const reading = readingOf(spec, mlDraw);
  const fits = reading <= spec.cap + 1e-9;
  const fit = markFit(spec, reading);
  const bigNum = { fontSize: 54, fontWeight: '800' as const, color: colors.white, fontFamily: fonts.bold, letterSpacing: -2 };

  const chip = (sel: boolean) => ({
    backgroundColor: sel ? colors.emDim : colors.card,
    borderWidth: 1,
    borderColor: sel ? colors.emLine : colors.border,
    borderRadius: 9,
    paddingVertical: 8,
    paddingLeft: 11,
    paddingRight: 8,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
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
    <View style={{ gap: 12 }}>
      {/* The answer, first: the mark to draw to on the syringe in your hand */}
      <Animated.View
        entering={stagger(0)}
        style={{
          backgroundColor: colors.cardHi,
          borderWidth: 1,
          borderColor: valid && !fits ? colors.redLine : colors.emLine,
          // The screen's hero: the answer glows, red when it won't fit.
          ...heroGlow(valid && !fits ? colors.red : colors.em),
          borderRadius: 16,
          paddingTop: 14,
          paddingHorizontal: 14,
          paddingBottom: 12,
          alignItems: 'center',
        }}
      >
        <Text
          style={{
            fontSize: 10,
            color: colors.em,
            fontWeight: '700',
            fontFamily: fonts.bold,
            letterSpacing: 1.2,
            textTransform: 'uppercase',
          }}
        >
          Draw to
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
          {valid ? (
            <AnimatedNumber value={reading} format={(n) => fmtReading(spec, n)} style={bigNum} />
          ) : (
            <Text style={bigNum}>—</Text>
          )}
          <Text style={{ fontSize: 18, fontWeight: '700', color: colors.mutedHi, fontFamily: fonts.bold }}>
            {spec.perMl ? 'units' : 'mL'}
          </Text>
        </View>
        <Text style={{ fontSize: 12, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.regular, letterSpacing: 0.3, textAlign: 'center' }}>
          {valid
            ? [spec.perMl ? `${mlDraw.toFixed(3)} mL` : null, `${(concPerMl / 1000).toFixed(2)} mg/mL`, `${dosesPerVial} doses/vial`]
                .filter(Boolean)
                .join('  ·  ')
            : `on a ${spec.name} syringe`}
        </Text>

        <View style={{ width: '100%', marginTop: 4 }}>
          <SyringeSVG spec={spec} mlDraw={mlDraw} />
        </View>

        {valid && !fits && (
          <Text style={{ fontSize: 11.5, color: colors.red, fontFamily: fonts.regular, fontWeight: '600', marginTop: 4, textAlign: 'center' }}>
            More than this syringe holds. Pick a bigger one.
          </Text>
        )}
        {valid && fits && !fit.on && (
          <Text style={{ fontSize: 11.5, color: colors.amber, fontFamily: fonts.regular, fontWeight: '600', marginTop: 4, textAlign: 'center' }}>
            Falls between the {fit.lo} and {fit.hi} marks.
          </Text>
        )}
        {spec.dif && (
          <Text style={{ fontSize: 11, color: colors.amber, fontFamily: fonts.regular, fontWeight: '600', marginTop: 4, textAlign: 'center' }}>
            U-40 marks are a different scale from U-100. Match the syringe in your hand.
          </Text>
        )}

        <SyringeRow mlDraw={mlDraw} valid={valid} value={spec.id} onChange={setSyrId} />
      </Animated.View>

      {/* Inputs: one card, presets in its header */}
      <Animated.View entering={stagger(1)}>
        <InputCard
          header={
            <View style={{ paddingTop: 6, paddingBottom: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 12 }}>
                <Text style={{ ...LS, marginBottom: 0 }}>Your vial</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  style={{ flex: 1 }}
                  contentContainerStyle={{ gap: 6, paddingRight: 12 }}
                >
                  {presets.map((p, i) => (
                    <Pressable
                      key={i}
                      onPress={() => {
                        haptic('light');
                        setR({ vialSize: p.vialSize, vialUnit: p.vialUnit, bac: p.bac, dose: p.dose, doseUnit: p.doseUnit });
                      }}
                      style={chip(false)}
                    >
                      <Text style={{ fontSize: 12, color: colors.white, fontWeight: '700', fontFamily: fonts.bold }}>{p.name}</Text>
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
                    <Text style={{ fontSize: 12, color: colors.em, fontWeight: '700', fontFamily: fonts.bold, paddingRight: 4 }}>
                      Save
                    </Text>
                  </Pressable>
                </ScrollView>
              </View>
              {showSave && (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, paddingHorizontal: 12 }}>
                  <TextInput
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
                      paddingHorizontal: 18,
                      borderRadius: 9,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ color: name && valid ? '#000' : colors.muted, fontSize: 14, fontWeight: '800', fontFamily: fonts.bold }}>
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
            placeholder="10"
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
            placeholder="2"
            {...focus}
            trailing={<UnitTag>mL</UnitTag>}
          />
          <InputRow
            label="Dose"
            value={r.dose}
            onChangeText={(v) => set('dose', v)}
            placeholder="250"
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

function BlendCalc() {
  const { colors } = useTheme();
  const { IS, LS } = useCalcStyles();
  const [bac, setBac] = useState('3');
  const [draw, setDraw] = useState('0.2');
  const [comps, setComps] = useState([
    { n: 'GHK-Cu', mg: '50' },
    { n: 'BPC-157', mg: '10' },
    { n: 'TB-500', mg: '10' },
    { n: '', mg: '' },
  ]);

  const bacN = parseFloat(bac);
  const drawN = parseFloat(draw);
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

  const filled = comps.filter((c) => c.n && parseFloat(c.mg) > 0);

  return (
    <View style={{ gap: 12 }}>
      {/* Quick load */}
      <Animated.View entering={stagger(0)}>
        <Text style={LS}>Quick load</Text>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          {Object.keys(BLEND_PRESETS).map((name) => (
            <Pressable
              key={name}
              onPress={() => loadPreset(name)}
              hitSlop={6}
              style={{
                backgroundColor: 'rgba(167,139,250,0.1)',
                borderWidth: 1,
                borderColor: 'rgba(167,139,250,0.35)',
                paddingVertical: 9,
                paddingHorizontal: 12,
                borderRadius: 8,
              }}
            >
              <Text
                style={{
                  color: colors.violet,
                  fontSize: 11,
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
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={LS}>Bac Water (mL)</Text>
          <TextInput
            value={bac}
            onChangeText={setBac}
            placeholder="3"
            placeholderTextColor={colors.muted}
            keyboardType="decimal-pad"
            style={IS}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={LS}>Draw per dose (mL)</Text>
          <TextInput
            value={draw}
            onChangeText={setDraw}
            placeholder="0.2"
            placeholderTextColor={colors.muted}
            keyboardType="decimal-pad"
            style={IS}
          />
        </View>
      </View>

      {/* Components */}
      <View>
        <Text style={LS}>Compounds in vial · up to 4</Text>
        <View style={{ gap: 7 }}>
          {comps.map((c, i) => {
            const mgN = parseFloat(c.mg);
            const dosePerInjMcg = mgN > 0 && valid ? ((mgN * 1000) / bacN) * drawN : 0;
            const isPrimary = i === 0;
            return (
              <View
                key={i}
                style={{
                  backgroundColor: isPrimary ? colors.cardHi : colors.card,
                  borderWidth: 1,
                  borderColor: isPrimary && c.n ? colors.emLine : colors.border,
                  borderRadius: 11,
                  paddingVertical: 10,
                  paddingHorizontal: 11,
                }}
              >
                <View style={{ flexDirection: 'row', gap: 7, alignItems: 'center' }}>
                  <View
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: 6,
                      backgroundColor: isPrimary ? colors.em : colors.sub,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text
                      style={{
                        color: isPrimary ? '#000' : colors.muted,
                        fontSize: 10,
                        fontWeight: '800',
                        fontFamily: fonts.bold,
                      }}
                    >
                      {i + 1}
                    </Text>
                  </View>
                  <TextInput
                    value={c.n}
                    onChangeText={(v) => setComp(i, 'n', v)}
                    placeholder={isPrimary ? 'Primary compound' : `Compound ${i + 1}`}
                    placeholderTextColor={colors.muted}
                    style={[IS, { flex: 2, fontFamily: fonts.regular, paddingVertical: 8, paddingHorizontal: 10, fontSize: 12.5 }]}
                  />
                  <TextInput
                    value={c.mg}
                    onChangeText={(v) => setComp(i, 'mg', v)}
                    placeholder="mg"
                    placeholderTextColor={colors.muted}
                    keyboardType="decimal-pad"
                    style={[IS, { flex: 1, paddingVertical: 8, paddingHorizontal: 10, fontSize: 12.5 }]}
                  />
                </View>
                {!!c.n && mgN > 0 && valid && (
                  <View
                    style={{
                      marginTop: 7,
                      paddingTop: 7,
                      borderTopWidth: 1,
                      borderTopColor: colors.sub,
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 10,
                        color: colors.mutedHi,
                        fontWeight: '600',
                        fontFamily: fonts.regular,
                        letterSpacing: 0.6,
                        textTransform: 'uppercase',
                      }}
                    >
                      per draw
                    </Text>
                    <Text
                      style={{
                        fontSize: 13,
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
            borderRadius: 14,
            paddingVertical: 14,
            paddingHorizontal: 16,
          }}
        >
          <Text
            style={{
              fontSize: 10,
              color: colors.violet,
              fontWeight: '700',
              fontFamily: fonts.bold,
              letterSpacing: 1.2,
              textTransform: 'uppercase',
              marginBottom: 8,
            }}
          >
            Single Injection Delivers
          </Text>
          <View style={{ gap: 6 }}>
            {filled.map((c, i) => {
              const mgN = parseFloat(c.mg);
              const mcg = ((mgN * 1000) / bacN) * drawN;
              const inMg = mcg >= 1000;
              return (
                <View
                  key={i}
                  style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
                >
                  <Text style={{ fontSize: 12.5, color: colors.text, fontWeight: '600', fontFamily: fonts.regular }}>
                    {c.n}
                  </Text>
                  <Text style={{ fontSize: 13, color: colors.white, fontWeight: '700', fontFamily: fonts.mono }}>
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
  const [m, setM] = useState({ val: '5', from: 'mg', to: 'mcg' });
  const [hgh, setHgh] = useState({ val: '4', from: 'iu' });
  const [hcg, setHcg] = useState({ vialIU: '5000', bac: '1', dose: '500' });
  const [ins, setIns] = useState({ ml: '0.25', syr: 'u100' });

  const massResult =
    m.val && MASS_CONV[m.from] && MASS_CONV[m.to]
      ? (parseFloat(m.val) * MASS_CONV[m.from]) / MASS_CONV[m.to]
      : null;
  const hghMg = hgh.from === 'iu' ? parseFloat(hgh.val) * 0.333 : parseFloat(hgh.val) / 0.333;
  const hcgConcPerMl = parseFloat(hcg.vialIU) / parseFloat(hcg.bac);
  const hcgMl = parseFloat(hcg.dose) / hcgConcPerMl;
  const insMl = parseFloat(ins.ml);
  const insUnits = ins.syr === 'u40' ? insMl * 40 : insMl * 100;

  const MODES = [
    { id: 'mass', l: 'Mass' },
    { id: 'hgh', l: 'HGH' },
    { id: 'hcg', l: 'HCG' },
    { id: 'insulin', l: 'Syringe' },
  ];
  const massUnits = Object.keys(MASS_CONV).map((k) => ({ v: k, l: k }));

  const heroLabel = {
    fontSize: 10,
    color: colors.em,
    fontWeight: '700' as const,
    fontFamily: fonts.bold,
    letterSpacing: 1.2,
    textTransform: 'uppercase' as const,
    marginBottom: 6,
  };
  const heroSub = {
    fontSize: 12,
    color: colors.mutedHi,
    marginTop: 6,
    fontWeight: '600' as const,
    fontFamily: fonts.regular,
    letterSpacing: 0.72,
  };
  const bigNum = (size: number) => ({
    fontSize: size,
    fontWeight: '800' as const,
    color: colors.white,
    fontFamily: fonts.bold,
    letterSpacing: -0.03 * size,
    textAlign: 'center' as const,
  });

  return (
    <View style={{ gap: 12 }}>
      {/* Mode tabs */}
      <Animated.View
        entering={stagger(0)}
        style={{
          flexDirection: 'row',
          gap: 5,
          backgroundColor: colors.card,
          ...CARD_DEPTH,
          padding: 4,
          borderRadius: 11,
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
                borderRadius: 8,
                paddingVertical: 9,
                alignItems: 'center',
              }}
            >
              <Text
                style={{
                  fontSize: 10.5,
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
          borderRadius: 16,
          paddingVertical: 22,
          paddingHorizontal: 16,
          alignItems: 'center',
        }}
      >
        {mode === 'mass' && (
          <>
            <Text style={heroLabel}>Result</Text>
            {massResult !== null ? (
              <AnimatedNumber
                value={massResult}
                format={(n) => n.toLocaleString(undefined, { maximumFractionDigits: 6 })}
                style={bigNum(42)}
              />
            ) : (
              <Text style={bigNum(42)}>—</Text>
            )}
            <Text style={heroSub}>{m.to}</Text>
          </>
        )}
        {mode === 'hgh' && (
          <>
            <Text style={heroLabel}>HGH Equivalent</Text>
            <Text style={bigNum(38)}>
              {isFinite(hghMg) ? (
                <AnimatedNumber value={hghMg} format={(n) => n.toFixed(2)} />
              ) : (
                '—'
              )}
              <Text style={{ fontSize: 18, color: colors.mutedHi }}>
                {' '}
                {hgh.from === 'iu' ? 'mg' : 'IU'}
              </Text>
            </Text>
            <Text style={{ fontSize: 11, color: colors.mutedHi, marginTop: 8, fontFamily: fonts.regular, fontWeight: '500' }}>
              Standard: 1 IU ≈ 0.333 mg somatropin
            </Text>
          </>
        )}
        {mode === 'hcg' && (
          <>
            <Text style={heroLabel}>Draw for {hcg.dose} IU</Text>
            {isFinite(hcgMl) ? (
              <AnimatedNumber value={hcgMl} format={(n) => n.toFixed(3)} style={bigNum(42)} />
            ) : (
              <Text style={bigNum(42)}>—</Text>
            )}
            <Text style={heroSub}>mL</Text>
            {isFinite(hcgConcPerMl) && (
              <Text style={{ fontSize: 11, color: colors.em, marginTop: 8, fontWeight: '600', fontFamily: fonts.regular }}>
                <AnimatedNumber value={hcgConcPerMl} /> IU/mL ·{' '}
                <AnimatedNumber value={hcgMl * 100} /> units on U-100
              </Text>
            )}
          </>
        )}
        {mode === 'insulin' && (
          <>
            <Text style={heroLabel}>Syringe Reading</Text>
            {isFinite(insUnits) ? (
              <AnimatedNumber
                value={insUnits}
                format={(n) => n.toFixed(insUnits < 10 ? 2 : 1)}
                style={bigNum(50)}
              />
            ) : (
              <Text style={bigNum(50)}>—</Text>
            )}
            <Text style={heroSub}>units</Text>
          </>
        )}
      </Animated.View>

      {/* Inputs */}
      {mode === 'mass' && (
        <>
          <View>
            <Text style={LS}>Value</Text>
            <TextInput
              value={m.val}
              onChangeText={(v) => setM({ ...m, val: v })}
              keyboardType="decimal-pad"
              placeholderTextColor={colors.muted}
              style={IS}
            />
          </View>
          <View>
            <Text style={LS}>From</Text>
            <Seg value={m.from} onChange={(v) => setM({ ...m, from: v })} options={massUnits} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Pressable
              onPress={() => setM({ val: String(massResult ?? ''), from: m.to, to: m.from })}
              style={{
                width: 40,
                height: 40,
                borderRadius: 9,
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
              <Text style={LS}>To</Text>
              <Seg value={m.to} onChange={(v) => setM({ ...m, to: v })} options={massUnits} />
            </View>
          </View>
        </>
      )}

      {mode === 'hgh' && (
        <>
          <View>
            <Text style={LS}>Value</Text>
            <TextInput
              value={hgh.val}
              onChangeText={(v) => setHgh({ ...hgh, val: v })}
              keyboardType="decimal-pad"
              placeholderTextColor={colors.muted}
              style={IS}
            />
          </View>
          <View>
            <Text style={LS}>Convert from</Text>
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
            <Text style={LS}>Vial Strength (IU)</Text>
            <TextInput
              value={hcg.vialIU}
              onChangeText={(v) => setHcg({ ...hcg, vialIU: v })}
              keyboardType="decimal-pad"
              placeholderTextColor={colors.muted}
              style={IS}
            />
          </View>
          <View>
            <Text style={LS}>Bac Water (mL)</Text>
            <TextInput
              value={hcg.bac}
              onChangeText={(v) => setHcg({ ...hcg, bac: v })}
              keyboardType="decimal-pad"
              placeholderTextColor={colors.muted}
              style={IS}
            />
          </View>
          <View>
            <Text style={LS}>Target Dose (IU)</Text>
            <TextInput
              value={hcg.dose}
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
            <Text style={LS}>Volume (mL)</Text>
            <TextInput
              value={ins.ml}
              onChangeText={(v) => setIns({ ...ins, ml: v })}
              keyboardType="decimal-pad"
              placeholderTextColor={colors.muted}
              style={IS}
            />
          </View>
          <View>
            <Text style={LS}>Syringe Type</Text>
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
              borderRadius: 10,
              paddingVertical: 10,
              paddingHorizontal: 12,
              flexDirection: 'row',
              gap: 9,
              alignItems: 'flex-start',
            }}
          >
            <Icon name="warn" size={14} color={colors.amber} />
            <Text
              style={{ flex: 1, fontSize: 11, color: colors.amber, fontFamily: fonts.regular, fontWeight: '500', lineHeight: 15.4 }}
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
const PREMIX_QUICK = [
  { l: 'Lipo-C', conc: '250', concUnit: 'mg', dose: '500', doseUnit: 'mg', vialSize: '30' },
  { l: 'Lipo-B12', conc: '5', concUnit: 'mg', dose: '1', doseUnit: 'mg', vialSize: '30' },
  { l: 'Test Cyp 200', conc: '200', concUnit: 'mg', dose: '100', doseUnit: 'mg', vialSize: '10' },
  { l: 'Test E 250', conc: '250', concUnit: 'mg', dose: '125', doseUnit: 'mg', vialSize: '10' },
  { l: 'Mounjaro 5mg', conc: '5', concUnit: 'mg', dose: '2.5', doseUnit: 'mg', vialSize: '3' },
];

function PremixCalc({
  cost,
  setCost,
  setPin,
}: {
  cost: CostInputs;
  setCost: (c: CostInputs) => void;
  setPin: (p: PinInfo | null) => void;
}) {
  const { colors } = useTheme();
  const { LS } = useCalcStyles();
  const [p, setP] = useState({
    conc: '250',
    concUnit: 'mg',
    dose: '500',
    doseUnit: 'mg',
    vialSize: '10',
  });

  const factor = (u: string) => (u === 'mg' ? 1000 : u === 'g' ? 1000000 : 1);
  const concMcgMl = parseFloat(p.conc) * factor(p.concUnit);
  const doseMcg = parseFloat(p.dose) * factor(p.doseUnit);
  const mlDraw = doseMcg / concMcgMl;
  const valid = isFinite(mlDraw) && mlDraw > 0;
  const dosesPerVial =
    parseFloat(p.vialSize) > 0 && mlDraw > 0 ? Math.floor(parseFloat(p.vialSize) / mlDraw) : 0;

  const unitOpts = [
    { v: 'mg', l: 'mg' },
    { v: 'mcg', l: 'mcg' },
    { v: 'g', l: 'g' },
  ];

  // Pin the answer to the top while a number is being typed.
  const [typing, setTyping] = useState(false);
  usePin(setPin, typing, valid ? { text: mlDraw.toFixed(3), unit: 'mL', over: false } : null);
  const focus = { onFocus: () => setTyping(true), onBlur: () => setTyping(false) };

  return (
    <View style={{ gap: 12 }}>
      {/* Hero */}
      <Animated.View
        entering={stagger(0)}
        style={{
          backgroundColor: colors.cardHi,
          borderWidth: 1,
          borderColor: colors.emLine,
          ...heroGlow(colors.em),
          borderRadius: 16,
          paddingTop: 16,
          paddingHorizontal: 16,
          paddingBottom: 14,
          alignItems: 'center',
        }}
      >
        <Text
          style={{
            fontSize: 10,
            color: colors.em,
            fontWeight: '700',
            fontFamily: fonts.bold,
            letterSpacing: 1.2,
            textTransform: 'uppercase',
            marginBottom: 4,
          }}
        >
          Draw Volume
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
          {valid ? (
            <AnimatedNumber
              value={mlDraw}
              format={(n) => n.toFixed(3)}
              style={{ fontSize: 50, fontWeight: '800', color: colors.white, fontFamily: fonts.bold, letterSpacing: -2 }}
            />
          ) : (
            <Text style={{ fontSize: 50, fontWeight: '800', color: colors.white, fontFamily: fonts.bold, letterSpacing: -2 }}>—</Text>
          )}
          <Text style={{ fontSize: 18, fontWeight: '700', color: colors.mutedHi, fontFamily: fonts.bold }}>mL</Text>
        </View>
        {valid && (
          <Text style={{ fontSize: 12, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.regular, letterSpacing: 0.3, textAlign: 'center' }}>
            {(mlDraw * 100).toFixed(1)} u on a U-100
            {dosesPerVial > 0 ? `  ·  ${dosesPerVial} doses/vial` : ''}
          </Text>
        )}
      </Animated.View>

      {/* Inputs: one card, common premixed vials in its header */}
      <Animated.View entering={stagger(1)}>
        <InputCard
          header={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 12, paddingTop: 6, paddingBottom: 4 }}>
              <Text style={{ ...LS, marginBottom: 0 }}>Common</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                style={{ flex: 1 }}
                contentContainerStyle={{ gap: 6, paddingRight: 12 }}
              >
                {PREMIX_QUICK.map((q) => (
                  <Pressable
                    key={q.l}
                    onPress={() => {
                      haptic('light');
                      setP({ conc: q.conc, concUnit: q.concUnit, dose: q.dose, doseUnit: q.doseUnit, vialSize: q.vialSize });
                    }}
                    hitSlop={6}
                    style={{
                      backgroundColor: 'rgba(34,211,238,0.08)',
                      borderWidth: 1,
                      borderColor: 'rgba(34,211,238,0.3)',
                      paddingVertical: 7,
                      paddingHorizontal: 11,
                      borderRadius: 8,
                    }}
                  >
                    <Text style={{ color: colors.cyan, fontSize: 11, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.44 }}>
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
            onChangeText={(v) => setP({ ...p, conc: v })}
            {...focus}
            trailingWidth={124}
            trailing={<Seg value={p.concUnit} onChange={(v) => setP({ ...p, concUnit: v })} options={unitOpts} />}
          />
          <InputRow
            label="Dose"
            value={p.dose}
            onChangeText={(v) => setP({ ...p, dose: v })}
            {...focus}
            trailingWidth={124}
            trailing={<Seg value={p.doseUnit} onChange={(v) => setP({ ...p, doseUnit: v })} options={unitOpts} />}
          />
          <InputRow
            label="Vial size"
            value={p.vialSize}
            onChangeText={(v) => setP({ ...p, vialSize: v })}
            {...focus}
            trailingWidth={124}
            trailing={<UnitTag>mL</UnitTag>}
          />
        </InputCard>
      </Animated.View>

      <CostCard dosesPerVial={dosesPerVial} cost={cost} setCost={setCost} />
    </View>
  );
}

// ── Shell ──────────────────────────────────────────────────────────────────
// One calculator, not five tabs: "Powder vial" (Reconstitution) and "Liquid
// vial" (Premixed) up top, named for what's in your hand, Cost built into both, Blend and Convert under
// More tools. The old side-scrolling strip hid Cost at the far end.
type Mode = 'recon' | 'premix' | 'blend' | 'convert';

const MORE_TOOLS: { id: Mode; l: string; d: string; ic: IconName }[] = [
  { id: 'blend', l: 'Blend', d: 'Several compounds in one vial', ic: 'flask' },
  { id: 'convert', l: 'Convert', d: 'mg ↔ mcg, IU, mL ↔ units', ic: 'calc' },
];

export default function CalcScreen() {
  const { colors } = useTheme();
  const { LS } = useCalcStyles();
  const router = useRouter();
  const scrollRef = useRef<ScrollView>(null);
  const [mode, setMode] = useState<Mode>('recon');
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
  const tool = MORE_TOOLS.find((t) => t.id === mode);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 138 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <Pressable
              onPress={() => (tool ? go('recon') : router.back())}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={tool ? 'Back to calculator' : 'Go back'}
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                backgroundColor: colors.sub,
                borderWidth: 1,
                borderColor: colors.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="chevL" size={16} color={colors.muted} strokeWidth={2} />
            </Pressable>
            <View>
              {tool && (
                <Text
                  style={{
                    fontSize: 11,
                    color: colors.mutedHi,
                    fontWeight: '600',
                    fontFamily: fonts.bold,
                    letterSpacing: 1.1,
                    textTransform: 'uppercase',
                  }}
                >
                  Calculator
                </Text>
              )}
              <Text
                style={{
                  fontSize: 24,
                  fontWeight: '800',
                  color: colors.white,
                  fontFamily: fonts.bold,
                  letterSpacing: -0.7,
                }}
              >
                {tool ? tool.l : 'Calculator'}
              </Text>
            </View>
          </View>

          {!tool && (
            <View style={{ marginBottom: 12 }}>
              <Seg
                value={mode}
                onChange={(v) => go(v as Mode)}
                options={[
                  { v: 'recon', l: 'Powder vial' },
                  { v: 'premix', l: 'Liquid vial' },
                ]}
              />
            </View>
          )}

          {mode === 'recon' && (
            <ReconCalc
              userId={userId}
              presets={presets}
              savePreset={(p) => setPresets((s) => [...s, p])}
              deletePreset={(i) => setPresets((s) => s.filter((_, j) => j !== i))}
              cost={cost}
              setCost={setCost}
              setPin={setPin}
            />
          )}
          {mode === 'premix' && <PremixCalc cost={cost} setCost={setCost} setPin={setPin} />}
          {mode === 'blend' && <BlendCalc />}
          {mode === 'convert' && <ConvertCalc />}

          {/* More tools, one line */}
          {!tool && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 }}>
              <Text style={{ ...LS, marginBottom: 0, flex: 1 }}>More tools</Text>
              {MORE_TOOLS.map((t) => (
                <Pressable
                  key={t.id}
                  onPress={() => go(t.id)}
                  accessibilityLabel={`${t.l}: ${t.d}`}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    backgroundColor: colors.card,
                    ...CARD_DEPTH,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 10,
                    paddingVertical: 9,
                    paddingHorizontal: 12,
                  }}
                >
                  <Icon name={t.ic} size={13} color={colors.em} />
                  <Text style={{ ...TYPE.rowTitle, fontSize: 13, color: colors.white }}>{t.l}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </ScrollView>
        {pin && <PinnedAnswer pin={pin} />}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
