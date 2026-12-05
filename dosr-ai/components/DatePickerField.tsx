// Reusable date selector — a tappable field that opens a compact month-grid
// calendar popover, so users pick a date instead of typing "YYYY-MM-DD".
//
// - Defaults are driven by the caller; "Today" is the obvious default in the UI.
// - Dates after `maxDate` (default: today) are disabled — you can't log for the
//   future.
// - Fully custom (no native datetimepicker dependency, so it works in any build
//   including Expo Go), styled to match the app's CalendarView.
// - Uses LOCAL date formatting (not toISOString) so picking a day never shifts
//   by one in positive-UTC timezones.
import React, { useState } from 'react';
import { Modal, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { useTheme } from '../lib/ThemeContext';
import { haptic } from '../lib/haptics';
import { fonts, RADIUS, SCRIM, SIZE, SPACE } from '../lib/theme';
import { localDateStr, shiftDays } from '../lib/dates';
import { Icon } from './Icon';

const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

const todayLocal = () => localDateStr();
const yesterdayLocal = () => shiftDays(-1);

function parseYmd(s: string): { y: number; m: number; d: number } {
  const parts = (s || '').split('-').map((x) => parseInt(x, 10));
  if (parts.length !== 3 || parts.some((n) => isNaN(n))) {
    const t = new Date();
    return { y: t.getFullYear(), m: t.getMonth(), d: t.getDate() };
  }
  return { y: parts[0], m: parts[1] - 1, d: parts[2] };
}

// Friendly label for the field: Today / Yesterday / "Mon, Jan 6, 2026".
function friendlyLabel(value: string): string {
  if (value === todayLocal()) return 'Today';
  if (value === yesterdayLocal()) return 'Yesterday';
  const { y, m, d } = parseYmd(value);
  return new Date(y, m, d).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function DatePickerField({
  value,
  onChange,
  maxDate = todayLocal(),
  placeholder,
  onClear,
}: {
  value: string;
  onChange: (date: string) => void;
  maxDate?: string;
  placeholder?: string;
  onClear?: () => void;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const sel = parseYmd(value);
  const [shown, setShown] = useState<{ y: number; m: number }>({ y: sel.y, m: sel.m });
  const isEmpty = !value;

  const openPicker = () => {
    const s = parseYmd(value);
    setShown({ y: s.y, m: s.m }); // re-center on the current value each open
    haptic('tick');
    setOpen(true);
  };

  const first = new Date(shown.y, shown.m, 1).getDay();
  const dmax = new Date(shown.y, shown.m + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array(first).fill(null),
    ...Array.from({ length: dmax }, (_, i) => i + 1),
  ];
  const monthLabel = new Date(shown.y, shown.m, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const step = (dir: -1 | 1) => {
    haptic('tick');
    setShown((s) => {
      let y = s.y;
      let m = s.m + dir;
      if (m < 0) {
        m = 11;
        y -= 1;
      } else if (m > 11) {
        m = 0;
        y += 1;
      }
      return { y, m };
    });
  };

  const commit = (k: string) => {
    if (k > maxDate) return; // future disabled
    haptic('tick');
    onChange(k);
    setOpen(false);
  };

  const today = todayLocal();
  const yesterday = yesterdayLocal();
  const quick = [
    { l: 'Today', k: today },
    { l: 'Yesterday', k: yesterday },
  ];

  return (
    <>
      <Pressable
        onPress={openPicker}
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
        <Icon name="cal" size={15} color={colors.mutedHi} />
        <Text
          style={{
            flex: 1,
            fontSize: SIZE.sm,
            color: isEmpty ? colors.muted : colors.white,
            fontFamily: fonts.bold,
            fontWeight: '700',
          }}
        >
          {isEmpty ? placeholder ?? 'Pick a date' : friendlyLabel(value)}
        </Text>
        {!isEmpty && onClear ? (
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              haptic('tick');
              onClear();
            }}
            hitSlop={14}
            style={{ padding: SPACE.xs }}
          >
            <Icon name="x" size={12} color={colors.muted} />
          </Pressable>
        ) : (
          <Icon name="chevD" size={13} color={colors.mutedHi} />
        )}
      </Pressable>

      {open && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setOpen(false)}>
          <Pressable
            style={{ flex: 1, backgroundColor: SCRIM, justifyContent: 'center', paddingHorizontal: 28 /* own geometry: above the scale */ }}
            onPress={() => setOpen(false)}
          >
            <Pressable
              onPress={(e) => e.stopPropagation()}
              style={{
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: RADIUS.lg,
                padding: SPACE.lg,
              }}
            >
              {/* Quick chips */}
              <View style={{ flexDirection: 'row', gap: SPACE.sm, marginBottom: SPACE.lg }}>
                {quick.map((q) => {
                  const active = value === q.k;
                  const disabled = q.k > maxDate;
                  return (
                    <Pressable
                      key={q.l}
                      onPress={() => commit(q.k)}
                      disabled={disabled}
                      hitSlop={6}
                      style={{
                        flex: 1,
                        alignItems: 'center',
                        paddingVertical: SPACE.sm,
                        borderRadius: RADIUS.md,
                        backgroundColor: active ? colors.emDim : colors.card,
                        borderWidth: 1,
                        borderColor: active ? colors.emLine : colors.border,
                        opacity: disabled ? 0.4 : 1,
                      }}
                    >
                      <Text style={{ fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold, color: active ? colors.em : colors.text }}>
                        {q.l}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Month nav */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACE.md }}>
                <Pressable
                  onPress={() => step(-1)}
                  hitSlop={6}
                  style={{ width: 36, height: 36, borderRadius: RADIUS.sm, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Icon name="chevL" size={13} color={colors.mutedHi} />
                </Pressable>
                <Text style={{ fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.white, letterSpacing: -0.2 }}>
                  {monthLabel}
                </Text>
                <Pressable
                  onPress={() => step(1)}
                  hitSlop={6}
                  style={{ width: 36, height: 36, borderRadius: RADIUS.sm, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Icon name="chevR" size={13} color={colors.mutedHi} />
                </Pressable>
              </View>

              {/* Day grid (7 columns) */}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {DOW.map((d, i) => ( // index key: static list (weekday header)
                  <View key={`h${i}`} style={{ width: `${100 / 7}%`, alignItems: 'center', paddingBottom: SPACE.sm }}>
                    <Text style={{ fontSize: 10, /* own geometry: weekday header in a 1/7 cell */ color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold }}>
                      {d}
                    </Text>
                  </View>
                ))}
                {cells.map((d, i) => { // index key: static list (month grid cells)
                  if (d == null) {
                    return <View key={`e${i}`} style={{ width: `${100 / 7}%`, aspectRatio: 1 }} />;
                  }
                  const k = ymd(shown.y, shown.m, d);
                  const isSel = k === value;
                  const isToday = k === today;
                  const disabled = k > maxDate;
                  return (
                    <View key={k} style={{ width: `${100 / 7}%`, aspectRatio: 1, padding: 2 }}>
                      <Pressable
                        onPress={() => commit(k)}
                        disabled={disabled}
                        style={{
                          flex: 1,
                          borderRadius: RADIUS.md,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: isSel ? colors.em : 'transparent',
                          borderWidth: isToday && !isSel ? 1 : 0,
                          borderColor: colors.emLine,
                          opacity: disabled ? 0.25 : 1,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 12.5, // own geometry: day number in a fixed 1/7 cell
                            fontWeight: isSel || isToday ? '800' : '600',
                            fontFamily: isSel || isToday ? fonts.extrabold : fonts.semibold,
                            color: isSel ? '#000' : isToday ? colors.em : colors.text,
                          }}
                        >
                          {d}
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </Pressable>
          </Pressable>
        </Modal>
      )}
    </>
  );
}
