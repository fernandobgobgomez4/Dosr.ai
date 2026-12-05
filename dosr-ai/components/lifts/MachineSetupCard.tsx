// MachineSetupCard — what a machine remembers between sessions (board 9/11):
// its named settings (Leg Press: seat back, safeties, feet; assisted: grip,
// pad) shown as a compact line with Edit, and, for gyms whose version of a
// machine differs, the type switch: Plate-loaded / Pin stack / Smith. Both
// save straight into machineSetups (lib/liftLoaders.ts), so the next session
// opens the way this one was set up.
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH } from '../../lib/depth';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import type { LoaderKind, MachineSetup, SetupField } from '../../lib/liftLoaders';
import { MiniSegment } from './LoaderPanel';

const TYPES: { value: LoaderKind; label: string }[] = [
  { value: 'plates', label: 'Plate-loaded' },
  { value: 'stack', label: 'Pin stack' },
  { value: 'barbell', label: 'Smith' },
];

const savedLabel = (iso?: string) => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : `saved ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
};

export function MachineSetupCard({
  title,
  fields,
  setup,
  loader,
  showType,
  onSettings,
  onLoader,
}: {
  title: string; // "Leg Press setup"
  fields: SetupField[];
  setup?: MachineSetup;
  loader: LoaderKind; // the loader in use (routed, or the user's override)
  showType: boolean; // false for assisted machines and cables
  onSettings: (settings: Record<string, number | string>) => void;
  onLoader: (kind: LoaderKind) => void;
}) {
  const { colors } = useTheme();
  const settings = setup?.settings ?? {};
  const [editing, setEditing] = useState(false);
  const kicker = { fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.bold, fontWeight: '700' as const, letterSpacing: 1, textTransform: 'uppercase' as const };
  const set = (key: string, v: number | string) => {
    haptic('tick');
    onSettings({ ...settings, [key]: v });
  };

  return (
    <View
      style={{
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: RADIUS.lg,
        paddingVertical: SPACE.md,
        paddingHorizontal: SPACE.md,
        gap: SPACE.sm,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[kicker, { flexShrink: 1 }]}>{title}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
          {!editing && savedLabel(setup?.updatedAt) ? (
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.emHi, fontFamily: fonts.mono, fontWeight: '700' }}>{savedLabel(setup?.updatedAt)}</Text>
          ) : null}
          <Pressable
            onPress={() => {
              haptic('tick');
              setEditing((e) => !e);
            }}
            accessibilityRole="button"
            style={{ minHeight: 28, paddingHorizontal: SPACE.sm, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: editing ? colors.emLine : colors.border, backgroundColor: editing ? colors.emDim : 'transparent', justifyContent: 'center' }}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 10 /* own geometry: 28 tall pill */, fontFamily: fonts.bold, fontWeight: '700', color: editing ? colors.em : colors.mutedHi }}>{editing ? 'Done' : 'Edit'}</Text>
          </Pressable>
        </View>
      </View>

      {editing ? (
        <View style={{ gap: SPACE.sm }}>
          {fields.map((f) => (
            <View key={f.key} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...kicker, fontSize: 9 /* own geometry: fixed 64 wide label */, width: 64 }} numberOfLines={1}>
                {f.label}
              </Text>
              {f.kind === 'choice' ? (
                <View style={{ flex: 1 }}>
                  <MiniSegment
                    options={f.options.map((o) => ({ value: o, label: o }))}
                    value={String(settings[f.key] ?? '')}
                    onChange={(v) => set(f.key, v)}
                  />
                </View>
              ) : (
                <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                  {[-1, 1].map((d, i) => (
                    <React.Fragment key={d}>
                      {i === 1 && (
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ minWidth: 28, textAlign: 'center', fontSize: SIZE.md, fontFamily: fonts.mono, fontWeight: '800', color: settings[f.key] != null ? colors.white : colors.muted }}>
                          {settings[f.key] ?? '–'}
                        </Text>
                      )}
                      <Pressable
                        onPress={() => {
                          const cur = Number(settings[f.key] ?? f.min - (d > 0 ? 1 : 0));
                          const next = Math.max(f.min, Math.min(f.max, cur + d));
                          set(f.key, next);
                        }}
                        accessibilityLabel={`${f.label} ${d > 0 ? 'up' : 'down'}`}
                        style={{ width: 36, height: 32, borderRadius: RADIUS.sm, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 16 /* own geometry: fixed 36x32 stepper */, color: colors.white, fontFamily: fonts.bold, fontWeight: '700' }}>{d > 0 ? '+' : '−'}</Text>
                      </Pressable>
                    </React.Fragment>
                  ))}
                </View>
              )}
            </View>
          ))}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 /* own geometry: tight chip row */ }}>
          {fields.map((f) => {
            const v = settings[f.key];
            return (
              <View key={f.key} style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.xs, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.sm, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 9 /* own geometry: tiny chip */, color: colors.mutedHi, fontFamily: fonts.bold, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase' }}>{f.label}</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, fontWeight: '800', color: v != null ? colors.white : colors.muted }}>{v != null ? String(v) : '–'}</Text>
              </View>
            );
          })}
        </View>
      )}

      {showType && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: SPACE.sm }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...kicker, fontSize: 9 /* own geometry: shares a row with the type segment */, flexShrink: 1 }}>At your gym it&apos;s</Text>
          <MiniSegment options={TYPES} value={loader} onChange={onLoader} />
        </View>
      )}
    </View>
  );
}
