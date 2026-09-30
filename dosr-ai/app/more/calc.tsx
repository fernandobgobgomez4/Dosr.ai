// Calculator — 5 dosing tools ported fresh from the web build's CalcScreen
// (App.jsx.txt:5375–6118): Reconstitution, Blend, Convert, Premixed, Cost.
// Unit <select> dropdowns become inline segmented controls on mobile.
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Line, LinearGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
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
  const LS = {
    fontSize: 10,
    color: colors.mutedHi,
    fontWeight: '700' as const,
    fontFamily: fonts.bold,
    letterSpacing: 1,
    textTransform: 'uppercase' as const,
    marginBottom: 6,
  };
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

// Syringe barrel graphic — ported from the web build's SyringeSVG.
function SyringeSVG({ mlDraw, mlMax, label }: { mlDraw: number; mlMax: number; label: string }) {
  const { colors } = useTheme();
  if (!mlDraw || mlDraw <= 0 || !mlMax) return null;
  const fillPct = Math.min(100, (mlDraw / mlMax) * 100);
  const overFill = mlDraw > mlMax;
  const W = 280;
  const barrelX = 24;
  const barrelW = 200;
  const barrelY = 20;
  const barrelH = 22;
  const drawW = (fillPct / 100) * barrelW;

  return (
    <View style={{ width: '100%', marginTop: 6 }}>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 6,
        }}
      >
        <Text
          style={{
            fontSize: 10,
            color: colors.mutedHi,
            fontWeight: '700',
            fontFamily: fonts.bold,
            letterSpacing: 0.8,
            textTransform: 'uppercase',
          }}
        >
          {label}
        </Text>
        <Text
          style={{
            fontSize: 10,
            color: overFill ? colors.red : colors.em,
            fontWeight: '700',
            fontFamily: fonts.mono,
            letterSpacing: 0.5,
          }}
        >
          {overFill ? 'exceeds capacity' : `fills ${Math.round(fillPct)}%`}
        </Text>
      </View>
      <View style={{ width: '100%', aspectRatio: 280 / 56 }}>
        <Svg viewBox="0 0 280 56" width="100%" height="100%">
          <Defs>
            <LinearGradient id="syringeFill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.emHi} stopOpacity={0.9} />
              <Stop offset="1" stopColor={colors.em} stopOpacity={0.5} />
            </LinearGradient>
          </Defs>
          {/* Plunger flange + rod */}
          <Rect x={0} y={14} width={6} height={34} rx={1.5} fill={colors.borderHi} />
          <Rect x={6} y={26} width={18} height={10} fill={colors.muted} />
          {/* Barrel */}
          <Rect
            x={barrelX}
            y={barrelY}
            width={barrelW}
            height={barrelH}
            rx={2}
            fill={colors.bg}
            stroke={colors.borderHi}
            strokeWidth={1}
          />
          {/* Fill */}
          {!overFill && (
            <Rect
              x={barrelX}
              y={barrelY + 1}
              width={drawW}
              height={barrelH - 2}
              rx={1.5}
              fill="url(#syringeFill)"
            />
          )}
          {overFill && (
            <Rect
              x={barrelX}
              y={barrelY + 1}
              width={barrelW - 2}
              height={barrelH - 2}
              rx={1.5}
              fill="rgba(239,68,68,0.35)"
            />
          )}
          {/* Tick marks */}
          {Array.from({ length: 11 }, (_, i) => i).map((i) => {
            const x = barrelX + (i / 10) * barrelW;
            const tall = i % 5 === 0;
            return (
              <Line
                key={i}
                x1={x}
                y1={barrelY - 2}
                x2={x}
                y2={barrelY + (tall ? -7 : -4)}
                stroke={colors.mutedHi}
                strokeWidth={1}
              />
            );
          })}
          <SvgText x={barrelX} y={barrelY - 9} fontSize={7} fill={colors.muted} fontFamily="GeistMono-Regular" textAnchor="middle">
            0
          </SvgText>
          <SvgText
            x={barrelX + barrelW / 2}
            y={barrelY - 9}
            fontSize={7}
            fill={colors.muted}
            fontFamily="GeistMono-Regular"
            textAnchor="middle"
          >
            {(mlMax / 2).toFixed(mlMax < 1 ? 2 : 1)}
          </SvgText>
          <SvgText
            x={barrelX + barrelW}
            y={barrelY - 9}
            fontSize={7}
            fill={colors.muted}
            fontFamily="GeistMono-Regular"
            textAnchor="middle"
          >
            {String(mlMax)}
          </SvgText>
          {/* Draw line indicator */}
          {!overFill && drawW > 0 && (
            <>
              <Line
                x1={barrelX + drawW}
                y1={barrelY - 3}
                x2={barrelX + drawW}
                y2={barrelY + barrelH + 3}
                stroke={colors.emHi}
                strokeWidth={1.5}
              />
              <Circle cx={barrelX + drawW} cy={barrelY + barrelH + 6} r={2} fill={colors.emHi} />
            </>
          )}
          {/* Needle */}
          <Rect x={barrelX + barrelW} y={barrelY + barrelH / 2 - 2} width={14} height={4} fill={colors.borderHi} />
          <Line
            x1={barrelX + barrelW + 14}
            y1={barrelY + barrelH / 2}
            x2={W - 6}
            y2={barrelY + barrelH / 2}
            stroke={colors.muted}
            strokeWidth={1.5}
          />
        </Svg>
      </View>
    </View>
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

function ReconCalc({
  presets,
  savePreset,
  deletePreset,
}: {
  presets: Preset[];
  savePreset: (p: Preset) => void;
  deletePreset: (i: number) => void;
}) {
  const { colors } = useTheme();
  const { IS, LS } = useCalcStyles();
  const [r, setR] = useState({
    vialSize: '10',
    vialUnit: 'mg',
    bac: '2',
    dose: '250',
    doseUnit: 'mcg',
    name: '',
  });
  const [showSave, setShowSave] = useState(false);
  const [activeSyr, setActiveSyr] = useState('u100');

  const vialMcg = parseFloat(r.vialSize) * (r.vialUnit === 'mg' ? 1000 : 1);
  const doseMcg = parseFloat(r.dose) * (r.doseUnit === 'mg' ? 1000 : 1);
  const bacMl = parseFloat(r.bac);
  const valid = vialMcg > 0 && doseMcg > 0 && bacMl > 0;
  const concPerMl = valid ? vialMcg / bacMl : 0;
  const mlDraw = valid ? doseMcg / concPerMl : 0;
  const u100 = mlDraw * 100;
  const u40 = mlDraw * 40;

  const syringes = [
    { id: 'u100', l: 'U-100 (1 mL)', units: u100, mLMax: 1.0, fits: mlDraw <= 1.0, dif: false },
    { id: 'u50', l: 'U-50 (0.5 mL)', units: u100, mLMax: 0.5, fits: mlDraw <= 0.5, dif: false },
    { id: 'u40', l: 'U-40 (1 mL)', units: u40, mLMax: 1.0, fits: mlDraw <= 1.0, dif: true },
    { id: 'u30', l: 'U-30 (0.3 mL)', units: u100, mLMax: 0.3, fits: mlDraw <= 0.3, dif: false },
  ];
  const reg = [
    { id: '1ml', l: '1 mL syringe', units: undefined, mLMax: 1.0, fits: mlDraw <= 1.0, dif: false },
    { id: '3ml', l: '3 mL syringe', units: undefined, mLMax: 3.0, fits: mlDraw <= 3.0, dif: false },
    { id: '5ml', l: '5 mL syringe', units: undefined, mLMax: 5.0, fits: mlDraw <= 5.0, dif: false },
  ];
  const allSyr = [...syringes, ...reg];
  const activeS = allSyr.find((s) => s.id === activeSyr) || syringes[0];

  return (
    <View style={{ gap: 12 }}>
      {/* Visual syringe */}
      <Animated.View
        entering={stagger(2)}
        style={{
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: 12,
          paddingVertical: 12,
          paddingHorizontal: 14,
        }}
      >
        <SyringeSVG mlDraw={mlDraw} mlMax={activeS.mLMax} label={activeS.l} />
      </Animated.View>

      {/* Inputs */}
      <View>
        <Text style={LS}>Vial Strength</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            value={r.vialSize}
            onChangeText={(v) => setR({ ...r, vialSize: v })}
            placeholder="10"
            placeholderTextColor={colors.muted}
            keyboardType="decimal-pad"
            style={[IS, { flex: 2 }]}
          />
          <Seg
            flex={1.3}
            value={r.vialUnit}
            onChange={(v) => setR({ ...r, vialUnit: v })}
            options={[
              { v: 'mg', l: 'mg' },
              { v: 'mcg', l: 'mcg' },
            ]}
          />
        </View>
      </View>
      <View>
        <Text style={LS}>Bacteriostatic Water</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            value={r.bac}
            onChangeText={(v) => setR({ ...r, bac: v })}
            placeholder="2"
            placeholderTextColor={colors.muted}
            keyboardType="decimal-pad"
            style={[IS, { flex: 2 }]}
          />
          <View
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.bg,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 9,
            }}
          >
            <Text style={{ color: colors.mutedHi, fontSize: 13, fontFamily: fonts.regular, fontWeight: '600' }}>
              mL
            </Text>
          </View>
        </View>
      </View>
      <View>
        <Text style={LS}>Target Dose</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            value={r.dose}
            onChangeText={(v) => setR({ ...r, dose: v })}
            placeholder="250"
            placeholderTextColor={colors.muted}
            keyboardType="decimal-pad"
            style={[IS, { flex: 2 }]}
          />
          <Seg
            flex={1.3}
            value={r.doseUnit}
            onChange={(v) => setR({ ...r, doseUnit: v })}
            options={[
              { v: 'mcg', l: 'mcg' },
              { v: 'mg', l: 'mg' },
            ]}
          />
        </View>
      </View>

      {/* Save preset */}
      <Pressable
        onPress={() => setShowSave((s) => !s)}
        style={{
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.border,
          paddingVertical: 12,
          minHeight: 44,
          borderRadius: 10,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
        }}
      >
        <Icon name="save" size={13} color={colors.em} />
        <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700', fontFamily: fonts.bold }}>
          Save preset
        </Text>
      </Pressable>
      {showSave && (
        <View
          style={{
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.emLine,
            borderRadius: 12,
            paddingVertical: 12,
            paddingHorizontal: 14,
            gap: 10,
          }}
        >
          <View>
            <Text style={LS}>Compound name</Text>
            <TextInput
              value={r.name}
              onChangeText={(v) => setR({ ...r, name: v })}
              placeholder="e.g. BPC-157 10mg"
              placeholderTextColor={colors.muted}
              style={[IS, { fontFamily: fonts.regular }]}
            />
          </View>
          <Pressable
            disabled={!r.name || !valid}
            onPress={() => {
              if (!r.name || !valid) return;
              haptic('success');
              savePreset({
                name: r.name,
                vialSize: r.vialSize,
                vialUnit: r.vialUnit,
                bac: r.bac,
                dose: r.dose,
                doseUnit: r.doseUnit,
              });
              setShowSave(false);
              setR({ ...r, name: '' });
            }}
            style={{
              backgroundColor: r.name && valid ? colors.em : colors.sub,
              paddingVertical: 16,
              minHeight: 52,
              borderRadius: 9,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text
              style={{
                color: r.name && valid ? '#000' : colors.muted,
                fontSize: 15,
                fontWeight: '800',
                fontFamily: fonts.bold,
                letterSpacing: -0.12,
              }}
            >
              Save
            </Text>
          </Pressable>
        </View>
      )}

      {/* Saved presets */}
      {presets.length > 0 && (
        <View>
          <Text style={LS}>Saved presets</Text>
          <View style={{ gap: 7 }}>
            {presets.map((p, i) => (
              <View
                key={i}
                style={{
                  backgroundColor: colors.card,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 11,
                  paddingVertical: 10,
                  paddingHorizontal: 12,
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <Pressable
                  style={{ flex: 1 }}
                  onPress={() => {
                    haptic('light');
                    setR({ ...p, name: '' });
                  }}
                >
                  <Text
                    style={{
                      fontSize: 13,
                      color: colors.white,
                      fontWeight: '700',
                      fontFamily: fonts.bold,
                      letterSpacing: -0.13,
                    }}
                  >
                    {p.name}
                  </Text>
                  <Text
                    style={{
                      fontSize: 10.5,
                      color: colors.mutedHi,
                      fontFamily: fonts.mono,
                      fontWeight: '500',
                      marginTop: 1,
                    }}
                  >
                    {p.vialSize}
                    {p.vialUnit} · {p.bac}mL bac · {p.dose}
                    {p.doseUnit}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => deletePreset(i)}
                  hitSlop={6}
                  style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Icon name="x" size={13} color={colors.muted} />
                </Pressable>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Result card */}
      <Animated.View
        entering={stagger(0)}
        style={{
          backgroundColor: colors.cardHi,
          borderWidth: 1,
          borderColor: colors.emLine,
          borderRadius: 16,
          paddingTop: 20,
          paddingHorizontal: 18,
          paddingBottom: 16,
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
        {valid ? (
          <AnimatedNumber
            value={mlDraw}
            format={(n) => n.toFixed(3)}
            style={{
              fontSize: 50,
              fontWeight: '800',
              color: colors.white,
              fontFamily: fonts.bold,
              letterSpacing: -2,
            }}
          />
        ) : (
          <Text
            style={{
              fontSize: 50,
              fontWeight: '800',
              color: colors.white,
              fontFamily: fonts.bold,
              letterSpacing: -2,
            }}
          >
            —
          </Text>
        )}
        <Text
          style={{ fontSize: 11, color: colors.mutedHi, marginTop: 4, fontWeight: '600', fontFamily: fonts.regular, letterSpacing: 0.66 }}
        >
          mL per dose
        </Text>
        {valid && (
          <View
            style={{
              marginTop: 10,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingVertical: 5,
              paddingHorizontal: 12,
              borderRadius: 8,
              backgroundColor: colors.emDim,
              borderWidth: 1,
              borderColor: colors.emLine,
            }}
          >
            <Text style={{ fontSize: 11, color: colors.em, fontWeight: '700', fontFamily: fonts.mono }}>
              <AnimatedNumber value={concPerMl / 1000} format={(n) => n.toFixed(2)} /> mg/mL
            </Text>
            <View style={{ width: 3, height: 3, borderRadius: 1.5, backgroundColor: colors.em }} />
            <Text style={{ fontSize: 11, color: colors.em, fontWeight: '700', fontFamily: fonts.mono }}>
              <AnimatedNumber value={concPerMl} /> mcg/mL
            </Text>
          </View>
        )}
      </Animated.View>

      {/* Syringe selector */}
      <Animated.View entering={stagger(1)}>
        <Text style={LS}>Choose syringe</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {allSyr.map((s) => {
            const sel = activeSyr === s.id;
            const display =
              s.units !== undefined
                ? `${valid ? s.units.toFixed(s.units < 10 ? 2 : 1) : '—'} u`
                : `${valid ? mlDraw.toFixed(3) : '—'} mL`;
            return (
              <Pressable
                key={s.id}
                onPress={() => setActiveSyr(s.id)}
                style={{
                  width: '48.5%',
                  backgroundColor: sel ? colors.emDim : colors.card,
                  borderWidth: 1,
                  borderColor: sel ? colors.em : !s.fits && valid ? colors.redLine : colors.border,
                  borderRadius: 10,
                  paddingVertical: 9,
                  paddingHorizontal: 11,
                  opacity: !s.fits && valid ? 0.55 : 1,
                }}
              >
                <Text
                  style={{
                    fontSize: 10,
                    color: sel ? colors.em : colors.mutedHi,
                    fontWeight: '700',
                    fontFamily: fonts.bold,
                    letterSpacing: 0.4,
                    marginBottom: 2,
                  }}
                >
                  {s.l}
                </Text>
                <Text
                  style={{
                    fontSize: 14,
                    color: colors.white,
                    fontWeight: '700',
                    fontFamily: fonts.mono,
                  }}
                >
                  {display}
                </Text>
                {s.dif && (
                  <Text
                    style={{
                      fontSize: 8,
                      color: colors.amber,
                      fontWeight: '600',
                      fontFamily: fonts.regular,
                      letterSpacing: 0.32,
                      marginTop: 1,
                    }}
                  >
                    different calibration
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>
      </Animated.View>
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
                { v: 'u50', l: 'U-50' },
                { v: 'u40', l: 'U-40' },
              ]}
            />
          </View>
          <View
            style={{
              backgroundColor: colors.card,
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

function PremixCalc() {
  const { colors } = useTheme();
  const { IS, LS } = useCalcStyles();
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

  return (
    <View style={{ gap: 12 }}>
      {/* Quick presets */}
      <Animated.View entering={stagger(0)}>
        <Text style={LS}>Common Premixed</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {PREMIX_QUICK.map((q) => (
            <Pressable
              key={q.l}
              onPress={() => setP({ conc: q.conc, concUnit: q.concUnit, dose: q.dose, doseUnit: q.doseUnit, vialSize: q.vialSize })}
              hitSlop={6}
              style={{
                backgroundColor: 'rgba(34,211,238,0.08)',
                borderWidth: 1,
                borderColor: 'rgba(34,211,238,0.3)',
                paddingVertical: 9,
                paddingHorizontal: 12,
                borderRadius: 8,
              }}
            >
              <Text
                style={{ color: colors.cyan, fontSize: 11, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.44 }}
              >
                {q.l}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </Animated.View>

      {/* Hero */}
      <Animated.View
        entering={stagger(1)}
        style={{
          backgroundColor: colors.cardHi,
          borderWidth: 1,
          borderColor: colors.emLine,
          borderRadius: 16,
          paddingTop: 20,
          paddingHorizontal: 16,
          paddingBottom: 16,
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
        {valid ? (
          <AnimatedNumber
            value={mlDraw}
            format={(n) => n.toFixed(3)}
            style={{ fontSize: 50, fontWeight: '800', color: colors.white, fontFamily: fonts.bold, letterSpacing: -2 }}
          />
        ) : (
          <Text
            style={{ fontSize: 50, fontWeight: '800', color: colors.white, fontFamily: fonts.bold, letterSpacing: -2 }}
          >
            —
          </Text>
        )}
        <Text style={{ fontSize: 11, color: colors.mutedHi, marginTop: 4, fontWeight: '600', fontFamily: fonts.regular, letterSpacing: 0.66 }}>
          mL per dose
        </Text>
        {valid && (
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 11 }}>
            <View
              style={{
                backgroundColor: colors.emDim,
                borderWidth: 1,
                borderColor: colors.emLine,
                paddingVertical: 4,
                paddingHorizontal: 11,
                borderRadius: 7,
              }}
            >
              <Text style={{ fontSize: 10.5, color: colors.em, fontWeight: '700', fontFamily: fonts.mono }}>
                <AnimatedNumber value={mlDraw * 100} format={(n) => n.toFixed(1)} /> u on U-100
              </Text>
            </View>
            {dosesPerVial > 0 && (
              <View
                style={{
                  backgroundColor: colors.emDim,
                  borderWidth: 1,
                  borderColor: colors.emLine,
                  paddingVertical: 4,
                  paddingHorizontal: 11,
                  borderRadius: 7,
                }}
              >
                <Text style={{ fontSize: 10.5, color: colors.em, fontWeight: '700', fontFamily: fonts.mono }}>
                  <AnimatedNumber value={dosesPerVial} /> doses/vial
                </Text>
              </View>
            )}
          </View>
        )}
      </Animated.View>

      <View>
        <Text style={LS}>Concentration</Text>
        <View style={{ flexDirection: 'row', gap: 7, alignItems: 'center' }}>
          <TextInput
            value={p.conc}
            onChangeText={(v) => setP({ ...p, conc: v })}
            keyboardType="decimal-pad"
            placeholderTextColor={colors.muted}
            style={[IS, { flex: 2 }]}
          />
          <Seg flex={2.4} value={p.concUnit} onChange={(v) => setP({ ...p, concUnit: v })} options={unitOpts} />
          <Text style={{ color: colors.mutedHi, fontSize: 13, fontWeight: '600', fontFamily: fonts.regular }}>per</Text>
          <View
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.bg,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 9,
              paddingVertical: 11,
            }}
          >
            <Text style={{ color: colors.mutedHi, fontSize: 13, fontFamily: fonts.regular, fontWeight: '600' }}>
              mL
            </Text>
          </View>
        </View>
      </View>
      <View>
        <Text style={LS}>Target Dose</Text>
        <View style={{ flexDirection: 'row', gap: 7 }}>
          <TextInput
            value={p.dose}
            onChangeText={(v) => setP({ ...p, dose: v })}
            keyboardType="decimal-pad"
            placeholderTextColor={colors.muted}
            style={[IS, { flex: 2 }]}
          />
          <Seg flex={2} value={p.doseUnit} onChange={(v) => setP({ ...p, doseUnit: v })} options={unitOpts} />
        </View>
      </View>
      <View>
        <Text style={LS}>Vial Size (mL)</Text>
        <TextInput
          value={p.vialSize}
          onChangeText={(v) => setP({ ...p, vialSize: v })}
          keyboardType="decimal-pad"
          placeholderTextColor={colors.muted}
          style={IS}
        />
      </View>
    </View>
  );
}

// ── Cost ───────────────────────────────────────────────────────────────────
function CostCalc() {
  const { colors } = useTheme();
  const { IS, LS } = useCalcStyles();
  const [c, setC] = useState({
    price: '45',
    vialSize: '10',
    vialUnit: 'mg',
    bac: '2',
    dose: '250',
    doseUnit: 'mcg',
    perWeek: '7',
    cycleWeeks: '8',
  });

  const vialMcg = parseFloat(c.vialSize) * (c.vialUnit === 'mg' ? 1000 : 1);
  const doseMcg = parseFloat(c.dose) * (c.doseUnit === 'mg' ? 1000 : 1);
  const bacMl = parseFloat(c.bac);
  const price = parseFloat(c.price);
  const valid = vialMcg > 0 && doseMcg > 0 && bacMl > 0 && price > 0;

  const dosesPerVial = valid ? Math.floor(vialMcg / doseMcg) : 0;
  const costPerDose = valid && dosesPerVial > 0 ? price / dosesPerVial : 0;
  const dosesPerWeek = parseFloat(c.perWeek);
  const cycleWeeks = parseFloat(c.cycleWeeks);
  const costPerWeek = costPerDose * dosesPerWeek;
  const costPerMonth = costPerWeek * 4.33;
  const costPerCycle = costPerWeek * cycleWeeks;
  const dosesPerDay = dosesPerWeek / 7;
  const daysPerVial = dosesPerVial > 0 && dosesPerDay > 0 ? dosesPerVial / dosesPerDay : 0;

  return (
    <View style={{ gap: 12 }}>
      {/* Hero */}
      <Animated.View
        entering={stagger(0)}
        style={{
          backgroundColor: colors.cardHi,
          borderWidth: 1,
          borderColor: colors.emLine,
          borderRadius: 16,
          paddingTop: 18,
          paddingHorizontal: 16,
          paddingBottom: 14,
          flexDirection: 'row',
          gap: 14,
        }}
      >
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text
            style={{
              fontSize: 9.5,
              color: colors.mutedHi,
              fontWeight: '700',
              fontFamily: fonts.bold,
              letterSpacing: 1,
              textTransform: 'uppercase',
            }}
          >
            Per Dose
          </Text>
          <Text
            style={{ fontSize: 30, fontWeight: '800', color: colors.white, marginTop: 4, fontFamily: fonts.bold, letterSpacing: -0.9 }}
          >
            {valid ? (
              <>
                {'$'}
                <AnimatedNumber value={costPerDose} format={(n) => n.toFixed(2)} />
              </>
            ) : (
              '—'
            )}
          </Text>
        </View>
        <View
          style={{ flex: 1, alignItems: 'center', borderLeftWidth: 1, borderLeftColor: colors.border, paddingLeft: 14 }}
        >
          <Text
            style={{
              fontSize: 9.5,
              color: colors.mutedHi,
              fontWeight: '700',
              fontFamily: fonts.bold,
              letterSpacing: 1,
              textTransform: 'uppercase',
            }}
          >
            Per Month
          </Text>
          <Text
            style={{ fontSize: 30, fontWeight: '800', color: colors.em, marginTop: 4, fontFamily: fonts.bold, letterSpacing: -0.9 }}
          >
            {valid ? (
              <>
                {'$'}
                <AnimatedNumber value={costPerMonth} />
              </>
            ) : (
              '—'
            )}
          </Text>
        </View>
      </Animated.View>

      {/* Detail row */}
      <Animated.View entering={stagger(1)} style={{ flexDirection: 'row', gap: 7 }}>
        {[
          { l: 'Per Week', v: valid ? `$${costPerWeek.toFixed(2)}` : '—', c: colors.cyan },
          { l: 'Per Cycle', v: valid ? `$${costPerCycle.toFixed(0)}` : '—', c: colors.violet },
          { l: 'Vial lasts', v: valid && daysPerVial > 0 ? `${Math.round(daysPerVial)}d` : '—', c: colors.amber },
        ].map((s) => (
          <View
            key={s.l}
            style={{
              flex: 1,
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 11,
              paddingVertical: 10,
              paddingHorizontal: 8,
              alignItems: 'center',
            }}
          >
            <Text
              style={{
                fontSize: 9,
                color: colors.mutedHi,
                fontWeight: '700',
                fontFamily: fonts.bold,
                letterSpacing: 0.9,
                textTransform: 'uppercase',
              }}
            >
              {s.l}
            </Text>
            <Text style={{ fontSize: 15, fontWeight: '800', color: s.c, marginTop: 4, fontFamily: fonts.bold, letterSpacing: -0.3 }}>
              {s.v}
            </Text>
          </View>
        ))}
      </Animated.View>

      {valid && (
        <Animated.View
          entering={stagger(2)}
          style={{
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 11,
            paddingVertical: 10,
            paddingHorizontal: 14,
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <Text
            style={{
              fontSize: 11,
              color: colors.mutedHi,
              fontWeight: '600',
              fontFamily: fonts.regular,
              letterSpacing: 0.44,
              textTransform: 'uppercase',
            }}
          >
            Doses per vial
          </Text>
          <Text style={{ fontSize: 14, color: colors.white, fontWeight: '800', fontFamily: fonts.mono }}>
            <AnimatedNumber value={dosesPerVial} />
          </Text>
        </Animated.View>
      )}

      <View>
        <Text style={LS}>Product Price ($)</Text>
        <TextInput
          value={c.price}
          onChangeText={(v) => setC({ ...c, price: v })}
          keyboardType="decimal-pad"
          placeholderTextColor={colors.muted}
          style={IS}
        />
      </View>
      <View>
        <Text style={LS}>Vial Strength</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            value={c.vialSize}
            onChangeText={(v) => setC({ ...c, vialSize: v })}
            keyboardType="decimal-pad"
            placeholderTextColor={colors.muted}
            style={[IS, { flex: 2 }]}
          />
          <Seg
            flex={1.3}
            value={c.vialUnit}
            onChange={(v) => setC({ ...c, vialUnit: v })}
            options={[
              { v: 'mg', l: 'mg' },
              { v: 'mcg', l: 'mcg' },
            ]}
          />
        </View>
      </View>
      <View>
        <Text style={LS}>Bac Water (mL)</Text>
        <TextInput
          value={c.bac}
          onChangeText={(v) => setC({ ...c, bac: v })}
          keyboardType="decimal-pad"
          placeholderTextColor={colors.muted}
          style={IS}
        />
      </View>
      <View>
        <Text style={LS}>Target Dose</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            value={c.dose}
            onChangeText={(v) => setC({ ...c, dose: v })}
            keyboardType="decimal-pad"
            placeholderTextColor={colors.muted}
            style={[IS, { flex: 2 }]}
          />
          <Seg
            flex={1.3}
            value={c.doseUnit}
            onChange={(v) => setC({ ...c, doseUnit: v })}
            options={[
              { v: 'mcg', l: 'mcg' },
              { v: 'mg', l: 'mg' },
            ]}
          />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={LS}>Doses / week</Text>
          <TextInput
            value={c.perWeek}
            onChangeText={(v) => setC({ ...c, perWeek: v })}
            keyboardType="decimal-pad"
            placeholderTextColor={colors.muted}
            style={IS}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={LS}>Cycle (weeks)</Text>
          <TextInput
            value={c.cycleWeeks}
            onChangeText={(v) => setC({ ...c, cycleWeeks: v })}
            keyboardType="decimal-pad"
            placeholderTextColor={colors.muted}
            style={IS}
          />
        </View>
      </View>
    </View>
  );
}

// ── Shell ──────────────────────────────────────────────────────────────────
const TABS: { id: string; l: string; ic: IconName }[] = [
  { id: 'recon', l: 'Reconstitution', ic: 'vial' },
  { id: 'blend', l: 'Blend', ic: 'flask' },
  { id: 'convert', l: 'Convert', ic: 'calc' },
  { id: 'premix', l: 'Premixed', ic: 'droplet' },
  { id: 'cost', l: 'Cost', ic: 'chart' },
];

export default function CalcScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [tab, setTab] = useState('recon');
  // Presets live in the shell so they survive switching tabs, and persist per
  // account so they survive leaving the screen (tester report 9/30: saved
  // presets vanished on navigating away). Scoped key, so account deletion
  // wipes them with the rest of this user's local data.
  const { userId } = useLocalUserId();
  const [presets, setPresets] = usePersistentState<Preset[]>(
    scopedKey('reconPresets', userId),
    [],
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 138 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 13 }}>
            <Pressable
              onPress={() => router.back()}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Go back"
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
                Tools
              </Text>
              <Text
                style={{
                  fontSize: 28,
                  fontWeight: '800',
                  color: colors.white,
                  fontFamily: fonts.bold,
                  lineHeight: 30.8,
                  marginTop: 3,
                  letterSpacing: -0.84,
                }}
              >
                Calculator
              </Text>
            </View>
          </View>

          {/* Tab strip */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -16, marginBottom: 13 }}
            contentContainerStyle={{ gap: 6, paddingHorizontal: 16 }}
          >
            {TABS.map((t) => {
              const active = tab === t.id;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => {
                    haptic('light');
                    setTab(t.id);
                  }}
                  hitSlop={6}
                  style={{
                    backgroundColor: active ? colors.em : colors.card,
                    borderWidth: 1,
                    borderColor: active ? 'transparent' : colors.border,
                    borderRadius: 11,
                    paddingVertical: 12,
                    minHeight: 44,
                    paddingLeft: 11,
                    paddingRight: 14,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 7,
                  }}
                >
                  <Icon
                    name={t.ic}
                    size={14}
                    color={active ? '#000' : colors.mutedHi}
                    strokeWidth={active ? 2.2 : 1.8}
                    filled={active}
                  />
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      fontFamily: fonts.bold,
                      letterSpacing: -0.12,
                      color: active ? '#000' : colors.mutedHi,
                    }}
                  >
                    {t.l}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {tab === 'recon' && (
            <ReconCalc
              presets={presets}
              savePreset={(p) => setPresets((s) => [...s, p])}
              deletePreset={(i) => setPresets((s) => s.filter((_, j) => j !== i))}
            />
          )}
          {tab === 'blend' && <BlendCalc />}
          {tab === 'convert' && <ConvertCalc />}
          {tab === 'premix' && <PremixCalc />}
          {tab === 'cost' && <CostCalc />}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
