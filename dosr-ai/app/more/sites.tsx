// Site Tracker — body-map diagram, injection-site dots, front/back toggle.
// History lives in each spot's card (10/07: the separate History tab went),
// and every entry there can be edited or removed. Ported fresh from the web build's SiteTrackerScreen
// (App.jsx.txt:12357) plus BodyMap, SelectedSiteCard and SiteLogModal.
import React, { useMemo, useState } from 'react';
import { MOTION } from '../../lib/motion';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Pressable } from '../../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { useTheme, PartScope } from '../../lib/ThemeContext';
import { CARD_DEPTH } from '../../lib/depth';
import { searchCompounds } from '../../lib/compoundSearch';
import { haptic } from '../../lib/haptics';
import { undoable } from '../../lib/dialogs';
import { useSelectPop } from '../../components/SelectPop';
import { RADIUS, SIZE, SPACE, TYPE, fonts, livePalette } from '../../lib/theme';
import {
  INJECTION_SITES,
  COMPOUND_SITE_HINTS,
  DEFAULT_REST,
  LIPO_WARN_THRESHOLD,
  SITE_STATE_COLOR,
  SITE_STATE_LABEL,
  daysSince,
  linkedDose,
  localDayOf,
  allSiteStatuses,
  type InjectionSite,
  type SiteLog,
  type SiteStatus,
} from '../../lib/sites';
import { useDoses, useFoodSetup, useStack } from '../../lib/AppDataContext';
import { Icon } from '../../components/Icon';
import { useWinFeedback } from '../../components/winFeedback';
import { Bounce } from '../../components/Bounce';
import { DatePickerField } from '../../components/DatePickerField';
import { TimePickerField } from '../../components/TimePickerField';
import { LIBRARY } from '../../lib/compounds';
import { BodyMap, useSitePositions } from '../../components/BodyMap';
import { LogModal } from '../../components/LogModal';
import { Backdrop } from '../../components/Backdrop';
import { useRecordDose } from '../../lib/useRecordDose';
import { useFirstDosePaywall } from '../../lib/useFirstDosePaywall';

import { AppTextInput, FocusBox, fieldStyle, fieldLabel } from '../../components/Input';
import { useOnAccent } from '../../components/nutrition/kit';
/** Read at render time, so the route tag follows the look (E9). */
const routeColor = (route: string) => (route === 'IM' ? livePalette().violet : livePalette().cyan);


// ── Route filter chip — own component so useSelectPop is one-per-chip. ─────────
function RouteFilterChip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const popStyle = useSelectPop(active);
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={{
        backgroundColor: active ? colors.emDim : 'transparent',
        borderWidth: 1,
        borderColor: active ? colors.emLine : 'transparent',
        borderRadius: RADIUS.sm,
        paddingVertical: SPACE.sm,
        paddingHorizontal: SPACE.md,
      }}
    >
      <Animated.View style={popStyle}>
        <Text style={{ fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold, color: active ? colors.em : colors.mutedHi }}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

// ── Summary stat tile ────────────────────────────────────────────────────────
function SiteSummaryStat({ label, count, color }: { label: string; count: number; color: string }) {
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
        paddingHorizontal: SPACE.sm,
        alignItems: 'center',
        overflow: 'hidden',
      }}
    >
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, backgroundColor: color, opacity: 0.7 }} />
      <Text style={{ fontSize: SIZE.lg, fontWeight: '800', color, fontFamily: fonts.extrabold, letterSpacing: -0.45 }}>
        {count}
      </Text>
      <Text
        style={{
          fontSize: SIZE.xs,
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

// ── Selected-site detail card ────────────────────────────────────────────────
function SelectedSiteCard({
  site,
  stat,
  logs,
  restDays,
  onChangeRest,
  onLog,
  onEdit,
  onClose,
}: {
  site: InjectionSite;
  stat: SiteStatus;
  logs: SiteLog[];
  restDays: number;
  onChangeRest: (delta: number) => void;
  onLog: () => void;
  onEdit: (log: SiteLog) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills, by contrast (E14)
  const col = SITE_STATE_COLOR[stat.state];
  const [showAll, setShowAll] = useState(false);
  const history = [...logs].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const shown = showAll ? history : history.slice(0, 6);
  const label = {
    fontSize: SIZE.xs,
    color: colors.mutedHi,
    fontWeight: '700' as const,
    fontFamily: fonts.bold,
    letterSpacing: 0.72,
    textTransform: 'uppercase' as const,
  };

  return (
    <View
      style={{ backgroundColor: colors.cardHi, borderWidth: 1, borderColor: `${col}55`, borderRadius: RADIUS.lg, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: SPACE.sm }}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginBottom: SPACE.xs, flexWrap: 'wrap' }}>
            <Text style={{ fontSize: SIZE.sm, fontWeight: '800', color: colors.ink, fontFamily: fonts.extrabold, letterSpacing: -0.2 }}>
              {site.name}
            </Text>
            <View
              style={{
                backgroundColor: `${routeColor(site.route)}1f`,
                borderWidth: 1,
                borderColor: `${routeColor(site.route)}4d`,
                paddingVertical: 2,
                paddingHorizontal: SPACE.sm,
                borderRadius: 4,
              }}
            >
              {/* own geometry: the route tag pill */}
              <Text style={{ fontSize: 9, color: routeColor(site.route), fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: 0.45 }}>
                {site.route}
              </Text>
            </View>
          </View>
          <View
            style={{ backgroundColor: `${col}1a`, borderWidth: 1, borderColor: `${col}55`, paddingVertical: 2.5, paddingHorizontal: SPACE.sm, borderRadius: 4, alignSelf: 'flex-start' }}
          >
            {/* own geometry: the state tag pill */}
            <Text style={{ fontSize: 9.5, color: col, fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: 0.57, textTransform: 'uppercase' }}>
              {SITE_STATE_LABEL[stat.state]}
            </Text>
          </View>
        </View>
        <Pressable
          onPress={onClose}
          hitSlop={6}
          style={{ backgroundColor: colors.sub, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.sm, width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="x" size={11} color={colors.muted} />
        </Pressable>
      </View>

      {/* Stats */}
      <View style={{ flexDirection: 'row', gap: SPACE.sm, marginBottom: SPACE.md }}>
        {[
          {
            l: 'Last Used',
            v: stat.last ? (stat.daysAgo === 0 ? 'Today' : stat.daysAgo === 1 ? 'Yesterday' : `${stat.daysAgo}d ago`) : 'Never',
            c: colors.ink,
          },
          { l: '30d Uses', v: String(stat.count30), c: stat.count30 >= LIPO_WARN_THRESHOLD ? colors.violet : colors.ink },
          { l: 'Total', v: String(logs.length), c: colors.ink },
        ].map((s) => (
          <View
            key={s.l}
            style={{ flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.sm, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.sm }}
          >
            <Text style={label}>{s.l}</Text>
            <Text style={{ fontSize: SIZE.sm, color: s.c, fontFamily: fonts.mono, fontWeight: '700', marginTop: 2 }}>{s.v}</Text>
          </View>
        ))}
      </View>

      {/* Preferred */}
      {site.preferred.length > 0 && (
        <View style={{ marginBottom: SPACE.md }}>
          <Text style={[label, { marginBottom: SPACE.xs }]}>Commonly used for</Text>
          <View style={{ flexDirection: 'row', gap: SPACE.xs, flexWrap: 'wrap' }}>
            {site.preferred.slice(0, 4).map((c) => (
              <View
                key={c}
                style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, paddingVertical: 2.5, paddingHorizontal: SPACE.sm, borderRadius: 4 }}
              >
                {/* own geometry: the compound tag pill */}
                <Text style={{ fontSize: 9.5, color: colors.text, fontWeight: '600', fontFamily: fonts.semibold }}>{c}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* This spot's history: every use, the gap since the one before, editable */}
      <View style={{ marginBottom: SPACE.md }}>
        <Text style={[label, { marginBottom: SPACE.xs }]}>History at this spot</Text>
        {history.length === 0 ? (
          <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.regular, paddingVertical: SPACE.xs }}>
            Nothing logged here yet.
          </Text>
        ) : (
          <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md }}>
            {shown.map((log, i) => {
              const d = new Date(log.date);
              const older = history[history.indexOf(log) + 1];
              const da = daysSince(log.date);
              const gap = older ? Math.round((d.getTime() - new Date(older.date).getTime()) / 86400000) : null;
              const right = i === 0 ? (da === 0 ? 'today' : `${da}d ago`) : gap !== null ? `+${gap}d` : 'first';
              return (
                <View
                  key={log.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: SPACE.md,
                    paddingVertical: SPACE.sm,
                    borderTopWidth: i === 0 ? 0 : 1,
                    borderTopColor: colors.border,
                  }}
                >
                  <View style={{ width: 44 }}>
                    <Text style={{ fontSize: SIZE.xs, color: colors.ink, fontFamily: fonts.mono, fontWeight: '700' }}>
                      {d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                    </Text>
                    {/* own geometry: the fixed 44 px date column */}
                    <Text style={{ fontSize: 9.5, color: colors.mutedHi, fontFamily: fonts.regular }}>
                      {d.toLocaleDateString(undefined, { weekday: 'short' })}
                    </Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={{ fontSize: SIZE.sm, color: colors.text, fontFamily: fonts.bold, fontWeight: '700' }}>
                      {log.compound}
                    </Text>
                    <Text numberOfLines={1} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono }}>
                      {log.dose}
                    </Text>
                  </View>
                  <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono }}>{right}</Text>
                  <Pressable
                    onPress={() => onEdit(log)}
                    hitSlop={6}
                    accessibilityLabel={`Edit the ${log.compound} entry`}
                    style={{ width: 32, height: 32, borderRadius: RADIUS.sm, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Icon name="edit" size={13} color={colors.mutedHi} />
                  </Pressable>
                </View>
              );
            })}
            {history.length > 6 && (
              <Pressable onPress={() => setShowAll((v) => !v)} style={{ paddingVertical: SPACE.sm, alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.border }}>
                <Text style={{ fontSize: SIZE.xs, color: colors.em, fontFamily: fonts.bold, fontWeight: '700' }}>
                  {showAll ? 'Show less' : `Show all ${history.length}`}
                </Text>
              </Pressable>
            )}
          </View>
        )}
      </View>

      {/* Rest period */}
      <View
        style={{
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: RADIUS.sm,
          paddingVertical: SPACE.sm,
          paddingHorizontal: SPACE.md,
          marginBottom: SPACE.md,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: SPACE.md,
        }}
      >
        <View>
          <Text style={label}>Rest period</Text>
          <Text style={{ fontSize: SIZE.xs, color: colors.muted, fontFamily: fonts.regular, marginTop: 1 }}>
            Days until &quot;ready&quot; again
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
          <Pressable
            onPress={() => onChangeRest(-1)}
            hitSlop={6}
            style={{ width: 36, height: 36, borderRadius: RADIUS.sm, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ color: colors.mutedHi, fontWeight: '800', fontFamily: fonts.extrabold }}>−</Text>
          </Pressable>
          <Text style={{ fontSize: SIZE.sm, color: colors.em, fontFamily: fonts.mono, fontWeight: '800', minWidth: 34, textAlign: 'center' }}>
            {restDays}d
          </Text>
          <Pressable
            onPress={() => onChangeRest(1)}
            hitSlop={6}
            style={{ width: 36, height: 36, borderRadius: RADIUS.sm, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ color: colors.mutedHi, fontWeight: '800', fontFamily: fonts.extrabold }}>+</Text>
          </Pressable>
        </View>
      </View>

      <Pressable
        onPress={onLog}
        style={{ backgroundColor: colors.em, borderRadius: RADIUS.md, paddingVertical: SPACE.lg, minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.xs }}
      >
        <Icon name="plus" size={15} color={onAccent} strokeWidth={2.5} />
        <Text style={{ fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold, color: onAccent, letterSpacing: -0.12 }}>
          Log injection here
        </Text>
      </Pressable>
    </View>
  );
}

// ── Site option row — own component so useSelectPop is one-per-chip. ──────────
function SiteOptionRow({
  site,
  active,
  onPress,
}: {
  site: InjectionSite;
  active: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const popStyle = useSelectPop(active);
  return (
    <Pressable
      onPress={onPress}
      style={{
        backgroundColor: active ? colors.emDim : colors.card,
        borderWidth: 1,
        borderColor: active ? colors.emLine : colors.border,
        borderRadius: RADIUS.md,
        paddingVertical: SPACE.sm,
        paddingHorizontal: SPACE.md,
      }}
    >
      <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }, popStyle]}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: active ? colors.em : colors.muted }} />
        <Text
          style={{
            flex: 1,
            fontSize: SIZE.sm,
            fontWeight: active ? '700' : '600',
            color: active ? colors.ink : colors.text,
            fontFamily: active ? fonts.bold : fonts.regular,
          }}
        >
          {site.name}
        </Text>
        <Text style={{ fontSize: 9 /* own geometry: same route tag as the card */, color: routeColor(site.route), fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: 0.45 }}>
          {site.route}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

// ── Edit entry bottom sheet ──────────────────────────────────────────────────
// Fixes a past entry. New injections are logged through Log Dose (10/10), so
// every one is a dose with a site; this sheet only edits or removes.
function SiteLogModal({
  editing,
  onClose,
  onSave,
  onDelete,
}: {
  editing: SiteLog;
  onClose: () => void;
  onSave: (log: SiteLog) => void;
  onDelete?: () => void;
}) {
  const { colors } = useTheme();
  const { protocols, customCompounds } = useStack();
  const [siteId, setSiteId] = useState(editing.siteId);
  const [compound, setCompound] = useState(editing.compound);
  const [dose, setDose] = useState(editing.dose !== '—' ? editing.dose : '');
  const [day, setDay] = useState(localDayOf(editing.date));
  const [time, setTime] = useState(() => {
    const d = new Date(editing.date);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });
  const [sitesOpen, setSitesOpen] = useState(false);
  const [source, setSource] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState('');

  const selectedSite = siteId ? INJECTION_SITES.find((s) => s.id === siteId) : null;
  const compoundHint = compound ? COMPOUND_SITE_HINTS[compound] : undefined;
  const valid = !!siteId && !!compound;

  const submit = () => {
    if (!valid || !selectedSite) return;
    // `YYYY-MM-DDTHH:MM` with no zone parses as local time.
    const when = new Date(`${day}T${time || '12:00'}`);
    haptic('success');
    onSave({
      id: editing.id,
      siteId,
      compound,
      dose: dose || '—',
      date: isNaN(when.getTime()) ? editing.date : when.toISOString(),
      route: selectedSite.route,
    });
  };

  const IS = { ...fieldStyle(colors), width: '100%' as const, marginBottom: SPACE.md };
  const LS = fieldLabel(colors);

  // Compound options: each item from every saved stack (so its dose can be
  // auto-filled), plus the full library + custom compounds for free choice.
  const stackPicks = useMemo(
    () =>
      (protocols || []).flatMap((p: any) =>
        (p.items || [])
          .filter((it: any) => it && it.compound)
          .map((it: any) => ({
            compound: it.compound as string,
            dose: (it.dose as string) || '',
            stackName: p.name as string,
          })),
      ),
    [protocols],
  );
  const allLibrary = useMemo(() => [...LIBRARY, ...(customCompounds || [])], [customCompounds]);
  const libraryMatches = useMemo(() => searchCompounds(allLibrary as (typeof allLibrary[number] & { cls?: string })[], search), [search, allLibrary]);

  const pickCompound = (name: string, d?: string, stackName?: string) => {
    haptic('light');
    setCompound(name);
    if (d) setDose(d);
    setSource(stackName ? `From ${stackName}` : 'From library');
    setPickerOpen(false);
    setSearch('');
  };

  // Back out of the picker without tearing down the whole log sheet.
  const closePicker = () => {
    setPickerOpen(false);
    setSearch('');
  };

  // Backdrop tap, the header button and Android back all mean "go back one
  // step": out of the picker if it's showing, otherwise out of the sheet.
  const dismiss = () => {
    if (pickerOpen) closePicker();
    else onClose();
  };

  // The compound picker renders INLINE inside this sheet (swapped in place of
  // the log form below), not as its own <Modal>. iOS refuses to present a
  // second modal on top of an already-presented one, so the sibling <Modal>
  // this used to be silently never appeared — which made "Pick a compound"
  // look like a dead button. Same fix as the bloodwork scan consent panel.
  const headerTitle = pickerOpen ? 'Pick a compound' : 'Edit entry';
  const headerSub = pickerOpen
    ? 'From your stacks or the full library'
    : `Logged ${new Date(editing.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}`;
  // Hold the sheet at its full height while the picker is up so the long
  // library list scrolls in a stable box instead of the sheet resizing on every
  // keystroke. minHeight (not height) so the ScrollView keeps sizing itself.
  const sheetHeight = pickerOpen ? ({ minHeight: '85%' } as const) : null;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={dismiss}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={dismiss} />
          <View
            style={[
              {
                backgroundColor: colors.surface,
                borderTopLeftRadius: RADIUS.sheet,
                borderTopRightRadius: RADIUS.sheet,
                borderWidth: 1,
                borderColor: colors.border,
                maxHeight: '85%',
              },
              sheetHeight,
            ]}
          >
            <ScrollView
              contentContainerStyle={{ paddingTop: SPACE.xl, paddingHorizontal: 20 /* own geometry: screen gutter */, paddingBottom: 28 /* own geometry: scroll-end clearance */ }}
              keyboardShouldPersistTaps="handled"
            >
              <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: SPACE.lg }} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: SPACE.lg }}>
                <View>
                  <Text style={{ fontSize: SIZE.lg, fontWeight: '800', color: colors.ink, fontFamily: fonts.extrabold, letterSpacing: -0.475 }}>
                    {headerTitle}
                  </Text>
                  <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular }}>
                    {headerSub}
                  </Text>
                </View>
                <Pressable
                  onPress={dismiss}
                  hitSlop={6}
                  style={{ backgroundColor: colors.sub, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md, width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Icon name={pickerOpen ? 'chevL' : 'x'} size={13} color={colors.muted} />
                </Pressable>
              </View>

              {/* ── LOG FORM ─────────────────────────────────── */}
              {!pickerOpen && (
                <>
                  <Text style={LS}>Compound</Text>
                  {compound ? (
                    <Pressable
                      onPress={() => setPickerOpen(true)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: SPACE.md,
                        backgroundColor: colors.cardHi,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        borderRadius: RADIUS.md,
                        paddingVertical: SPACE.md,
                        paddingLeft: SPACE.md,
                        paddingRight: SPACE.md,
                        marginBottom: SPACE.md,
                      }}
                    >
                      <View
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: RADIUS.md,
                          backgroundColor: colors.emDim,
                          borderWidth: 1,
                          borderColor: colors.emLine,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Icon name="vial" size={16} color={colors.em} strokeWidth={2} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontSize: SIZE.md, fontWeight: '800', color: colors.ink, fontFamily: fonts.extrabold, letterSpacing: -0.2 }}>
                          {compound}
                        </Text>
                        {!!source && (
                          <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500', marginTop: 1 }}>
                            {source}
                          </Text>
                        )}
                      </View>
                      <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.sm, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md }}>
                        <Text style={{ fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.bold, color: colors.text }}>Change</Text>
                      </View>
                    </Pressable>
                  ) : (
                    <Pressable
                      onPress={() => setPickerOpen(true)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: SPACE.md,
                        backgroundColor: colors.cardHi,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        borderStyle: 'dashed',
                        borderRadius: RADIUS.md,
                        paddingVertical: SPACE.md,
                        paddingHorizontal: SPACE.md,
                        marginBottom: SPACE.md,
                      }}
                    >
                      <View
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: RADIUS.md,
                          backgroundColor: colors.emDim,
                          borderWidth: 1,
                          borderColor: colors.emLine,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Icon name="vial" size={16} color={colors.em} strokeWidth={2} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontSize: SIZE.sm, fontWeight: '700', color: colors.ink, fontFamily: fonts.bold }}>
                          Pick a compound
                        </Text>
                        <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.regular, marginTop: 1 }}>
                          From your stacks or the full library
                        </Text>
                      </View>
                      <Icon name="chevR" size={15} color={colors.mutedHi} />
                    </Pressable>
                  )}

                  {compoundHint && (
                    <View
                      style={{
                        backgroundColor: colors.emDim,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        borderRadius: RADIUS.md,
                        paddingVertical: SPACE.sm,
                        paddingHorizontal: SPACE.md,
                        marginBottom: SPACE.md,
                        flexDirection: 'row',
                        alignItems: 'flex-start',
                        gap: SPACE.sm,
                      }}
                    >
                      <Icon name="info" size={13} color={colors.em} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: SIZE.xs, color: colors.text, fontFamily: fonts.regular, lineHeight: 16 }}>
                          <Text style={{ fontWeight: '800', color: colors.em, fontFamily: fonts.extrabold }}>{compoundHint.route}</Text> ·{' '}
                          {compoundHint.note}
                        </Text>
                        {compoundHint.sites.length > 0 && (
                          <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, marginTop: SPACE.xs, fontFamily: fonts.regular }}>
                            Suggested: {compoundHint.sites.join(', ')}
                          </Text>
                        )}
                      </View>
                    </View>
                  )}

                  <Text style={LS}>
                    Dose{' '}
                    <Text style={{ color: colors.muted, textTransform: 'none', letterSpacing: 0, fontWeight: '500', fontFamily: fonts.medium }}>
                      (optional)
                    </Text>
                  </Text>
                  <AppTextInput
                    maxLength={80}
                    value={dose}
                    onChangeText={setDose}
                    placeholder="e.g. 100mg, 0.5mg, 250mcg"
                    placeholderTextColor={colors.muted}
                    style={IS}
                  />

                  <Text style={LS}>When</Text>
                  <View style={{ flexDirection: 'row', gap: SPACE.sm, marginBottom: SPACE.md }}>
                    <View style={{ flex: 1 }}>
                      <DatePickerField value={day} onChange={setDay} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <TimePickerField value={time} onChange={setTime} />
                    </View>
                  </View>

                  <Text style={LS}>Where</Text>
                  {sitesOpen ? (
                    <View style={{ gap: SPACE.xs, marginBottom: SPACE.md }}>
                      {INJECTION_SITES.map((site) => (
                        <SiteOptionRow
                          key={site.id}
                          site={site}
                          active={siteId === site.id}
                          onPress={() => {
                            setSiteId(site.id);
                            setSitesOpen(false);
                          }}
                        />
                      ))}
                    </View>
                  ) : (
                    <Pressable
                      onPress={() => setSitesOpen(true)}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md, minHeight: 48, marginBottom: SPACE.md }}
                    >
                      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: routeColor(selectedSite?.route ?? 'SubQ') }} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text numberOfLines={1} style={{ fontSize: SIZE.md, fontWeight: '700', color: colors.ink, fontFamily: fonts.bold }}>
                          {selectedSite?.name ?? 'Pick a site'}
                        </Text>
                        {selectedSite && (
                          <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, marginTop: 1 }}>
                            {selectedSite.route} · {selectedSite.view}
                          </Text>
                        )}
                      </View>
                      <Text style={{ fontSize: SIZE.sm, fontWeight: '700', color: colors.em, fontFamily: fonts.bold }}>Change</Text>
                    </Pressable>
                  )}

                  <Bounce
                    onPress={submit}
                    disabled={!valid}
                    haptic={null}
                    style={{ backgroundColor: valid ? colors.em : colors.sub, borderRadius: RADIUS.md, paddingVertical: SPACE.lg, minHeight: 52, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Text
                      style={{
                        fontSize: SIZE.md,
                        fontWeight: '800',
                        fontFamily: fonts.extrabold,
                        color: valid ? '#000' : colors.muted,
                        letterSpacing: -0.14,
                      }}
                    >
                      Save changes
                    </Text>
                  </Bounce>
                  <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, textAlign: 'center', marginTop: SPACE.sm, fontFamily: fonts.regular }}>
                    Updates this dose in your log and on the site map.
                  </Text>
                  {onDelete && (
                    // One tap + 5 s Undo, like every other delete in the app (C8 #47).
                    <Pressable onPress={onDelete} style={{ paddingVertical: SPACE.lg, alignItems: 'center' }}>
                      <Text style={{ fontSize: SIZE.sm, color: colors.red, fontFamily: fonts.bold, fontWeight: '700' }}>
                        Remove from this spot&apos;s history
                      </Text>
                      <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, marginTop: SPACE.xs, fontFamily: fonts.regular }}>
                        The dose stays in your log, just without a site.
                      </Text>
                    </Pressable>
                  )}
                </>
              )}

              {/* ── COMPOUND PICKER ──────────────────────────────────────
                  Search + lists rendered inline, swapped in place of the log
                  form above, rather than as a nested <Modal> — a second modal
                  stacked on this already-presented sheet never presents on
                  iOS. Selection behaviour is unchanged: pickCompound fills the
                  form and drops back to it. */}
              {pickerOpen && (
                <>
                  <FocusBox style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.borderHi, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, minHeight: 44, marginBottom: SPACE.lg }}>
                    <Icon name="search" size={16} color={colors.mutedHi} />
                    <AppTextInput
                      maxLength={80}
                      autoFocus
                      value={search}
                      onChangeText={setSearch}
                      placeholder="Search compounds…"
                      placeholderTextColor={colors.muted}
                      style={{ flex: 1, paddingVertical: SPACE.md, fontSize: SIZE.md, color: colors.ink, fontFamily: fonts.regular }}
                    />
                    {!!search && (
                      <Pressable onPress={() => setSearch('')} hitSlop={8}>
                        <Icon name="x" size={14} color={colors.muted} />
                      </Pressable>
                    )}
                  </FocusBox>

                  {!search && stackPicks.length > 0 && (
                    <>
                      <Text style={[LS, { marginBottom: SPACE.sm }]}>From your stacks</Text>
                      <View style={{ gap: SPACE.xs, marginBottom: SPACE.lg }}>
                        {stackPicks.map((it, i) => (
                          <Pressable
                            key={`${it.stackName}-${it.compound}-${i}`}
                            onPress={() => pickCompound(it.compound, it.dose, it.stackName)}
                            style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md }}
                          >
                            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.em }} />
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={{ fontSize: SIZE.sm, fontWeight: '700', color: colors.ink, fontFamily: fonts.bold }}>
                                {it.compound}
                              </Text>
                              <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500', marginTop: 1 }}>
                                {it.stackName}
                              </Text>
                            </View>
                            {!!it.dose && (
                              <Text style={{ fontSize: SIZE.xs, color: colors.em, fontFamily: fonts.mono, fontWeight: '700' }}>
                                {it.dose}
                              </Text>
                            )}
                          </Pressable>
                        ))}
                      </View>
                    </>
                  )}

                  <Text style={[LS, { marginBottom: SPACE.sm }]}>{search ? 'Results' : 'Full library'}</Text>
                  <View style={{ gap: SPACE.xs }}>
                    {libraryMatches.map((c) => (
                      <Pressable
                        key={c.id}
                        onPress={() => pickCompound(c.name)}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md }}
                      >
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={{ fontSize: SIZE.sm, fontWeight: '700', color: colors.ink, fontFamily: fonts.bold }}>
                            {c.name}
                          </Text>
                          <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500', marginTop: 1 }}>
                            {(c as any).cls || (c as any).cat || ''}
                          </Text>
                        </View>
                      </Pressable>
                    ))}
                    {libraryMatches.length === 0 && (
                      <Text style={{ fontSize: SIZE.sm, color: colors.muted, textAlign: 'center', paddingVertical: SPACE.xl, fontFamily: fonts.regular }}>
                        No compounds match &quot;{search}&quot;
                      </Text>
                    )}
                    {!search.trim() && libraryMatches.length < allLibrary.length ? (
                      <Text style={{ fontSize: SIZE.xs, color: colors.muted, textAlign: 'center', paddingVertical: SPACE.md, fontFamily: fonts.regular }}>
                        Search to see all {allLibrary.length} compounds
                      </Text>
                    ) : null}
                  </View>
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Screen ───────────────────────────────────────────────────────────────────
// Sites wear dose green; the accent keeps the chrome (E21, C47).
export default function SiteTrackerScreen() {
  return (
    <PartScope part="dose">
      <SiteTrackerInner />
    </PartScope>
  );
}
function SiteTrackerInner() {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills, by contrast (E14)
  const router = useRouter();
  // siteLogs + restPeriods come from the dose slice and demographics from food setup (D35); the
  // Supabase mirror still observes + syncs them (same AsyncStorage keys as before).
  const { siteLogs, setSiteLogs, restPeriods, setRestPeriods, doses, editDose } = useDoses();
  const { protocols, customCompounds } = useStack();
  const { demographics } = useFoodSetup();
  const recordDose = useRecordDose();
  const showFirstDosePaywall = useFirstDosePaywall();
  const win = useWinFeedback();
  // Body figure follows the user's gender (set in onboarding); default male.
  const gender: 'male' | 'female' = demographics?.gender === 'female' ? 'female' : 'male';

  const [view, setView] = useState<'front' | 'back'>('front');
  const [filter, setFilter] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showLog, setShowLog] = useState(false);
  const [editingLog, setEditingLog] = useState<SiteLog | null>(null);

  // User-placed dot positions — drag any dot in Adjust mode and it persists,
  // overriding the catalogue defaults. Reset clears back to defaults.
  const { sites: positionedSites, setSitePos, restoreSitePos } = useSitePositions(gender);
  const [adjusting, setAdjusting] = useState(false);
  const moveSite = (id: string, x: number, y: number) =>
    setSitePos((prev) => ({ ...prev, [id]: { x, y } }));

  const statuses = useMemo(() => allSiteStatuses(siteLogs, restPeriods), [siteLogs, restPeriods]);

  const visibleSites = positionedSites.filter((s) => filter === 'all' || s.route === filter);
  const selected = selectedId ? INJECTION_SITES.find((s) => s.id === selectedId) : null;
  const selStat = selected ? statuses[selected.id] : null;

  const overusedCount = INJECTION_SITES.filter((s) => statuses[s.id].state === 'overused').length;
  const restingCount = INJECTION_SITES.filter((s) => statuses[s.id].state === 'resting').length;
  const readyCount = INJECTION_SITES.filter(
    (s) => statuses[s.id].state === 'ready' || statuses[s.id].state === 'fresh',
  ).length;

  const sectionLabel = {
    fontSize: SIZE.xs,
    color: colors.mutedHi,
    fontWeight: '800' as const,
    fontFamily: fonts.extrabold,
    letterSpacing: 1.1,
    textTransform: 'uppercase' as const,
  };

  return (
    // colors.bg paints Midnight / Light; on Dark Premium the Obsidian backdrop sits over it, outside the ScrollView.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg, paddingBottom: 138 /* own geometry: scroll-end clearance */, gap: SPACE.md }}
        showsVerticalScrollIndicator={false}
        // Dragging dots in Adjust mode must own the touches — scroll resumes on Done.
        scrollEnabled={!adjusting}
      >
        {/* Header: back + action on one row, the title centred under them (11-10, like Lifts) */}
        <View style={{ gap: SPACE.sm }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: SPACE.md }}>
              <Pressable
                onPress={() => router.back()}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Go back"
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: RADIUS.md,
                  backgroundColor: colors.sub,
                  borderWidth: 1,
                  borderColor: colors.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="chevL" size={16} color={colors.muted} strokeWidth={2} />
              </Pressable>
            </View>
            <Pressable
              onPress={() => {
                haptic('light');
                setSelectedId(null);
                setShowLog(true);
              }}
              style={{
                backgroundColor: colors.em,
                borderRadius: RADIUS.md,
                paddingVertical: SPACE.md,
                paddingHorizontal: SPACE.lg,
                minHeight: 44,
                flexDirection: 'row',
                alignItems: 'center',
                gap: SPACE.sm,
              }}
            >
              <Icon name="plus" size={14} color={onAccent} strokeWidth={2.5} />
              <Text style={{ fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold, color: onAccent, letterSpacing: -0.115 }}>
                Log Dose
              </Text>
            </Pressable>
          </View>
          <View style={{ alignItems: 'center', marginTop: 2 }}>
            <Text
              style={{
                fontSize: SIZE.xs,
                color: colors.mutedHi,
                fontWeight: '600',
                fontFamily: fonts.semibold,
                letterSpacing: 1.1,
                textTransform: 'uppercase',
              }}
            >
              Pins · map and rest days
            </Text>
            <Text
              style={{
                fontSize: SIZE.xxl,
                fontWeight: '800',
                color: colors.ink,
                fontFamily: fonts.extrabold,
                lineHeight: 30.8,
                marginTop: SPACE.xs,
                letterSpacing: -0.84,
              }}
            >
              Spots
            </Text>
          </View>
        </View>

        {/* ── BODY MAP ── */}
        <>
            <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
              <SiteSummaryStat label="Ready" count={readyCount} color={SITE_STATE_COLOR.ready} />
              <SiteSummaryStat label="Resting" count={restingCount} color={SITE_STATE_COLOR.resting} />
              <SiteSummaryStat label="Overused" count={overusedCount} color={SITE_STATE_COLOR.overused} />
            </View>

            {/* Front/Back + route filter */}
            <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
              <View
                style={{
                  flex: 1,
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
                {[
                  { id: 'front', l: 'Front' },
                  { id: 'back', l: 'Back' },
                ].map((v) => {
                  const active = view === v.id;
                  return (
                    <Pressable
                      key={v.id}
                      onPress={() => setView(v.id as 'front' | 'back')}
                      style={{
                        flex: 1,
                        backgroundColor: active ? colors.emDim : 'transparent',
                        borderWidth: 1,
                        borderColor: active ? colors.emLine : 'transparent',
                        borderRadius: RADIUS.sm,
                        paddingVertical: SPACE.md,
                        minHeight: 44,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text style={{ fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold, color: active ? colors.em : colors.mutedHi }}>
                        {v.l}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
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
                {['all', 'IM', 'SubQ'].map((f) => (
                  <RouteFilterChip
                    key={f}
                    label={f === 'all' ? 'All' : f}
                    active={filter === f}
                    onPress={() => setFilter(f)}
                  />
                ))}
              </View>
            </View>

            {/* Body map canvas */}
            <View
              style={{
                backgroundColor: colors.cardHi,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: RADIUS.lg,
                paddingTop: SPACE.lg,
                paddingHorizontal: SPACE.sm,
                paddingBottom: SPACE.lg,
                overflow: 'hidden',
              }}
            >
              <Text style={[sectionLabel, { position: 'absolute', top: 8, left: 14 }]}>
                {view === 'front' ? 'Anterior' : 'Posterior'} View
              </Text>
              {/* Adjust toggle — drag dots into place yourself; saves as you go. */}
              <Pressable
                onPress={() => {
                  haptic('light');
                  setSelectedId(null);
                  setAdjusting((a) => !a);
                }}
                hitSlop={8}
                style={{
                  position: 'absolute',
                  top: 6,
                  right: 10,
                  zIndex: 5,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: SPACE.xs,
                  backgroundColor: adjusting ? colors.em : colors.sub,
                  borderWidth: 1,
                  borderColor: adjusting ? colors.em : colors.border,
                  borderRadius: RADIUS.sm,
                  paddingVertical: SPACE.sm,
                  paddingHorizontal: SPACE.md,
                }}
              >
                <Icon
                  name={adjusting ? 'check' : 'edit'}
                  size={12}
                  color={adjusting ? '#000' : colors.mutedHi}
                  strokeWidth={2.4}
                />
                <Text
                  style={{
                    fontSize: SIZE.xs,
                    fontWeight: '800',
                    fontFamily: fonts.extrabold,
                    color: adjusting ? '#000' : colors.mutedHi,
                    letterSpacing: 0.3,
                  }}
                >
                  {adjusting ? 'Done' : 'Adjust'}
                </Text>
              </Pressable>
              <BodyMap
                view={view}
                gender={gender}
                sites={visibleSites}
                statuses={statuses}
                selectedId={selectedId}
                editing={adjusting}
                onSelectSite={setSelectedId}
                onMoveSite={moveSite}
              />
              {adjusting && (
                <Animated.View
                  entering={FadeIn.duration(MOTION.duration.fast)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: SPACE.md,
                    marginTop: SPACE.xs,
                    paddingHorizontal: SPACE.sm,
                  }}
                >
                  <Text
                    style={{
                      flex: 1,
                      ...TYPE.caption,
                      color: colors.mutedHi,
                      fontFamily: fonts.regular,
                      lineHeight: 16,
                    }}
                  >
                    Drag any dot to where the site sits on your body. Positions save automatically.
                  </Text>
                  <Pressable
                    onPress={() => {
                      // One tap, then Undo for 5 s (Fernando 11-18, "1-B"). The setter runs its
                      // updater right away, so `before` holds the positions being reset.
                      let before: Record<string, { x: number; y: number }> = {};
                      setSitePos((prev) => {
                        before = prev;
                        return {};
                      });
                      haptic('medium');
                      undoable({ label: 'Dots reset', restore: () => restoreSitePos(before) });
                    }}
                    hitSlop={6}
                    style={{
                      backgroundColor: colors.sub,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: RADIUS.sm,
                      paddingVertical: SPACE.sm,
                      paddingHorizontal: SPACE.md,
                      minHeight: 38,
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.bold, color: colors.text }}>
                      Reset
                    </Text>
                  </Pressable>
                </Animated.View>
              )}
            </View>

            {/* Legend */}
            <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: SPACE.md }}>
              {[
                { l: 'Ready', c: SITE_STATE_COLOR.ready },
                { l: 'Resting', c: SITE_STATE_COLOR.resting },
                { l: 'Used today', c: SITE_STATE_COLOR.today },
                { l: 'Overused', c: SITE_STATE_COLOR.overused },
                { l: 'Never used', c: SITE_STATE_COLOR.fresh },
              ].map((item) => (
                <View key={item.l} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs }}>
                  <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: item.c }} />
                  <Text style={{ fontSize: 9.5 /* own geometry: five-item legend on one line */, color: colors.mutedHi, fontFamily: fonts.semibold, fontWeight: '600' }}>
                    {item.l}
                  </Text>
                </View>
              ))}
            </View>

            {/* Selected site */}
            {selected && selStat && (
              <SelectedSiteCard
                site={selected}
                stat={selStat}
                logs={siteLogs.filter((l) => l.siteId === selected.id)}
                restDays={restPeriods[selected.id] ?? DEFAULT_REST[selected.route]}
                onChangeRest={(delta) => {
                  const current = restPeriods[selected.id] ?? DEFAULT_REST[selected.route];
                  setRestPeriods((prev) => ({
                    ...prev,
                    [selected.id]: Math.max(1, Math.min(30, current + delta)),
                  }));
                }}
                onLog={() => setShowLog(true)}
                onEdit={(log) => setEditingLog(log)}
                onClose={() => setSelectedId(null)}
              />
            )}

            {/* Lipodystrophy warning */}
            {overusedCount > 0 && (
              <View
                style={{
                  backgroundColor: 'rgba(167,139,250,0.08)',
                  borderWidth: 1,
                  borderColor: 'rgba(167,139,250,0.28)',
                  borderRadius: RADIUS.md,
                  paddingVertical: SPACE.md,
                  paddingHorizontal: SPACE.md,
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  gap: SPACE.md,
                }}
              >
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: RADIUS.md,
                    backgroundColor: 'rgba(167,139,250,0.15)',
                    borderWidth: 1,
                    borderColor: 'rgba(167,139,250,0.3)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="warn" size={15} color={colors.violet} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: SIZE.sm, fontWeight: '800', color: colors.ink, fontFamily: fonts.extrabold }}>
                    Lipodystrophy risk
                  </Text>
                  <Text style={{ ...TYPE.caption, color: colors.mutedHi, marginTop: 2 }}>
                    {overusedCount} site{overusedCount > 1 ? 's have' : ' has'} been used{' '}
                    {LIPO_WARN_THRESHOLD}+ times in the last 30 days. Rotate to prevent fat tissue
                    damage and absorption issues.
                  </Text>
                </View>
              </View>
            )}
        </>
      </ScrollView>

      {editingLog && (
        <SiteLogModal
          editing={editingLog}
          onClose={() => setEditingLog(null)}
          onSave={(log) => {
            // Find the dose before the entry changes: older entries are matched
            // by their original site, day and compound.
            const dose = linkedDose(editingLog, doses || []);
            setSiteLogs((prev) => prev.map((l) => (l.id === log.id ? log : l)));
            if (dose) {
              const d = new Date(log.date);
              const m = /^\s*([\d.]+)\s*([a-zA-Z]+)?\s*$/.exec(log.dose);
              editDose(dose.id, {
                peptide: log.compound,
                site: log.siteId,
                route: log.route,
                date: localDayOf(log.date),
                time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
                ...(m ? { amount: m[1], unit: m[2] ?? dose.unit } : {}),
              });
            }
            if (log.siteId !== editingLog.siteId) setSelectedId(log.siteId);
            setEditingLog(null);
          }}
          onDelete={() => {
            const gone = editingLog;
            const dose = linkedDose(gone, doses || []);
            setSiteLogs((prev) => prev.filter((l) => l.id !== gone.id));
            if (dose) editDose(dose.id, { site: undefined });
            haptic('light');
            setEditingLog(null);
            undoable({
              label: 'Site entry removed',
              restore: () => {
                setSiteLogs((prev) => (prev.some((l) => l.id === gone.id) ? prev : [...prev, gone]));
                if (dose) editDose(dose.id, { site: dose.site });
              },
            });
          }}
        />
      )}

      {/* Logging here is Log Dose, on this spot when one is open: one record,
          a dose with a site, the same as logging from Home. */}
      {showLog && (
        <LogModal
          prefill={selectedId ? { siteId: selectedId } : null}
          customCompounds={customCompounds}
          protocols={protocols}
          onClose={() => setShowLog(false)}
          onSave={(dose) => {
            recordDose(dose);
            win.small({ title: 'Dose logged', icon: 'body' });
            showFirstDosePaywall();
            if (dose.siteId) setSelectedId(dose.siteId);
          }}
        />
      )}
    </SafeAreaView>
    </View>
  );
}
