// Library tab — compound catalogue with search, category filter, and a
// full-page compound detail view. Both ported fresh from the web build's
// LibScreen + CompoundDetailView (App.jsx.txt:13354, 13052).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MOTION } from '../../lib/motion';
import { listLayout } from '../../lib/motionAnims';
import {
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Pressable } from '../../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  FadeIn,
  FadeInDown,
} from 'react-native-reanimated';
import { useTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH } from '../../lib/depth';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { useSelectPop } from '../../components/SelectPop';
import { useAppData } from '../../lib/AppDataContext';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { LIBRARY, CATEGORIES, ROUTES, categoryMeta, compoundAliases, type Compound } from '../../lib/compounds';
import type { CustomCompound , Protocol } from '../../lib/AppDataContext';
import { getCompoundDetail } from '../../lib/compoundDetails';
import { haptic } from '../../lib/haptics';
import { confirm } from '../../lib/dialogs';
import { C, fonts, RADIUS, SCRIM, SIZE, SPACE, TYPE } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { emitTourEvent, isTourEventsActive } from '../../lib/tourEvents';
import {
  getTourTarget,
  registerTourRemeasureHandler,
  registerTourScrollHandler,
  registerTourTarget,
} from '../../lib/tourTargets';
import { useTourFlags } from '../../lib/tourFlags';

import { Icon, type IconName } from '../../components/Icon';
import { GlossaryText } from '../../components/Glossary';
import { MechanismAnim, compoundMechType } from '../../components/MechanismAnim';
import { Bounce } from '../../components/Bounce';
import { useWinFeedback } from '../../components/winFeedback';
import { SYMPTOMS, symIcon, type Symptom } from '../../lib/symptoms';
import { parseLocalDate } from '../../lib/dates';
import { LibraryLifts } from '../../components/lifts/LibraryLifts';
import { SplitHeader } from '../../components/SplitHeader';
import { TEXT_RULES, applyRule } from '../../lib/textRules';

import { AppTextInput, fieldStyle, fieldLabel } from '../../components/Input';
// Free-tier cap: max custom compounds a free user can create (paid = unlimited).
// (Locked product spec.) Enforced at the single add call site below — if a CSV/import
// add-path is ever added (V1.1), the same cap must be applied there too.
const FREE_CUSTOM_COMPOUND_LIMIT = 5;

// Free-tier cap: max stacks (= Protocols) a free user can create; paid = unlimited.
// See app/more/stacks.tsx for the canonical copy — both must agree on FREE_STACK_LIMIT.
// Enforced below on the "New stack" branch of handlePick only; adding a compound to
// an EXISTING stack is never capped.
const FREE_STACK_LIMIT = 2;

// FormSubmit endpoint — POSTs forward straight to the support inbox. Uses the
// hashed alias, NOT the plaintext address: anything here ships inside the app
// bundle and is readable by anyone who unpacks the IPA/APK. Activated
// 2026-08-05 and verified relaying. Was App.jsx:13677.
const REQUEST_ENDPOINT = 'https://formsubmit.co/ajax/352cae952f8cca65e244f226cf4e80b7';

const RISK_OPTIONS: ('Low' | 'Medium' | 'High')[] = ['Low', 'Medium', 'High'];
const UNIT_OPTIONS = ['mcg', 'mg', 'g', 'IU', 'mL'];

function riskColors(risk: string, colors: any) {
  if (risk === 'High') return { bg: colors.redDim, fg: colors.red, line: colors.redLine };
  if (risk === 'Medium') return { bg: colors.amberDim, fg: colors.amber, line: colors.amberLine };
  return { bg: colors.emDim, fg: colors.em, line: colors.emLine };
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
    dosing: c.custom
      ? ''
      : det?.dosing ||
        `Compound-specific dosing protocol not yet catalogued. ${c.cls} compounds vary widely — refer to clinical literature or a qualified clinician.`,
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
  onPick: (stackId: number | '__new__') => void;
}) {
  const { colors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: SCRIM, justifyContent: 'flex-end' }}>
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
          <ScrollView contentContainerStyle={{ paddingTop: SPACE.xl, paddingHorizontal: 20, paddingBottom: 28 }}>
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
                <Text style={{ ...TYPE.kicker, color: colors.mutedHi }}>Add to stack</Text>
                <Text
                  style={{
                    fontSize: SIZE.xl,
                    color: colors.white,
                    fontFamily: fonts.extrabold,
                    letterSpacing: -0.66,
                    marginTop: SPACE.xs,
                  }}
                >
                  {compoundName}
                </Text>
                <Text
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

            <View style={{ gap: SPACE.sm, marginBottom: SPACE.md }}>
              {protocols.map((s) => {
                const items = Array.isArray(s.items) ? s.items : [];
                const has = items.some((it) => it.compound === compoundName);
                return (
                  <Pressable
                    key={s.id}
                    disabled={has}
                    onPress={() => !has && onPick(s.id)}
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
                      <Text numberOfLines={1} style={{ ...TYPE.rowTitle, color: colors.white }}>
                        {s.name}
                      </Text>
                      <Text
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
                          paddingVertical: 3,
                          paddingHorizontal: 8,
                        }}
                      >
                        <Text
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
              onPress={() => onPick('__new__')}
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
                color={protocols.length === 0 ? '#000' : colors.em}
                strokeWidth={2.5}
              />
              <Text
                style={{
                  fontSize: SIZE.md,
                  fontFamily: fonts.extrabold,
                  color: protocols.length === 0 ? '#000' : colors.em,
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

function DetailView({ compound, onBack }: { compound: Compound; onBack: () => void }) {
  const { colors } = useTheme();
  const win = useWinFeedback();
  const {
    protocols,
    addProtocol,
    updateProtocol,
    removeCustomCompound,
    doses,
    symptomEntries,
    customSymptoms,
  } = useAppData();
  const { isPaid, presentPaywall } = useRevenueCat();
  const { active: tutorialActive } = useTourFlags();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [justAdded, setJustAdded] = useState<string | null>(null);

  // Tour target (step 14): the Add-to-stack button — DESCRIBED by the tour,
  // never pressed for the user. Registered here because the detail view is
  // in-file state, not a route.
  const addToStackRef = useRef<View>(null);
  const measureAddToStack = useCallback(() => {
    addToStackRef.current?.measureInWindow((x, y, width, height) =>
      registerTourTarget('compound:addToStack', { x, y, width, height }),
    );
  }, []);
  useEffect(() => {
    registerTourRemeasureHandler('compound', measureAddToStack);
    return () => {
      registerTourRemeasureHandler('compound', null);
      registerTourTarget('compound:addToStack', null);
    };
  }, [measureAddToStack]);

  const cmeta = categoryMeta(compound.cat);
  const cmcol = compound.custom ? colors.violet : cmeta.c;
  const detail = resolveDetail(compound);
  const mechType = compoundMechType(compound);
  const risk = riskColors(compound.risk, colors);

  // Section visibility — custom compounds only render sections the user actually
  // filled in (resolveDetail returns empty for the rest), so we never show
  // placeholder/"fake" catalogue copy on a user-created compound.
  const showMech = !!mechType || detail.mechanism.trim().length > 0;
  const showDosing = detail.dosing.trim().length > 0;
  const showBenefits = detail.benefits.length > 0;
  const showSideEffects = detail.sideEffects.length > 0;

  // Permanent, so it keeps a confirm, now the app's own sheet (Fernando 11-18, "1-B").
  const confirmDelete = () => {
    confirm({
      title: 'Delete this compound?',
      icon: 'flask',
      object: { title: compound.name, meta: 'CUSTOM COMPOUND' },
      keep: ['Doses you already logged stay in your history.'],
      lose: ["It leaves your library. This can't be undone."],
      action: 'Delete compound',
      onConfirm: () => {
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

  const handlePick = (stackId: number | '__new__') => {
    // No dose filled in: the app never picks an amount for someone (repo rule +
    // Apple 1.4.2). The Stacks editor shows the compound's unit, and the first
    // logged dose fills the blank (handleDoseSaved in (tabs)/index.tsx).
    const item = { compound: compound.name, dose: '', freq: 'Daily' };
    let stackName: string;
    if (stackId === '__new__') {
      // Free-tier cap: creating a new stack from the compound sheet counts the same
      // as creating one on the Stacks screen. Upsell instead of adding.
      if (!isPaid && protocols.length >= FREE_STACK_LIMIT) {
        haptic('light');
        setPickerOpen(false);
        presentPaywall();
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
    win.small({ title: 'Added to stack', icon: 'plus' });
    setPickerOpen(false);
    setJustAdded(stackName);
    setTimeout(() => setJustAdded(null), 2400);
  };

  // Uppercase section header with an optional leading icon.
  const sectionHeader = (label: string, color: string, icon: IconName) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginTop: SPACE.lg, marginBottom: SPACE.sm }}>
      <Icon name={icon} size={11} color={color} strokeWidth={2.2} />
      <Text style={{ ...TYPE.kicker, color, marginTop: 1 }}>{label}</Text>
    </View>
  );

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the fixed
    // Obsidian backdrop sits over it, outside the scroller, so it never scrolls or re-renders with it.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ padding: SPACE.lg, gap: SPACE.md, paddingBottom: 120 }}
        onScroll={() => {
          if (tutorialActive) measureAddToStack();
        }}
        scrollEventThrottle={48}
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
          <Text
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
            <Text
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
              <Text
                style={{
                  fontSize: SIZE.xl,
                  color: colors.white,
                  fontFamily: fonts.extrabold,
                  letterSpacing: -0.55,
                }}
              >
                {compound.name}
              </Text>
              <View
                style={{
                  backgroundColor: risk.bg,
                  borderWidth: 1,
                  borderColor: risk.line,
                  paddingVertical: 3,
                  paddingHorizontal: 7,
                  borderRadius: 5,
                }}
              >
                <Text
                  style={{
                    fontSize: 9, // own geometry: pill badge
                    color: risk.fg,
                    fontFamily: fonts.bold,
                    letterSpacing: 0.45,
                    textTransform: 'uppercase',
                  }}
                >
                  {compound.risk}
                </Text>
              </View>
              {compound.custom && (
                <View
                  style={{
                    backgroundColor: 'rgba(167,139,250,0.15)',
                    borderWidth: 1,
                    borderColor: 'rgba(167,139,250,0.35)',
                    paddingVertical: 2,
                    paddingHorizontal: 7,
                    borderRadius: 5,
                  }}
                >
                  <Text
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
            <Text
              style={{
                fontSize: SIZE.xs,
                color: colors.mutedHi,
                fontFamily: fonts.mono,
                fontWeight: '500',
                marginTop: SPACE.xs,
              }}
            >
              {compound.cls} · t½ {compound.hl} · {compound.unit}
            </Text>
          </View>
        </View>

        {/* Description */}
        <Text
          style={{ fontSize: SIZE.sm, color: colors.text, lineHeight: 20.6, fontFamily: fonts.regular }}
        >
          {compound.desc || 'Description not yet catalogued for this compound.'}
        </Text>

        {/* Category / Half-life / Route */}
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {[
            { l: 'Category', v: cmeta.l },
            { l: 'Half-life', v: compound.hl },
            { l: 'Route', v: compound.route },
          ].map((m) => (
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
              <Text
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
              <Text
                style={{
                  fontSize: SIZE.xs,
                  fontWeight: '700',
                  color: colors.white,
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

        {/* Add to stack */}
        <View ref={addToStackRef} onLayout={measureAddToStack} collapsable={false}>
          <Bounce
            haptic={null}
            onPress={() => {
              // Step 14's tap gate — advance without opening the stack
              // picker while the tour runs (the tour never creates data).
              if (isTourEventsActive()) {
                emitTourEvent('target:tapped', { id: 'compound:addToStack' });
                return;
              }
              setPickerOpen(true);
            }}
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
            <Icon name="plus" size={15} color="#000" strokeWidth={2.6} />
            <Text
              style={{
                fontSize: SIZE.md,
                fontFamily: fonts.extrabold,
                color: '#000',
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
              <Text
                style={{ fontSize: SIZE.sm, color: colors.text, lineHeight: 19.2, fontFamily: fonts.regular }}
              >
                <GlossaryText>{detail.mechanism}</GlossaryText>
              </Text>
            )}
          </Animated.View>
        )}

        {/* Typical Dosing — hidden for custom compounds (no catalogued dose). */}
        {showDosing && (
          <Animated.View entering={FadeIn.duration(MOTION.duration.base).delay(130)}>
          {sectionHeader('Typical Dosing', cmcol, 'vial')}
          <View
            style={{
              backgroundColor: colors.surface,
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
                color: colors.text,
                lineHeight: 17.25,
                fontFamily: fonts.medium,
              }}
            >
              <GlossaryText>{detail.dosing}</GlossaryText>
            </Text>
          </View>
          <View
            style={{
              marginTop: SPACE.sm,
              paddingVertical: SPACE.sm,
              paddingHorizontal: SPACE.md,
              backgroundColor: 'rgba(251,191,36,0.06)',
              borderWidth: 1,
              borderColor: 'rgba(251,191,36,0.22)',
              borderRadius: RADIUS.sm,
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: SPACE.sm,
            }}
          >
            <Icon name="warn" size={11} color="#fbbf24" strokeWidth={2} />
            <Text
              style={{
                flex: 1,
                fontSize: SIZE.xs,
                color: '#fbbf24',
                fontFamily: fonts.semibold,
                lineHeight: 16,
                letterSpacing: -0.05,
              }}
            >
              Not medical advice. Dosing here is observational — research literature and community
              use, not a prescription. Talk to a qualified clinician before starting anything.
            </Text>
          </View>
          </Animated.View>
        )}

        {/* Benefits — hidden when a custom compound supplies none. */}
        {showBenefits && (
          <Animated.View entering={FadeIn.duration(MOTION.duration.base).delay(200)}>
          {sectionHeader('Benefits', C.em, 'check')}
          <View style={{ gap: SPACE.xs }}>
            {detail.benefits.map((b, i) => ( // index key: static list (compound reference text)
              <View
                key={i}
                style={{
                  flexDirection: 'row',
                  gap: SPACE.sm,
                  paddingVertical: SPACE.sm,
                  paddingHorizontal: SPACE.md,
                  backgroundColor: 'rgba(16,185,129,0.06)',
                  borderWidth: 1,
                  borderColor: 'rgba(16,185,129,0.18)',
                  borderRadius: RADIUS.sm,
                }}
              >
                <Text
                  style={{
                    color: C.em,
                    fontWeight: '800',
                    fontFamily: fonts.mono,
                    fontSize: SIZE.xs,
                    lineHeight: 16.675,
                  }}
                >
                  +
                </Text>
                <Text
                  style={{
                    flex: 1,
                    fontSize: SIZE.xs,
                    color: colors.text,
                    lineHeight: 16.675,
                    fontFamily: fonts.regular,
                  }}
                >
                  <GlossaryText>{b}</GlossaryText>
                </Text>
              </View>
            ))}
          </View>
          </Animated.View>
        )}

        {/* Side Effects — hidden when a custom compound supplies none. */}
        {showSideEffects && (
          <Animated.View entering={FadeIn.duration(MOTION.duration.base).delay(270)}>
          {sectionHeader('Side Effects', C.red, 'warn')}
          <View style={{ gap: SPACE.xs }}>
            {detail.sideEffects.map((s, i) => ( // index key: static list (compound reference text)
              <View
                key={i}
                style={{
                  flexDirection: 'row',
                  gap: SPACE.sm,
                  paddingVertical: SPACE.sm,
                  paddingHorizontal: SPACE.md,
                  backgroundColor: 'rgba(239,68,68,0.06)',
                  borderWidth: 1,
                  borderColor: 'rgba(239,68,68,0.18)',
                  borderRadius: RADIUS.sm,
                }}
              >
                <Text
                  style={{
                    color: C.red,
                    fontWeight: '800',
                    fontFamily: fonts.mono,
                    fontSize: SIZE.xs,
                    lineHeight: 16.675,
                  }}
                >
                  −
                </Text>
                <Text
                  style={{
                    flex: 1,
                    fontSize: SIZE.xs,
                    color: colors.text,
                    lineHeight: 16.675,
                    fontFamily: fonts.regular,
                  }}
                >
                  <GlossaryText>{s}</GlossaryText>
                </Text>
              </View>
            ))}
          </View>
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
                    <Text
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
                      <Text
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
                  <Text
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
            {sectionHeader('Your side-effect history', '#fbbf24', 'activity')}
            <View style={{ gap: SPACE.xs }}>
              {personalHistory.map((r) => {
                const sevC = r.avg >= 7 ? C.red : r.avg >= 4 ? '#fbbf24' : colors.cyan;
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
                      <Text
                        style={{
                          fontSize: SIZE.xs,
                          color: colors.white,
                          fontFamily: fonts.bold,
                          letterSpacing: -0.055,
                        }}
                      >
                        {r.sym.name}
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
                        paddingHorizontal: 7,
                      }}
                    >
                      <Text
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
            <Text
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
                backgroundColor: 'rgba(167,139,250,0.07)',
                borderWidth: 1,
                borderColor: 'rgba(167,139,250,0.22)',
                borderRadius: RADIUS.md,
              }}
            >
              <Icon name="info" size={13} color={colors.violet} strokeWidth={2} />
              <Text
                style={{
                  flex: 1,
                  fontSize: SIZE.xs,
                  color: colors.text,
                  fontFamily: fonts.regular,
                  lineHeight: 16,
                  letterSpacing: -0.05,
                }}
              >
                This is your custom compound. Only the details you entered are shown — DOSR has no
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
              <Text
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

      {/* Add-to-stack confirmation toast */}
      {justAdded && (
        <Animated.View
          pointerEvents="none"
          entering={FadeIn.duration(MOTION.duration.nav)}
          style={{
            position: 'absolute',
            alignSelf: 'center',
            bottom: 90,
            backgroundColor: colors.emDim,
            borderWidth: 1,
            borderColor: colors.emLine,
            borderRadius: RADIUS.md,
            paddingVertical: SPACE.md,
            paddingHorizontal: SPACE.lg,
            flexDirection: 'row',
            alignItems: 'center',
            gap: SPACE.sm,
          }}
        >
          <Icon name="check" size={14} color={colors.em} strokeWidth={2.5} />
          <Text
            style={{
              fontSize: SIZE.sm,
              fontFamily: fonts.bold,
              color: colors.em,
              letterSpacing: -0.12,
            }}
          >
            {compound.name} → {justAdded}
          </Text>
        </Animated.View>
      )}

      <StackPickerSheet
        compoundName={compound.name}
        protocols={protocols}
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={handlePick}
      />
    </SafeAreaView>
    </View>
  );
}

// ── Custom Compound bottom sheet ─────────────────────────────────────────────
// Lets the user add an off-catalogue compound that surfaces in the Library
// under the Custom tab and becomes selectable in the dose log and stacks.
// Ported from App.jsx:13583.
function CustomCompoundSheet({
  onClose,
  onSave,
}: {
  onClose: () => void;
  onSave: (c: Omit<CustomCompound, 'id'> & { id?: number }) => void;
}) {
  const { colors } = useTheme();
  const win = useWinFeedback();
  const [name, setName] = useState('');
  const [cat, setCat] = useState('peptide');
  const [risk, setRisk] = useState<'Low' | 'Medium' | 'High'>('Low');
  const [cls, setCls] = useState('');
  const [hl, setHl] = useState('');
  const [unit, setUnit] = useState('mcg');
  const [route, setRoute] = useState('SubQ');
  const [desc, setDesc] = useState('');

  // Only the name is required now — class/description is optional.
  const valid = name.trim().length > 0;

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
      unit,
      route,
      desc: desc.trim(),
      custom: true,
    });
  };

  const IS = { ...fieldStyle(colors) };
  const LS = fieldLabel(colors);

  // Tiny chip used by Risk / Unit / Category / Route pickers.
  const Chip = ({
    label,
    active,
    onPress,
    accent,
  }: {
    label: string;
    active: boolean;
    onPress: () => void;
    accent?: string;
  }) => {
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
          <Text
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
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={{ flex: 1, backgroundColor: SCRIM, justifyContent: 'flex-end' }}>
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
              contentContainerStyle={{ paddingTop: SPACE.xl, paddingHorizontal: 20, paddingBottom: 28 }}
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
                  <Text
                    style={{
                      fontSize: SIZE.lg,
                      color: colors.white,
                      fontFamily: fonts.extrabold,
                      letterSpacing: -0.475,
                    }}
                  >
                    Add Custom Compound
                  </Text>
                  <Text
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
                  <Text style={LS}>Compound name *</Text>
                  <AppTextInput
                    value={name}
                    onChangeText={(t) => setName(applyRule(TEXT_RULES.compound, t).value)}
                    maxLength={TEXT_RULES.compound.max}
                    placeholder="e.g. Custom Compound X"
                    placeholderTextColor={colors.muted}
                    autoFocus
                    style={IS}
                  />
                </View>

                {/* Category chips */}
                <View>
                  <Text style={LS}>Category</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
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
                  <Text style={LS}>Risk</Text>
                  <View style={{ flexDirection: 'row', gap: 5 }}>
                    {RISK_OPTIONS.map((r) => {
                      const tint =
                        r === 'High' ? colors.red : r === 'Medium' ? colors.amber : colors.em;
                      return (
                        <Chip
                          key={r}
                          label={r}
                          active={risk === r}
                          onPress={() => setRisk(r)}
                          accent={tint}
                        />
                      );
                    })}
                  </View>
                </View>

                {/* Class */}
                <View>
                  <Text style={LS}>Class / Description</Text>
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
                    <Text style={LS}>Half-life</Text>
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
                    <Text style={LS}>Default unit</Text>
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
                  <Text style={LS}>Default route</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
                    {ROUTES.map((r) => (
                      <Chip key={r} label={r} active={route === r} onPress={() => setRoute(r)} />
                    ))}
                  </View>
                </View>

                {/* Notes */}
                <View>
                  <Text style={LS}>Notes / description</Text>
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
                  <Text
                    style={{
                      fontSize: SIZE.md,
                      fontFamily: fonts.extrabold,
                      color: valid ? '#000' : colors.mutedHi,
                      letterSpacing: -0.13,
                    }}
                  >
                    {valid ? 'Save Compound' : 'Name and class required'}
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
        <View style={{ flex: 1, backgroundColor: SCRIM, justifyContent: 'flex-end' }}>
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
              contentContainerStyle={{ paddingTop: SPACE.xl, paddingHorizontal: 20, paddingBottom: 28 }}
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
                  <Text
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
                  <Text
                    style={{
                      fontSize: SIZE.xl,
                      color: colors.white,
                      fontFamily: fonts.extrabold,
                      letterSpacing: -0.55,
                      marginTop: 2,
                    }}
                  >
                    Request a compound
                  </Text>
                  <Text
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
                  <Text
                    style={{
                      fontSize: SIZE.md,
                      color: colors.white,
                      fontFamily: fonts.extrabold,
                      letterSpacing: -0.225,
                    }}
                  >
                    Request sent
                  </Text>
                  <Text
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
                    <Text style={LS}>Compound name *</Text>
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
                    <Text style={LS}>Category *</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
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
                            <Text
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
                    <Text style={LS}>
                      Notes / source{' '}
                      <Text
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
                    <Text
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
                        backgroundColor: 'rgba(239,68,68,0.08)',
                        borderWidth: 1,
                        borderColor: 'rgba(239,68,68,0.3)',
                        borderRadius: RADIUS.md,
                        paddingVertical: SPACE.sm,
                        paddingHorizontal: SPACE.md,
                        flexDirection: 'row',
                        alignItems: 'flex-start',
                        gap: SPACE.sm,
                      }}
                    >
                      <Icon name="warn" size={13} color={C.red} />
                      <Text
                        style={{
                          flex: 1,
                          fontSize: SIZE.xs,
                          color: C.red,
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
                        <Text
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
                          color={valid ? '#000' : colors.mutedHi}
                          strokeWidth={2.4}
                        />
                        <Text
                          style={{
                            fontSize: SIZE.md,
                            fontFamily: fonts.extrabold,
                            color: valid ? '#000' : colors.mutedHi,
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
                    <Text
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

export default function LibraryScreen() {
  const { colors, accentKey } = useTheme();
  const onAccent = accentKey === 'rose' ? '#fff' : '#000';
  const { customCompounds, addCustomCompound } = useAppData();
  const { isPaid, presentPaywall } = useRevenueCat();
  const { active: tutorialActive } = useTourFlags();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [catSheet, setCatSheet] = useState(false);
  const [selected, setSelected] = useState<Compound | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [showRequest, setShowRequest] = useState(false);
  const [section, setSection] = useState<'compounds' | 'lifts'>('compounds');

  // ── Tour target wiring (tour revamp §4.2) ──────────────────────────────────
  // 'library:firstRow' is measured off the first rendered row. FlatList
  // virtualization means row 0 can unmount when the user scrolls deep — past
  // the threshold we null the rect (never halo a ghost); scrolling back
  // remounts row 0 and onLayout re-registers it.
  const listRef = useRef<FlatList<Compound>>(null);
  const listScrollYRef = useRef(0);
  const firstRowRef = useRef<View>(null);
  const FIRST_ROW_STALE_OFFSET = 400;

  const measureFirstRow = useCallback(() => {
    firstRowRef.current?.measureInWindow((x, y, width, height) =>
      registerTourTarget('library:firstRow', { x, y, width, height }),
    );
  }, []);

  useEffect(() => {
    registerTourScrollHandler('library', (id) => {
      const rect = getTourTarget(id);
      if (!listRef.current) return;
      if (!rect) {
        // Rect was staleness-nulled (scrolled deep) — going to the top
        // remounts row 0, whose onLayout re-registers it.
        listRef.current.scrollToOffset({ offset: 0, animated: true });
        return;
      }
      listRef.current.scrollToOffset({
        offset: Math.max(0, listScrollYRef.current + rect.y - 140),
        animated: true,
      });
    });
    return () => registerTourScrollHandler('library', null);
  }, []);

  useEffect(() => {
    registerTourRemeasureHandler('library', measureFirstRow);
    return () => registerTourRemeasureHandler('library', null);
  }, [measureFirstRow]);

  useEffect(
    () => () => {
      registerTourTarget('library:firstRow', null);
    },
    [],
  );

  const all = useMemo<Compound[]>(
    () => [...LIBRARY, ...(customCompounds as unknown as Compound[])],
    [customCompounds],
  );
  const list = useMemo(() => {
    const ql = q.toLowerCase();
    return all.filter((p) => {
      const matchCat = cat === 'all' || p.cat === cat || (cat === 'custom' && p.custom);
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(ql) ||
        p.cls.toLowerCase().includes(ql) ||
        compoundAliases(p.name).some((a) => a.toLowerCase().includes(ql));
      return matchCat && matchQ;
    });
  }, [all, q, cat]);

  const catCount = (id: string) =>
    id === 'all'
      ? all.length
      : id === 'custom'
        ? customCompounds.length
        : all.filter((p) => p.cat === id).length;

  // All + the category list + a Custom tab once the user has custom compounds.
  const tabs: { id: string; l: string; c?: string }[] = [
    { id: 'all', l: 'All' },
    ...CATEGORIES.map((c) => ({ id: c.id, l: c.l, c: c.c })),
    ...(customCompounds.length ? [{ id: 'custom', l: 'Custom', c: colors.violet }] : []),
  ];

  if (selected) return <DetailView compound={selected} onBack={() => setSelected(null)} />;

  // Compounds | Lifts — the shared split header (11-08), drawn the same on
  // both views. The two views are different trees, so `group` lets the pill
  // slide across when one replaces the other.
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
      onChange={setSection}
    />
  );
  if (section === 'lifts') return <LibraryLifts switcher={switcher} />;

  // Request, moved from the top-right (11-08). Deliberately NOT a box: the
  // search above is a filled field, and this must never read as a second one.
  const requestLine = (
    <View style={{ alignItems: 'center', gap: SPACE.xs, paddingTop: SPACE.xl, paddingBottom: SPACE.sm }}>
      <Text style={{ fontSize: SIZE.sm, color: colors.mutedHi, fontFamily: fonts.regular }}>Can&apos;t find a compound?</Text>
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
        <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.em }}>Request it</Text>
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
          style={{
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: RADIUS.md,
            paddingVertical: SPACE.md,
            paddingLeft: 36,
            paddingRight: SPACE.md,
            color: colors.white,
            fontSize: SIZE.sm,
            fontFamily: fonts.medium,
          }}
        />
        </View>
        <Pressable
          onPress={() => {
            haptic('light');
            // Free-tier cap: block at 5 and upsell instead of opening the add sheet.
            if (!isPaid && customCompounds.length >= FREE_CUSTOM_COMPOUND_LIMIT) {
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

      {/* Category: one centred pill that opens a sheet (11-09, lab option A).
          13 chips filled two rows; the pill says what you're looking at and
          scales as categories are added. */}
      <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(110)} style={{ alignItems: 'center' }}>
        {(() => {
          const t = tabs.find((x) => x.id === cat) ?? tabs[0];
          return (
            <Pressable
              onPress={() => {
                haptic('light');
                setCatSheet(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Category: ${t.id === 'all' ? 'All compounds' : t.l}, ${catCount(t.id)}. Change category`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, minHeight: 40, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.pill, backgroundColor: colors.card, borderWidth: 1, borderColor: cat === 'all' ? colors.border : colors.emLine }}
            >
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.id === 'all' ? colors.mutedHi : t.c || colors.em }} />
              <Text maxFontSizeMultiplier={1.3} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.white }}>
                {t.id === 'all' ? 'All compounds' : t.l}
              </Text>
              <Text maxFontSizeMultiplier={1.3} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>{catCount(t.id)}</Text>
              <Icon name="chevD" size={13} color={colors.mutedHi} strokeWidth={2.4} />
            </Pressable>
          );
        })()}
      </Animated.View>

      {/* Result count */}
      <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(165)}>
        <Text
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
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <Animated.FlatList
        ref={listRef}
        data={list}
        keyExtractor={(item) => String(item.id)}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg, paddingBottom: 120, gap: SPACE.md }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onScroll={(e: { nativeEvent: { contentOffset: { y: number } } }) => {
          listScrollYRef.current = e.nativeEvent.contentOffset.y;
          if (!tutorialActive) return;
          if (e.nativeEvent.contentOffset.y > FIRST_ROW_STALE_OFFSET) {
            // Row 0 is virtualized out — drop the rect rather than halo a ghost.
            registerTourTarget('library:firstRow', null);
          } else {
            measureFirstRow();
          }
        }}
        scrollEventThrottle={48}
        // Smooth reflow when rows are added/removed (e.g. a custom compound is
        // created or a filter narrows the list). FlatList recycling makes
        // per-item entering/exiting unreliable, so we use the recycler-safe
        // layout-animation hook instead.
        itemLayoutAnimation={listLayout()}
        renderItem={({ item, index }) => {
          const meta = categoryMeta(item.cat);
          const barColor = item.custom ? colors.violet : meta.c;
          const risk = riskColors(item.risk, colors);
          return (
            <Pressable
              ref={index === 0 ? firstRowRef : undefined}
              onLayout={index === 0 ? measureFirstRow : undefined}
              onPress={() => {
                haptic('light');
                setSelected(item);
                // Step 13's gate. Hard no-op while the tour is inactive.
                emitTourEvent('compound:opened', { id: String(item.id) });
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
                    <Text
                      style={{
                        fontSize: SIZE.md,
                        color: colors.white,
                        fontFamily: fonts.bold,
                        letterSpacing: -0.22,
                      }}
                    >
                      {item.name}
                    </Text>
                    {item.custom && (
                      <View
                        style={{
                          backgroundColor: 'rgba(167,139,250,0.15)',
                          borderWidth: 1,
                          borderColor: 'rgba(167,139,250,0.35)',
                          paddingVertical: 1.5,
                          paddingHorizontal: 6,
                          borderRadius: 4,
                        }}
                      >
                        <Text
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
                  <Text
                    style={{
                      fontSize: SIZE.xs,
                      color: colors.mutedHi,
                      fontFamily: fonts.mono,
                      fontWeight: '500',
                      marginTop: 2,
                    }}
                  >
                    {item.cls} · t½ {item.hl} · {item.unit}
                  </Text>
                </View>
                <View
                  style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginLeft: SPACE.sm }}
                >
                  <View
                    style={{
                      backgroundColor: risk.bg,
                      borderWidth: 1,
                      borderColor: risk.line,
                      paddingVertical: 3,
                      paddingHorizontal: 7,
                      borderRadius: 5,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 8.5, // own geometry: pill badge
                        color: risk.fg,
                        fontFamily: fonts.bold,
                        letterSpacing: 0.43,
                        textTransform: 'uppercase',
                      }}
                    >
                      {item.risk}
                    </Text>
                  </View>
                  <Icon name="chevR" size={13} color={colors.mutedHi} />
                </View>
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <Text
            style={{
              fontSize: SIZE.sm,
              color: colors.muted,
              textAlign: 'center',
              paddingTop: 32,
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
          onClose={() => setShowAdd(false)}
          onSave={(comp) => {
            addCustomCompound(comp);
            setShowAdd(false);
            setCat('custom');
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
      <View style={{ flex: 1, backgroundColor: SCRIM, justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} feel="none" accessibilityLabel="Close" />
        <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, borderWidth: 1, borderColor: colors.border, paddingTop: SPACE.md, paddingHorizontal: SPACE.lg, paddingBottom: 34, gap: SPACE.lg }}>
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center' }} />
          <Text style={{ fontSize: SIZE.md, fontFamily: fonts.bold, color: colors.white, textAlign: 'center' }}>Show me</Text>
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
                  <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={{ flex: 1, fontSize: SIZE.sm, fontFamily: fonts.bold, color: on ? colors.white : colors.text }}>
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
