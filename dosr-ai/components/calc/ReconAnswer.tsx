// The powder calculator's answer: the drawing, what to draw to, and the syringe row, with its maths.
// Moved out of app/more/calc.tsx unchanged (D5) so the calculator page and the Dose card share one of each.
import React from 'react';
import { ScrollView, Text } from 'react-native';
import { Pressable } from '../Pressable';
import { SYRINGES, fmtReading, readingOf, type SyringeSpec } from '../SyringeBody';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { parseNum } from '../../lib/numericField';
import { wholeDoses } from '../../lib/vials';
import { Bench } from './Bench';

export type ReconInputs = { vialSize: string; vialUnit: string; bac: string; dose: string; doseUnit: string };
// Opens empty: nothing pre-filled, and no dose the user didn't type (Fernando 11-18; CLAUDE.md rules).
// Someone who used it before gets their own last numbers back (reconLast).
export const RECON_DEFAULT: ReconInputs = { vialSize: '', vialUnit: 'mg', bac: '', dose: '', doseUnit: 'mcg' };

// Whether a reading lands on a printed mark, and if not, which two it falls between.
export function markFit(s: SyringeSpec, v: number): { on: true } | { on: false; lo: string; hi: string } {
  const k = v / s.step;
  if (Math.abs(k - Math.round(k)) < 0.1) return { on: true };
  const dec = s.perMl ? 0 : 2;
  return { on: false, lo: (Math.floor(k) * s.step).toFixed(dec), hi: (Math.ceil(k) * s.step).toFixed(dec) };
}

// Every syringe in one swipeable row, each showing what it would read.
// Ones too small for the dose fade, but can still be picked.
// Memoised (audit C8 #24): it reads only mlDraw / valid / value, so a keystroke elsewhere
// (cost, label) no longer redraws all seven chips.
export const SyringeRow = React.memo(function SyringeRow({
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
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.ink, fontWeight: '700', fontFamily: fonts.mono, marginTop: 1 }}>
              {valid ? `${fmtReading(s, v)} ${s.perMl ? 'u' : 'mL'}` : '—'}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
});

export function reconMath(r: ReconInputs, syrId: string) {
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
  return { vialMcg, doseMcg, bacMl, valid, concPerMl, mlDraw, dosesPerVial, spec, reading, fits, fit };
}

export function ReconAnswer({ r, syrId, set, setSyrId, onTyping }: {
  r: ReconInputs;
  syrId: string;
  set: (k: keyof ReconInputs, v: string) => void;
  setSyrId: (id: string) => void;
  onTyping?: (on: boolean) => void;
}) {
  const { colors } = useTheme();
  const { bacMl, valid, concPerMl, mlDraw, dosesPerVial, spec, fits, fit } = reconMath(r, syrId);
  return (
    <>
        <Bench
          spec={spec}
          mlDraw={mlDraw}
          onTyping={onTyping}
          vial={{
            form: 'powder',
            // Sealed powder until water goes in; then mixed, the liquid level showing the water.
            taken: bacMl > 0 ? 100 - Math.round(100 * Math.min(1, 0.35 + bacMl / 5)) : 0,
            opened: bacMl > 0 ? 'mixed' : null,
          }}
          tags={{
            vial: { label: 'Vial', value: r.vialSize, unit: r.vialUnit, units: ['mg', 'mcg'], onChange: (v) => set('vialSize', v), onUnit: (u) => set('vialUnit', u) },
            liquid: { label: 'Water', value: r.bac, unit: 'mL', onChange: (v) => set('bac', v) },
            dose: { label: 'Dose', value: r.dose, unit: r.doseUnit, units: ['mcg', 'mg'], onChange: (v) => set('dose', v), onUnit: (u) => set('doseUnit', u) },
          }}
        />
        {valid && (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.mutedHi, fontFamily: fonts.mono, textAlign: 'center', marginTop: SPACE.sm }}>
            {[spec.perMl ? `${mlDraw.toFixed(3)} mL` : null, `${(concPerMl / 1000).toFixed(2)} mg/mL`, `${dosesPerVial} ${dosesPerVial === 1 ? 'dose' : 'doses'}/vial`].filter(Boolean).join('  ·  ')}
          </Text>
        )}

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
    </>
  );
}
