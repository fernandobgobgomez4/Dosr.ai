// Library tab — compound catalogue with search, category filter, and a
// full-page compound detail view. Both ported fresh from the web build's
// LibScreen + CompoundDetailView (App.jsx.txt:13354, 13052).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MOTION } from '../../lib/motion';
import { listLayout } from '../../lib/motionAnims';
import {
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  Easing as REasing,
  FadeIn,
  FadeInDown,
  interpolate,
  interpolateColor,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  cancelAnimation,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../../lib/ThemeContext';
import { Chip as KitChip, useOnAccent } from '../../components/nutrition/kit';
import { FilterKey } from '../../components/lifts/LiftFilters';
import { CARD_DEPTH } from '../../lib/depth';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { useSelectPop } from '../../components/SelectPop';
import { useAppData, useDoses, useStack, useBodyLogs } from '../../lib/AppDataContext';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { LIBRARY, CATEGORIES, ROUTES, categoryMeta, hasHl, compoundKey, compoundMatchesQuery, compoundSearchKeys, resolveCompound, type Compound, riskOf } from '../../lib/compounds';
import type { CustomCompound , Protocol } from '../../lib/AppDataContext';
import { getCompoundDetail } from '../../lib/compoundDetails';
import { getStudyDosing } from '../../lib/studyDosing';
import { StudyDosing } from '../../components/library/StudyDosing';
import { haptic } from '../../lib/haptics';
import { confirm } from '../../lib/dialogs';
import { fonts, partColors, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, TYPE } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';

import { Icon, type IconName } from '../../components/Icon';
import { LearnText } from '../../components/learn/LearnText';
import { LearnProgressContext, useLearnProgress } from '../../lib/learn/progress';
import { COMPOUND_TERMS } from '../../lib/learn/compoundTerms';
import { MechanismAnim, compoundMechType } from '../../components/MechanismAnim';
import { RunCard } from '../../components/library/RunCard';
import { LessonTrail } from '../../components/learn/LessonTrail';
import { useLessons } from '../../lib/learn/content';
import { doseTrail, isHeld } from '../../lib/learn/families';
import { nameStandsFor } from '../../lib/compoundNames';
import { Bounce } from '../../components/Bounce';
import { useWinFeedback } from '../../components/winFeedback';
import { SYMPTOMS, symIcon, type Symptom } from '../../lib/symptoms';
import { parseLocalDate } from '../../lib/dates';
import { LibraryLifts } from '../../components/lifts/LibraryLifts';
import { SplitHeader } from '../../components/SplitHeader';
import { TEXT_RULES, applyRule } from '../../lib/textRules';

import { AppTextInput, fieldStyle, fieldLabel } from '../../components/Input';
import { HowOftenRow, freqId } from '../../components/stacks/HowOften';
import { track } from '../../lib/analytics';
import { goTab } from '../../lib/navigation';
import { kumaScrolled } from '../../lib/kumaTuck';
// Free-tier cap: max custom compounds a free user can create (paid = unlimited).
// (Locked product spec.) Enforced at the single add call site below — if a CSV/import
// add-path is ever added (V1.1), the same cap must be applied there too.
const FREE_CUSTOM_COMPOUND_LIMIT = 5;

// Free-tier cap: max stacks (= Protocols) a free user can create; paid = unlimited.
// See app/more/stacks.tsx for the canonical copy — both must agree on FREE_STACK_LIMIT.
// Enforced below on the "New stack" branch of handlePick only; adding a compound to
// an EXISTING stack is never capped.
const FREE_STACK_LIMIT = 2;
// iOS won't present a Modal while another is still dismissing (Home uses the same beat).
const MODAL_HANDOFF_MS = 450;

// FormSubmit endpoint — POSTs forward straight to the support inbox. Uses the
// hashed alias, NOT the plaintext address: anything here ships inside the app
// bundle and is readable by anyone who unpacks the IPA/APK. Activated
// 2026-08-05 and verified relaying. Was App.jsx:13677.
const REQUEST_ENDPOINT = 'https://formsubmit.co/ajax/352cae952f8cca65e244f226cf4e80b7';

const RISK_OPTIONS: ('Low' | 'Medium' | 'High')[] = ['Low', 'Medium', 'High'];
const UNIT_OPTIONS = ['mcg', 'mg', 'g', 'IU', 'mL'];

// Risk is a safety signal: its colours are fixed (E14), never the accent, so Low can't turn red on
// Crimson or match Medium on Amber. Low is the static green from the base palette.
function riskColors(risk: string, colors: any) {
  if (risk === 'High') return { bg: colors.redDim, fg: colors.red, line: colors.redLine };
  if (risk === 'Medium') return { bg: colors.amberDim, fg: colors.amber, line: colors.amberLine };
  return { bg: colors.greenDim, fg: colors.green, line: colors.greenLine };
}

// Merges COMPOUND_DETAILS with fallbacks so every compound renders the full
// template. Mirrors the web build's getCompoundDetail (App.jsx.txt:13038);
// CLASS_MECHANISMS isn't in the project, so the chain is det → compound.mech →
// generic.
function resolveDetail(c: Compound) {
  // Custom compounds deliberately skip the catalogue lookup so we never surface
  // a mechanism / dosing / benefits / side-effects the user never entered. Empty
  // fields here are hidden by DetailView (no invented "fake" content). Their own
  // free-text mechanism (if any) is the only thing we carry over.
  const det = c.custom ? undefined : getCompoundDetail(c.name);
  return {
    mechanism: c.custom
      ? typeof c.mech === 'string'
        ? c.mech.trim()
        : ''
      : det?.mechanism ||
        c.mech ||
        `${c.cls} — detailed mechanism not yet catalogued. Class indicates general action.`,
    benefits: c.custom
      ? ([] as string[])
      : det?.benefits || [
          'Effects depend on individual response, dose, and stack context',
          'See description above for primary research uses',
          'Class-specific behavior: see Mechanism section',
        ],
    sideEffects: c.custom
      ? ([] as string[])
      : det?.sideEffects || [
          'Side-effect profile varies by dose and duration',
          'Refer to primary literature for compound-specific adverse events',
          'Discontinue and consult a clinician if unexpected symptoms appear',
        ],
    studies: det?.studies || [],
  };
}

// Bottom-sheet stack picker — opened by the detail view's "Add to stack".
function StackPickerSheet({
  compoundName,
  protocols,
  visible,
  onClose,
  onPick,
}: {
  compoundName: string;
  protocols: Protocol[];
  visible: boolean;
  onClose: () => void;
  onPick: (stackId: number | '__new__', freq: string) => void;
}) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C7 #17)
  // How often (his 11-30 call): optional, nothing pre-picked; blank = "No schedule set" until later.
  const [freq, setFreq] = useState('');
  useEffect(() => {
    if (visible) setFreq('');
  }, [visible]);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: RADIUS.sheet,
            borderTopRightRadius: RADIUS.sheet,
            borderWidth: 1,
            borderColor: colors.border,
            maxHeight: '92%',
          }}
        >
          <ScrollView contentContainerStyle={{ paddingTop: SPACE.xl, paddingHorizontal: 20 /* own geometry: screen gutter */, paddingBottom: 28 /* own geometry: scroll-end clearance */ }}>
            <View
              style={{
                width: 40,
                height: 4,
                borderRadius: 2,
                backgroundColor: colors.border,
                alignSelf: 'center',
                marginBottom: SPACE.lg,
              }}
            />
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                marginBottom: SPACE.lg,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.mutedHi }}>Add to stack</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  style={{
                    fontSize: SIZE.xl,
                    color: colors.ink,
                    fontFamily: fonts.extrabold,
                    letterSpacing: -0.66,
                    marginTop: SPACE.xs,
                  }}
                >
                  {compoundName}
                </Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.regular, marginTop: 2 }}
                >
                  Pick a stack to add this compound to
                </Text>
              </View>
              <Pressable
                onPress={onClose}
                hitSlop={6}
                style={{
                  backgroundColor: colors.sub,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: RADIUS.md,
                  width: 36,
                  height: 36,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="x" size={13} color={colors.muted} />
              </Pressable>
            </View>

            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.mutedHi, marginBottom: SPACE.sm }}>How often · optional</Text>
            <View style={{ marginBottom: SPACE.lg }}>
              <HowOftenRow value={freq} onPick={setFreq} height={40} />
            </View>

            <View style={{ gap: SPACE.sm, marginBottom: SPACE.md }}>
              {protocols.map((s) => {
                const items = Array.isArray(s.items) ? s.items : [];
                const has = items.some((it) => it.compound === compoundName);
                return (
                  <Pressable
                    key={s.id}
                    disabled={has}
                    onPress={() => !has && onPick(s.id, freq)}
                    style={{
                      backgroundColor: has ? colors.emDim : colors.card,
                      borderWidth: 1,
                      borderColor: has ? colors.emLine : colors.border,
                      borderRadius: RADIUS.md,
                      paddingVertical: SPACE.lg,
                      paddingHorizontal: SPACE.md,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: SPACE.md,
                    }}
                  >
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
                      <Icon name="vial" size={15} color={colors.em} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ ...TYPE.rowTitle, color: colors.ink }}>
                        {s.name}
                      </Text>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                        style={{
                          fontSize: SIZE.xs,
                          color: colors.mutedHi,
                          fontFamily: fonts.mono,
                          fontWeight: '500',
                          marginTop: 2,
                        }}
                      >
                        {items.length} compound{items.length === 1 ? '' : 's'}
                      </Text>
                    </View>
                    {has ? (
                      <View
                        style={{
                          backgroundColor: colors.emDim,
                          borderWidth: 1,
                          borderColor: colors.emLine,
                          borderRadius: RADIUS.sm,
                          paddingVertical: SPACE.xs,
                          paddingHorizontal: 8,
                        }}
                      >
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                          style={{
                            fontSize: 9.5, // own geometry: pill badge
                            color: colors.em,
                            fontFamily: fonts.extrabold,
                            letterSpacing: 0.6,
                            textTransform: 'uppercase',
                          }}
                        >
                          Added
                        </Text>
                      </View>
                    ) : (
                      <Icon name="chevR" size={15} color={colors.mutedHi} />
                    )}
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={() => onPick('__new__', freq)}
              style={{
                backgroundColor: protocols.length === 0 ? colors.em : colors.card,
                borderWidth: protocols.length === 0 ? 0 : 1,
                borderColor: colors.emLine,
                borderStyle: 'dashed',
                borderRadius: RADIUS.md,
                paddingVertical: SPACE.lg,
                paddingHorizontal: SPACE.lg,
                minHeight: 52,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: SPACE.sm,
              }}
            >
              <Icon
                name="plus"
                size={15}
                color={protocols.length === 0 ? onAccent : colors.em}
                strokeWidth={2.5}
              />
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.md,
                  fontFamily: fonts.extrabold,
                  color: protocols.length === 0 ? onAccent : colors.em,
                  letterSpacing: -0.125,
                  flexShrink: 1,
                }}
              >
                Create new stack with {compoundName}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// Also opened from a compound row in Stacks (app/more/compound.tsx), with Back returning there.
export function DetailView({
  compound,
  onBack,
  titleRef,
}: {
  compound: Compound;
  onBack: () => void;
  /** The title card, for the Library's row → title morph (E5 Fill). */
  titleRef?: React.RefObject<View | null>;
}) {
  // One learn-progress copy for every underlined term here (Got it on one clears the rest).
  const learn = useLearnProgress();
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C7 #17)
  const win = useWinFeedback();
  const { removeCustomCompound, customSymptoms } = useAppData();
  const { doses } = useDoses();
  const { protocols, addProtocol, updateProtocol } = useStack();
  const { symptomEntries } = useBodyLogs();
  const { isPro, presentPaywall } = useRevenueCat();
  const [pickerOpen, setPickerOpen] = useState(false);

  const cmeta = categoryMeta(compound.cat);
  const cmcol = compound.custom ? colors.violet : cmeta.c;
  const detail = resolveDetail(compound);
  const mechType = compoundMechType(compound);
  const rated = riskOf(compound); // null = unrated: no badge (E16)
  const risk = riskColors(rated ?? '', colors);

  // Section visibility — custom compounds only render sections the user actually
  // filled in (resolveDetail returns empty for the rest), so we never show
  // placeholder/"fake" catalogue copy on a user-created compound.
  const showMech = !!mechType || detail.mechanism.trim().length > 0;
  const showBenefits = detail.benefits.length > 0;
  const showSideEffects = detail.sideEffects.length > 0;
  // What the name stands for (BPC = Body Protection Compound); catalogue names only.
  const standsFor = compound.custom ? undefined : nameStandsFor(compound.name);
  // The Dose home's trail (vial lessons) on anything taken by needle; an oral or nasal one has none.
  const lessons = useLessons();
  const trail = useMemo(
    () => (/^(subq|im|iv)$/i.test((compound.route || '').trim()) ? doseTrail(lessons) : []),
    [lessons, compound.route],
  );

  // Permanent, so it keeps a confirm, now the app's own sheet (Fernando 11-18, "1-B").
  // Stacks that hold it lose the item too, and the confirm names them (C7 #11): a
  // stack item pointing at a deleted compound opens nowhere.
  const confirmDelete = () => {
    const inStacks = protocols.filter((p) => Array.isArray(p.items) && p.items.some((it) => it.compound === compound.name));
    confirm({
      title: 'Delete this compound?',
      icon: 'flask',
      object: { title: compound.name, meta: 'CUSTOM COMPOUND' },
      keep: ['Doses you already logged stay in your history.'],
      lose: [
        "It leaves your library. This can't be undone.",
        ...(inStacks.length ? [`It comes out of ${inStacks.map((p) => p.name).join(', ')}.`] : []),
      ],
      action: 'Delete compound',
      onConfirm: () => {
        inStacks.forEach((p) =>
          updateProtocol(p.id, { items: p.items.filter((it) => it.compound !== compound.name) }),
        );
        removeCustomCompound(compound.id);
        win.small({ title: 'Compound deleted', icon: 'x' });
        onBack();
      },
    });
  };

  // Personal side-effect history — aggregates symptoms the user has linked to
  // doses of this compound (App.jsx:13067). Sorted by avg severity, desc.
  const personalHistory = useMemo(() => {
    const myDoseIds = new Set(
      (doses || []).filter((d) => d.peptide === compound.name).map((d) => d.id),
    );
    if (myDoseIds.size === 0) return null;
    const myEntries = (symptomEntries || []).filter(
      (e) => e.linkedDoseId != null && myDoseIds.has(e.linkedDoseId),
    );
    if (myEntries.length === 0) return null;
    const byId: Record<string, { count: number; total: number; last: string }> = {};
    myEntries.forEach((e) => {
      if (!byId[e.symptomId]) byId[e.symptomId] = { count: 0, total: 0, last: e.date };
      byId[e.symptomId].count++;
      byId[e.symptomId].total += e.severity || 0;
      if (e.date > byId[e.symptomId].last) byId[e.symptomId].last = e.date;
    });
    const allSymptoms: Symptom[] = [...SYMPTOMS, ...(customSymptoms || [])];
    const rows = Object.entries(byId)
      .map(([sid, v]) => {
        const sym = allSymptoms.find((s) => s.id === sid);
        return sym ? { sym, count: v.count, avg: v.total / v.count, last: v.last } : null;
      })
      .filter((r): r is { sym: Symptom; count: number; avg: number; last: string } => !!r)
      .sort((a, b) => b.avg - a.avg);
    return rows.length > 0 ? rows : null;
  }, [doses, symptomEntries, customSymptoms, compound.name]);

  const handlePick = (stackId: number | '__new__', freq: string) => {
    // No dose filled in: the app never picks an amount for someone (repo rule +
    // Apple 1.4.2). The Stacks editor shows the compound's unit, and the first
    // logged dose fills the blank (handleDoseSaved in (tabs)/index.tsx).
    // Frequency only if they picked one in the sheet (never a default, C8 verifier); blank = the
    // Stacks row says "No schedule set" and Home offers "Set how often" until they do.
    const item = { compound: compound.name, dose: '', freq };
    let stackName: string;
    if (stackId === '__new__') {
      // Free-tier cap: creating a new stack from the compound sheet counts the same
      // as creating one on the Stacks screen. Upsell instead of adding.
      if (!isPro && protocols.length >= FREE_STACK_LIMIT) {
        haptic('light');
        setPickerOpen(false);
        // The paywall is a Modal too: iOS won't present it while the picker is still closing, so
        // the free user's tap closed the sheet and showed nothing. It waits for the drop.
        setTimeout(() => presentPaywall(), MODAL_HANDOFF_MS);
        return;
      }
      stackName = `Stack ${protocols.length + 1}`;
      // No length set: shows as "Ongoing" until they choose one in Stacks.
      addProtocol({ name: stackName, items: [item] });
    } else {
      const target = protocols.find((p) => p.id === stackId);
      const existing = target && Array.isArray(target.items) ? target.items : [];
      if (!existing.some((it) => it.compound === compound.name)) {
        updateProtocol(stackId, { items: [...existing, item] });
      }
      stackName = target?.name ?? 'stack';
    }
    // One confirmation (C7 #20): the win toast carries the stack name; the page's own pill is gone.
    if (freq) track('schedule_set', { source: 'library', freq: freqId(freq) });
    win.small({
      title: `Added to ${stackName}`,
      body: freq ? `${compound.name} · ${freqId(freq).toLowerCase()} · your first log sets the dose` : `${compound.name} · set your dose and how often in Compounds`,
      icon: 'plus',
    });
    setPickerOpen(false);
  };

  // Uppercase section header with an optional leading icon.
  const sectionHeader = (label: string, color: string, icon: IconName) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginTop: SPACE.lg, marginBottom: SPACE.sm }}>
      <Icon name={icon} size={11} color={color} strokeWidth={2.2} />
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color, marginTop: 1 }}>{label}</Text>
    </View>
  );

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the fixed
    // Obsidian backdrop sits over it, outside the scroller, so it never scrolls or re-renders with it.
    <LearnProgressContext.Provider value={learn}>
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ padding: SPACE.lg, gap: SPACE.md, paddingBottom: 120 /* own geometry: scroll-end clearance */ }}
      >
        {/* Back */}
        <Pressable
          onPress={onBack}
          hitSlop={6}
          style={{
            alignSelf: 'flex-start',
            backgroundColor: colors.card,
            ...CARD_DEPTH,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: RADIUS.md,
            paddingVertical: SPACE.md,
            paddingLeft: SPACE.md,
            paddingRight: SPACE.lg,
            minHeight: 44,
            flexDirection: 'row',
            alignItems: 'center',
            gap: SPACE.xs,
          }}
        >
          <Icon name="chevL" size={14} color={colors.em} strokeWidth={2.4} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
            style={{
              fontSize: SIZE.sm,
              fontFamily: fonts.bold,
              color: colors.text,
              letterSpacing: -0.065,
            }}
          >
            Back
          </Text>
        </Pressable>

        {/* Title card */}
        <View
          ref={titleRef}
          style={{
            backgroundColor: colors.cardHi,
            borderWidth: 1,
            borderColor: `${cmcol}66`,
            borderRadius: RADIUS.lg,
            paddingTop: SPACE.lg,
            paddingHorizontal: SPACE.lg,
            paddingBottom: SPACE.lg,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              position: 'absolute',
              left: 0,
              top: 14,
              bottom: 14,
              width: 3,
              backgroundColor: cmcol,
              borderTopRightRadius: 2,
              borderBottomRightRadius: 2,
              opacity: 0.9,
            }}
          />
          <View style={{ paddingLeft: SPACE.sm }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                fontSize: SIZE.xs,
                color: cmcol,
                fontFamily: fonts.bold,
                letterSpacing: 1.2,
                textTransform: 'uppercase',
                marginBottom: SPACE.xs,
              }}
            >
              {cmeta.l}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, flexWrap: 'wrap' }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.xl,
                  color: colors.ink,
                  fontFamily: fonts.extrabold,
                  letterSpacing: -0.55,
                }}
              >
                {/* D25: a bracketed second name (e.g. "(Methandrostenolone)") is one long word; one size down it
                    fits the title row at large text on a narrow phone instead of running past the edge. */}
                {(() => {
                  const m = /^(.+?) (\(.+\))$/.exec(compound.name);
                  return m ? <>{m[1]} <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg }}>{m[2]}</Text></> : compound.name;
                })()}
              </Text>
              {rated && (
                <View
                  style={{
                    backgroundColor: risk.bg,
                    borderWidth: 1,
                    borderColor: risk.line,
                    paddingVertical: SPACE.xs,
                    paddingHorizontal: SPACE.sm,
                    borderRadius: 5,
                  }}
                >
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: 9, // own geometry: pill badge
                      color: risk.fg,
                      fontFamily: fonts.bold,
                      letterSpacing: 0.45,
                      textTransform: 'uppercase',
                    }}
                  >
                    {rated}
                  </Text>
                </View>
              )}
              {compound.custom && (
                <View
                  style={{
                    backgroundColor: colors.violetDim,
                    borderWidth: 1,
                    borderColor: colors.violetLine,
                    paddingVertical: 2,
                    paddingHorizontal: SPACE.sm,
                    borderRadius: 5,
                  }}
                >
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: 9, // own geometry: pill badge
                      color: colors.violet,
                      fontFamily: fonts.bold,
                      letterSpacing: 0.54,
                      textTransform: 'uppercase',
                    }}
                  >
                    Custom
                  </Text>
                </View>
              )}
            </View>
            {!!standsFor && (
              <Text
                maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{ fontSize: SIZE.sm, color: colors.text, fontFamily: fonts.medium, marginTop: SPACE.xs }}
              >
                {standsFor}
              </Text>
            )}
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                fontSize: SIZE.xs,
                color: colors.mutedHi,
                fontFamily: fonts.mono,
                fontWeight: '500',
                marginTop: SPACE.xs,
              }}
            >
              {/* A custom with no half-life drops the "t½" part instead of showing "t½ ·". */}
              {[compound.cls, hasHl(compound.hl) && `t½ ${compound.hl}`, compound.unit].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </View>

        {/* Description. A custom with no notes shows nothing (C7 #34): the custom
            note below already says only what they entered is shown. */}
        {(!compound.custom || !!compound.desc) && (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
            style={{ fontSize: SIZE.sm, color: colors.text, lineHeight: 20.6, fontFamily: fonts.regular }}
          >
            {compound.desc || 'Description not yet catalogued for this compound.'}
          </Text>
        )}

        {/* Category / Half-life / Route */}
        <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
          {[
            { l: 'Category', v: cmeta.l },
            { l: 'Half-life', v: compound.hl },
            { l: 'Route', v: compound.route },
          ]
            // No half-life on a custom = no empty HALF-LIFE tile; the other two share the row.
            .filter((m) => m.l !== 'Half-life' || hasHl(m.v))
            .map((m) => (
            <View
              key={m.l}
              style={{
                flex: 1,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: RADIUS.md,
                paddingVertical: SPACE.sm,
                paddingHorizontal: SPACE.sm,
              }}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: 9, // own geometry: three-up tile label
                  color: colors.mutedHi,
                  fontFamily: fonts.bold,
                  letterSpacing: 0.72,
                  textTransform: 'uppercase',
                }}
              >
                {m.l}
              </Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.xs,
                  fontWeight: '700',
                  color: colors.ink,
                  marginTop: SPACE.xs,
                  fontFamily: m.l === 'Half-life' ? fonts.mono : fonts.bold,
                  letterSpacing: -0.055,
                }}
              >
                {m.v}
              </Text>
            </View>
          ))}
        </View>

        {/* Since you started: only when it's in one of their stacks (draws nothing otherwise) */}
        <RunCard compound={compound.name} />

        {/* Add to stack */}
        <View>
          <Bounce
            haptic={null}
            onPress={() => setPickerOpen(true)}
            style={{
              backgroundColor: colors.em,
              borderRadius: RADIUS.md,
              paddingVertical: SPACE.lg,
              minHeight: 52,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: SPACE.sm,
            }}
          >
            <Icon name="plus" size={15} color={onAccent} strokeWidth={2.6} />
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                fontSize: SIZE.md,
                fontFamily: fonts.extrabold,
                color: onAccent,
                letterSpacing: -0.13,
              }}
            >
              Add to stack
            </Text>
          </Bounce>
        </View>

        {/* Mechanism — hidden for custom compounds with no recognised mechanism
            type and no user-entered mechanism text. */}
        {showMech && (
          <Animated.View entering={FadeIn.duration(MOTION.duration.base).delay(60)}>
            {sectionHeader('Mechanism', cmcol, 'spark')}
            {mechType && <MechanismAnim type={mechType} accent={cmcol} seed={compound.name} />}
            {detail.mechanism.trim().length > 0 && (
              <LearnText terms={COMPOUND_TERMS}
                style={{ fontSize: SIZE.sm, color: colors.text, lineHeight: 19.2, fontFamily: fonts.regular }}>{detail.mechanism}</LearnText>
            )}
          </Animated.View>
        )}

        {/* What studies used (D20) — catalogue compounds only; a custom compound has no catalogued source. */}
        {!compound.custom && (
          <Animated.View entering={FadeIn.duration(MOTION.duration.base).delay(130)}>
            <StudyDosing data={getStudyDosing(compound.name)} accent={cmcol} header={sectionHeader} />
          </Animated.View>
        )}

        {/* Benefits | Side effects as one T-table (tunneling lab, part A): the same catalogue
            lines as before, side by side. Hidden when a custom compound supplies neither. */}
        {(showBenefits || showSideEffects) && (
          <Animated.View entering={FadeIn.duration(MOTION.duration.base).delay(200)}>
            <View
              style={{
                marginTop: SPACE.lg,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: RADIUS.md,
                overflow: 'hidden',
              }}
            >
              <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border }}>
                <View style={{ flex: 1, minWidth: 0, padding: SPACE.md }}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ ...TYPE.kicker, color: colors.green }}>
                    Benefits
                  </Text>
                </View>
                <View style={{ width: 1, backgroundColor: colors.border }} />
                <View style={{ flex: 1, minWidth: 0, padding: SPACE.md }}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ ...TYPE.kicker, color: colors.red }}>
                    Side effects
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row' }}>
                {[detail.benefits, detail.sideEffects].map((col, c) => ( // index key: the two fixed columns
                  <React.Fragment key={c}>
                    {c === 1 && <View style={{ width: 1, backgroundColor: colors.border }} />}
                    <View style={{ flex: 1, minWidth: 0, padding: SPACE.md, gap: SPACE.md }}>
                      {col.length === 0 ? (
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.caption, color: colors.muted }}>Not filled in</Text>
                      ) : (
                        col.map((line, i) => ( // index key: static list (compound reference text)
                          <LearnText terms={COMPOUND_TERMS}
                            key={i}
                            style={{ fontSize: SIZE.xs, color: colors.text, lineHeight: 16.675, fontFamily: fonts.regular }}>{line}</LearnText>
                        ))
                      )}
                    </View>
                  </React.Fragment>
                ))}
              </View>
            </View>
          </Animated.View>
        )}

        {/* Learn: the Dose home's own trail (same dots, same Start button), next lesson lit.
            A lesson still being re-checked stays on it, flagged "Being updated". */}
        {trail.length > 0 && (
          <Animated.View entering={FadeIn.duration(MOTION.duration.base).delay(270)}>
            {sectionHeader('Learn', cmcol, 'book')}
            <LessonTrail lessons={trail} held={isHeld} tint={partColors().dose} />
          </Animated.View>
        )}

        {/* Research — only when present */}
        {detail.studies.length > 0 && (
          <Animated.View entering={FadeIn.duration(MOTION.duration.base).delay(340)}>
            {sectionHeader('Research', cmcol, 'book')}
            <View style={{ gap: SPACE.sm }}>
              {detail.studies.map((s, i) => ( // index key: static list (compound reference text)
                <View
                  key={i}
                  style={{
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: RADIUS.md,
                    paddingVertical: SPACE.sm,
                    paddingHorizontal: SPACE.md,
                  }}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: SPACE.xs,
                    }}
                  >
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                      style={{
                        fontSize: SIZE.xs,
                        color: cmcol,
                        fontWeight: '800',
                        fontFamily: fonts.mono,
                        letterSpacing: 0.38,
                      }}
                    >
                      {String(s.year)}
                    </Text>
                    {!!s.journal && (
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                        style={{
                          fontSize: SIZE.xs,
                          color: colors.mutedHi,
                          fontWeight: '600',
                          fontFamily: fonts.mono,
                          fontStyle: 'italic',
                          flexShrink: 1,
                        }}
                      >
                        {s.journal}
                      </Text>
                    )}
                  </View>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{ fontSize: SIZE.xs, color: colors.text, lineHeight: 17.25, fontFamily: fonts.regular }}
                  >
                    {s.finding}
                  </Text>
                </View>
              ))}
            </View>
          </Animated.View>
        )}

        {/* Your side-effect history — only when the user has linked symptoms
            to doses of this compound. Mirrors App.jsx:13229. */}
        {personalHistory && (
          <Animated.View entering={FadeIn.duration(MOTION.duration.base).delay(410)}>
            {sectionHeader('Your side-effect history', colors.amber, 'activity')}
            <View style={{ gap: SPACE.xs }}>
              {personalHistory.map((r) => {
                const sevC = r.avg >= 7 ? colors.red : r.avg >= 4 ? colors.amber : colors.cyan;
                return (
                  <View
                    key={r.sym.id}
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
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: RADIUS.sm,
                        backgroundColor: `${sevC}1a`,
                        borderWidth: 1,
                        borderColor: `${sevC}33`,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon name={symIcon(r.sym) as IconName} size={12} color={sevC} strokeWidth={2} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                        style={{
                          fontSize: SIZE.xs,
                          color: colors.ink,
                          fontFamily: fonts.bold,
                          letterSpacing: -0.055,
                        }}
                      >
                        {r.sym.name}
                      </Text>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                        style={{
                          fontSize: SIZE.xs,
                          color: colors.mutedHi,
                          fontFamily: fonts.mono,
                          marginTop: 1,
                          fontWeight: '500',
                        }}
                      >
                        {r.count}× logged · last{' '}
                        {parseLocalDate(r.last).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </Text>
                    </View>
                    <View
                      style={{
                        backgroundColor: `${sevC}1a`,
                        borderWidth: 1,
                        borderColor: `${sevC}33`,
                        borderRadius: 5,
                        paddingVertical: 2,
                        paddingHorizontal: SPACE.sm,
                      }}
                    >
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                        style={{
                          fontSize: SIZE.xs,
                          color: sevC,
                          fontWeight: '800',
                          fontFamily: fonts.mono,
                        }}
                      >
                        {r.avg.toFixed(1)}/10
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                fontSize: SIZE.xs,
                color: colors.mutedHi,
                fontFamily: fonts.regular,
                marginTop: SPACE.sm,
                lineHeight: 15,
              }}
            >
              Aggregated from symptoms you&apos;ve linked to {compound.name} doses.
            </Text>
          </Animated.View>
        )}

        {/* Custom compound footer — gentle "this is yours" note + delete. Only
            renders for user-created compounds. */}
        {compound.custom && (
          <Animated.View entering={FadeIn.duration(MOTION.duration.base).delay(120)} style={{ gap: SPACE.md, marginTop: SPACE.xs }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: SPACE.sm,
                paddingVertical: SPACE.md,
                paddingHorizontal: SPACE.md,
                backgroundColor: colors.violetDim,
                borderWidth: 1,
                borderColor: colors.violetLine,
                borderRadius: RADIUS.md,
              }}
            >
              <Icon name="info" size={13} color={colors.violet} strokeWidth={2} />
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  flex: 1,
                  fontSize: SIZE.xs,
                  color: colors.text,
                  fontFamily: fonts.regular,
                  lineHeight: 16,
                  letterSpacing: -0.05,
                }}
              >
                This is your custom compound. Only the details you entered are shown — DOSR-AI has no
                catalogue data for it, so mechanism, dosing and effects stay blank unless you add
                them.
              </Text>
            </View>
            <Pressable
              onPress={confirmDelete}
              style={{
                backgroundColor: colors.redDim,
                borderWidth: 1,
                borderColor: colors.redLine,
                borderRadius: RADIUS.md,
                paddingVertical: SPACE.lg,
                minHeight: 52,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: SPACE.sm,
              }}
            >
              <Icon name="x" size={15} color={colors.red} strokeWidth={2.6} />
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.md,
                  fontFamily: fonts.extrabold,
                  color: colors.red,
                  letterSpacing: -0.13,
                }}
              >
                Delete compound
              </Text>
            </Pressable>
          </Animated.View>
        )}
      </ScrollView>

      <StackPickerSheet
        compoundName={compound.name}
        protocols={protocols}
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={handlePick}
      />
    </SafeAreaView>
    </View>
    </LearnProgressContext.Provider>
  );
}

// Tiny chip used by the custom compound sheet's Risk / Unit / Category / Route
// pickers. Module level so a keystroke in the sheet never remounts it (C7 #6, rule 10).
function Chip({
  label,
  active,
  onPress,
  accent,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  accent?: string;
}) {
  const { colors } = useTheme();
  const tint = accent || colors.em;
  const popStyle = useSelectPop(active);
  return (
    <Pressable
      onPress={() => {
        haptic('tick');
        onPress();
      }}
      hitSlop={6}
      style={{
        backgroundColor: active ? `${tint}26` : colors.card,
        borderWidth: 1,
        borderColor: active ? tint : colors.border,
        borderRadius: RADIUS.sm,
        paddingVertical: SPACE.sm,
        paddingHorizontal: SPACE.md,
      }}
    >
      <Animated.View style={popStyle}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
          style={{
            fontSize: SIZE.sm,
            fontFamily: fonts.bold,
            color: active ? tint : colors.text,
            letterSpacing: -0.06,
          }}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

// ── Custom Compound bottom sheet ─────────────────────────────────────────────
// Lets the user add an off-catalogue compound that surfaces in the Library
// under the Custom tab and becomes selectable in the dose log and stacks.
// Ported from App.jsx:13583.
function CustomCompoundSheet({
  initialName,
  onClose,
  onSave,
  onOpenExisting,
}: {
  /** Typed in Log Dose's search when nothing matched. */
  initialName?: string;
  onClose: () => void;
  onSave: (c: Omit<CustomCompound, 'id'> & { id?: number }) => void;
  onOpenExisting: (c: Compound) => void;
}) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C7 #17)
  const win = useWinFeedback();
  const { customCompounds } = useStack();
  const [name, setName] = useState(() => applyRule(TEXT_RULES.compound, initialName ?? '').value);
  const [cat, setCat] = useState('peptide');
  // Unrated until they pick one (E16): a default of Low would read as an assessment.
  const [risk, setRisk] = useState<'Low' | 'Medium' | 'High' | null>(null);
  const [cls, setCls] = useState('');
  const [hl, setHl] = useState('');
  const [unit, setUnit] = useState('mcg');
  const [route, setRoute] = useState('SubQ');
  const [desc, setDesc] = useState('');

  // A name already in the Library (name or alias) or among their customs, ignoring
  // case, spaces and dashes: two rows would claim the same doses (C7 #9).
  const existing = useMemo<Compound | null>(() => {
    const k = compoundKey(name);
    if (!k) return null;
    return (
      resolveCompound(name) ??
      ((customCompounds as unknown as Compound[]).find((c) => compoundKey(c.name) === k) || null)
    );
  }, [name, customCompounds]);

  // Only the name is required now — class/description is optional.
  const valid = name.trim().length > 0 && !existing;

  const save = () => {
    if (!valid) return;
    win.small({ title: 'Compound added', icon: 'flask' });
    onSave({
      id: 1000 + Date.now(),
      name: name.trim(),
      cat,
      cls: cls.trim(),
      hl: hl.trim() || '—',
      risk,
      riskSetByUser: risk != null, // E17b: a Low here was picked, not defaulted
      unit,
      route,
      desc: desc.trim(),
      custom: true,
    });
  };

  const IS = { ...fieldStyle(colors) };
  const LS = fieldLabel(colors);

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: RADIUS.sheet,
              borderTopRightRadius: RADIUS.sheet,
              borderWidth: 1,
              borderColor: colors.border,
              maxHeight: '92%',
            }}
          >
            <ScrollView
              contentContainerStyle={{ paddingTop: SPACE.xl, paddingHorizontal: 20 /* own geometry: screen gutter */, paddingBottom: 28 /* own geometry: scroll-end clearance */ }}
              keyboardShouldPersistTaps="handled"
            >
              <View
                style={{
                  width: 40,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: colors.border,
                  alignSelf: 'center',
                  marginBottom: SPACE.lg,
                }}
              />
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: SPACE.lg,
                  gap: SPACE.md,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.lg,
                      color: colors.ink,
                      fontFamily: fonts.extrabold,
                      letterSpacing: -0.475,
                    }}
                  >
                    Add Custom Compound
                  </Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.xs,
                      color: colors.mutedHi,
                      marginTop: 2,
                      fontFamily: fonts.regular,
                    }}
                  >
                    Define any compound for your library
                  </Text>
                </View>
                <Pressable
                  onPress={onClose}
                  hitSlop={6}
                  style={{
                    backgroundColor: colors.sub,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: RADIUS.md,
                    width: 36,
                    height: 36,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="x" size={13} color={colors.muted} />
                </Pressable>
              </View>

              <View style={{ gap: SPACE.md }}>
                {/* Name */}
                <View>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Compound name *</Text>
                  <AppTextInput
                    value={name}
                    onChangeText={(t) => setName(applyRule(TEXT_RULES.compound, t).value)}
                    maxLength={TEXT_RULES.compound.max}
                    placeholder="e.g. Custom Compound X"
                    placeholderTextColor={colors.muted}
                    autoFocus
                    style={IS}
                  />
                  {existing && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: SPACE.sm, marginTop: SPACE.sm }}>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.regular }}>
                        {existing.name} is already in {existing.custom ? 'your compounds' : 'the Library'}
                      </Text>
                      <Pressable
                        onPress={() => onOpenExisting(existing)}
                        hitSlop={10}
                        accessibilityRole="button"
                        accessibilityLabel={`Open ${existing.name}`}
                      >
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.em, fontFamily: fonts.bold }}>Open it</Text>
                      </Pressable>
                    </View>
                  )}
                </View>

                {/* Category chips */}
                <View>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Category</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs }}>
                    {CATEGORIES.map((c) => (
                      <Chip
                        key={c.id}
                        label={c.l}
                        active={cat === c.id}
                        onPress={() => setCat(c.id)}
                        accent={c.c}
                      />
                    ))}
                  </View>
                </View>

                {/* Risk */}
                <View>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Risk · optional</Text>
                  <View style={{ flexDirection: 'row', gap: SPACE.xs }}>
                    {RISK_OPTIONS.map((r) => {
                      const tint =
                        r === 'High' ? colors.red : r === 'Medium' ? colors.amber : colors.green; // fixed risk colours, never the accent (E14)
                      return (
                        <Chip
                          key={r}
                          label={r}
                          active={risk === r}
                          onPress={() => setRisk((cur) => (cur === r ? null : r))}
                          accent={tint}
                        />
                      );
                    })}
                  </View>
                </View>

                {/* Class */}
                <View>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Class / Description</Text>
                  <AppTextInput
                    maxLength={80}
                    value={cls}
                    onChangeText={setCls}
                    placeholder="Optional — e.g. GHRP, SARM"
                    placeholderTextColor={colors.muted}
                    style={IS}
                  />
                </View>

                {/* Half-life + unit row */}
                <View style={{ flexDirection: 'row', gap: SPACE.md }}>
                  <View style={{ flex: 1 }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Half-life</Text>
                    <AppTextInput
                      maxLength={80}
                      value={hl}
                      onChangeText={setHl}
                      placeholder="~2h"
                      placeholderTextColor={colors.muted}
                      style={[IS, { fontFamily: fonts.mono }]}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Default unit</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
                      {UNIT_OPTIONS.map((u) => (
                        <Chip
                          key={u}
                          label={u}
                          active={unit === u}
                          onPress={() => setUnit(u)}
                        />
                      ))}
                    </View>
                  </View>
                </View>

                {/* Route */}
                <View>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Default route</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs }}>
                    {ROUTES.map((r) => (
                      <Chip key={r} label={r} active={route === r} onPress={() => setRoute(r)} />
                    ))}
                  </View>
                </View>

                {/* Notes */}
                <View>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Notes / description</Text>
                  <AppTextInput
                    maxLength={1000}
                    value={desc}
                    onChangeText={setDesc}
                    placeholder="Optional context, mechanism, warnings…"
                    placeholderTextColor={colors.muted}
                    multiline
                    style={[IS, { minHeight: 60, textAlignVertical: 'top' }]}
                  />
                </View>

                <Bounce
                  haptic={null}
                  onPress={save}
                  disabled={!valid}
                  style={{
                    backgroundColor: valid ? colors.em : colors.card,
                    borderWidth: valid ? 0 : 1,
                    borderColor: colors.border,
                    paddingVertical: SPACE.lg,
                    minHeight: 52,
                    borderRadius: RADIUS.md,
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginTop: SPACE.xs,
                  }}
                >
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.md,
                      fontFamily: fonts.extrabold,
                      color: valid ? onAccent : colors.mutedHi,
                      letterSpacing: -0.13,
                    }}
                  >
                    {valid ? 'Save Compound' : existing ? 'Already in your library' : 'Add a name'}
                  </Text>
                </Bounce>
              </View>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Request Compound bottom sheet ────────────────────────────────────────────
// Anonymous FormSubmit-backed request form. Same endpoint as App.jsx:13679.
function RequestCompoundSheet({ onClose }: { onClose: () => void }) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C7 #17)
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [errMsg, setErrMsg] = useState('');

  const valid = name.trim().length > 1 && category && status !== 'sending';

  const submit = async () => {
    if (!valid) return;
    haptic('medium');
    setStatus('sending');
    setErrMsg('');
    try {
      const res = await fetch(REQUEST_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          // FormSubmit rejects any request without a Referer ("open this page
          // through a web server"). RN's fetch sends none, so set it by hand —
          // native fetch has no forbidden-header list, unlike a browser.
          Referer: 'https://dosr.ai',
        },
        body: JSON.stringify({
          Compound: name.trim(),
          Category: category,
          Notes: notes.trim() || '(none provided)',
          Source: 'DOSR-AI app · anonymous',
          _subject: `Compound request: ${name.trim()}`,
          _captcha: 'false',
          _template: 'table',
        }),
      });
      // FormSubmit answers HTTP 200 even when it refuses the submission (missing
      // Referer, form not activated), so status alone proves nothing — the body's
      // success flag is the only real signal. A refused POST is NOT queued for
      // later delivery; treating 2xx as sent silently loses the request.
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success !== 'true') {
        throw new Error(json?.message ?? `HTTP ${res.status}`);
      }
      setStatus('sent');
      haptic('success');
      setTimeout(() => onClose(), 2200);
    } catch {
      setStatus('error');
      setErrMsg("We couldn't send your request. Please try again, or email us directly below.");
      haptic('error');
    }
  };

  // Fallback: open the user's mail app pre-addressed to support, prefilled with
  // whatever they've typed. Covers a down network or a FormSubmit outage —
  // emailing direct always works. Note this mailto DOES carry the plaintext
  // address in the bundle; that's unavoidable for a mailto: and is the reason
  // the POST path above uses the hashed alias instead.
  const emailFallback = () => {
    haptic('light');
    const subject = `Compound request: ${name.trim() || '(unnamed)'}`;
    const body =
      `Compound: ${name.trim() || '—'}\n` +
      `Category: ${category || '—'}\n` +
      `Notes: ${notes.trim() || '(none)'}\n\n` +
      `Sent from the DOSR-AI app.`;
    const url = `mailto:fernandobgobgomez4@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    Linking.openURL(url).catch(() => {});
  };

  const IS = { ...fieldStyle(colors) };
  const LS = fieldLabel(colors);

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: RADIUS.sheet,
              borderTopRightRadius: RADIUS.sheet,
              borderWidth: 1,
              borderColor: colors.border,
              maxHeight: '86%',
            }}
          >
            <ScrollView
              contentContainerStyle={{ paddingTop: SPACE.xl, paddingHorizontal: 20 /* own geometry: screen gutter */, paddingBottom: 28 /* own geometry: scroll-end clearance */ }}
              keyboardShouldPersistTaps="handled"
            >
              <View
                style={{
                  width: 40,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: colors.border,
                  alignSelf: 'center',
                  marginBottom: SPACE.lg,
                }}
              />
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: SPACE.lg,
                  gap: SPACE.md,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.xs,
                      color: colors.mutedHi,
                      fontFamily: fonts.semibold,
                      letterSpacing: 1.1,
                      textTransform: 'uppercase',
                    }}
                  >
                    Help us grow
                  </Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.xl,
                      color: colors.ink,
                      fontFamily: fonts.extrabold,
                      letterSpacing: -0.55,
                      marginTop: 2,
                    }}
                  >
                    Request a compound
                  </Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.xs,
                      color: colors.mutedHi,
                      marginTop: SPACE.xs,
                      fontFamily: fonts.regular,
                      lineHeight: 16.7,
                    }}
                  >
                    Don&apos;t see something you&apos;d expect in the library? Send a request — we review
                    and add new compounds with full data.
                  </Text>
                </View>
                <Pressable
                  onPress={onClose}
                  hitSlop={6}
                  style={{
                    backgroundColor: colors.sub,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: RADIUS.md,
                    width: 36,
                    height: 36,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="x" size={14} color={colors.muted} />
                </Pressable>
              </View>

              {status === 'sent' ? (
                <Animated.View
                  entering={FadeIn.duration(MOTION.duration.nav)}
                  style={{
                    backgroundColor: colors.card,
                    ...CARD_DEPTH,
                    borderWidth: 1,
                    borderColor: colors.emLine,
                    borderRadius: RADIUS.lg,
                    paddingVertical: SPACE.xl,
                    paddingHorizontal: SPACE.lg,
                    alignItems: 'center',
                  }}
                >
                  <View
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: RADIUS.pill,
                      backgroundColor: colors.emDim,
                      borderWidth: 1,
                      borderColor: colors.emLine,
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: SPACE.md,
                    }}
                  >
                    <Icon name="check" size={26} color={colors.em} strokeWidth={3} />
                  </View>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.md,
                      color: colors.ink,
                      fontFamily: fonts.extrabold,
                      letterSpacing: -0.225,
                    }}
                  >
                    Request sent
                  </Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.sm,
                      color: colors.mutedHi,
                      fontFamily: fonts.regular,
                      marginTop: SPACE.xs,
                      lineHeight: 18,
                      textAlign: 'center',
                    }}
                  >
                    Thanks — we&apos;ll review and add it. Anonymous, no email or identifying info
                    attached.
                  </Text>
                </Animated.View>
              ) : (
                <View style={{ gap: SPACE.md }}>
                  {/* Name */}
                  <View>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Compound name *</Text>
                    <AppTextInput
                      maxLength={80}
                      value={name}
                      onChangeText={setName}
                      placeholder="e.g. Retatrutide, PQQ, NAD+ patch"
                      placeholderTextColor={colors.muted}
                      autoFocus
                      editable={status !== 'sending'}
                      style={IS}
                    />
                  </View>

                  {/* Category — chip picker, ends with "I don't know" */}
                  <View>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Category *</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs }}>
                      {[...CATEGORIES.map((c) => c.l), "I don't know"].map((label) => {
                        const sel = category === label;
                        const meta = CATEGORIES.find((c) => c.l === label);
                        const tint = meta?.c || colors.mutedHi;
                        return (
                          <Pressable
                            key={label}
                            onPress={() => {
                              haptic('tick');
                              setCategory(label);
                            }}
                            disabled={status === 'sending'}
                            hitSlop={6}
                            style={{
                              backgroundColor: sel ? `${tint}26` : colors.card,
                              borderWidth: 1,
                              borderColor: sel ? tint : colors.border,
                              borderRadius: RADIUS.sm,
                              paddingVertical: SPACE.sm,
                              paddingHorizontal: SPACE.md,
                            }}
                          >
                            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                              style={{
                                fontSize: SIZE.sm,
                                fontFamily: fonts.bold,
                                color: sel ? tint : colors.text,
                                letterSpacing: -0.06,
                              }}
                            >
                              {label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  {/* Notes */}
                  <View>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>
                      Notes / source{' '}
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                        style={{
                          color: colors.muted,
                          letterSpacing: 0,
                          textTransform: 'none',
                          fontFamily: fonts.medium,
                        }}
                      >
                        (optional)
                      </Text>
                    </Text>
                    <AppTextInput
                      maxLength={1000}
                      value={notes}
                      onChangeText={setNotes}
                      placeholder="Where did you hear about it? Links, half-life, dosing range, or context that could help us research it…"
                      placeholderTextColor={colors.muted}
                      multiline
                      editable={status !== 'sending'}
                      style={[IS, { fontSize: SIZE.sm, minHeight: 90, textAlignVertical: 'top', fontFamily: fonts.regular }]}
                    />
                  </View>

                  {/* Anonymous note */}
                  <View
                    style={{
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: RADIUS.md,
                      paddingVertical: SPACE.md,
                      paddingHorizontal: SPACE.md,
                      flexDirection: 'row',
                      alignItems: 'flex-start',
                      gap: SPACE.sm,
                    }}
                  >
                    <View style={{ marginTop: 1 }}>
                      <Icon name="info" size={14} color={colors.mutedHi} />
                    </View>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                      style={{
                        flex: 1,
                        fontSize: SIZE.xs,
                        color: colors.mutedHi,
                        fontFamily: fonts.regular,
                        lineHeight: 16.5,
                      }}
                    >
                      Sent anonymously. No email, name, or identifying info is attached — just the
                      form fields above. We typically add requested compounds within 1–2 weeks.
                    </Text>
                  </View>

                  {status === 'error' && (
                    <View
                      style={{
                        backgroundColor: colors.redDim,
                        borderWidth: 1,
                        borderColor: colors.redLine,
                        borderRadius: RADIUS.md,
                        paddingVertical: SPACE.sm,
                        paddingHorizontal: SPACE.md,
                        flexDirection: 'row',
                        alignItems: 'flex-start',
                        gap: SPACE.sm,
                      }}
                    >
                      <Icon name="warn" size={13} color={colors.red} />
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                        style={{
                          flex: 1,
                          fontSize: SIZE.xs,
                          color: colors.red,
                          fontFamily: fonts.semibold,
                          lineHeight: 16.5,
                        }}
                      >
                        {errMsg}
                      </Text>
                    </View>
                  )}

                  <Pressable
                    onPress={submit}
                    disabled={!valid}
                    style={{
                      backgroundColor: valid ? colors.em : colors.card,
                      borderWidth: valid ? 0 : 1,
                      borderColor: colors.border,
                      paddingVertical: SPACE.lg,
                      minHeight: 52,
                      borderRadius: RADIUS.md,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: SPACE.sm,
                      opacity: status === 'sending' ? 0.7 : 1,
                    }}
                  >
                    {status === 'sending' ? (
                      <>
                        <Icon name="spark" size={15} color={colors.mutedHi} strokeWidth={2.4} />
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                          style={{
                            fontSize: SIZE.md,
                            fontFamily: fonts.extrabold,
                            color: colors.mutedHi,
                            letterSpacing: -0.135,
                          }}
                        >
                          Sending…
                        </Text>
                      </>
                    ) : (
                      <>
                        <Icon
                          name="send"
                          size={15}
                          color={valid ? onAccent : colors.mutedHi}
                          strokeWidth={2.4}
                        />
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                          style={{
                            fontSize: SIZE.md,
                            fontFamily: fonts.extrabold,
                            color: valid ? onAccent : colors.mutedHi,
                            letterSpacing: -0.135,
                          }}
                        >
                          Send request
                        </Text>
                      </>
                    )}
                  </Pressable>

                  {/* Always-available direct-email fallback (works even if the
                      FormSubmit endpoint isn't activated or there's no network).
                      Rendered in the non-sent branch, so it always shows here. */}
                  <Pressable
                    onPress={emailFallback}
                    style={{
                      marginTop: SPACE.md,
                      paddingVertical: SPACE.md,
                      minHeight: 44,
                      borderRadius: RADIUS.md,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: SPACE.sm,
                    }}
                  >
                    <Icon name="send" size={13} color={colors.mutedHi} strokeWidth={2} />
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                      style={{
                        fontSize: SIZE.sm,
                        fontFamily: fonts.bold,
                        color: colors.mutedHi,
                        letterSpacing: -0.1,
                      }}
                    >
                      Or email us directly
                    </Text>
                  </Pressable>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// One Library row. Memoised with a stable onOpen, so a keystroke re-renders only
// the rows whose data changed (C7 #21).
export type RowRect = { x: number; y: number; w: number; h: number };

const CompoundRow = React.memo(function CompoundRow({
  item,
  onOpen,
}: {
  item: Compound;
  onOpen: (c: Compound, at: RowRect | null) => void;
}) {
  const { colors } = useTheme();
  const box = useRef<View>(null);
  const meta = categoryMeta(item.cat);
  const barColor = item.custom ? colors.violet : meta.c;
  const rated = riskOf(item); // null = unrated: no badge (E16)
  const risk = riskColors(rated ?? '', colors);
  return (
    <Pressable
      ref={box}
      onPress={() => {
        // Its window rect: the compound page grows out of this row (E5 Fill).
        if (!box.current) return onOpen(item, null);
        box.current.measureInWindow((x, y, w, h) => onOpen(item, w > 0 ? { x, y, w, h } : null));
      }}
      style={{
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: RADIUS.lg,
        paddingVertical: SPACE.md,
        paddingHorizontal: SPACE.lg,
        overflow: 'hidden',
      }}
    >
      {/* Category color bar */}
      <View
        style={{
          position: 'absolute',
          left: 0,
          top: 12,
          bottom: 12,
          width: 3,
          backgroundColor: barColor,
          borderTopRightRadius: 2,
          borderBottomRightRadius: 2,
          opacity: 0.85,
        }}
      />
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          paddingLeft: SPACE.sm,
        }}
      >
        <View style={{ flex: 1 }}>
          <View
            style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, flexWrap: 'wrap' }}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                fontSize: SIZE.md,
                color: colors.ink,
                fontFamily: fonts.bold,
                letterSpacing: -0.22,
              }}
            >
              {item.name}
            </Text>
            {item.custom && (
              <View
                style={{
                  backgroundColor: colors.violetDim,
                  borderWidth: 1,
                  borderColor: colors.violetLine,
                  paddingVertical: 1.5,
                  paddingHorizontal: SPACE.sm,
                  borderRadius: 4,
                }}
              >
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  style={{
                    fontSize: 8.5, // own geometry: pill badge
                    color: colors.violet,
                    fontFamily: fonts.bold,
                    letterSpacing: 0.51,
                    textTransform: 'uppercase',
                  }}
                >
                  Custom
                </Text>
              </View>
            )}
          </View>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
            style={{
              fontSize: SIZE.xs,
              color: colors.mutedHi,
              fontFamily: fonts.mono,
              fontWeight: '500',
              marginTop: 2,
            }}
          >
            {[item.cls, hasHl(item.hl) && `t½ ${item.hl}`, item.unit].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginLeft: SPACE.sm }}
        >
          {rated && (
            <View
              style={{
                backgroundColor: risk.bg,
                borderWidth: 1,
                borderColor: risk.line,
                paddingVertical: SPACE.xs,
                paddingHorizontal: SPACE.sm,
                borderRadius: 5,
              }}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: 8.5, // own geometry: pill badge
                  color: risk.fg,
                  fontFamily: fonts.bold,
                  letterSpacing: 0.43,
                  textTransform: 'uppercase',
                }}
              >
                {rated}
              </Text>
            </View>
          )}
          <Icon name="chevR" size={13} color={colors.mutedHi} />
        </View>
      </View>
    </Pressable>
  );
});

export default function LibraryScreen() {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C7 #17)
  const { doses } = useDoses();
  const { customCompounds, addCustomCompound } = useStack();
  const { isPro, presentPaywall } = useRevenueCat();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [catSheet, setCatSheet] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  // Opened from Log Dose ("Add as your own compound"): the typed name, and Save goes back to the log.
  const [addFromLog, setAddFromLog] = useState<string | null>(null);
  const backToLog = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (backToLog.current) clearTimeout(backToLog.current);
  }, []);
  const [showRequest, setShowRequest] = useState(false);
  const [section, setSection] = useState<'compounds' | 'lifts'>('compounds');
  // Lifts mounts once and then stays so its search, filter and booted 3D player survive the
  // Compounds | Lifts switch (C7 #7). D24 (switch lag): it mounts a beat after the Library opens, so the
  // first tap on Lifts doesn't pay for building the list.
  const [liftsMounted, setLiftsMounted] = useState(false);
  const changeSection = useCallback((s: 'compounds' | 'lifts') => {
    // The half you leave stays mounted: a search it was typing in must not keep the keyboard up.
    Keyboard.dismiss();
    if (s === 'lifts') setLiftsMounted(true);
    setSection(s);
  }, []);
  useEffect(() => {
    if (liftsMounted) return;
    const t = setTimeout(() => setLiftsMounted(true), 800);
    return () => clearTimeout(t);
  }, [liftsMounted]);
  // D24: both halves stay laid out, the hidden one invisible and untouchable. `display: 'none'` made
  // iOS tear down every native view of the half you left and rebuild the other on each switch (and
  // Yoga lay it out from scratch); now a switch is a style flip.
  const halfStyle = (on: boolean) => ({ ...StyleSheet.absoluteFillObject, opacity: on ? 1 : 0 });
  const halfProps = (on: boolean) => ({
    pointerEvents: on ? ('auto' as const) : ('none' as const),
    accessibilityElementsHidden: !on,
    importantForAccessibility: on ? ('auto' as const) : ('no-hide-descendants' as const),
  });

  // The compound page slides in OVER the list, which stays mounted, so back
  // keeps the scroll and the header never replays (C7 #1, the LibraryLifts
  // pattern). openId: the page on screen now. shown: the page being drawn,
  // kept until the slide-out ends.
  // E5 Fill: the tapped row lifts out of the list and flies into the page's title card (a card panel
  // from the row's rect to the title's, its colour and edge turning into the title's) while the page
  // fades up around it; back runs it in reverse into the same row. No row rect (deep link, Add's "open
  // existing") or no title on screen: the page only arrives. Reduce Motion: a short fade, nothing moves.
  const reduced = useReducedMotion();
  const pane = useRef<View>(null);
  const titleRef = useRef<View>(null);
  const [shown, setShown] = useState<Compound | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const grow = useSharedValue(0); // 0 = at the row, 1 = at the title card
  const page = useSharedValue(0); // the page: 0 hidden, 1 arrived (the panel hides as it lands)
  const from = useSharedValue<RowRect>({ x: 0, y: 0, w: 0, h: 0 });
  const to = useSharedValue<RowRect>({ x: 0, y: 0, w: 0, h: 0 });
  const tint = useSharedValue(colors.em);
  // Every open and close bumps gen: a measure or timing that lands after the next one began does nothing
  // (verifier r3: a back pressed mid-measure must not have a stale open fade the page in, untouchable).
  const gen = useRef(0);
  const unmount = useCallback((id: number, g: number) => {
    if (g === gen.current) setShown((c) => (c && c.id === id ? null : c));
  }, []);
  // A view's rect in the pane's own space (the panel is drawn there), or null.
  const measureIn = useCallback((v: View | null, done: (r: RowRect | null) => void) => {
    if (!v || !pane.current) return done(null);
    pane.current.measureInWindow((px, py) =>
      v.measureInWindow((x, y, w, h) => done(w > 0 ? { x: x - px, y: y - py, w, h } : null)),
    );
  }, []);
  const arriveOnly = useCallback(() => {
    grow.value = 0;
    from.value = { x: 0, y: 0, w: 0, h: 0 };
    const A = MOTION.arrive;
    page.value = 0;
    page.value = withTiming(1, { duration: reduced ? A.reducedMs : A.pushFadeMs, easing: REasing.out(REasing.cubic) });
  }, [reduced, from, page, grow]);
  const openCompound = useCallback(
    (c: Compound, at?: RowRect | null) => {
      const g = ++gen.current;
      cancelAnimation(grow);
      cancelAnimation(page);
      setShown(c);
      setOpenId(c.id);
      tint.value = c.custom ? colors.violet : categoryMeta(c.cat).c;
      if (reduced || !at || !pane.current) return arriveOnly();
      page.value = 0;
      const rowAt = at;
      pane.current.measureInWindow((px, py) => {
        if (g !== gen.current) return;
        from.value = { x: rowAt.x - px, y: rowAt.y - py, w: rowAt.w, h: rowAt.h };
        grow.value = 0;
        // The page mounts this frame: its title card has a rect a frame or two later.
        let tries = 0;
        const find = () =>
          measureIn(titleRef.current, (r) => {
            if (g !== gen.current) return;
            if (!r && tries++ < 6) return requestAnimationFrame(find);
            if (!r) return arriveOnly();
            to.value = r;
            const A = MOTION.arrive;
            grow.value = withTiming(1, { duration: A.morphMs, easing: REasing.bezier(0.2, 0.9, 0.25, 1) });
            page.value = withDelay(A.morphMs * 0.5, withTiming(1, { duration: A.pushFadeMs, easing: REasing.out(REasing.cubic) }));
          });
        requestAnimationFrame(find);
      });
    },
    [reduced, colors, grow, page, from, to, tint, measureIn, arriveOnly],
  );
  const closeCompound = useCallback(() => {
    const id = openId;
    setOpenId(null);
    if (id == null) return;
    const g = ++gen.current;
    const A = MOTION.arrive;
    const fadeAway = () => {
      from.value = { x: 0, y: 0, w: 0, h: 0 };
      cancelAnimation(grow);
      grow.value = 0;
      page.value = withTiming(0, { duration: A.reducedMs }, (done) => {
        if (done) runOnJS(unmount)(id, g);
      });
    };
    if (reduced || from.value.w === 0) return fadeAway();
    // Back to the row only while the title card is on screen (scrolled away: the page just fades).
    measureIn(titleRef.current, (r) => {
      if (g !== gen.current) return;
      if (!r || r.y + r.h < 0) return fadeAway();
      to.value = r;
      grow.value = 1;
      page.value = withTiming(0, { duration: A.morphOutMs * 0.5, easing: REasing.in(REasing.quad) });
      grow.value = withDelay(
        A.morphOutMs * 0.2,
        withTiming(0, { duration: A.morphOutMs, easing: REasing.bezier(0.4, 0, 0.2, 1) }, (done) => {
          // Unmount once it is the row again; a re-open meanwhile cancels this.
          if (done) runOnJS(unmount)(id, g);
        }),
      );
    });
  }, [openId, reduced, from, to, grow, page, measureIn, unmount]);
  const onOpenRow = useCallback(
    (item: Compound, at: RowRect | null) => {
      haptic('light');
      openCompound(item, at);
    },
    [openCompound],
  );
  const panelStyle = useAnimatedStyle(() => {
    const g = grow.value;
    const f = from.value;
    const t = to.value;
    if (f.w === 0) return { opacity: 0, left: 0, top: 0, width: 0, height: 0 };
    return {
      // Seen while the page is hidden; it hands over to the real title card as the page arrives.
      opacity: 1 - page.value,
      left: interpolate(g, [0, 1], [f.x, t.x]),
      top: interpolate(g, [0, 1], [f.y, t.y]),
      width: interpolate(g, [0, 1], [f.w, t.w]),
      height: interpolate(g, [0, 1], [f.h, t.h]),
      backgroundColor: interpolateColor(g, [0, 1], [colors.card, colors.cardHi]),
      borderColor: interpolateColor(g, [0, 1], [colors.border, `${tint.value}66`]),
      transform: [{ scale: interpolate(g, [0, 0.5, 1], [1, 1.02, 1]) }],
    };
  });
  // The page's ground: it covers the list as the card flies (in step with it), so the page's content
  // never fades over the list's text.
  const groundStyle = useAnimatedStyle(() => ({ opacity: from.value.w > 0 ? Math.min(1, grow.value * 1.4) : page.value }));
  const pageStyle = useAnimatedStyle(() => ({
    opacity: page.value,
    transform: [{ translateY: interpolate(page.value, [0, 1], [reduced || from.value.w > 0 ? 0 : MOTION.arrive.pushRise, 0]) }],
  }));
  const rowLayout = useMemo(() => listLayout(), []);
  const focused = useIsFocused();
  useEffect(() => {
    if (openId == null || !focused || section !== 'compounds') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeCompound();
      return true;
    });
    return () => sub.remove();
  }, [openId, focused, section, closeCompound]);

  const all = useMemo<Compound[]>(
    () => [...LIBRARY, ...(customCompounds as unknown as Compound[])],
    [customCompounds],
  );
  // Search keys built once per list: "bpc 157", "pt141", "mk 677 " all match (C7 #5).
  const searchIndex = useMemo(() => all.map((p) => ({ p, keys: compoundSearchKeys(p) })), [all]);
  const list = useMemo(
    () =>
      searchIndex
        .filter(({ p, keys }) => {
          const matchCat = cat === 'all' || p.cat === cat || (cat === 'custom' && p.custom);
          return matchCat && compoundMatchesQuery(keys, q);
        })
        .map(({ p }) => p),
    [searchIndex, q, cat],
  );

  const catCount = (id: string) =>
    id === 'all'
      ? all.length
      : id === 'custom'
        ? customCompounds.length
        : all.filter((p) => p.cat === id).length;

  // The last custom compound deleted: the Custom tab goes, so the filter goes back to All (C7 #8).
  useEffect(() => {
    if (cat === 'custom' && customCompounds.length === 0) setCat('all');
  }, [cat, customCompounds.length]);

  // All + the category list + a Custom tab once the user has custom compounds.
  const tabs: { id: string; l: string; c?: string }[] = [
    { id: 'all', l: 'All' },
    ...CATEGORIES.map((c) => ({ id: c.id, l: c.l, c: c.c })),
    ...(customCompounds.length ? [{ id: 'custom', l: 'Custom', c: colors.violet }] : []),
  ];
  // D28 quick picks: the categories this person doses most (by logged doses), then the D26 start three.
  // Memoised: a search keystroke must not walk the whole dose history.
  const quick = useMemo(() => {
    const catOf = new Map(all.map((p) => [p.name.toLowerCase(), p.custom ? 'custom' : p.cat]));
    const used = new Map<string, number>();
    for (const d of doses) {
      const c = catOf.get((d.peptide || '').toLowerCase());
      if (c) used.set(c, (used.get(c) ?? 0) + 1);
    }
    const size = (id: string) => (id === 'custom' ? customCompounds.length : all.filter((p) => p.cat === id).length);
    // D26 (12-16, his call): with nothing logged, the picks are Peptides, Steroids, Vitamins, so a new
    // user sees the vitamins shelf. Every other category stays one tap away in the Filter sheet.
    const START = ['peptide', 'steroid', 'vitamin'];
    const rank = (id: string) => (START.includes(id) ? START.indexOf(id) : START.length);
    return tabs
      .slice(1)
      .map((t, i) => ({ t, u: used.get(t.id) ?? 0, n: size(t.id), i }))
      .sort((x, y) => y.u - x.u || rank(x.t.id) - rank(y.t.id) || y.n - x.n || x.i - y.i)
      .slice(0, 3)
      .map((x) => x.t);
    // tabs is rebuilt every render from CATEGORIES + the custom count; these are what it depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, doses, customCompounds.length, colors.violet]);

  // Deep link: /library?compound=<name or id> opens that compound's page.
  const router = useRouter();
  const params = useLocalSearchParams<{ compound?: string; addCompound?: string }>();
  useEffect(() => {
    const key = params.compound;
    if (!key) return;
    const hit = all.find((p) => String(p.id) === key || p.name.toLowerCase() === key.toLowerCase());
    if (hit) {
      changeSection('compounds');
      openCompound(hit);
    }
    router.setParams({ compound: undefined });
  }, [params.compound, all, openCompound, changeSection, router]);

  // Deep link: /library?addCompound=<name> (Log Dose found nothing) opens the add sheet with the name in.
  useEffect(() => {
    const name = params.addCompound;
    if (!name) return;
    router.setParams({ addCompound: undefined });
    changeSection('compounds');
    if (!isPro && customCompounds.length >= FREE_CUSTOM_COMPOUND_LIMIT) {
      presentPaywall();
      return;
    }
    setAddFromLog(name);
    setShowAdd(true);
  }, [params.addCompound, isPro, customCompounds.length, presentPaywall, changeSection, router]);

  // Compounds | Lifts — the shared split header (11-08), drawn the same on
  // both views. Both halves stay mounted (#7); each draws its own copy.
  const switcher = (
    <SplitHeader
      kicker="Reference"
      title="Library"
      group="library"
      options={[
        { id: 'compounds', label: 'Compounds', icon: 'vial' },
        { id: 'lifts', label: 'Lifts', icon: 'activity' },
      ]}
      value={section}
      onChange={changeSection}
    />
  );

  // Request, moved from the top-right (11-08). Deliberately NOT a box: the
  // search above is a filled field, and this must never read as a second one.
  const requestLine = (
    <View style={{ alignItems: 'center', gap: SPACE.xs, paddingTop: SPACE.xl, paddingBottom: SPACE.sm }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.mutedHi, fontFamily: fonts.regular }}>Can&apos;t find a compound?</Text>
      <Pressable
        onPress={() => {
          haptic('light');
          setShowRequest(true);
        }}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="Request a compound"
        style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, minHeight: 32 }}
      >
        <Icon name="send" size={14} color={colors.em} strokeWidth={2.2} />
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.em }}>Request it</Text>
      </Pressable>
    </View>
  );

  // Header element (not a component) so the search field keeps focus across
  // keystrokes — FlatList reconciles an element but remounts a component.
  const header = (
    <View style={{ gap: SPACE.md }}>
      {switcher}

      {/* Search, with + Custom at its end (it used to sit top-right) */}
      <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(55)} style={{ flexDirection: 'row', gap: SPACE.sm }}>
        <View style={{ flex: 1, position: 'relative' }}>
        <View
          style={{
            position: 'absolute',
            left: 12,
            top: 0,
            bottom: 0,
            justifyContent: 'center',
            zIndex: 1,
          }}
        >
          <Icon name="search" size={14} color={colors.mutedHi} />
        </View>
        <AppTextInput
          maxLength={80}
          value={q}
          onChangeText={setQ}
          placeholder="Search compounds, classes…"
          placeholderTextColor={colors.muted}
          autoCorrect={false}
          autoCapitalize="none"
          spellCheck={false}
          returnKeyType="search"
          style={{
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: RADIUS.md,
            paddingVertical: SPACE.md,
            paddingLeft: 36, // own geometry: above the scale
            paddingRight: q ? 40 : SPACE.md,
            color: colors.ink,
            fontSize: SIZE.sm,
            fontFamily: fonts.medium,
          }}
        />
        {q.length > 0 && (
          // Clear (x), the same 20 px circle as the kit Input's clear button.
          <Pressable
            onPress={() => {
              haptic('tick');
              setQ('');
            }}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            style={{ position: 'absolute', right: 12, top: 0, bottom: 0, justifyContent: 'center' }}
          >
            <View style={{ width: 20, height: 20, borderRadius: RADIUS.pill, backgroundColor: colors.borderHi, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="x" size={10} color={colors.text} />
            </View>
          </Pressable>
        )}
        </View>
        <Pressable
          onPress={() => {
            haptic('light');
            // Free-tier cap: block at 5 and upsell instead of opening the add sheet.
            if (!isPro && customCompounds.length >= FREE_CUSTOM_COMPOUND_LIMIT) {
              presentPaywall();
              return;
            }
            setShowAdd(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Add a custom compound"
          hitSlop={4}
          style={{ width: 44, alignSelf: 'stretch', borderRadius: RADIUS.md, backgroundColor: colors.em, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="plus" size={16} color={onAccent} strokeWidth={2.6} />
        </Pressable>
      </Animated.View>

      {/* Category (D28, his pick F2, 12-10): the same Filter key as Lifts opens the category sheet;
          beside it, the category you picked as one wide chip with ×, or three quick picks (the
          categories you dose most, then Peptides, Steroids, Vitamins), so the row is never half empty. Replaces the
          centred "All compounds" pill (11-09), which broke up the page. */}
      <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(110)} style={{ flexDirection: 'row', gap: SPACE.sm }}>
        <FilterKey
          n={cat === 'all' ? 0 : 1}
          label="Filter compounds"
          onPress={() => {
            haptic('light');
            setCatSheet(true);
          }}
        />
        {cat === 'all' ? (
          // Only the picks that fit: each chip sizes to its label, a chip that doesn't fit wraps to a
          // second line the 44 pt row clips away, and the ones left grow to fill the width. On a narrow
          // phone or large text, "Supplements" drops out whole instead of being cut mid-word.
          <View style={{ flex: 1, height: 44, overflow: 'hidden', flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
            {quick.map((t) => (
              <KitChip key={t.id} label={t.l} dot={t.c} onPress={() => setCat(t.id)} height={44} accessibilityLabel={`Show ${t.l}, ${catCount(t.id)}`} style={{ flexGrow: 1 }} />
            ))}
          </View>
        ) : (
          <KitChip
            label={(tabs.find((x) => x.id === cat) ?? tabs[0]).l}
            dot={(tabs.find((x) => x.id === cat) ?? tabs[0]).c}
            on
            onPress={() => setCat('all')}
            height={44}
            accessibilityLabel={`Remove ${(tabs.find((x) => x.id === cat) ?? tabs[0]).l} filter`}
            right={<Icon name="x" size={11} color={onAccent} strokeWidth={2.6} />}
            style={{ flex: 1 }}
          />
        )}
      </Animated.View>

      {/* Result count */}
      <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(165)}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
          style={{
            fontSize: SIZE.xs,
            color: colors.mutedHi,
            fontFamily: fonts.semibold,
            letterSpacing: 0.5,
            paddingHorizontal: 2,
          }}
        >
          <AnimatedNumber
            value={list.length}
            style={{
              fontSize: SIZE.xs,
              color: colors.mutedHi,
              fontFamily: fonts.semibold,
              letterSpacing: 0.5,
            }}
          />{' '}
          {list.length === 1 ? 'compound' : 'compounds'}
        </Text>
      </Animated.View>
    </View>
  );

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the fixed
    // Obsidian backdrop sits over it, outside the scroller, so it never scrolls or re-renders with it.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <View
      ref={pane}
      collapsable={false}
      style={halfStyle(section === 'compounds')}
      {...halfProps(section === 'compounds')}
    >
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <Animated.FlatList
        // Two lists stay on screen for iOS; only the shown one takes the status-bar tap (D24).
        scrollsToTop={section === 'compounds'}
        data={list}
        keyExtractor={(item) => String(item.id)}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg, paddingBottom: 120 /* own geometry: scroll-end clearance */, gap: SPACE.md }}
        keyboardShouldPersistTaps="handled"
        // Kuma tucks away while this scrolls (C175 A, lib/kumaTuck).
        onScroll={kumaScrolled}
        scrollEventThrottle={48}
        showsVerticalScrollIndicator={false}
        // Smooth reflow when rows are added/removed (e.g. a custom compound is
        // created or a filter narrows the list). FlatList recycling makes
        // per-item entering/exiting unreliable, so we use the recycler-safe
        // layout-animation hook instead.
        // No spring while typing: a filter change on every letter moved every visible row (C7 #21).
        itemLayoutAnimation={q ? undefined : rowLayout}
        renderItem={({ item }) => (
          <CompoundRow
            item={item}
            onOpen={onOpenRow}
          />
        )}
        ListEmptyComponent={
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
            style={{
              fontSize: SIZE.sm,
              color: colors.muted,
              textAlign: 'center',
              paddingTop: 32, // own geometry: above the scale
              fontFamily: fonts.regular,
            }}
          >
            No compounds match those filters
          </Text>
        }
        ListFooterComponent={requestLine}
      />

      {showAdd && (
        <CustomCompoundSheet
          initialName={addFromLog ?? undefined}
          onClose={() => {
            setShowAdd(false);
            setAddFromLog(null);
          }}
          onSave={(comp) => {
            addCustomCompound(comp);
            setShowAdd(false);
            setCat('custom');
            if (addFromLog != null) {
              setAddFromLog(null);
              // Back to Log Dose with it picked; that sheet is a Modal, so it waits for this one to close.
              if (backToLog.current) clearTimeout(backToLog.current);
              backToLog.current = setTimeout(() => goTab('/', { openLog: '1', compound: comp.name }), MODAL_HANDOFF_MS);
            }
          }}
          onOpenExisting={(c) => {
            setShowAdd(false);
            setAddFromLog(null);
            openCompound(c);
          }}
        />
      )}
      {showRequest && <RequestCompoundSheet onClose={() => setShowRequest(false)} />}
      <CategorySheet
        visible={catSheet}
        tabs={tabs}
        value={cat}
        count={catCount}
        onPick={(id) => {
          haptic('light');
          setCat(id);
          setCatSheet(false);
        }}
        onClose={() => setCatSheet(false)}
      />
    </SafeAreaView>
      {shown && (
        <View
          style={StyleSheet.absoluteFill}
          pointerEvents={openId != null ? 'auto' : 'none'}
          accessibilityElementsHidden={openId == null}
          importantForAccessibility={openId != null ? 'auto' : 'no-hide-descendants'}
        >
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }, groundStyle]} />
          <Animated.View style={[StyleSheet.absoluteFill, pageStyle]}>
            <DetailView key={shown.id} compound={shown} onBack={closeCompound} titleRef={titleRef} />
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[{ position: 'absolute', borderWidth: 1, borderRadius: RADIUS.lg, ...CARD_DEPTH }, panelStyle]}
          />
        </View>
      )}
    </View>
      {liftsMounted && (
        <View style={halfStyle(section === 'lifts')} {...halfProps(section === 'lifts')}>
          <LibraryLifts switcher={switcher} hidden={section !== 'lifts'} />
        </View>
      )}
    </View>
  );
}

// The Library's category picker (11-09, lab option A): two columns, colour dot,
// count, the current one lit. Opened from the centred pill above the list.
function CategorySheet({
  visible,
  tabs,
  value,
  count,
  onPick,
  onClose,
}: {
  visible: boolean;
  tabs: { id: string; l: string; c?: string }[];
  value: string;
  count: (id: string) => number;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} feel="none" accessibilityLabel="Close" />
        <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, borderWidth: 1, borderColor: colors.border, paddingTop: SPACE.md, paddingHorizontal: SPACE.lg, paddingBottom: 34 /* own geometry: scroll-end clearance */, gap: SPACE.lg }}>
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center' }} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.bold, color: colors.ink, textAlign: 'center' }}>Show me</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
            {tabs.map((t) => {
              const on = t.id === value;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => onPick(t.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  style={{ flexBasis: '47%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, minHeight: 46, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, borderWidth: 1, borderColor: on ? colors.em : colors.border, backgroundColor: on ? colors.emDim : colors.card }}
                >
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.id === 'all' ? colors.mutedHi : t.c || colors.em }} />
                  <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={{ flex: 1, fontSize: SIZE.sm, fontFamily: fonts.bold, color: on ? colors.ink : colors.text }}>
                    {t.l}
                  </Text>
                  <Text maxFontSizeMultiplier={1.3} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>{count(t.id)}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}
