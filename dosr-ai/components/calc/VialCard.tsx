// The calculator as ONE card (his design kit, 12-26). Three boxes to fill, one answer, and a drawing that follows
// them: the vial fills as water goes in, the plunger stops at the mark to draw to. That is all a first-timer sees.
// Everything else waits in two rows that open in place: water + the working, and the syringe in your hand.
// Powder, Liquid, Blend and the Dose card all use this one card; the sums are lib/vialMath.ts.
import React, { useId, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { Pressable } from '../Pressable';
import { AppTextInput, FocusBox } from '../Input';
import { Icon } from '../Icon';
import { useOnAccent } from '../nutrition/kit';
import { KitArt } from './KitArt';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, mixColor, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { MOTION } from '../../lib/motion';
import { haptic } from '../../lib/haptics';
import { decimalInput, parseNum } from '../../lib/numericField';
import { usePersistentState } from '../../lib/storage';
import { scopedKey, useLocalUserId } from '../../lib/localUserId';
import { SYRINGES, fmtReading, markName, syringeOf, withMarks, type SyringeSpec } from '../../lib/syringes';
import { doseUnitFor, plain, solveVial, vialSteps, waterChoices, type Field, type VialAnswer, type VialInputs } from '../../lib/vialMath';
import { CAP_STEEL, SYRINGE_ZERO, scaleLength, scaleNumbers, syringeBody, syringePlunger, vialArt } from '../../lib/vialArt';

/** The syringe the user holds, and its marks. Remembered per account; `key` keeps Powder's and Liquid's own picks. */
export function useSyringe(key: 'reconSyringe' | 'premixSyringe') {
  const { userId } = useLocalUserId();
  const [id, setId] = usePersistentState<string>(scopedKey(key, userId), 'u100');
  const [marks, setMarks] = usePersistentState<Record<string, number> | null>(scopedKey('syringeMarks', userId), null);
  const base = syringeOf(id);
  const spec = useMemo(() => withMarks(base, marks?.[base.id]), [base, marks]);
  return { spec, setId, setStep: (step: number) => setMarks((m) => ({ ...m, [base.id]: step })) };
}
export type SyringePick = ReturnType<typeof useSyringe>;

// The drawing's own space: his 390-wide canvas, cropped to the card's inside.
const VX = 16;
const VY = 84;
const VW = 358;
const VH = 152;
const K = 0.255; // the syringe's scale on it
const SY = 169;

function Drawing({ q, spec, a }: { q: VialInputs; spec: SyringeSpec; a: VialAnswer }) {
  const { colors } = useTheme();
  const ns = useId().replace(/[^0-9a-z]/gi, '');
  const tint = colors.em;
  const L = scaleLength(spec);
  const x0 = 115 + (602 - L) * 0.108;
  const shown = a.code === 'ok' || a.code === 'between';
  const x = x0 + (SYRINGE_ZERO + L * (shown ? a.frac : 0)) * K;

  const water = parseNum(q.volume);
  const wet = q.form === 'liquid' || water > 0;
  const holds = [3, 5, 10, 20, 30].find((v) => water <= v) ?? water;
  const level = q.form === 'liquid' ? 0.85 : water > 0 ? Math.max(0.12, water / holds) : 0;
  const vial = useMemo(() => vialArt({ tint, level, sealed: !wet, powder: !wet, cap: mixColor(tint, CAP_STEEL, 0.6) }), [tint, level, wet]);
  const body = useMemo(() => syringeBody(spec, tint), [spec, tint]);
  const plunger = useMemo(() => syringePlunger(spec, tint, shown ? a.frac : 0, shown), [spec, tint, shown, a.frac]);

  const guide = mixColor(tint, colors.card, 0.35);
  const leader = (d: string, c: string) => <Path d={d} stroke={c} strokeWidth={1.4} strokeLinecap="round" strokeDasharray="1 4.3" fill="none" />;
  const low = spec.id === '5ml' ? 5 : spec.id === '3ml' ? 3 : 0;
  return (
    <View style={{ width: '100%', aspectRatio: VW / VH }} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Svg width="100%" height="100%" viewBox={`${VX} ${VY} ${VW} ${VH}`}>
        {leader('M83 84V91L72 105', guide)}
        <Circle cx={72} cy={105} r={2} fill={tint} />
        {leader('M72 218L83 232V236', guide)}
        <Circle cx={72} cy={218} r={2} fill={tint} />
        {shown && (
          <G>
            {leader(`M248 84V94L${x} 121V126`, tint)}
            <Circle cx={x} cy={126} r={2} fill={tint} />
            {leader(`M${x} ${192 + low}V${198 + low}L248 227V236`, guide)}
          </G>
        )}
        <G transform="translate(40 101) scale(0.32)"><KitArt shape={vial} ns={`${ns}v`} /></G>
        <G transform={`translate(${x0} ${SY}) scale(${K})`}>
          <KitArt shape={body.back} ns={`${ns}b`} />
          <KitArt shape={plunger} ns={`${ns}p`} />
          <KitArt shape={body.front} ns={`${ns}f`} />
        </G>
        {scaleNumbers(spec).map((n) => (
          <SvgText key={n.text} x={x0 + (SYRINGE_ZERO + n.at * L) * K} y={144} fontSize={11.6 /* own geometry: viewBox scale numbers */} fontFamily={fonts.semibold} fill={colors.ink} textAnchor="middle">{n.text}</SvgText>
        ))}
        <SvgText x={x0 + SYRINGE_ZERO * K - 14} y={144} fontSize={10.5 /* own geometry: viewBox */} fontFamily={fonts.medium} fill={colors.mutedHi} textAnchor="end">{spec.perMl ? 'units' : 'mL'}</SvgText>
      </Svg>
    </View>
  );
}

type BoxRef = React.ComponentRef<typeof AppTextInput>;
type BoxProps = { label: string; value: string; unit: string; units?: string[]; onUnit?: (u: string) => void; onChange: (v: string) => void; optional?: boolean; flex: number; input: React.RefObject<BoxRef | null> };
function Box({ label, value, unit, units, onUnit, onChange, optional, flex, input }: BoxProps) {
  const { colors } = useTheme();
  const can = !!units && !!onUnit && (units.length > 1 || !units.includes(unit));
  return (
    <FocusBox style={{ flex, minWidth: 0, minHeight: 66, borderRadius: RADIUS.md, borderWidth: 1, borderColor: colors.borderHi, backgroundColor: colors.bg }}>
      <Pressable feel="none" accessible={false} onPress={() => input.current?.focus()} style={{ flex: 1, paddingHorizontal: SPACE.md, paddingTop: SPACE.sm, paddingBottom: SPACE.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ flex: 1, fontSize: SIZE.sm, fontFamily: fonts.medium, color: colors.mutedHi }}>{label}</Text>
          <Icon name="edit" size={12} color={colors.em} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <AppTextInput
            ref={input}
            focusRing={false}
            accessibilityLabel={`${label}, ${unit}`}
            value={value}
            onChangeText={(t) => onChange(decimalInput(t))}
            keyboardType="decimal-pad"
            maxLength={8}
            selectTextOnFocus
            placeholder={optional ? 'Optional' : 'Set'}
            placeholderTextColor={optional ? colors.mutedHi : colors.em}
            style={{ flex: 1, minWidth: 0, height: 34 /* own geometry: one line of xl */, padding: 0, fontSize: value ? SIZE.xl : SIZE.md, fontFamily: value ? fonts.bold : fonts.semibold, color: colors.ink, letterSpacing: value ? -0.6 : 0 }}
          />
          <Pressable
            feel={can ? undefined : 'none'}
            onPress={() => { if (!can) { input.current?.focus(); return; } haptic('light'); onUnit!(units![(units!.indexOf(unit) + 1) % units!.length]); }}
            hitSlop={{ top: 12, bottom: 12, left: 8, right: 12 }}
            accessibilityRole={can ? 'button' : 'text'}
            accessibilityLabel={can ? `Unit ${unit}. Tap to switch` : unit}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: can ? colors.em : colors.mutedHi, textDecorationLine: can ? 'underline' : 'none' }}>{unit}</Text>
          </Pressable>
        </View>
      </Pressable>
    </FocusBox>
  );
}

const NEXT = { powder: { amount: 'What’s in the vial?', volume: 'How much water?', dose: 'What’s your dose?' }, liquid: { amount: 'Strength on the label?', volume: '', dose: 'What’s your dose?' } } as const;
const PROBLEM: Partial<Record<VialAnswer['code'], string>> = {
  units: 'IU and mg don’t convert. Match the units.',
  empty: 'That’s more than the vial holds.',
  over: 'Too much for this syringe. Pick a bigger one.',
  tiny: 'Too small to read on this syringe.',
};

/** The answer, top right: the mark to draw to, or the one thing still missing. */
function Answer({ q, spec, a, onNext }: { q: VialInputs; spec: SyringeSpec; a: VialAnswer; onNext: (f: Field) => void }) {
  const { colors } = useTheme();
  const ink = useOnAccent();
  const shown = a.code === 'ok' || a.code === 'between';
  const bad = !shown && a.code !== 'missing';
  const next = a.next;
  const n = fmtReading(spec, a.reading);
  const unit = spec.perMl ? (n === '1' ? 'unit' : 'units') : 'mL';
  const box = { flex: 1, minHeight: 66, borderRadius: RADIUS.md, borderWidth: 1, paddingHorizontal: SPACE.md, paddingTop: SPACE.sm, paddingBottom: SPACE.xs } as const;
  if (!shown)
    return (
      <Pressable
        disabled={!next}
        onPress={() => next && onNext(next)}
        accessibilityRole={next ? 'button' : 'text'}
        accessibilityLiveRegion="polite"
        style={{ ...box, borderColor: bad ? colors.amberLine : colors.emLine, backgroundColor: bad ? colors.card : colors.emDim }}
      >
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: bad ? colors.amber : colors.em }}>{bad ? 'Check this' : 'Next'}</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 17, fontFamily: fonts.semibold, color: colors.ink, marginTop: 2 }}>{bad ? PROBLEM[a.code] : NEXT[q.form][next!]}</Text>
      </Pressable>
    );
  return (
    <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`Draw to ${n} ${unit}${spec.perMl ? `, ${plain(a.ml)} mL` : ''}, on a ${spec.name} syringe`} style={{ ...box, borderColor: colors.em, backgroundColor: colors.em }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: SPACE.sm }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: ink }}>Draw to</Text>
        {spec.perMl ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ flexShrink: 1, fontSize: SIZE.sm, fontFamily: fonts.semibold, color: ink }}>{`${plain(a.ml)} mL`}</Text> : null}
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontSize: SIZE.xxl, lineHeight: 34, fontFamily: fonts.extrabold, letterSpacing: -0.9, color: ink }}>
        {`${n} ${unit}`}
        {spec.perMl ? <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, letterSpacing: 0 }}>{`  U-${spec.perMl}`}</Text> : null}
      </Text>
    </View>
  );
}

function Row({ icon, title, side, open, onPress, children }: { icon: 'droplet' | 'vial'; title: string; side?: string; open: boolean; onPress: () => void; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ borderRadius: RADIUS.md, borderWidth: 1, borderColor: open ? colors.emLine : colors.border, backgroundColor: open ? colors.emDim : colors.card }}>
      <Pressable feel="dim" onPress={() => { haptic('light'); onPress(); }} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingHorizontal: SPACE.md }}>
        <Icon name={icon} size={16} color={colors.em} />
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ flex: 1, fontSize: SIZE.md, fontFamily: fonts.semibold, color: colors.ink }}>{title}</Text>
        {side ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.medium, color: colors.mutedHi }}>{side}</Text> : null}
        <Icon name={open ? 'chevU' : 'chevD'} size={14} color={colors.mutedHi} />
      </Pressable>
      {open ? <Animated.View entering={FadeIn.duration(MOTION.duration.fast)} style={{ paddingHorizontal: SPACE.md, paddingBottom: SPACE.md, gap: SPACE.md }}>{children}</Animated.View> : null}
    </View>
  );
}

/** A full-width switch in the dose colour. */
export function Pick<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const { colors } = useTheme();
  const ink = useOnAccent();
  return (
    <View style={{ flexDirection: 'row', gap: SPACE.xs, padding: SPACE.xs, borderRadius: RADIUS.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg }}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable key={o.id} onPress={() => { haptic('light'); onChange(o.id); }} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: RADIUS.sm, backgroundColor: on ? colors.em : 'transparent' }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: on ? ink : colors.mutedHi }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Small({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.medium, color: colors.mutedHi }}>{children}</Text>;
}

/** Which syringe is in your hand: its scale, its size, its marks. */
function SyringeRow({ syr, ml, open, onPress }: { syr: SyringePick; ml: number; open: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const s = syr.spec;
  const family = s.perMl === 100 ? 'u100' : s.perMl === 40 ? 'u40' : 'ml';
  const same = SYRINGES.filter((x) => x.perMl === s.perMl).sort((a, b) => a.cap - b.cap);
  const marks = [s.step, s.alt].sort((a, b) => a - b);
  const size = (x: SyringeSpec) => x.cap / (x.perMl ?? 1);
  return (
    <Row icon="vial" title={s.perMl ? s.name : `${s.name} syringe`} side={`${markName(s)} lines`} open={open} onPress={onPress}>
      <Pick
        options={[{ id: 'u100', label: 'U-100' }, { id: 'u40', label: 'U-40' }, { id: 'ml', label: 'mL only' }]}
        value={family}
        onChange={(f) => { if (f !== family) syr.setId(f === 'ml' ? '1ml' : f); }}
      />
      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
        {same.map((x, i) => {
          const on = x.id === s.id;
          const fits = !(ml > size(x) + 1e-9);
          const w = 30 + i * 11;
          return (
            <Pressable key={x.id} onPress={() => { haptic('light'); syr.setId(x.id); }} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${x.name} syringe${fits ? '' : ', too small for this dose'}`} style={{ flex: 1, minHeight: 60, alignItems: 'center', justifyContent: 'center', gap: SPACE.xs, borderRadius: RADIUS.md, borderWidth: on ? 2 : 1, borderColor: on ? colors.em : colors.borderHi, backgroundColor: colors.bg }}>
              <Svg width={w + 22} height={14} viewBox={`0 0 ${w + 22} 14`} opacity={fits ? 1 : 0.4}>
                <Path d={`M1 7H9M${w + 9} 7H${w + 18}M${w + 18} 3V11M${w + 9} 1V13`} stroke={on ? colors.em : colors.mutedHi} strokeWidth={1.4} strokeLinecap="round" />
                <Rect x={9} y={3} width={w} height={8} rx={1.5} fill="none" stroke={on ? colors.em : colors.mutedHi} strokeWidth={1.4} />
              </Svg>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: fits ? colors.ink : colors.muted }}>{`${size(x)} mL`}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={{ gap: SPACE.sm }}>
        <Small>Each small line is worth</Small>
        <Pick options={marks.map((m) => ({ id: String(m), label: s.perMl ? `${m} ${m > 1 ? 'units' : 'unit'}` : `${m} mL` }))} value={String(s.step)} onChange={(m) => syr.setStep(Number(m))} />
      </View>
      {s.dif ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 18, fontFamily: fonts.semibold, color: colors.amber }}>U-40 marks are not U-100 marks. Match the syringe in your hand.</Text> : null}
    </Row>
  );
}

export function VialCard({ q, patch, syr, amountLabel, doseLabel = 'Dose', amountUnits, plain: bare }: {
  q: VialInputs;
  patch: (p: Partial<VialInputs>) => void;
  syr: SyringePick;
  /** Blend: the first box names its compound. */
  amountLabel?: string;
  doseLabel?: string;
  amountUnits?: string[];
  /** Inside the Dose card, which is already a card. */
  plain?: boolean;
}) {
  const { colors } = useTheme();
  const { spec } = syr;
  const [open, setOpen] = useState<'mix' | 'syringe' | null>(null);
  const amount = useRef<BoxRef>(null);
  const volume = useRef<BoxRef>(null);
  const dose = useRef<BoxRef>(null);
  // The mass unit the dose had before the vial went to IU: cycling back must not turn 2.5 mg into 2.5 mcg.
  const massUnit = useRef<string | null>(null);
  const powder = q.form === 'powder';
  const a = solveVial(q, spec);
  const waters = powder ? waterChoices(q, spec) : [];
  const steps = vialSteps(q, spec);
  const toggle = (k: 'mix' | 'syringe') => setOpen((o) => (o === k ? null : k));
  const mass = amountUnits ?? (powder ? ['mg', 'mcg', 'IU'] : ['mg', 'mcg', 'g', 'IU']);
  const doseUnits = q.amountUnit === 'IU' ? ['IU'] : powder ? ['mcg', 'mg'] : ['mg', 'mcg', 'g'];
  const finer = spec.alt < spec.step && a.code === 'between' ? withMarks(spec, spec.alt) : null;
  const fixes = !!finer && solveVial(q, finer).code === 'ok';

  return (
    <View style={bare ? { alignSelf: 'stretch', gap: SPACE.sm } : { gap: SPACE.sm, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, padding: SPACE.md }}>
      <View>
        <View style={{ flexDirection: 'row', gap: SPACE.md }}>
          <Box
            flex={150} input={amount} label={amountLabel ?? (powder ? 'In the vial' : 'Strength')}
            value={q.amount} unit={powder ? q.amountUnit : `${q.amountUnit}/mL`} units={powder ? mass : mass.map((u) => `${u}/mL`)}
            onChange={(v) => patch({ amount: v })}
            onUnit={(u) => { const amountUnit = u.replace('/mL', ''); if (q.doseUnit !== 'IU') massUnit.current = q.doseUnit; patch({ amountUnit, doseUnit: amountUnit !== 'IU' && q.doseUnit === 'IU' && massUnit.current ? massUnit.current : doseUnitFor(amountUnit, q.doseUnit) }); }}
          />
          <View style={{ flex: 208, minWidth: 0 }}><Answer q={q} spec={spec} a={a} onNext={(f) => { haptic('light'); if (f === 'volume' && waters.length) setOpen('mix'); (f === 'amount' ? amount : f === 'volume' ? volume : dose).current?.focus(); }} /></View>
        </View>
        <Drawing q={q} spec={spec} a={a} />
        <View style={{ flexDirection: 'row', gap: SPACE.md }}>
          <Box flex={150} input={volume} label={powder ? 'Water' : 'Vial size'} value={q.volume} unit="mL" optional={!powder} onChange={(v) => patch({ volume: v })} />
          <Box flex={208} input={dose} label={doseLabel} value={q.dose} unit={q.doseUnit} units={doseUnits} onChange={(v) => patch({ dose: v })} onUnit={(u) => patch({ doseUnit: u })} />
        </View>
      </View>

      {a.code === 'between' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: SPACE.sm }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: colors.amber }}>{`Between the ${a.lo} and ${a.hi} lines.`}</Text>
          {fixes ? (
            <Pressable onPress={() => { haptic('light'); syr.setStep(spec.alt); }} hitSlop={12} accessibilityRole="button">
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: colors.em, textDecorationLine: 'underline' }}>{`Mine has ${markName(spec, spec.alt)} lines`}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <Row
        icon="droplet"
        title={a.doses > 0 ? `${a.doses} ${a.doses === 1 ? 'dose' : 'doses'} in the vial` : powder ? 'How much water?' : 'Show the math'}
        side={powder && a.perMl > 0 ? `${plain(a.perMl, 2)} ${q.amountUnit}/mL` : undefined}
        open={open === 'mix'}
        onPress={() => toggle('mix')}
      >
        {powder ? (
          waters.length ? (
            <View style={{ gap: SPACE.sm }}>
              <Small>Water that lands your dose on an easy line</Small>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
                {waters.map((w) => {
                  const on = parseNum(q.volume) === Number(w.water);
                  return (
                    <Pressable key={w.water} onPress={() => { haptic('light'); patch({ volume: w.water }); }} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${w.water} mL of water, draw to ${w.mark}`} style={{ flexGrow: 1, flexBasis: '45%', minHeight: 52, justifyContent: 'center', paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, borderWidth: on ? 2 : 1, borderColor: on ? colors.em : colors.borderHi, backgroundColor: colors.bg }}>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.bold, color: colors.ink }}>{`${w.water} mL`}</Text>
                      <Small>{`draw to ${w.mark}`}</Small>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : parseNum(q.amount) > 0 && parseNum(q.dose) > 0 ? null : (
            <Small>Fill in the vial and your dose to see how much water makes it easy to read.</Small>
          )
        ) : null}
        {steps.length ? (
          <View style={{ gap: SPACE.xs }}>
            {steps.map((t) => (
              <Text key={t} maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 19, fontFamily: fonts.mono, color: colors.text }}>{t}</Text>
            ))}
          </View>
        ) : powder ? null : <Small>Fill in the strength and your dose to see every step.</Small>}
      </Row>
      <SyringeRow syr={syr} ml={a.ml} open={open === 'syringe'} onPress={() => toggle('syringe')} />
    </View>
  );
}
