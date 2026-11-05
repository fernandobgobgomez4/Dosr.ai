// Reusable time selector — a tappable field that opens a compact popover with
// hour / minute / AM-PM steppers, so users pick a time instead of typing it.
// Operates on 24h "HH:MM" strings (what dose logs store); displays 12h.
// Fully custom (no native picker dependency), styled to match DatePickerField.
import React, { useState } from 'react';
import { Modal, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { useTheme } from '../lib/ThemeContext';
import { haptic } from '../lib/haptics';
import { fonts } from '../lib/theme';
import { Icon } from './Icon';

const pad = (n: number) => String(n).padStart(2, '0');

export function nowHHMM(): string {
  const t = new Date();
  return `${pad(t.getHours())}:${pad(t.getMinutes())}`;
}

function parse(value: string): { h: number; m: number } {
  const parts = (value || '').split(':').map((x) => parseInt(x, 10));
  if (parts.length !== 2 || parts.some((n) => isNaN(n))) {
    const t = new Date();
    return { h: t.getHours(), m: t.getMinutes() };
  }
  return { h: ((parts[0] % 24) + 24) % 24, m: ((parts[1] % 60) + 60) % 60 };
}

function fmt12(h24: number, m: number): string {
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h = h24 % 12 || 12;
  return `${h}:${pad(m)} ${ampm}`;
}

export function TimePickerField({
  value,
  onChange,
}: {
  value: string;
  onChange: (time: string) => void;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const { h, m } = parse(value);

  const commit = (h24: number, mm: number) => onChange(`${pad(((h24 % 24) + 24) % 24)}:${pad(((mm % 60) + 60) % 60)}`);
  const stepH = (d: number) => {
    haptic('tick');
    commit(h + d, m);
  };
  const stepM = (d: number) => {
    haptic('tick');
    let nm = m + d;
    let nh = h;
    if (nm >= 60) {
      nm -= 60;
      nh += 1;
    } else if (nm < 0) {
      nm += 60;
      nh -= 1;
    }
    commit(nh, nm);
  };
  const toggleAmPm = () => {
    haptic('tick');
    commit(h + 12, m);
  };
  const setNow = () => {
    haptic('tick');
    const t = new Date();
    commit(t.getHours(), t.getMinutes());
  };

  const stepperBtn = (label: string, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={{ width: 36, height: 36, borderRadius: 9, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ color: colors.text, fontSize: 18, fontWeight: '800', fontFamily: fonts.extrabold }}>{label}</Text>
    </Pressable>
  );

  return (
    <>
      <Pressable
        onPress={() => {
          haptic('tick');
          setOpen(true);
        }}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 7,
          backgroundColor: colors.bg,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: 11,
          paddingVertical: 12,
          paddingHorizontal: 13,
          minHeight: 44,
        }}
      >
        <Icon name="clock" size={15} color={colors.mutedHi} />
        <Text style={{ flex: 1, fontSize: 14, color: colors.white, fontFamily: fonts.bold, fontWeight: '700' }}>
          {fmt12(h, m)}
        </Text>
        <Icon name="chevD" size={12} color={colors.mutedHi} />
      </Pressable>

      {open && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setOpen(false)}>
          <Pressable
            style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', paddingHorizontal: 32 }}
            onPress={() => setOpen(false)}
          >
            <Pressable
              onPress={(e) => e.stopPropagation()}
              style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 18, padding: 18 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                <Text style={{ fontSize: 15, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.white }}>
                  {fmt12(h, m)}
                </Text>
                <Pressable
                  onPress={setNow}
                  hitSlop={6}
                  style={{ backgroundColor: colors.emDim, borderWidth: 1, borderColor: colors.emLine, borderRadius: 8, paddingVertical: 9, paddingHorizontal: 12 }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>Now</Text>
                </Pressable>
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                {/* Hour */}
                <View style={{ alignItems: 'center', gap: 6 }}>
                  {stepperBtn('+', () => stepH(1))}
                  <Text style={{ fontSize: 22, fontWeight: '800', fontFamily: fonts.mono, color: colors.white, minWidth: 36, textAlign: 'center' }}>
                    {h % 12 || 12}
                  </Text>
                  {stepperBtn('−', () => stepH(-1))}
                </View>
                <Text style={{ fontSize: 22, fontWeight: '800', fontFamily: fonts.mono, color: colors.mutedHi, marginBottom: 2 }}>:</Text>
                {/* Minute (5-min steps) */}
                <View style={{ alignItems: 'center', gap: 6 }}>
                  {stepperBtn('+', () => stepM(5))}
                  <Text style={{ fontSize: 22, fontWeight: '800', fontFamily: fonts.mono, color: colors.white, minWidth: 36, textAlign: 'center' }}>
                    {pad(m)}
                  </Text>
                  {stepperBtn('−', () => stepM(-5))}
                </View>
                {/* AM/PM */}
                <Pressable
                  onPress={toggleAmPm}
                  hitSlop={6}
                  style={{ marginLeft: 4, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 9, paddingVertical: 9, paddingHorizontal: 12 }}
                >
                  <Text style={{ fontSize: 13, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.white }}>
                    {h >= 12 ? 'PM' : 'AM'}
                  </Text>
                </Pressable>
              </View>

              <Pressable
                onPress={() => setOpen(false)}
                style={{ marginTop: 16, backgroundColor: colors.em, borderRadius: 11, paddingVertical: 16, minHeight: 52, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ fontSize: 15, fontWeight: '800', fontFamily: fonts.extrabold, color: '#000', letterSpacing: -0.13 }}>
                  Done
                </Text>
              </Pressable>
            </Pressable>
          </Pressable>
        </Modal>
      )}
    </>
  );
}
