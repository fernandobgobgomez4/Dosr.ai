// Reusable time selector — a tappable field that opens a compact popover with
// hour / minute / AM-PM steppers, so users pick a time instead of typing it.
// Operates on 24h "HH:MM" strings (what dose logs store); displays 12h.
// Fully custom (no native picker dependency), styled to match DatePickerField.
import React, { useRef, useState } from 'react';
import { Modal, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { useTheme } from '../lib/ThemeContext';
import { haptic } from '../lib/haptics';
import { fonts, RADIUS, SIZE, SPACE } from '../lib/theme';
import { Icon } from './Icon';
import { useOnAccent } from './nutrition/kit';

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
  notAfterNow,
  inPlace,
  onOpen,
}: {
  value: string;
  onChange: (time: string) => void;
  /** Today-only logs (water "Earlier…"): a step past the current time stops at now. */
  notAfterNow?: boolean;
  /** Opens in place, under its field, instead of over a dimmed screen (inside an open card). */
  inPlace?: boolean;
  onOpen?: () => void;
}) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills, by contrast (E14)
  const [open, setOpen] = useState(false);
  const told = useRef(false); // onOpen fires once per open, when it's laid out
  const { h, m } = parse(value);

  const commit = (h24: number, mm: number) => {
    let nh = ((h24 % 24) + 24) % 24;
    let nm = ((mm % 60) + 60) % 60;
    if (notAfterNow) {
      const t = new Date();
      if (nh * 60 + nm > t.getHours() * 60 + t.getMinutes()) {
        nh = t.getHours();
        nm = t.getMinutes();
      }
    }
    onChange(`${pad(nh)}:${pad(nm)}`);
  };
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
      style={{ width: 36, height: 36, borderRadius: RADIUS.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ color: colors.text, fontSize: SIZE.lg, fontWeight: '800', fontFamily: fonts.extrabold }}>{label}</Text>
    </Pressable>
  );

  const body = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACE.lg }}>
        <Text style={{ fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.ink }}>
          {fmt12(h, m)}
        </Text>
        <Pressable
          onPress={setNow}
          hitSlop={6}
          style={{ backgroundColor: colors.emDim, borderWidth: 1, borderColor: colors.emLine, borderRadius: RADIUS.sm, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md }}
        >
          <Text style={{ fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>Now</Text>
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.md }}>
        {/* Hour */}
        <View style={{ alignItems: 'center', gap: SPACE.sm }}>
          {stepperBtn('+', () => stepH(1))}
          <Text style={{ fontSize: SIZE.xl, fontWeight: '800', fontFamily: fonts.mono, color: colors.ink, minWidth: 36, textAlign: 'center' }}>
            {h % 12 || 12}
          </Text>
          {stepperBtn('−', () => stepH(-1))}
        </View>
        <Text style={{ fontSize: SIZE.xl, fontWeight: '800', fontFamily: fonts.mono, color: colors.mutedHi, marginBottom: 2 }}>:</Text>
        {/* Minute (5-min steps) */}
        <View style={{ alignItems: 'center', gap: SPACE.sm }}>
          {stepperBtn('+', () => stepM(5))}
          <Text style={{ fontSize: SIZE.xl, fontWeight: '800', fontFamily: fonts.mono, color: colors.ink, minWidth: 36, textAlign: 'center' }}>
            {pad(m)}
          </Text>
          {stepperBtn('−', () => stepM(-5))}
        </View>
        {/* AM/PM */}
        <Pressable
          onPress={toggleAmPm}
          hitSlop={6}
          style={{ marginLeft: SPACE.xs, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md }}
        >
          <Text style={{ fontSize: SIZE.sm, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.ink }}>
            {h >= 12 ? 'PM' : 'AM'}
          </Text>
        </Pressable>
      </View>

      <Pressable
        onPress={() => setOpen(false)}
        style={{ marginTop: SPACE.lg, backgroundColor: colors.em, borderRadius: RADIUS.md, paddingVertical: SPACE.lg, minHeight: 52, alignItems: 'center', justifyContent: 'center' }}
      >
        <Text style={{ fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold, color: onAccent, letterSpacing: -0.13 }}>
          Done
        </Text>
      </Pressable>
    </>
  );

  return (
    <>
      <Pressable
        onPress={() => {
          haptic('tick');
          setOpen((o) => !(inPlace && o));
          told.current = false;
        }}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: SPACE.sm,
          backgroundColor: colors.bg,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: RADIUS.md,
          paddingVertical: SPACE.md,
          paddingHorizontal: SPACE.md,
          minHeight: 44,
        }}
      >
        <Icon name="clock" size={15} color={colors.mutedHi} />
        <Text style={{ flex: 1, fontSize: SIZE.sm, color: colors.ink, fontFamily: fonts.bold, fontWeight: '700' }}>
          {fmt12(h, m)}
        </Text>
        <Icon name="chevD" size={12} color={colors.mutedHi} />
      </Pressable>

      {open && inPlace ? <View onLayout={() => { if (told.current) return; told.current = true; onOpen?.(); }} style={{ paddingTop: SPACE.lg }}>{body}</View> : null}
      {open && !inPlace && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setOpen(false)}>
          <Pressable
            style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'center', paddingHorizontal: 32 /* own geometry: above the scale */ }}
            onPress={() => setOpen(false)}
          >
            <Pressable
              onPress={(e) => e.stopPropagation()}
              style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, padding: SPACE.lg }}
            >
              {body}
            </Pressable>
          </Pressable>
        </Modal>
      )}
    </>
  );
}
