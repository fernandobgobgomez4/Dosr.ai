// Calendar — GitHub-style monthly heatmap of the user's logged doses, plus a
// day-detail card. Lives as a tab inside Dose History. Rebuilt fresh from the
// web build's CalScreen (App.jsx.txt:5201) but wired to REAL data (the web
// version used random seeded counts and the chevL/chevR were dead buttons).
import React, { useEffect, useMemo, useState } from 'react';
import { MOTION } from '../lib/motion';
import { Text, View } from 'react-native';
import { Pressable } from './Pressable';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useTheme } from '../lib/ThemeContext';
import { useAppData } from '../lib/AppDataContext';
import { useRevenueCat } from '../lib/RevenueCatContext';
import { haptic } from '../lib/haptics';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, TYPE } from '../lib/theme';
import { LIBRARY, CATEGORIES } from '../lib/compounds';
import { localDateStr, shiftDays } from '../lib/dates';
import { Icon } from './Icon';

const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

// ── Free-tier history wall (mirrors the 30-day rule in app/more/history.tsx) ──
// Days older than the cutoff are locked for free users: their counts/dots/weight
// dot are suppressed and tapping routes to the paywall. Kept in this file's local
// scope to keep the change within the two scoped files (see history.tsx for the
// canonical copy — both must agree on FREE_HISTORY_DAYS).
const FREE_HISTORY_DAYS = 30;
const freeHistoryCutoff = () => shiftDays(-FREE_HISTORY_DAYS);

// Per-day intensity → alpha hex suffix on the accent colour.
function tintHex(cnt: number, accent: string, fallback: string): string {
  if (cnt === 0) return fallback;
  const intensity = cnt === 1 ? 0.25 : cnt === 2 ? 0.5 : cnt === 3 ? 0.75 : 1;
  const alpha = 0.15 + intensity * 0.55;
  const aByte = Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0');
  return `${accent}${aByte}`;
}

export function CalendarView() {
  const { colors } = useTheme();
  const { doses, weights, unitSystem } = useAppData();
  const { isPaid, entitlementsKnown, presentPaywall } = useRevenueCat();
  const historyCutoff = useMemo(() => freeHistoryCutoff(), []);

  const today = new Date();
  const [shown, setShown] = useState<{ y: number; m: number }>({
    y: today.getFullYear(),
    m: today.getMonth(),
  });
  const [sel, setSel] = useState<number | null>(null);

  // Reset selection when the displayed month changes.
  useEffect(() => {
    setSel(null);
  }, [shown.y, shown.m]);

  const isImperial = unitSystem === 'imperial';
  const wDisp = (kg: number) => (isImperial ? kg * 2.20462 : kg).toFixed(1);
  const wUnit = isImperial ? 'lb' : 'kg';

  // Use the same date-key format the rest of the app uses for doses. Must be
  // localDateStr: toISOString() on a local-midnight Date shifts every cell a day
  // earlier for UTC+ users, putting the whole heatmap on the wrong squares.
  const keyFor = (d: number) => localDateStr(new Date(shown.y, shown.m, d));

  // Group doses + weights by date once.
  const dosesByDate = useMemo(() => {
    const out: Record<string, typeof doses> = {};
    for (const d of doses) {
      if (!d.date) continue;
      (out[d.date] = out[d.date] || []).push(d);
    }
    return out;
  }, [doses]);
  const weightByDate = useMemo(() => {
    const out: Record<string, number> = {};
    for (const w of weights) out[w.date] = w.kg;
    return out;
  }, [weights]);

  // Month grid math.
  const first = new Date(shown.y, shown.m, 1).getDay();
  const dmax = new Date(shown.y, shown.m + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array(first).fill(null),
    ...Array.from({ length: dmax }, (_, i) => i + 1),
  ];

  const monthLabel = new Date(shown.y, shown.m, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
  const isCurMonth = shown.y === today.getFullYear() && shown.m === today.getMonth();
  // Free-tier wall: a month whose LAST day is older than the cutoff is fully
  // locked — its "days logged" readout would otherwise leak dosing frequency for
  // the whole month. Month nav stays open; the banner just locks.
  const monthEndKey = localDateStr(new Date(shown.y, shown.m + 1, 0));
  const monthLocked = entitlementsKnown && !isPaid && monthEndKey < historyCutoff;

  // Days in the shown month with at least one dose logged.
  const daysLogged = useMemo(
    () =>
      cells.reduce<number>(
        (n, d) => (d != null && (dosesByDate[keyFor(d)]?.length || 0) > 0 ? n + 1 : n),
        0,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dosesByDate, shown.y, shown.m],
  );

  // Total doses logged in the shown month (real count — replaces the old
  // decorative bar flourish that looked like data but wasn't).
  const dosesThisMonth = useMemo(
    () =>
      cells.reduce<number>(
        (n, d) => n + (d != null ? dosesByDate[keyFor(d)]?.length || 0 : 0),
        0,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dosesByDate, shown.y, shown.m],
  );

  const stepMonth = (dir: -1 | 1) => {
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
  const jumpToToday = () => {
    haptic('light');
    setShown({ y: today.getFullYear(), m: today.getMonth() });
  };

  // Selected-day data.
  const selKey = sel != null ? keyFor(sel) : null;
  const selDoses = selKey ? dosesByDate[selKey] || [] : [];
  const selWeight = selKey ? weightByDate[selKey] : undefined;

  // Per-dose category dot.
  const dotForDose = (peptide: string): string => {
    const cmp = LIBRARY.find((c) => c.name === peptide);
    const meta = cmp ? CATEGORIES.find((cat) => cat.id === cmp.cat) : null;
    return meta?.c || colors.em;
  };

  // Legend swatches at fixed percentages (matches the web's 15/35/55/75/95).
  const LEGEND_PCTS = [0.15, 0.35, 0.55, 0.75, 0.95];

  return (
    <View style={{ gap: SPACE.lg }}>
      {/* Month summary banner */}
      <View
        style={{
          backgroundColor: colors.cardHi,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: RADIUS.lg,
          paddingVertical: SPACE.lg,
          paddingHorizontal: SPACE.lg,
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          opacity: monthLocked ? 0.55 : 1,
        }}
      >
        <View>
          <Text style={{ ...TYPE.kicker, color: colors.mutedHi }}>This month</Text>
          {monthLocked ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginTop: SPACE.xs }}>
              <Icon name="lock" size={SIZE.md} color={colors.mutedHi} />
              <Text style={{ fontSize: SIZE.sm, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold }}>
                Locked
              </Text>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.sm, marginTop: 2 }}>
              <Text
                maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.xxl,
                  fontWeight: '800',
                  color: colors.white,
                  fontFamily: fonts.extrabold,
                  letterSpacing: -0.48,
                }}
              >
                {daysLogged}
              </Text>
              <Text style={{ fontSize: SIZE.sm, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.semibold }}>
                days logged
              </Text>
            </View>
          )}
        </View>
        {/* Total doses this month — real count, not decoration. */}
        <View style={{ alignItems: 'flex-end' }}>
          <Text
            maxFontSizeMultiplier={TEXT_SCALE_CAP}
            style={{
              fontSize: SIZE.xxl,
              fontWeight: '800',
              color: colors.em,
              fontFamily: fonts.extrabold,
              letterSpacing: -0.48,
            }}
          >
            {dosesThisMonth}
          </Text>
          <Text
            style={{
              fontSize: SIZE.xs,
              color: colors.mutedHi,
              fontWeight: '600',
              fontFamily: fonts.semibold,
              marginTop: 2,
            }}
          >
            {dosesThisMonth === 1 ? 'dose' : 'doses'}
          </Text>
        </View>
      </View>

      {/* Month nav row */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
          <Text
            style={{
              fontSize: SIZE.md,
              fontWeight: '700',
              color: colors.text,
              fontFamily: fonts.bold,
              letterSpacing: -0.14,
            }}
          >
            {monthLabel}
          </Text>
          {!isCurMonth && (
            <Pressable
              onPress={jumpToToday}
              hitSlop={6}
              style={{
                backgroundColor: colors.emDim,
                borderWidth: 1,
                borderColor: colors.emLine,
                borderRadius: RADIUS.sm,
                paddingVertical: 9, // own geometry: keeps the Today pill tap area at 44
                paddingHorizontal: SPACE.md,
              }}
            >
              <Text style={{ fontSize: 10, /* own geometry: Today pill */ fontWeight: '700', fontFamily: fonts.bold, color: colors.em, letterSpacing: 0.4, textTransform: 'uppercase' }}>
                Today
              </Text>
            </Pressable>
          )}
        </View>
        <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
          {(['chevL', 'chevR'] as const).map((n) => (
            <Pressable
              key={n}
              onPress={() => stepMonth(n === 'chevL' ? -1 : 1)}
              hitSlop={6}
              style={{
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: RADIUS.sm,
                width: 36,
                height: 36,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name={n} size={13} color={colors.mutedHi} />
            </Pressable>
          ))}
        </View>
      </View>

      {/* Day headers + cells (one wrapping grid, 7 cols) */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs }}>
        {DOW.map((d, i) => ( // index key: static list (weekday header)
          <View key={`h${i}`} style={{ width: '13.3%', alignItems: 'center', paddingBottom: SPACE.xs }}>
            <Text style={{ fontSize: 10, /* own geometry: weekday header in a 13.3% cell */ color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.6 }}>
              {d}
            </Text>
          </View>
        ))}
        {cells.map((d, i) => { // index key: static list (month grid cells)
          if (d == null) {
            return <View key={`e${i}`} style={{ width: '13.3%', aspectRatio: 1 }} />;
          }
          const k = keyFor(d);
          const cellLocked = entitlementsKnown && !isPaid && k < historyCutoff;
          const rawCnt = dosesByDate[k]?.length || 0;
          // Locked days reveal nothing: no count tint, no dose dots, no weight dot.
          const cnt = cellLocked ? 0 : rawCnt;
          const hasWeight = !cellLocked && weightByDate[k] != null;
          const isToday = isCurMonth && d === today.getDate();
          const isSel = d === sel;
          const bg = isSel ? colors.emDim : tintHex(cnt, colors.em, colors.sub);
          const dayColor = isSel ? colors.emHi : isToday || cnt > 0 ? colors.white : colors.muted;
          return (
            <Pressable
              key={d}
              onPress={() => {
                if (cellLocked) {
                  haptic('light');
                  presentPaywall();
                  return;
                }
                setSel((s) => (s === d ? null : d));
              }}
              style={{
                width: '13.3%',
                aspectRatio: 1,
                borderRadius: RADIUS.md,
                backgroundColor: bg,
                borderWidth: 1.5,
                borderColor: isSel ? colors.em : isToday ? colors.emHi : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
                opacity: cellLocked ? 0.55 : 1,
              }}
            >
              {hasWeight && (
                <View
                  style={{
                    position: 'absolute',
                    top: 3,
                    right: 3,
                    width: 5,
                    height: 5,
                    borderRadius: 2.5,
                    backgroundColor: colors.cyan,
                  }}
                />
              )}
              <Text
                style={{
                  fontSize: SIZE.xs, // own geometry: day number in a fixed cell
                  fontWeight: isToday || isSel ? '800' : '600',
                  color: dayColor,
                  fontFamily: isToday || isSel ? fonts.extrabold : fonts.semibold,
                }}
              >
                {d}
              </Text>
              {cnt > 0 && (
                <View style={{ flexDirection: 'row', gap: 1.5, marginTop: 2 }}>
                  {Array.from({ length: Math.min(cnt, 3) }).map((_, j) => ( // index key: static list (dots)
                    <View
                      key={j}
                      style={{
                        width: 3,
                        height: 3,
                        borderRadius: 1.5,
                        backgroundColor: cnt >= 4 ? colors.emHi : 'rgba(255,255,255,0.7)',
                      }}
                    />
                  ))}
                </View>
              )}
              {cellLocked && rawCnt > 0 && (
                <View style={{ marginTop: 1 }}>
                  <Icon name="lock" size={7} /* own geometry: lock in a fixed cell */ color={colors.mutedHi} strokeWidth={2.4} />
                </View>
              )}
            </Pressable>
          );
        })}
      </View>

      {/* Day-detail card */}
      {sel != null && (
        <Animated.View
          entering={FadeIn.duration(MOTION.duration.nav)}
          style={{
            backgroundColor: colors.cardHi,
            borderWidth: 1,
            borderColor: selDoses.length > 0 || selWeight != null ? colors.emLine : colors.border,
            borderRadius: RADIUS.lg,
            paddingVertical: SPACE.lg,
            paddingHorizontal: SPACE.lg,
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACE.md, gap: SPACE.sm }}>
            <Text
              style={{
                flex: 1,
                fontSize: SIZE.sm,
                fontWeight: '700',
                color: colors.white,
                fontFamily: fonts.bold,
                letterSpacing: -0.13,
              }}
            >
              {new Date(shown.y, shown.m, sel).toLocaleDateString('en-US', {
                weekday: 'long',
                month: 'short',
                day: 'numeric',
              })}
            </Text>
            <View style={{ flexDirection: 'row', gap: SPACE.xs }}>
              {selWeight != null && (
                <View
                  style={{
                    backgroundColor: 'rgba(34,211,238,0.12)',
                    borderWidth: 1,
                    borderColor: 'rgba(34,211,238,0.32)',
                    paddingVertical: SPACE.xs,
                    paddingHorizontal: 8,
                    borderRadius: 5,
                  }}
                >
                  <Text
                    style={{ fontSize: 10, /* own geometry: badge */ color: colors.cyan, fontWeight: '700', fontFamily: fonts.mono, letterSpacing: 0.5, textTransform: 'uppercase' }}
                  >
                    {wDisp(selWeight)}
                    {wUnit}
                  </Text>
                </View>
              )}
              {selDoses.length > 0 && (
                <View
                  style={{
                    backgroundColor: colors.emDim,
                    borderWidth: 1,
                    borderColor: colors.emLine,
                    paddingVertical: SPACE.xs,
                    paddingHorizontal: 8,
                    borderRadius: 5,
                  }}
                >
                  <Text
                    style={{ fontSize: 10, /* own geometry: badge */ color: colors.em, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.5, textTransform: 'uppercase' }}
                  >
                    {selDoses.length} dose{selDoses.length === 1 ? '' : 's'}
                  </Text>
                </View>
              )}
            </View>
          </View>

          {selDoses.length === 0 && selWeight == null ? (
            <Text style={{ fontSize: SIZE.sm, color: colors.muted, fontFamily: fonts.regular }}>
              Quiet day — nothing was logged.
            </Text>
          ) : selDoses.length > 0 ? (
            <View>
              {selDoses.map((d, i) => (
                <View
                  key={d.id}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingVertical: SPACE.sm,
                    borderBottomWidth: i === selDoses.length - 1 ? 0 : 1,
                    borderBottomColor: colors.sub,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, flex: 1, minWidth: 0 }}>
                    <View
                      style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dotForDose(d.peptide) }}
                    />
                    <Text
                      numberOfLines={1}
                      style={{ flexShrink: 1, fontSize: SIZE.sm, color: colors.text, fontWeight: '600', fontFamily: fonts.semibold }}
                    >
                      {d.peptide}
                    </Text>
                  </View>
                  <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500' }}>
                    {d.amount || ''}
                    {d.unit || ''}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={{ fontSize: SIZE.sm, color: colors.text, fontFamily: fonts.regular }}>
              Weight check-in logged.
            </Text>
          )}
        </Animated.View>
      )}

      {/* Legend */}
      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: SPACE.sm, paddingTop: SPACE.xs }}>
        <Text style={{ fontSize: 9.5, /* own geometry: legend label beside 14px swatches */ color: colors.mutedHi, fontWeight: '600', letterSpacing: 0.5, fontFamily: fonts.semibold }}>
          Less
        </Text>
        {LEGEND_PCTS.map((alpha, i) => { // index key: static list (legend)
          const aByte = Math.round(alpha * 255)
            .toString(16)
            .padStart(2, '0');
          return (
            <View
              key={i}
              style={{
                width: 14,
                height: 14,
                borderRadius: 4,
                backgroundColor: `${colors.em}${aByte}`,
              }}
            />
          );
        })}
        <Text style={{ fontSize: 9.5, /* own geometry: legend label beside 14px swatches */ color: colors.mutedHi, fontWeight: '600', letterSpacing: 0.5, fontFamily: fonts.semibold }}>
          More
        </Text>
      </View>
    </View>
  );
}
