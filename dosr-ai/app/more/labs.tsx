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
import { useStack, useFoodSetup } from '../../lib/AppDataContext';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { haptic } from '../../lib/haptics';
import { undoable } from '../../lib/dialogs';
import { fonts, RADIUS, SIZE, SPACE, TYPE } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import {
  ALL_MARKERS,
  BLOODWORK_PANELS,
  isFlaggedStatus,
  judgeMarker,
  rangeText,
  statusColor,
  statusLabel,
  statusNote,
  markerAlert,
  type EnrichedMarker,
  type Judgement,
  type MarkerStatus,
} from '../../lib/bloodworkPanels';

import { Icon, type IconName } from '../../components/Icon';
import { Mascot } from '../../components/Mascot';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { SerumLevelsView } from '../../components/SerumLevelsView';
import { SplitHeader } from '../../components/SplitHeader';
import { BloodworkUploadSheet, type BloodworkDraw } from '../../components/BloodworkUploadSheet';
import { NewHere } from '../../components/NewHere';
import { useWinFeedback } from '../../components/winFeedback';
import { useSelectPop } from '../../components/SelectPop';
import { MOTION } from '../../lib/motion';
import { Btn, useOnAccent } from '../../components/nutrition/kit';
import { LearnText } from '../../components/learn/LearnText';
import { LearnProgressContext, useLearnProgress } from '../../lib/learn/progress';

// Glossary step 3 (E14): the markers whose opened card says what they measure, each with a sourced meaning
// (the same refs E10 used for their ranges). Inside the open card only, never on a list row (the plan's rule).
const MARKER_TERM: Record<string, [string]> = { hct: ['hematocrit'], shbg: ['SHBG'], e2: ['estradiol'], apb: ['ApoB'], hcrp: ['hs-CRP'] };
/** The open card's "What is <term>?" line, the term kept as written (hs-CRP, SHBG): gone once the term is learned (Got it) or terms are off, so it
 *  never sits there as a dead label. Mounted only inside an open card of one of these five markers. */
function MarkerAbout({ terms }: { terms: [string] }) {
  const { colors } = useTheme();
  const learn = useLearnProgress();
  if (learn.progress.termsOff || learn.progress.known[terms[0]]) return null;
  // Handed down so LearnText reads this one copy instead of mounting its own (one progress hook per card).
  return (
    <LearnProgressContext.Provider value={learn}>
      <LearnText terms={terms} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.regular, lineHeight: 16, marginBottom: SPACE.sm }}>
        {`What is ${terms[0]}?`}
      </LearnText>
    </LearnProgressContext.Provider>
  );
}

// E10: a judgement's status may be null (no range for this user's sex, or a unit we couldn't read): shown plainly,
// never coloured or counted as out of range.
const NOT_JUDGED = 'Not judged';
const sColorOf = (s: MarkerStatus | null, fallback: string) => (s ? statusColor(s) : fallback);

// Bloodwork is Pro only (Fernando 11-04, made whole 11-30: "you're not going to get
// one draw"). Free accounts can't add, scan or view draws: BloodworkView shows one
// locked card instead. Draws they logged before keep syncing and open again with Pro.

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
        paddingVertical: SPACE.md,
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
        gap: SPACE.sm,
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
            color: colors.ink,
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
  j,
}: {
  marker: EnrichedMarker;
  value: number;
  j: Judgement;
}) {
  const { colors } = useTheme();
  const status = j.status;
  const color = sColorOf(status, colors.mutedHi);
  const note = status ? statusNote(marker.id, status) : '';
  const flagged = status ? isFlaggedStatus(status) : false;
  return (
    <View
      style={{
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: `${color}55`,
        borderRadius: RADIUS.md,
        paddingVertical: SPACE.md,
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
              color: colors.ink,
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
            {rangeText(j, marker.unit)}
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
            {status ? statusLabel(status) : NOT_JUDGED}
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
  j,
  unit,
  isOpen,
  onToggle,
  last,
}: {
  marker: EnrichedMarker;
  value: number;
  j: Judgement;
  /** Set for a result kept as printed (unit not recognised): shown in its own unit, no bar. */
  unit?: string;
  isOpen: boolean;
  onToggle: () => void;
  last: boolean;
}) {
  const { colors } = useTheme();
  const status = j.status;
  const color = sColorOf(status, colors.mutedHi);
  const note = status ? statusNote(marker.id, status) : '';
  const flagged = status ? isFlaggedStatus(status) : false;
  // The bar is drawn on the range that judged the value; a missing edge (one-sided line) borrows the typical
  // bound for drawing only. No range = no bar, the line under the name says why.
  const min = j.low ?? marker.range[0];
  const max = j.high ?? marker.range[1];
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
          paddingHorizontal: SPACE.lg,
          flexDirection: 'row',
          alignItems: 'center',
          gap: SPACE.md,
        }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
            <Text
              style={{
                fontSize: SIZE.sm,
                fontWeight: '700',
                color: colors.ink,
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
          {/* Range bar: only when a range judged the value */}
          {!!j.kind && (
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
          )}
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              marginTop: 5, // own geometry: range bar labels sit under the drawn bar
            }}
          >
            <Text style={{ fontSize: SIZE.xs, color: colors.muted, fontFamily: fonts.mono, fontWeight: '600' }} numberOfLines={1}>
              {unit ? `${unit} not recognised · not judged` : rangeText(j, marker.unit)}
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
            {status ? statusLabel(status) : NOT_JUDGED}
          </Text>
        </View>
        <View style={{ flexShrink: 0 }}>
          <View style={{ transform: [{ rotate: isOpen ? '180deg' : '0deg' }] }}>
            <Icon name="chevD" size={14} color={colors.muted} />
          </View>
        </View>
      </Pressable>
      {isOpen && (
        <Animated.View entering={FadeIn.duration(MOTION.duration.fast)} style={{ paddingHorizontal: SPACE.lg, paddingBottom: SPACE.md }}>
          {!!MARKER_TERM[marker.id] && <MarkerAbout terms={MARKER_TERM[marker.id]} />}
          {!!note && (
            <View
              style={{
                backgroundColor: `${color}14`,
                borderWidth: 1,
                borderColor: `${color}40`,
                borderRadius: RADIUS.md,
                paddingVertical: SPACE.sm,
                paddingHorizontal: SPACE.md,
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
          {!!status && !!markerAlert(marker, status) && (
            <View
              style={{
                backgroundColor: `${color}14`,
                borderWidth: 1,
                borderColor: `${color}40`,
                borderRadius: RADIUS.md,
                paddingVertical: SPACE.sm,
                paddingHorizontal: SPACE.md,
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
                {status ? markerAlert(marker, status) : ''}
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
        paddingHorizontal: SPACE.md,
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
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  accent: string;
  draws: BloodworkDraw[];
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
        paddingVertical: SPACE.md,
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
        {draws.map((d, i) => (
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
        ))}
      </ScrollView>
    </View>
  );
}

// ── Compare-tab marker row (Pre vs On with arrow + %)
function CompareRow({
  marker,
  pre,
  on,
  judge,
}: {
  marker: EnrichedMarker;
  pre: number | null;
  on: number | null;
  /** Judges a value from the pre (true) or on draw, each against its own lab range. */
  judge: (value: number, isPre: boolean) => Judgement;
}) {
  const { colors } = useTheme();
  if (pre === null || on === null) return null;
  const change = on - pre;
  const pct = pre !== 0 ? (change / pre) * 100 : 0;
  const preStatus = judge(pre, true).status;
  const onStatus = judge(on, false).status;
  const direction = change > 0 ? 'up' : change < 0 ? 'down' : 'flat';
  // Was the move toward "ok"? Green if landed ok, red if left ok, else neutral.
  const goodDirection: boolean | null =
    onStatus === 'ok' ? true : preStatus === 'ok' ? false : null;
  const arrow = direction === 'up' ? '↑' : direction === 'down' ? '↓' : '→';
  const changeColor = goodDirection === true ? colors.green : goodDirection === false ? colors.red : colors.mutedHi;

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
              color: colors.ink,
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
              color: sColorOf(preStatus, colors.mutedHi),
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
              color: sColorOf(onStatus, colors.mutedHi),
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
function InsightCard({ marker, value, j }: { marker: EnrichedMarker; value: number; j: Judgement }) {
  const { colors } = useTheme();
  // Only flagged/borderline values reach this card, so the status is always set; the fallback is type-only.
  const status: MarkerStatus = j.status ?? 'ok';
  const color = statusColor(status);
  const flagged = isFlaggedStatus(status);
  const recommendation =
    markerAlert(marker, status) ||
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
        paddingHorizontal: SPACE.lg,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, marginBottom: SPACE.md }}>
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
              color: colors.ink,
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
            {value} {marker.unit} · {rangeText(j, marker.unit)}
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

// ── Bloodwork, free account: one calm locked card, nothing behind it.
function BloodworkLocked({ savedCount, onUnlock }: { savedCount: number; onUnlock: () => void }) {
  const { colors } = useTheme();
  return (
    <Animated.View
      entering={FadeIn.duration(MOTION.duration.nav)}
      style={{
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: RADIUS.lg,
        paddingTop: SPACE.xl,
        paddingHorizontal: SPACE.lg,
        paddingBottom: SPACE.lg,
        alignItems: 'center',
      }}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: RADIUS.md,
          backgroundColor: colors.emDim,
          borderWidth: 1,
          borderColor: colors.emLine,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: SPACE.md,
        }}
      >
        <Icon name="lock" size={SIZE.lg} color={colors.em} />
      </View>
      <Text style={{ ...TYPE.kicker, color: colors.em }}>Pro</Text>
      <Text
        style={{
          fontSize: SIZE.lg,
          fontWeight: '800',
          color: colors.ink,
          fontFamily: fonts.extrabold,
          letterSpacing: -0.3,
          textAlign: 'center',
          marginTop: SPACE.xs,
        }}
      >
        Bloodwork is part of Pro
      </Text>
      <Text style={{ ...TYPE.body, color: colors.mutedHi, textAlign: 'center', marginTop: SPACE.sm, maxWidth: 300 }}>
        Scan or type in your lab results, see every marker against its typical range, and compare draws over time.
      </Text>
      {savedCount > 0 ? (
        <Text style={{ ...TYPE.caption, color: colors.mutedHi, textAlign: 'center', marginTop: SPACE.sm }}>
          {savedCount === 1
            ? 'Your saved draw is kept and opens again with Pro.'
            : `Your ${savedCount} saved draws are kept and open again with Pro.`}
        </Text>
      ) : null}
      <Btn kind="primary" size="lg" label="Unlock with Pro" onPress={onUnlock} style={{ alignSelf: 'stretch', marginTop: SPACE.lg }} />
    </Animated.View>
  );
}

// ── Bloodwork tab. Pro only: a free account gets the locked card. While the
// entitlement is still resolving (entitlementsKnown false) the normal view shows,
// so a paying user never sees the lock flash on a cold start.
function BloodworkView() {
  const { isPro, entitlementsKnown, presentPaywall } = useRevenueCat();
  const { bloodworkDraws } = useStack();
  if (entitlementsKnown && !isPro) {
    return <BloodworkLocked savedCount={bloodworkDraws?.length ?? 0} onUnlock={() => presentPaywall()} />;
  }
  return <BloodworkContent />;
}

// ── Bloodwork — full screen content (Pro)
function BloodworkContent() {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // by contrast, not by name (E14)
  // bloodworkDraws lives in AppDataContext now so the Supabase mirror can
  // observe + sync it (same AsyncStorage key as before).
  const { bloodworkDraws: draws, setBloodworkDraws: setDraws } = useStack();
  const { demographics } = useFoodSetup();
  const sex = demographics?.gender ?? undefined;
  const win = useWinFeedback();
  const sortedDraws = useMemo(
    () => [...draws].sort((a, b) => (a.date || '').localeCompare(b.date || '')),
    [draws],
  );

  const [tab, setTab] = useState<'overview' | 'panels' | 'compare' | 'insights'>('overview');
  const [drawIdx, setDrawIdx] = useState(0);
  const [comparePre, setComparePre] = useState(0);
  const [compareOn, setCompareOn] = useState(0);
  const [openMarker, setOpenMarker] = useState<string | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [showManual, setShowManual] = useState(false);
  // A saved draw being fixed (audit C8 #8: an OCR misread used to stay forever).
  const [editingDraw, setEditingDraw] = useState<BloodworkDraw | null>(null);
  const deleteDraw = (d: BloodworkDraw) => {
    haptic('light');
    setDraws((prev) => prev.filter((x) => x.id !== d.id));
    undoable({
      label: 'Draw deleted',
      restore: () => setDraws((prev) => (prev.some((x) => x.id === d.id) ? prev : [...prev, d])),
    });
  };
  // Keep selections valid as draws change: the detail view and On-cycle default to
  // the latest draw, Pre-cycle to the oldest.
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
    setComparePre(0);
  }, [sortedDraws.length]);

  const readVal = (idx: number, mid: string): number | null => {
    const d = sortedDraws[idx];
    if (!d || !d.values) return null;
    const v = d.values[mid];
    return typeof v === 'number' && !isNaN(v) ? v : null;
  };
  // E10: each value judged against its draw's own lab range when the sheet printed one, else the typical range
  // for the user's sex.
  const judgeAt = (idx: number, m: EnrichedMarker, v: number): Judgement =>
    judgeMarker(m, v, sex, sortedDraws[idx]?.meta?.[m.id]);
  // A result whose unit wasn't recognised: kept as printed, listed, never judged.
  const unjudgedAt = (idx: number, mid: string) => {
    const mt = sortedDraws[idx]?.meta?.[mid];
    return mt?.unjudged && mt.raw != null ? mt : null;
  };

  const flagged: { marker: EnrichedMarker; value: number; j: Judgement }[] = useMemo(() => {
    if (sortedDraws.length === 0) return [];
    return ALL_MARKERS.flatMap((m) => {
      const v = readVal(drawIdx, m.id);
      if (v === null) return [];
      const j = judgeAt(drawIdx, m, v);
      const s = j.status;
      return s === 'low' || s === 'low-far' || s === 'high' || s === 'high-far'
        ? [{ marker: m, value: v, j }]
        : [];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortedDraws, drawIdx, sex]);
  const borderline = useMemo(() => {
    if (sortedDraws.length === 0) return [];
    return ALL_MARKERS.flatMap((m) => {
      const v = readVal(drawIdx, m.id);
      if (v === null) return [];
      const j = judgeAt(drawIdx, m, v);
      const s = j.status;
      return s === 'borderline-low' || s === 'borderline-high' ? [{ marker: m, value: v, j }] : [];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortedDraws, drawIdx, sex]);
  // Judged and inside its range: a result with no range to judge against (E10) is neither in nor out.
  const inRange = useMemo(() => {
    if (sortedDraws.length === 0) return 0;
    return ALL_MARKERS.filter((m) => {
      const v = readVal(drawIdx, m.id);
      return v !== null && judgeAt(drawIdx, m, v).status === 'ok';
    }).length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortedDraws, drawIdx, sex]);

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
            contentContainerStyle={{ gap: SPACE.sm, alignItems: 'stretch', paddingRight: SPACE.xs }}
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
            {sortedDraws.map((d, i) => (
              <OverviewDrawChip
                key={d.id}
                draw={d}
                selected={drawIdx === i}
                onPress={() => {
                  haptic('tick');
                  setDrawIdx(i);
                }}
              />
            ))}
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
            paddingTop: 32, // own geometry: above the scale
            paddingHorizontal: SPACE.lg,
            paddingBottom: 32, // own geometry: scroll-end clearance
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
              color: colors.ink,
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
              marginTop: SPACE.lg,
              backgroundColor: colors.em,
              borderRadius: RADIUS.md,
              paddingVertical: SPACE.lg,
              paddingHorizontal: SPACE.xl,
              minHeight: 52,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: SPACE.sm,
            }}
          >
            <Icon name="save" size={15} color={onAccent} strokeWidth={2.5} />
            <Text
              style={{
                fontSize: SIZE.md,
                fontWeight: '800',
                fontFamily: fonts.extrabold,
                color: onAccent,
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

              {/* Summary card */}
              <Animated.View
                entering={FadeInDown.duration(MOTION.duration.base).delay(55)}
                style={{
                  backgroundColor: colors.cardHi,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: RADIUS.lg,
                  paddingVertical: SPACE.lg,
                  paddingHorizontal: SPACE.lg,
                }}
              >
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    marginBottom: SPACE.lg,
                  }}
                >
                  <View>
                    <Text style={kicker}>Latest Draw</Text>
                    <Text
                      style={{
                        fontSize: SIZE.md,
                        color: colors.ink,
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
                    {sortedDraws[drawIdx] ? (
                      <View style={{ flexDirection: 'row', gap: SPACE.lg, marginTop: SPACE.xs }}>
                        <Pressable
                          onPress={() => {
                            haptic('light');
                            setEditingDraw(sortedDraws[drawIdx]);
                          }}
                          hitSlop={10}
                          style={{ minHeight: 32, justifyContent: 'center' }}
                        >
                          <Text style={{ fontSize: SIZE.xs, color: colors.em, fontFamily: fonts.bold, fontWeight: '700' }}>Edit</Text>
                        </Pressable>
                        <Pressable onPress={() => deleteDraw(sortedDraws[drawIdx])} hitSlop={10} style={{ minHeight: 32, justifyContent: 'center' }}>
                          <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.bold, fontWeight: '700' }}>Delete</Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </View>
                  <AnimatedNumber
                    value={flagged.length}
                    style={{
                      fontSize: SIZE.xxl,
                      fontWeight: '800',
                      color: flagged.length > 0 ? colors.red : colors.em,
                      fontFamily: fonts.extrabold,
                      letterSpacing: -1.2,
                    }}
                  />
                </View>
                <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                  <SummaryStat label="In range" count={inRange} color={colors.green} />
                  <SummaryStat label="Borderline" count={borderline.length} color="#fbbf24" />
                  <SummaryStat label="Heads up" count={flagged.length} color={colors.red} />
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
                    {flagged.slice(0, 4).map(({ marker, value, j }) => (
                      <FlaggedMarkerCard key={marker.id} marker={marker} value={value} j={j} />
                    ))}
                  </View>
                </Animated.View>
              )}

              {/* Insights link: the flagged markers of this draw, nothing more */}
              <Animated.View
                entering={FadeInDown.duration(MOTION.duration.base).delay(220)}
                style={{
                  backgroundColor: colors.emDim,
                  borderWidth: 1,
                  borderColor: colors.emLine,
                  borderRadius: RADIUS.lg,
                  paddingVertical: SPACE.lg,
                  paddingHorizontal: SPACE.lg,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, marginBottom: SPACE.sm }}>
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
                        color: colors.ink,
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
                      Markers outside or near the edge of their range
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
            <View style={{ gap: SPACE.md }}>
              {BLOODWORK_PANELS.map((panel) => {
                const haveMarkers = panel.markers.filter((m) => readVal(drawIdx, m.id) !== null || unjudgedAt(drawIdx, m.id));
                if (haveMarkers.length === 0) return null;
                const flaggedInPanel = haveMarkers.filter((m) => {
                  const v = readVal(drawIdx, m.id);
                  if (v === null) return false;
                  const s = judgeAt(drawIdx, { ...m, panelId: panel.id, panelLabel: panel.label, panelColor: panel.color }, v).status;
                  return !!s && s !== 'ok' && !s.startsWith('borderline');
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
                        paddingHorizontal: SPACE.lg,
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
                            color: colors.ink,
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
                            backgroundColor: colors.redDim,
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
                              color: colors.red,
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
                        const v = readVal(drawIdx, m.id);
                        const raw = v === null ? unjudgedAt(drawIdx, m.id) : null;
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
                            value={v ?? raw?.raw ?? 0}
                            j={v !== null ? judgeAt(drawIdx, enriched, v) : { status: null, kind: null }}
                            unit={raw ? raw.unit ?? 'Unit' : undefined}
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
                />
                <ComparePicker
                  label="On-cycle"
                  value={compareOn}
                  onChange={setCompareOn}
                  accent={colors.em}
                  draws={sortedDraws}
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
                    judge={(v, isPre) => judgeAt(isPre ? comparePre : compareOn, m, v)}
                  />
                ))}
              </View>
              <Text style={[kicker, { marginTop: SPACE.xs }]}>All other markers</Text>
              <View style={{ gap: SPACE.sm }}>
                {ALL_MARKERS.filter((m) => !m.priority).map((m) => {
                  const pre = readVal(comparePre, m.id);
                  const on = readVal(compareOn, m.id);
                  if (pre === null || on === null) return null;
                  return <CompareRow key={m.id} marker={m} pre={pre} on={on} judge={(v, isPre) => judgeAt(isPre ? comparePre : compareOn, m, v)} />;
                })}
              </View>
            </View>
          )}

          {/* ── INSIGHTS ────────────────────────────────────────────── */}
          {tab === 'insights' && (
            <View style={{ gap: SPACE.md }}>
              {[...flagged, ...borderline].slice(0, 6).map(({ marker, value, j }) => (
                <InsightCard key={marker.id} marker={marker} value={value} j={j} />
              ))}
              {/* No "Suggested next markers" card (audit C8 #7): it was the same hard-coded list
                  for everyone ("ApoB elevated" with no ApoB result), and suggesting tests from
                  results is interpretation, which the app doesn't do. */}
              {flagged.length + borderline.length === 0 ? (
                <Text style={{ fontSize: SIZE.sm, color: colors.mutedHi, fontFamily: fonts.regular, lineHeight: 18, textAlign: 'center', paddingVertical: SPACE.lg }}>
                  Nothing in this draw is outside the range it was judged against.
                </Text>
              ) : null}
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
      {editingDraw && (
        <BloodworkUploadSheet
          editing={editingDraw}
          onClose={() => setEditingDraw(null)}
          onSave={(draw) => {
            const id = editingDraw.id;
            setDraws((prev) => prev.map((x) => (x.id === id ? { ...draw, id } : x)));
            setEditingDraw(null);
            win.small({ title: 'Draw updated', icon: 'droplet' });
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
  const { bloodworkDraws } = useStack();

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
          paddingBottom: 138, // own geometry: scroll-end clearance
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
        {tab === 'bloodwork' && <NewHere page="bloodwork" logged={(bloodworkDraws?.length ?? 0) > 0} />}

        {tab === 'bloodwork' ? <BloodworkView /> : <SerumLevelsView />}
      </ScrollView>
    </SafeAreaView>
    </View>
  );
}
