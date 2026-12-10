// The calculator as ONE picture (E34 lab, his pick A; built E37): the real SyringeBody and VialGlyph
// on a bench, with the three inputs floating around them as dashed leader-line labels, the way a school
// science diagram names its parts. Tap a label, type, and the drawing redraws: the powder cake turns to
// liquid once water goes in, the barrel fills as the dose is set, and "Draw to" reads off the stopper.
// The syringe lies across the card, needle at the upright vial. (A tilted, needle-up-into-an-upside-down-
// vial version was tried 12-10: the barrel numbers shrank and slanted and the labels collided, so flat.)
// Powder and Liquid both use it; the caller computes the draw and hands over the three labels.
import React, { useEffect, useState } from 'react';
import { Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line } from 'react-native-svg';
import { Pressable } from '../Pressable';
import { AppTextInput } from '../Input';
import { VialGlyph } from '../VialGlyph';
import { SY, SY_MID, SyringeBody, fmtReading, readingOf, type SyringeSpec } from '../SyringeBody';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import type { Vial } from '../../lib/vials';

/** One label on the bench. `units` makes the unit tappable (it cycles through them). */
export type BenchTag = { label: string; value: string; unit: string; units?: string[]; onChange: (v: string) => void; onUnit?: (u: string) => void };
type Role = 'vial' | 'liquid' | 'dose';
type Pt = { x: number; y: number };

const VW = 360; // the drawing's own width; everything scales from it
const TAG_W = 112;
const TAG_H = 50;
const DRAW_W = TAG_W * 1.15;
// Labels stay short (≤ 9 characters): a tag is 112 × k wide, about 97 pt on a 375 pt phone.
// The bench keeps no overflow clip and leaves room below, so tags that grow at large text never cut off.
const BELOW = 24; /* own geometry: room under the bottom tags for large text */

/** What the vial drawing needs; the rest of a Vial is filler for VialGlyph. */
export type BenchVial = Pick<Vial, 'form' | 'taken' | 'opened'>;
const glyphVial = (v: BenchVial): Vial => ({
  id: 'bench', compound: 'bench', label: '', dose: '', doseUnit: '', ml: 0, per: 100, everyDays: 1, locked: false, createdAt: 0, ...v,
});

// The ~250-node syringe redraws only when the draw changes, not on every keystroke (audit C8 #24).
const Syringe = React.memo(function Syringe({ spec, frac, over, fill }: { spec: SyringeSpec; frac: number; over: boolean; fill: string }) {
  return <SyringeBody spec={spec} frac={frac} over={over} fill={fill} />;
});

// A label: kicker + value, dashed while empty. Tapped, it turns into its own text box.
function Tag({ at, t, editing, onEdit, onDone, k }: { at: Pt; t: BenchTag; editing: boolean; onEdit: () => void; onDone: () => void; k: number }) {
  const { colors } = useTheme();
  const set = t.value.trim() !== '';
  return (
    <View style={{ position: 'absolute', left: (at.x - TAG_W / 2) * k, top: (at.y - TAG_H / 2) * k, width: TAG_W * k }}>
      <Pressable
        onPress={() => { if (!editing) { haptic('light'); onEdit(); } }}
        accessible={!editing}
        accessibilityRole="button"
        accessibilityLabel={`${t.label}: ${set ? `${t.value} ${t.unit}` : 'not set'}. Tap to type`}
        style={{
          minHeight: 44,
          borderRadius: RADIUS.md,
          borderWidth: 1,
          borderStyle: set || editing ? 'solid' : 'dashed',
          borderColor: editing ? colors.em : set ? colors.borderHi : colors.mutedHi,
          backgroundColor: editing ? colors.emDim : colors.card,
          paddingHorizontal: SPACE.sm,
          paddingVertical: SPACE.xs,
        }}
      >
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: editing ? colors.em : colors.muted, letterSpacing: 0.6 }}>{t.label.toUpperCase()}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.xs }}>
          {editing ? (
            <AppTextInput
              maxFontSizeMultiplier={TEXT_SCALE_CAP}
              autoFocus
              accessibilityLabel={`${t.label}, ${t.unit}`}
              maxLength={8}
              keyboardType="decimal-pad"
              value={t.value}
              onChangeText={t.onChange}
              onBlur={onDone}
              onSubmitEditing={onDone}
              placeholder="0"
              placeholderTextColor={colors.muted}
              style={{ width: 64, padding: 0, fontSize: SIZE.lg, fontFamily: fonts.bold, color: colors.white }}
            />
          ) : (
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ flexShrink: 1, fontSize: set ? SIZE.lg : SIZE.sm, fontFamily: set ? fonts.bold : fonts.semibold, color: set ? colors.white : colors.mutedHi }}>
              {set ? t.value : 'Tap to set'}
            </Text>
          )}
          {(set || editing) && (
            <Pressable
              disabled={!t.units || !t.onUnit}
              hitSlop={{ top: 13, bottom: 13, left: 8, right: 8 }}
              accessibilityRole={t.units ? 'button' : 'text'}
              onPress={() => { if (t.units && t.onUnit) { haptic('light'); t.onUnit(t.units[(t.units.indexOf(t.unit) + 1) % t.units.length]); } }}
              accessibilityLabel={t.units ? `Unit ${t.unit}. Tap to switch` : t.unit}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: t.units ? colors.em : colors.mutedHi, textDecorationLine: t.units ? 'underline' : 'none' }}>{t.unit}</Text>
            </Pressable>
          )}
        </View>
      </Pressable>
    </View>
  );
}

// A dashed leader from a label's edge to the thing it names, ending in a dot on the drawing.
function Leader({ from, to, color }: { from: Pt; to: Pt; color: string }) {
  return (
    <G>
      <Line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={color} strokeWidth={1.2} strokeDasharray="4 4" />
      <Circle cx={to.x} cy={to.y} r={2.6} fill={color} />
    </G>
  );
}

// The side of a label that faces what it names.
function edge(p: Pt, to: Pt, w: number): Pt {
  const dx = to.x - p.x;
  const dy = to.y - p.y;
  return Math.abs(dx) / (w / 2) > Math.abs(dy) / (TAG_H / 2)
    ? { x: p.x + Math.sign(dx) * (w / 2), y: p.y }
    : { x: p.x, y: p.y + Math.sign(dy) * (TAG_H / 2) };
}

export function Bench({
  spec, mlDraw, vial, tags, onTyping,
}: {
  spec: SyringeSpec; mlDraw: number; vial: BenchVial; tags: Record<Role, BenchTag>; onTyping?: (on: boolean) => void;
}) {
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  const [edit, setEdit] = useState<Role | null>(null);
  useEffect(() => { onTyping?.(edit !== null); }, [edit, onTyping]);

  const valid = mlDraw > 0 && isFinite(mlDraw);
  const reading = valid ? readingOf(spec, mlDraw) : 0;
  const over = reading > spec.cap + 1e-9;
  const frac = Math.max(0, Math.min(1, reading / spec.cap));
  const fx = SY.L + frac * (SY.R - SY.L);
  const k = w / VW;
  const unit = spec.perMl ? 'units' : 'mL';

  // Geometry, in the 360-wide drawing: syringe at 0.8 scale, its needle tip at the vial's side.
  const H = 250;
  const S = 0.8;
  const vialBox = { x: 14, y: 80, h: 96 };
  const tip: Pt = { x: 68 + 3 * S, y: 128 };
  const map = (x: number, y: number): Pt => ({ x: tip.x + (x - 3) * S, y: tip.y + (y - SY_MID) * S });
  // Points on the vial, in its own 40×96 box.
  const onVial = (vx: number, vy: number): Pt => ({ x: vialBox.x + (vx * vialBox.h * 40) / 96 / 40, y: vialBox.y + (vy * vialBox.h) / 96 });

  const fillMid = map((SY.L + Math.max(fx, SY.L + 12)) / 2, SY_MID);
  const stopper = map(fx, SY.top);
  const band = onVial(36, 34);
  const liquid = onVial(30, 76);

  // Where the labels sit.
  const L: Record<Role | 'draw', Pt> = { vial: { x: 62, y: 30 }, liquid: { x: 62, y: 222 }, dose: { x: 196, y: 222 }, draw: { x: Math.max(186, Math.min(296, stopper.x)), y: 30 } };
  const to: Record<Role, Pt> = { vial: band, liquid, dose: fillMid };
  const roles: Role[] = ['vial', 'liquid', 'dose'];

  return (
    <View style={{ width: '100%', paddingBottom: BELOW }}>
    <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} style={{ width: '100%', aspectRatio: VW / H }}>
      {w > 0 && (
        <>
          <Svg viewBox={`0 0 ${VW} ${H}`} width="100%" height="100%" style={{ position: 'absolute' }}>
            <G transform={`translate(${tip.x - 3 * S} ${tip.y - SY_MID * S}) scale(${S})`}>
              <Syringe spec={spec} frac={frac} over={over} fill={colors.em} />
            </G>
            {roles.map((r) => <Leader key={r} from={edge(L[r], to[r], TAG_W)} to={to[r]} color={colors.mutedHi} />)}
            {valid && !over && <Leader from={edge(L.draw, stopper, DRAW_W)} to={stopper} color={colors.em} />}
          </Svg>
          {/* The vial, over the needle's tip */}
          <View pointerEvents="none" style={{ position: 'absolute', left: vialBox.x * k, top: vialBox.y * k }}>
            <VialGlyph vial={glyphVial(vial)} height={vialBox.h * k} />
          </View>
          {roles.map((r) => (
            <Tag key={r} k={k} at={L[r]} t={tags[r]} editing={edit === r} onEdit={() => setEdit(r)} onDone={() => setEdit((e) => (e === r ? null : e))} />
          ))}
          {/* Draw to: read off the syringe, never typed */}
          <View
            accessibilityLabel={valid ? `Draw to ${fmtReading(spec, reading)} ${unit}` : 'Draw to: set all three to see it'}
            style={{ position: 'absolute', left: (L.draw.x - DRAW_W / 2) * k, top: (L.draw.y - TAG_H / 2) * k - 6, width: DRAW_W * k, alignItems: 'center' }}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: colors.em, letterSpacing: 0.6 }}>DRAW TO</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ fontFamily: fonts.extrabold, fontSize: valid ? 30 /* own geometry: the bench's answer */ : SIZE.lg, color: over ? colors.red : valid ? colors.white : colors.muted, letterSpacing: -0.8 }}>
              {valid ? fmtReading(spec, reading) : '—'}
              {valid && <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: colors.mutedHi, letterSpacing: 0 }}>{` ${unit}`}</Text>}
            </Text>
          </View>
        </>
      )}
    </View>
    </View>
  );
}
