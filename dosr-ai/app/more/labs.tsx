// Labs — two top-level tabs: Bloodwork and Serum.
// Bloodwork is a full port of the web BloodworkScreen (App.jsx:10899): a
// 4-tab UI (Overview / Panels / Compare / Insights) over a persisted list of
// lab draws, with marker flagging, status notes, comparison + AI-style
// insights, and a multi-stage upload sheet.
// Serum hosts the pharmacokinetic curves from PharmacokineticsScreen
// (App.jsx:9281).
import React, { useEffect, useMemo, useState } from 'react';
import { listLayout } from '../../lib/motionAnims';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH } from '../../lib/depth';
import { useAppData } from '../../lib/AppDataContext';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { haptic } from '../../lib/haptics';
import { C, fonts, RADIUS, SIZE, SPACE, TYPE } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import {
  ALL_MARKERS,
  BLOODWORK_PANELS,
  isFlaggedStatus,
  markerStatus,
  statusColor,
  statusLabel,
  statusNote,
  type EnrichedMarker,
} from '../../lib/bloodworkPanels';
import { Icon, type IconName } from '../../components/Icon';
import { Mascot } from '../../components/Mascot';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { SerumLevelsView } from '../../components/SerumLevelsView';
import { SplitHeader } from '../../components/SplitHeader';
import { BloodworkUploadSheet, type BloodworkDraw } from '../../components/BloodworkUploadSheet';
import { useWinFeedback } from '../../components/winFeedback';
import { useSelectPop } from '../../components/SelectPop';
import { MOTION } from '../../lib/motion';

// Free-tier bloodwork wall: only the N most-recent draws are fully viewable for free
// users; older draws are visible-but-locked. Paid users see all. (Locked product spec.)
// Bloodwork is Pro only (Fernando 11-04): logging and scanning draws. Free
// accounts keep any draws they already logged; they show locked behind Pro.
const FREE_DRAW_LIMIT = 0;

// ── Small primitive: 1/3-width stat tile used in the Overview summary card.
function SummaryStat({ label, count, color }: { label: string; count: number; color: string }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: RADIUS.md,
        paddingVertical: 10,
        paddingHorizontal: SPACE.sm,
        alignItems: 'center',
      }}
    >
      <AnimatedNumber
        value={count}
        style={{ fontSize: SIZE.lg, fontWeight: '800', color, fontFamily: fonts.extrabold, letterSpacing: -0.45 }}
      />
      <Text
        style={{
          fontSize: 9, // own geometry: three-up stat tiles; 'BORDERLINE' at 11 would wrap on a 375pt phone
          color: colors.mutedHi,
          fontWeight: '700',
          fontFamily: fonts.bold,
          letterSpacing: 0.54,
          textTransform: 'uppercase',
          marginTop: 2,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

// ── Overview quick-action tile (Upload / Manual Entry).
function ActionTile({
  icon,
  label,
  sublabel,
  onPress,
}: {
  icon: IconName;
  label: string;
  sublabel: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={{
        flex: 1,
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: RADIUS.md,
        paddingVertical: SPACE.md,
        paddingHorizontal: SPACE.md,
        minHeight: 44,
        gap: 6,
      }}
    >
      <View
        style={{
          width: 28,
          height: 28,
          borderRadius: RADIUS.sm,
          backgroundColor: colors.emDim,
          borderWidth: 1,
          borderColor: colors.emLine,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={icon} size={14} color={colors.em} strokeWidth={2} />
      </View>
      <View>
        <Text
          style={{
            fontSize: SIZE.sm,
            fontWeight: '800',
            color: colors.white,
            fontFamily: fonts.extrabold,
            letterSpacing: -0.125,
          }}
        >
          {label}
        </Text>
        <Text
          style={{
            fontSize: SIZE.xs,
            color: colors.mutedHi,
            fontFamily: fonts.regular,
            marginTop: 2,
            lineHeight: 14.2,
          }}
        >
          {sublabel}
        </Text>
      </View>
    </Pressable>
  );
}

// ── Flagged marker preview card (Overview).
function FlaggedMarkerCard({
  marker,
  value,
}: {
  marker: EnrichedMarker;
  value: number;
}) {
  const { colors } = useTheme();
  const status = markerStatus(value, marker.range);
  const color = statusColor(status);
  const note = statusNote(marker.id, status);
  const flagged = isFlaggedStatus(status);
  return (
    <View
      style={{
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: `${color}55`,
        borderRadius: RADIUS.md,
        paddingVertical: 10,
        paddingHorizontal: SPACE.md,
        gap: SPACE.sm,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
        {/* 3pt status stripe — the app-wide card accent signature width. */}
        <View
          style={{ width: 3, height: 36, borderRadius: 2, backgroundColor: color, flexShrink: 0 }}
        />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={{
              fontSize: SIZE.sm,
              fontWeight: '700',
              color: colors.white,
              fontFamily: fonts.bold,
              letterSpacing: -0.125,
            }}
          >
            {marker.name}
          </Text>
          <Text
            style={{
              fontSize: SIZE.xs,
              color: colors.mutedHi,
              marginTop: 1,
              fontFamily: fonts.mono,
              fontWeight: '500',
            }}
          >
            Range: {marker.range[0]}–{marker.range[1]} {marker.unit}
          </Text>
        </View>
        {flagged && (
          <View style={{ flexShrink: 0, marginRight: SPACE.xs }}>
            <Mascot pose="worried" size={28} />
          </View>
        )}
        <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
          <Text
            style={{ fontSize: SIZE.md, fontWeight: '800', color, fontFamily: fonts.mono, letterSpacing: -0.28 }}
          >
            {value}
          </Text>
          <Text
            style={{
              fontSize: SIZE.xs,
              color: colors.mutedHi,
              fontWeight: '700',
              letterSpacing: 0.45,
              textTransform: 'uppercase',
              marginTop: 1,
              fontFamily: fonts.bold,
            }}
          >
            {statusLabel(status)}
          </Text>
        </View>
      </View>
      {!!note && (
        <Text
          style={{ fontSize: SIZE.xs, color: colors.text, lineHeight: 16, fontFamily: fonts.regular, paddingLeft: SPACE.lg }}
        >
          {note}
        </Text>
      )}
    </View>
  );
}

// ── Panel-tab marker row with collapsible detail.
function MarkerRow({
  marker,
  value,
  isOpen,
  onToggle,
  last,
}: {
  marker: EnrichedMarker;
  value: number;
  isOpen: boolean;
  onToggle: () => void;
  last: boolean;
}) {
  const { colors } = useTheme();
  const status = markerStatus(value, marker.range);
  const color = statusColor(status);
  const note = statusNote(marker.id, status);
  const flagged = isFlaggedStatus(status);
  const [min, max] = marker.range;
  const span = max - min;
  const visMin = min - span * 0.15;
  const visMax = max + span * 0.15;
  const visSpan = visMax - visMin;
  const fill = Math.max(0, Math.min(1, (value - visMin) / visSpan));
  const minPct = ((min - visMin) / visSpan) * 100;
  const maxPct = ((max - visMin) / visSpan) * 100;

  return (
    <View style={{ borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.sub }}>
      <Pressable
        onPress={() => {
          haptic('tick');
          onToggle();
        }}
        style={{
          paddingVertical: SPACE.md,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
          gap: SPACE.md,
        }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text
              style={{
                fontSize: SIZE.sm,
                fontWeight: '700',
                color: colors.white,
                fontFamily: fonts.bold,
                letterSpacing: -0.125,
                flexShrink: 1,
              }}
            >
              {marker.name}
            </Text>
            {marker.priority && (
              <View
                style={{
                  backgroundColor: colors.emDim,
                  borderWidth: 1,
                  borderColor: colors.emLine,
                  paddingVertical: 1.5,
                  paddingHorizontal: SPACE.xs,
                  borderRadius: 4,
                }}
              >
                <Text
                  style={{
                    fontSize: 8.5, // own geometry: pill beside the marker name
                    color: colors.em,
                    fontWeight: '800',
                    fontFamily: fonts.extrabold,
                    letterSpacing: 0.425,
                    textTransform: 'uppercase',
                  }}
                >
                  Priority
                </Text>
              </View>
            )}
          </View>
          {/* Range bar */}
          <View
            style={{
              position: 'relative',
              height: 6,
              backgroundColor: colors.bg,
              borderRadius: 3,
              marginTop: SPACE.sm,
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                position: 'absolute',
                left: `${minPct}%`,
                width: `${maxPct - minPct}%`,
                top: 0,
                bottom: 0,
                backgroundColor: 'rgba(16,185,129,0.18)',
                borderRadius: 3,
              }}
            />
            <View
              style={{
                position: 'absolute',
                left: `${fill * 100}%`,
                top: -2,
                bottom: -2,
                width: 3,
                marginLeft: -1.5,
                backgroundColor: color,
                borderRadius: 2,
              }}
            />
          </View>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              marginTop: 5, // own geometry: range bar labels sit under the drawn bar
            }}
          >
            <Text style={{ fontSize: SIZE.xs, color: colors.muted, fontFamily: fonts.mono, fontWeight: '600' }}>
              {min}
            </Text>
            <Text style={{ fontSize: SIZE.xs, color: colors.muted, fontFamily: fonts.mono, fontWeight: '600' }}>
              {max} {marker.unit}
            </Text>
          </View>
        </View>
        {flagged && (
          <View style={{ flexShrink: 0, marginRight: 2 }}>
            <Mascot pose="worried" size={26} />
          </View>
        )}
        <View style={{ alignItems: 'flex-end', flexShrink: 0, minWidth: 60 }}>
          <Text
            style={{ fontSize: SIZE.md, fontWeight: '800', color, fontFamily: fonts.mono, letterSpacing: -0.28 }}
          >
            {value}
          </Text>
          <Text
            style={{
              fontSize: 9, // own geometry: tight marker row value column
              color: colors.mutedHi,
              fontWeight: '700',
              letterSpacing: 0.45,
              textTransform: 'uppercase',
              marginTop: 1,
              fontFamily: fonts.bold,
            }}
          >
            {statusLabel(status)}
          </Text>
        </View>
        <View style={{ flexShrink: 0 }}>
          <View style={{ transform: [{ rotate: isOpen ? '180deg' : '0deg' }] }}>
            <Icon name="chevD" size={14} color={colors.muted} />
          </View>
        </View>
      </Pressable>
      {isOpen && (
        <Animated.View entering={FadeIn.duration(MOTION.duration.fast)} style={{ paddingHorizontal: 14, paddingBottom: SPACE.md }}>
          {!!note && (
            <View
              style={{
                backgroundColor: `${color}14`,
                borderWidth: 1,
                borderColor: `${color}40`,
                borderRadius: RADIUS.md,
                paddingVertical: SPACE.sm,
                paddingHorizontal: 10,
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: SPACE.sm,
              }}
            >
              <View style={{ marginTop: 1 }}>
                <Icon name="info" size={13} color={color} />
              </View>
              <Text style={{ flex: 1, fontSize: SIZE.xs, color: colors.text, fontFamily: fonts.regular, lineHeight: 16 }}>
                {note}
              </Text>
            </View>
          )}
          {!!marker.alert && (
            <View
              style={{
                backgroundColor: `${color}14`,
                borderWidth: 1,
                borderColor: `${color}40`,
                borderRadius: RADIUS.md,
                paddingVertical: SPACE.sm,
                paddingHorizontal: 10,
                marginTop: note ? 6 : 0,
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: SPACE.sm,
              }}
            >
              <View style={{ marginTop: 1 }}>
                <Icon name="info" size={13} color={color} />
              </View>
              <Text style={{ flex: 1, fontSize: SIZE.xs, color: colors.text, fontFamily: fonts.regular, lineHeight: 16 }}>
                {marker.alert}
              </Text>
            </View>
          )}
        </Animated.View>
      )}
    </View>
  );
}

// ── Overview draw chip — own component so useSelectPop is one-per-chip. Also
// the list-mutation item: its outer Animated.View carries entering/exiting/
// layout so newly-uploaded draws animate in and reflow their siblings.
function OverviewDrawChip({
  draw,
  selected,
  onPress,
}: {
  draw: BloodworkDraw;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const popStyle = useSelectPop(selected);
  return (
    <Animated.View
      entering={FadeInDown.duration(MOTION.duration.base)}
      exiting={FadeOut.duration(MOTION.duration.fast)}
      layout={listLayout()}
    >
      <Pressable
        onPress={onPress}
        hitSlop={6}
        style={{
          backgroundColor: selected ? colors.emDim : colors.card,
          borderWidth: 1,
          borderColor: selected ? colors.emLine : colors.border,
          borderRadius: RADIUS.md,
          paddingVertical: SPACE.sm,
          paddingHorizontal: SPACE.md,
        }}
      >
        <Animated.View style={popStyle}>
          <Text
            style={{
              fontSize: SIZE.xs,
              fontWeight: '800',
              fontFamily: fonts.extrabold,
              color: selected ? colors.em : colors.mutedHi,
              letterSpacing: -0.055,
            }}
          >
            {draw.label}
          </Text>
          <Text
            style={{
              fontSize: SIZE.xs,
              color: colors.mutedHi,
              fontFamily: fonts.mono,
              marginTop: 1,
              fontWeight: '500',
            }}
          >
            {draw.date}
          </Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

// ── Compare-tab draw chip — own component so useSelectPop is one-per-chip.
function CompareDrawChip({
  draw,
  selected,
  accent,
  onPress,
}: {
  draw: BloodworkDraw;
  selected: boolean;
  accent: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const popStyle = useSelectPop(selected);
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={{
        backgroundColor: selected ? `${accent}22` : colors.bg,
        borderWidth: 1,
        borderColor: selected ? `${accent}55` : colors.border,
        borderRadius: RADIUS.sm,
        paddingVertical: SPACE.sm,
        paddingHorizontal: 10,
      }}
    >
      <Animated.View style={popStyle}>
        <Text
          style={{
            fontSize: SIZE.xs,
            fontWeight: '700',
            fontFamily: fonts.bold,
            color: selected ? accent : colors.mutedHi,
            letterSpacing: -0.055,
          }}
        >
          {draw.label}
        </Text>
        <Text
          style={{
            fontSize: SIZE.xs,
            fontWeight: '500',
            fontFamily: fonts.mono,
            color: colors.mutedHi,
            marginTop: 1,
          }}
        >
          {draw.date}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

// ── Compare-tab picker (draw selector for Pre / On)
function ComparePicker({
  label,
  value,
  onChange,
  accent,
  draws,
  lockBefore,
  onLocked,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  accent: string;
  draws: BloodworkDraw[];
  lockBefore: number;
  onLocked: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: RADIUS.md,
        paddingVertical: 10,
        paddingHorizontal: SPACE.md,
      }}
    >
      <Text
        style={{
          fontSize: SIZE.xs,
          fontWeight: '800',
          color: accent,
          letterSpacing: 0.76,
          textTransform: 'uppercase',
          fontFamily: fonts.extrabold,
          marginBottom: SPACE.sm,
        }}
      >
        {label}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SPACE.xs }}>
        {draws.map((d, i) => {
          const locked = i < lockBefore;
          if (locked) {
            // Visible-but-locked draw: label/date obscured, tap routes to the paywall.
            return (
              <Pressable
                key={d.id}
                onPress={() => {
                  haptic('light');
                  onLocked();
                }}
                style={{
                  backgroundColor: colors.bg,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: RADIUS.sm,
                  paddingVertical: SPACE.sm,
                  paddingHorizontal: 10,
                  opacity: 0.55,
                  alignItems: 'center',
                  justifyContent: 'center',
                  minWidth: 50,
                }}
              >
                <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.regular }}>🔒</Text>
                <View style={{ height: 7, width: 26, borderRadius: 4, backgroundColor: colors.sub, marginTop: SPACE.xs }} />
              </Pressable>
            );
          }
          return (
            <CompareDrawChip
              key={d.id}
              draw={d}
              selected={value === i}
              accent={accent}
              onPress={() => {
                haptic('tick');
                onChange(i);
              }}
            />
          );
        })}
      </ScrollView>
    </View>
  );
}

// ── Compare-tab marker row (Pre vs On with arrow + %)
function CompareRow({
  marker,
  pre,
  on,
}: {
  marker: EnrichedMarker;
  pre: number | null;
  on: number | null;
}) {
  const { colors } = useTheme();
  if (pre === null || on === null) return null;
  const change = on - pre;
  const pct = pre !== 0 ? (change / pre) * 100 : 0;
  const preStatus = markerStatus(pre, marker.range);
  const onStatus = markerStatus(on, marker.range);
  const direction = change > 0 ? 'up' : change < 0 ? 'down' : 'flat';
  // Was the move toward "ok"? Green if landed ok, red if left ok, else neutral.
  const goodDirection: boolean | null =
    onStatus === 'ok' ? true : preStatus === 'ok' ? false : null;
  const arrow = direction === 'up' ? '↑' : direction === 'down' ? '↓' : '→';
  const changeColor = goodDirection === true ? C.em : goodDirection === false ? C.red : colors.mutedHi;

  return (
    <View
      style={{
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: RADIUS.md,
        paddingVertical: SPACE.md,
        paddingHorizontal: SPACE.md,
      }}
    >
      <View
        style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: SPACE.sm }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={{
              fontSize: SIZE.sm,
              fontWeight: '700',
              color: colors.white,
              fontFamily: fonts.bold,
              letterSpacing: -0.125,
            }}
          >
            {marker.name}
          </Text>
          <Text
            style={{
              fontSize: SIZE.xs,
              color: colors.mutedHi,
              marginTop: 1,
              fontFamily: fonts.mono,
              fontWeight: '500',
            }}
          >
            {marker.panelLabel} · {marker.unit}
          </Text>
        </View>
        <Text
          style={{
            fontSize: SIZE.sm,
            fontWeight: '800',
            color: changeColor,
            fontFamily: fonts.mono,
            letterSpacing: -0.26,
          }}
        >
          {arrow} {Math.abs(pct).toFixed(0)}%
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
        <View
          style={{
            flex: 1,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: RADIUS.sm,
            paddingVertical: SPACE.sm,
            paddingHorizontal: SPACE.sm,
          }}
        >
          <Text
            style={{
              fontSize: SIZE.xs,
              color: colors.cyan,
              fontWeight: '800',
              letterSpacing: 0.72,
              textTransform: 'uppercase',
              fontFamily: fonts.extrabold,
            }}
          >
            Pre
          </Text>
          <Text
            style={{
              fontSize: SIZE.sm,
              fontWeight: '800',
              color: statusColor(preStatus),
              fontFamily: fonts.mono,
              letterSpacing: -0.26,
              marginTop: 1,
            }}
          >
            {pre}
          </Text>
        </View>
        <View
          style={{
            flex: 1,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: RADIUS.sm,
            paddingVertical: SPACE.sm,
            paddingHorizontal: SPACE.sm,
          }}
        >
          <Text
            style={{
              fontSize: SIZE.xs,
              color: colors.em,
              fontWeight: '800',
              letterSpacing: 0.72,
              textTransform: 'uppercase',
              fontFamily: fonts.extrabold,
            }}
          >
            On
          </Text>
          <Text
            style={{
              fontSize: SIZE.sm,
              fontWeight: '800',
              color: statusColor(onStatus),
              fontFamily: fonts.mono,
              letterSpacing: -0.26,
              marginTop: 1,
            }}
          >
            {on}
          </Text>
        </View>
      </View>
    </View>
  );
}

// ── Insights-tab card (per flagged marker)
function InsightCard({ marker, value }: { marker: EnrichedMarker; value: number }) {
  const { colors } = useTheme();
  const status = markerStatus(value, marker.range);
  const color = statusColor(status);
  const flagged = isFlaggedStatus(status);
  const recommendation =
    marker.alert ||
    statusNote(marker.id, status) ||
    "This one's outside range. Worth a conversation with your provider if it sticks.";

  return (
    <View
      style={{
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: `${color}55`,
        borderRadius: RADIUS.lg,
        paddingVertical: SPACE.md,
        paddingHorizontal: 14,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        {flagged ? (
          <View
            style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
          >
            <Mascot pose="worried" size={36} />
          </View>
        ) : (
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: RADIUS.md,
              backgroundColor: `${color}22`,
              borderWidth: 1,
              borderColor: `${color}55`,
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Icon name="warn" size={15} color={color} />
          </View>
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={{
              fontSize: SIZE.sm,
              fontWeight: '800',
              color: colors.white,
              fontFamily: fonts.extrabold,
              letterSpacing: -0.195,
            }}
          >
            {marker.name}
          </Text>
          <Text
            style={{
              fontSize: SIZE.xs,
              color: colors.mutedHi,
              marginTop: 1,
              fontFamily: fonts.mono,
              fontWeight: '500',
            }}
          >
            {value} {marker.unit} · Range {marker.range[0]}–{marker.range[1]}
          </Text>
        </View>
        <View
          style={{
            backgroundColor: `${color}1a`,
            borderWidth: 1,
            borderColor: `${color}55`,
            paddingVertical: SPACE.xs,
            paddingHorizontal: SPACE.sm,
            borderRadius: 5,
          }}
        >
          <Text
            style={{
              fontSize: 9.5, // own geometry: status pill
              color,
              fontWeight: '800',
              letterSpacing: 0.475,
              textTransform: 'uppercase',
              fontFamily: fonts.extrabold,
            }}
          >
            {statusLabel(status)}
          </Text>
        </View>
      </View>
      <Text style={{ fontSize: SIZE.sm, color: colors.text, lineHeight: 18, fontFamily: fonts.regular }}>
        {recommendation}
      </Text>
    </View>
  );
}

// ── Bloodwork — full screen content
function BloodworkView() {
  const { colors, accentKey } = useTheme();
  const onAccent = accentKey === 'rose' ? '#fff' : '#000';
  // bloodworkDraws lives in AppDataContext now so the Supabase mirror can
  // observe + sync it (same AsyncStorage key as before).
  const { bloodworkDraws: draws, setBloodworkDraws: setDraws } = useAppData();
  const win = useWinFeedback();
  const sortedDraws = useMemo(
    () => [...draws].sort((a, b) => (a.date || '').localeCompare(b.date || '')),
    [draws],
  );
  const { isPaid, entitlementsKnown, presentPaywall } = useRevenueCat();
  // Index below which draws are locked for free users (= all but the 3 most recent,
  // since sortedDraws is oldest-first). 0 when paid or when ≤3 draws (nothing locked).
  const lockBefore =
    isPaid || !entitlementsKnown ? 0 : Math.max(0, sortedDraws.length - FREE_DRAW_LIMIT);

  const [tab, setTab] = useState<'overview' | 'panels' | 'compare' | 'insights'>('overview');
  const [drawIdx, setDrawIdx] = useState(0);
  const [comparePre, setComparePre] = useState(0);
  const [compareOn, setCompareOn] = useState(0);
  const [openMarker, setOpenMarker] = useState<string | null>(null);
  const [showUpload, setShowUploadRaw] = useState(false);
  const [showManual, setShowManualRaw] = useState(false);
  // Opening either add sheet is Pro; free accounts get the paywall instead.
  const proOnly = (open: (v: boolean) => void) => (v: boolean) => {
    if (v && entitlementsKnown && !isPaid) {
      haptic('light');
      presentPaywall();
      return;
    }
    open(v);
  };
  const setShowUpload = proOnly(setShowUploadRaw);
  const setShowManual = proOnly(setShowManualRaw);

  // Keep selections valid as draws change, and enforce the free wall: drawIdx and
  // On-cycle default to the latest draw (always unlocked), Pre-cycle to the first
  // unlocked draw — so the detail panes never render a locked (older) draw by default.
  // Locked chips can't be tapped (they route to the paywall), so selection stays in
  // the unlocked range between data/subscription changes.
  useEffect(() => {
    const len = sortedDraws.length;
    if (len === 0) {
      setDrawIdx(0);
      setComparePre(0);
      setCompareOn(0);
      return;
    }
    setDrawIdx(len - 1);
    setCompareOn(len - 1);
    setComparePre(lockBefore);
  }, [sortedDraws.length, lockBefore]);

  const readVal = (idx: number, mid: string): number | null => {
    const d = sortedDraws[idx];
    if (!d || !d.values) return null;
    const v = d.values[mid];
    return typeof v === 'number' && !isNaN(v) ? v : null;
  };

  const flagged: { marker: EnrichedMarker; value: number }[] = useMemo(() => {
    if (sortedDraws.length === 0) return [];
    return ALL_MARKERS.flatMap((m) => {
      const v = readVal(drawIdx, m.id);
      if (v === null) return [];
      const s = markerStatus(v, m.range);
      return s === 'low' || s === 'low-far' || s === 'high' || s === 'high-far'
        ? [{ marker: m, value: v }]
        : [];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortedDraws, drawIdx]);
  const borderline = useMemo(() => {
    if (sortedDraws.length === 0) return [];
    return ALL_MARKERS.flatMap((m) => {
      const v = readVal(drawIdx, m.id);
      if (v === null) return [];
      const s = markerStatus(v, m.range);
      return s === 'borderline-low' || s === 'borderline-high' ? [{ marker: m, value: v }] : [];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortedDraws, drawIdx]);
  const haveCount = useMemo(() => {
    if (sortedDraws.length === 0) return 0;
    return ALL_MARKERS.filter((m) => readVal(drawIdx, m.id) !== null).length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortedDraws, drawIdx]);
  const inRange = haveCount - flagged.length - borderline.length;

  const TABS: { id: typeof tab; l: string }[] = [
    { id: 'overview', l: 'Overview' },
    { id: 'panels', l: 'Panels' },
    { id: 'compare', l: 'Compare' },
    { id: 'insights', l: 'Insights' },
  ];

  const kicker = { ...TYPE.kicker, color: colors.mutedHi };

  return (
    <View style={{ gap: SPACE.md }}>
      {/* 4-tab strip */}
      <View
        style={{
          flexDirection: 'row',
          gap: SPACE.xs,
          backgroundColor: colors.card,
          ...CARD_DEPTH,
          padding: SPACE.xs,
          borderRadius: RADIUS.md,
          borderWidth: 1,
          borderColor: colors.border,
        }}
      >
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => {
                haptic('tick');
                setTab(t.id);
              }}
              style={{
                flex: 1,
                backgroundColor: active ? colors.em : 'transparent',
                borderRadius: RADIUS.sm,
                paddingVertical: SPACE.md,
                minHeight: 44,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text
                style={{
                  fontSize: SIZE.xs,
                  fontWeight: '700',
                  fontFamily: fonts.bold,
                  color: active ? '#000' : colors.mutedHi,
                }}
              >
                {t.l}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Your uploads: Upload first, then every draw oldest → newest, one row */}
      {sortedDraws.length > 0 && (
        <View style={{ gap: SPACE.sm }}>
          <Text style={kicker}>Your uploads</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6, alignItems: 'stretch', paddingRight: SPACE.xs }}
          >
            <Pressable
              onPress={() => {
                haptic('light');
                setShowUpload(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Upload a lab"
              style={{
                backgroundColor: colors.em,
                borderRadius: RADIUS.md,
                paddingVertical: SPACE.sm,
                paddingHorizontal: SPACE.md,
                minHeight: 44,
                flexDirection: 'row',
                alignItems: 'center',
                gap: SPACE.xs,
              }}
            >
              <Icon name="plus" size={13} color={onAccent} strokeWidth={2.6} />
              <Text style={{ fontSize: SIZE.xs, fontWeight: '800', fontFamily: fonts.extrabold, color: onAccent }}>Upload</Text>
            </Pressable>
            {sortedDraws.map((d, i) => {
              const locked = i < lockBefore;
              if (locked) {
                // Visible-but-locked draw: label/date obscured, tap → paywall.
                return (
                  <Pressable
                    key={d.id}
                    onPress={() => {
                      haptic('light');
                      presentPaywall();
                    }}
                    style={{
                      backgroundColor: colors.card,
                      ...CARD_DEPTH,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: RADIUS.md,
                      paddingVertical: SPACE.sm,
                      paddingHorizontal: SPACE.md,
                      opacity: 0.55,
                      alignItems: 'center',
                      justifyContent: 'center',
                      minWidth: 56,
                    }}
                  >
                    <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.regular }}>🔒</Text>
                    <View style={{ height: 7, width: 30, borderRadius: 4, backgroundColor: colors.sub, marginTop: SPACE.xs }} />
                  </Pressable>
                );
              }
              return (
                <OverviewDrawChip
                  key={d.id}
                  draw={d}
                  selected={drawIdx === i}
                  onPress={() => {
                    haptic('tick');
                    setDrawIdx(i);
                  }}
                />
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* Empty state if no draws */}
      {sortedDraws.length === 0 ? (
        <View
          style={{
            backgroundColor: colors.card,
            ...CARD_DEPTH,
            borderWidth: 1,
            borderColor: colors.border,
            borderStyle: 'dashed',
            borderRadius: RADIUS.lg,
            paddingTop: 32,
            paddingHorizontal: 18,
            paddingBottom: 32,
            alignItems: 'center',
          }}
        >
          <View style={{ marginBottom: SPACE.md }}>
            <Mascot pose="idle" size={88} />
          </View>
          <Text
            style={{
              fontSize: SIZE.md,
              fontWeight: '800',
              color: colors.white,
              fontFamily: fonts.extrabold,
              letterSpacing: -0.21,
              textAlign: 'center',
            }}
          >
            Add your labs — snap a photo, upload a file, or type them in.
          </Text>
          <Text
            style={{
              fontSize: SIZE.xs,
              color: colors.mutedHi,
              marginTop: SPACE.xs,
              fontFamily: fonts.regular,
              lineHeight: 17,
              textAlign: 'center',
              maxWidth: 280,
            }}
          >
            Or enter values by hand — either way I&apos;ll start charting trends.
          </Text>
          <Pressable
            onPress={() => {
              haptic('light');
              setShowUpload(true);
            }}
            style={{
              marginTop: 18,
              backgroundColor: colors.em,
              borderRadius: RADIUS.md,
              paddingVertical: SPACE.lg,
              paddingHorizontal: 22,
              minHeight: 52,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: SPACE.sm,
            }}
          >
            <Icon name="save" size={15} color="#000" strokeWidth={2.5} />
            <Text
              style={{
                fontSize: SIZE.md,
                fontWeight: '800',
                fontFamily: fonts.extrabold,
                color: '#000',
                letterSpacing: -0.125,
              }}
            >
              Add your first lab
            </Text>
          </Pressable>
        </View>
      ) : (
        <Animated.View key={tab} entering={FadeIn.duration(MOTION.duration.nav)} style={{ gap: SPACE.md }}>
          {/* ── OVERVIEW ─────────────────────────────────────────────── */}
          {tab === 'overview' && (
            <>

              {/* Free-tier wall affordance — only when older draws are actually locked. */}
              {entitlementsKnown && !isPaid && sortedDraws.length > FREE_DRAW_LIMIT && (
                <Pressable
                  onPress={() => {
                    haptic('light');
                    presentPaywall();
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    backgroundColor: colors.emDim,
                    borderWidth: 1,
                    borderColor: colors.emLine,
                    borderRadius: RADIUS.md,
                    paddingVertical: SPACE.sm,
                  }}
                >
                  <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.regular }}>🔒</Text>
                  <Text
                    style={{
                      fontSize: SIZE.xs,
                      color: colors.em,
                      fontWeight: '700',
                      fontFamily: fonts.bold,
                      letterSpacing: 0.3,
                    }}
                  >
                    Unlock older draws with Pro
                  </Text>
                </Pressable>
              )}

              {/* Summary card */}
              <Animated.View
                entering={FadeInDown.duration(MOTION.duration.base).delay(55)}
                style={{
                  backgroundColor: colors.cardHi,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: RADIUS.lg,
                  paddingVertical: 14,
                  paddingHorizontal: SPACE.lg,
                }}
              >
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    marginBottom: 14,
                  }}
                >
                  <View>
                    <Text style={kicker}>Latest Draw</Text>
                    <Text
                      style={{
                        fontSize: SIZE.md,
                        color: colors.white,
                        fontWeight: '800',
                        fontFamily: fonts.extrabold,
                        marginTop: SPACE.xs,
                        letterSpacing: -0.225,
                      }}
                    >
                      {sortedDraws[drawIdx]?.label}
                    </Text>
                    <Text
                      style={{
                        fontSize: SIZE.xs,
                        color: colors.mutedHi,
                        fontFamily: fonts.mono,
                        marginTop: 1,
                      }}
                    >
                      {sortedDraws[drawIdx]?.date}
                    </Text>
                  </View>
                  <AnimatedNumber
                    value={flagged.length}
                    style={{
                      fontSize: SIZE.xxl,
                      fontWeight: '800',
                      color: flagged.length > 0 ? C.red : colors.em,
                      fontFamily: fonts.extrabold,
                      letterSpacing: -1.2,
                    }}
                  />
                </View>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <SummaryStat label="In range" count={inRange} color={C.em} />
                  <SummaryStat label="Borderline" count={borderline.length} color="#fbbf24" />
                  <SummaryStat label="Heads up" count={flagged.length} color={C.red} />
                </View>
              </Animated.View>

              {/* Quick actions */}
              <Animated.View
                entering={FadeInDown.duration(MOTION.duration.base).delay(110)}
                style={{ flexDirection: 'row', gap: SPACE.sm }}
              >
                <ActionTile
                  icon="save"
                  label="Upload Lab"
                  sublabel="Photo, screenshot, or CSV"
                  onPress={() => {
                    haptic('light');
                    setShowUpload(true);
                  }}
                />
                <ActionTile
                  icon="plus"
                  label="Manual Entry"
                  sublabel="Type values yourself"
                  onPress={() => {
                    haptic('light');
                    setShowManual(true);
                  }}
                />
              </Animated.View>

              {/* Flagged markers preview */}
              {flagged.length > 0 && (
                <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(165)}>
                  <Text style={[kicker, { marginBottom: SPACE.sm }]}>Out of range</Text>
                  <View style={{ gap: SPACE.sm }}>
                    {flagged.slice(0, 4).map(({ marker, value }) => (
                      <FlaggedMarkerCard key={marker.id} marker={marker} value={value} />
                    ))}
                  </View>
                </Animated.View>
              )}

              {/* AI insights teaser */}
              <Animated.View
                entering={FadeInDown.duration(MOTION.duration.base).delay(220)}
                style={{
                  backgroundColor: colors.emDim,
                  borderWidth: 1,
                  borderColor: colors.emLine,
                  borderRadius: RADIUS.lg,
                  paddingVertical: 14,
                  paddingHorizontal: 14,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: SPACE.sm }}>
                  <View
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: RADIUS.md,
                      backgroundColor: colors.emDim,
                      borderWidth: 1,
                      borderColor: colors.emLine,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon name="spark" size={15} color={colors.em} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        fontSize: SIZE.sm,
                        fontWeight: '800',
                        color: colors.white,
                        fontFamily: fonts.extrabold,
                        letterSpacing: -0.195,
                      }}
                    >
                      Insights
                    </Text>
                    <Text
                      style={{
                        fontSize: SIZE.xs,
                        color: colors.mutedHi,
                        marginTop: 1,
                        fontFamily: fonts.regular,
                      }}
                    >
                      Personalized recommendations from your bloodwork
                    </Text>
                  </View>
                </View>
                <Pressable
                  onPress={() => {
                    haptic('tick');
                    setTab('insights');
                  }}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.emLine,
                    borderRadius: RADIUS.md,
                    paddingVertical: SPACE.md,
                    minHeight: 44,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text
                    style={{
                      fontSize: SIZE.xs,
                      fontWeight: '800',
                      fontFamily: fonts.extrabold,
                      color: colors.em,
                      letterSpacing: -0.115,
                    }}
                  >
                    View {flagged.length + borderline.length} insights
                  </Text>
                </Pressable>
              </Animated.View>
            </>
          )}

          {/* ── PANELS ──────────────────────────────────────────────── */}
          {tab === 'panels' && (
            <View style={{ gap: 10 }}>
              {BLOODWORK_PANELS.map((panel) => {
                const haveMarkers = panel.markers.filter((m) => readVal(drawIdx, m.id) !== null);
                if (haveMarkers.length === 0) return null;
                const flaggedInPanel = haveMarkers.filter((m) => {
                  const v = readVal(drawIdx, m.id)!;
                  const s = markerStatus(v, m.range);
                  return s !== 'ok' && !s.startsWith('borderline');
                }).length;
                return (
                  <View
                    key={panel.id}
                    style={{
                      backgroundColor: colors.card,
                      ...CARD_DEPTH,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: RADIUS.lg,
                      overflow: 'hidden',
                    }}
                  >
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: SPACE.md,
                        paddingVertical: SPACE.md,
                        paddingHorizontal: 14,
                        borderBottomWidth: 1,
                        borderBottomColor: colors.sub,
                      }}
                    >
                      <View
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: RADIUS.md,
                          backgroundColor: `${panel.color}22`,
                          borderWidth: 1,
                          borderColor: `${panel.color}55`,
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <Icon name={panel.icon as IconName} size={16} color={panel.color} strokeWidth={2} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            fontSize: SIZE.sm,
                            fontWeight: '800',
                            color: colors.white,
                            fontFamily: fonts.extrabold,
                            letterSpacing: -0.2,
                          }}
                        >
                          {panel.label}
                        </Text>
                        <Text
                          style={{
                            fontSize: SIZE.xs,
                            color: colors.mutedHi,
                            marginTop: 1,
                            fontFamily: fonts.regular,
                          }}
                        >
                          {haveMarkers.length} markers
                        </Text>
                      </View>
                      {flaggedInPanel > 0 && (
                        <View
                          style={{
                            backgroundColor: C.redDim,
                            borderWidth: 1,
                            borderColor: 'rgba(239,68,68,0.32)',
                            paddingVertical: SPACE.xs,
                            paddingHorizontal: SPACE.sm,
                            borderRadius: 5,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 10, // own geometry: status pill
                              color: C.red,
                              fontWeight: '800',
                              fontFamily: fonts.extrabold,
                              letterSpacing: 0.5,
                              textTransform: 'uppercase',
                            }}
                          >
                            {flaggedInPanel} heads up
                          </Text>
                        </View>
                      )}
                    </View>
                    <View>
                      {haveMarkers.map((m, mi) => {
                        const v = readVal(drawIdx, m.id)!;
                        const enriched: EnrichedMarker = {
                          ...m,
                          panelId: panel.id,
                          panelLabel: panel.label,
                          panelColor: panel.color,
                        };
                        return (
                          <MarkerRow
                            key={m.id}
                            marker={enriched}
                            value={v}
                            isOpen={openMarker === m.id}
                            onToggle={() => setOpenMarker(openMarker === m.id ? null : m.id)}
                            last={mi === haveMarkers.length - 1}
                          />
                        );
                      })}
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* ── COMPARE ─────────────────────────────────────────────── */}
          {tab === 'compare' && (
            <View style={{ gap: SPACE.md }}>
              <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                <ComparePicker
                  label="Pre-cycle"
                  value={comparePre}
                  onChange={setComparePre}
                  accent={colors.cyan}
                  draws={sortedDraws}
                  lockBefore={lockBefore}
                  onLocked={presentPaywall}
                />
                <ComparePicker
                  label="On-cycle"
                  value={compareOn}
                  onChange={setCompareOn}
                  accent={colors.em}
                  draws={sortedDraws}
                  lockBefore={lockBefore}
                  onLocked={presentPaywall}
                />
              </View>

              <Text style={kicker}>Priority markers</Text>
              <View style={{ gap: SPACE.sm }}>
                {ALL_MARKERS.filter((m) => m.priority).map((m) => (
                  <CompareRow
                    key={m.id}
                    marker={m}
                    pre={readVal(comparePre, m.id)}
                    on={readVal(compareOn, m.id)}
                  />
                ))}
              </View>
              <Text style={[kicker, { marginTop: SPACE.xs }]}>All other markers</Text>
              <View style={{ gap: SPACE.sm }}>
                {ALL_MARKERS.filter((m) => !m.priority).map((m) => {
                  const pre = readVal(comparePre, m.id);
                  const on = readVal(compareOn, m.id);
                  if (pre === null || on === null) return null;
                  return <CompareRow key={m.id} marker={m} pre={pre} on={on} />;
                })}
              </View>
            </View>
          )}

          {/* ── INSIGHTS ────────────────────────────────────────────── */}
          {tab === 'insights' && (
            <View style={{ gap: 10 }}>
              {[...flagged, ...borderline].slice(0, 6).map(({ marker, value }) => (
                <InsightCard key={marker.id} marker={marker} value={value} />
              ))}
              {/* Suggested-next-markers card */}
              <View
                style={{
                  backgroundColor: colors.card,
                  ...CARD_DEPTH,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: RADIUS.lg,
                  paddingVertical: 14,
                  paddingHorizontal: 14,
                  marginTop: 6,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginBottom: 10 }}>
                  <Icon name="dna" size={16} color={colors.em} />
                  <Text
                    style={{
                      fontSize: SIZE.sm,
                      fontWeight: '800',
                      color: colors.white,
                      fontFamily: fonts.extrabold,
                      letterSpacing: -0.195,
                    }}
                  >
                    Suggested next markers
                  </Text>
                </View>
                <Text
                  style={{
                    fontSize: SIZE.xs,
                    color: colors.mutedHi,
                    fontFamily: fonts.regular,
                    lineHeight: 17,
                    marginBottom: 10,
                  }}
                >
                  Based on your active stack and recent results, consider testing these on your next draw:
                </Text>
                <View style={{ gap: 6 }}>
                  {[
                    { name: 'IGF-1', reason: 'Track GH stack response' },
                    { name: 'Lp(a)', reason: 'ApoB elevated — assess CV risk and genetic component' },
                    { name: 'Cortisol AM', reason: 'Useful baseline for HPA axis' },
                  ].map((s) => (
                    <View
                      key={s.name}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: SPACE.sm,
                        paddingVertical: SPACE.sm,
                        paddingHorizontal: SPACE.md,
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: RADIUS.md,
                      }}
                    >
                      <View
                        style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: colors.em }}
                      />
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            fontSize: SIZE.sm,
                            fontWeight: '700',
                            color: colors.white,
                            fontFamily: fonts.bold,
                            letterSpacing: -0.12,
                          }}
                        >
                          {s.name}
                        </Text>
                        <Text
                          style={{
                            fontSize: SIZE.xs,
                            color: colors.mutedHi,
                            marginTop: 1,
                            fontFamily: fonts.regular,
                            lineHeight: 13.5,
                          }}
                        >
                          {s.reason}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            </View>
          )}
        </Animated.View>
      )}

      {showUpload && (
        <BloodworkUploadSheet
          onClose={() => setShowUpload(false)}
          onSave={(draw) => {
            setDraws((prev) => [...prev, { ...draw, id: Date.now() }]);
            setShowUpload(false);
            win.small({ title: 'Draw logged', icon: 'droplet' });
          }}
        />
      )}
      {showManual && (
        <BloodworkUploadSheet
          initialStage="manual"
          onClose={() => setShowManual(false)}
          onSave={(draw) => {
            setDraws((prev) => [...prev, { ...draw, id: Date.now() }]);
            setShowManual(false);
            win.small({ title: 'Draw logged', icon: 'droplet' });
          }}
        />
      )}
    </View>
  );
}

// ── Screen ───────────────────────────────────────────────────────────────────
export default function LabsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [tab, setTab] = useState<'bloodwork' | 'serum'>('bloodwork');

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the fixed
    // Obsidian backdrop sits over it, outside the ScrollView, so it never scrolls or re-renders with it.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: SPACE.lg,
          paddingTop: SPACE.lg,
          paddingBottom: 138,
          gap: SPACE.md,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <SplitHeader
          kicker="Health"
          title="Labs"
          onBack={() => router.back()}
          options={[
            { id: 'bloodwork', label: 'Bloodwork', icon: 'droplet' },
            { id: 'serum', label: 'Serum', icon: 'activity' },
          ]}
          value={tab}
          onChange={setTab}
        />

        {tab === 'bloodwork' ? <BloodworkView /> : <SerumLevelsView />}
      </ScrollView>
    </SafeAreaView>
    </View>
  );
}
