// Next dose — Home v2's hero (home lab, 10-28). The next scheduled dose, the
// site the rotation suggests (the same pick Log Dose makes), and Log. The
// small body shows every site in its rest colour, so the reason for the pick
// is visible. No glow: the card stands out by size and an accent hairline.
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { useVials } from '../../lib/useVials';
import { left, nextVial } from '../../lib/vials';
import { Icon } from '../Icon';
import { BodyMap, useSitePositions } from '../BodyMap';
import { useTheme } from '../../lib/ThemeContext';
import { useAppData } from '../../lib/AppDataContext';
import { ACCENTS, C, fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { useDepth } from '../../lib/depth';
import { haptic } from '../../lib/haptics';
import { useRouter } from 'expo-router';
import { allSiteStatuses, nextSite, SITE_STATE_COLOR, SITE_STATE_LABEL, type InjectionSite } from '../../lib/sites';
import { rotationNext, rotationSites, useSiteRotation } from '../../lib/siteRotation';
import type { ScheduledItem } from '../../lib/streak';

const slotColor = (slot: string) =>
  slot === 'AM' ? ACCENTS.amber.hi : slot === 'PM' ? C.violet : slot === 'AM/PM' ? C.cyan : C.mutedHi;

/** The site Log Dose would suggest for this compound (saved rotation first, then the ranked pick). */
export function useNextSite(compound: string | undefined, route = 'SubQ') {
  const { siteLogs, restPeriods, demographics } = useAppData();
  const gender: 'male' | 'female' = demographics?.gender === 'female' ? 'female' : 'male';
  const { sites } = useSitePositions(gender);
  const { rotation } = useSiteRotation();
  const statuses = useMemo(() => allSiteStatuses(siteLogs, restPeriods), [siteLogs, restPeriods]);
  const site = useMemo<InjectionSite | null>(() => {
    if (!compound) return null;
    const routeSites = sites.filter((s) => s.route === route);
    if (rotation) {
      const r = rotationNext(rotationSites(rotation), siteLogs);
      if (r && r.route === route && statuses[r.id]?.state !== 'today') return sites.find((s) => s.id === r.id) ?? r;
    }
    return nextSite(routeSites, statuses, compound);
  }, [compound, route, sites, rotation, siteLogs, statuses]);
  return { site, statuses, sites, gender };
}

export function NextDoseCard({
  next,
  upcoming,
  doneToday,
  onLog,
  logRef,
  onLayout,
  onStacks,
  stacksRef,
}: {
  /** The first pending dose today, or null when today's are done / it's a rest day. */
  next: ScheduledItem | null;
  /** When `next` is null: the next scheduled dose and how far off it is. */
  upcoming?: { item: ScheduledItem; daysAway: number; label: string } | null;
  /** Today had doses and they're all logged (vs. nothing scheduled today). */
  doneToday?: boolean;
  onLog: (prefill: { compound: string; dose: string; siteId?: string } | null) => void;
  logRef?: React.Ref<View>;
  onLayout?: () => void;
  /** The Stacks link (it lived on the This week card until 11-03); a tour target. */
  onStacks?: () => void;
  stacksRef?: React.Ref<View>;
}) {
  const { colors, accent } = useTheme();
  const router = useRouter();
  const depth = useDepth();
  const { site, statuses, sites, gender } = useNextSite(next?.compound ?? upcoming?.item.compound);
  const { vials } = useVials();
  const vial = next ? nextVial(vials, next.compound) : undefined;
  const stat = site ? statuses[site.id] : undefined;

  // Text on an accent fill: dark on the light accents, white on Crimson (luminance of the accent's rgb).
  const [ar, ag, ab] = accent.rgb.split(',').map(Number);
  const onAccent = 0.2126 * ar + 0.7152 * ag + 0.0722 * ab > 110 ? '#000' : '#fff';
  const logButton = (
    <View ref={logRef} onLayout={onLayout} collapsable={false} style={{ marginTop: SPACE.lg }}>
      <Pressable
        onPress={() => {
          haptic('medium');
          onLog(next ? { compound: next.compound, dose: next.dose, siteId: site?.id } : null);
        }}
        style={[styles.btn, { backgroundColor: colors.em }]}
      >
        <Icon name="plus" size={18} color={onAccent} strokeWidth={2.8} />
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.btnLabel, { color: onAccent }]}>Log a dose</Text>
      </Pressable>
    </View>
  );

  const stacksLink = onStacks ? (
    <View ref={stacksRef} onLayout={onLayout} collapsable={false}>
      <Pressable onPress={onStacks} hitSlop={8} accessibilityRole="button" accessibilityLabel="Your stacks" style={styles.stacks}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.stacksText, { color: colors.em }]}>Stacks</Text>
        <Icon name="chevR" size={11} color={colors.em} />
      </Pressable>
    </View>
  ) : null;

  if (!next) {
    // Compact (dose-states lab B, 10-28): a weekly doser sees this most days, so it stays short and lets the
    // plate and water lead: a date tile for the next dose, when it is, and Log a dose.
    const when = upcoming ? new Date(Date.now() + upcoming.daysAway * 86400000) : null;
    return (
      <View style={[styles.card, depth.card, { borderColor: colors.border, padding: SPACE.lg }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
          {when && (
            <View style={[styles.tile, { borderColor: colors.emLine, backgroundColor: colors.emDim }]}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.tileDay, { color: colors.em }]}>
                {when.toLocaleDateString(undefined, { weekday: 'short' }).toUpperCase()}
              </Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.tileNum, { color: colors.white }]}>{when.getDate()}</Text>
            </View>
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.head}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.mutedHi }]}>{doneToday ? 'All done today' : 'No dose today'}</Text>
              {stacksLink}
            </View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.compactLine, { color: colors.white }]} numberOfLines={1}>
              {upcoming ? `${upcoming.item.compound} ${upcoming.daysAway === 1 ? 'tomorrow' : `on ${upcoming.label}`}` : 'Nothing scheduled'}
            </Text>
            {upcoming && (
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.sub, { color: colors.mutedHi, marginTop: 2 }]}>
                in {upcoming.daysAway} {upcoming.daysAway === 1 ? 'day' : 'days'}
              </Text>
            )}
          </View>
        </View>
        {logButton}
      </View>
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.emLine }]}>
      <View style={styles.head}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.em }]}>Next up</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
          {!!next.slot && next.slot !== 'anytime' && (
            <View style={[styles.chip, { backgroundColor: `${slotColor(next.slot)}1a`, borderColor: `${slotColor(next.slot)}33` }]}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.chipText, { color: slotColor(next.slot) }]}>{next.slot}</Text>
            </View>
          )}
          {stacksLink}
        </View>
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.big, { color: colors.white }]} numberOfLines={1}>
        {next.compound}
      </Text>
      {next.dose ? (
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.sub, { color: colors.mutedHi }]} numberOfLines={1}>
          {[vial ? `${vial.dose} ${vial.doseUnit}` : next.dose, vial ? `vial · ${left(vial)} left` : next.stackName].filter(Boolean).join(' · ')}
        </Text>
      ) : (
        // Picked in onboarding with no dose (10-29: never invent one). Home asks for it here.
        <Pressable
          onPress={() => {
            haptic('tick');
            router.push('/more/stacks');
          }}
          hitSlop={8}
        >
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.sub, { color: colors.amber }]} numberOfLines={1}>
            Set your dose ›
          </Text>
        </Pressable>
      )}

      {site && (
        <View style={[styles.site, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.fig}>
            <BodyMap view={site.view} gender={gender} sites={sites} statuses={statuses} selectedId={site.id} height={112} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.mutedHi, fontSize: SIZE.xs, fontFamily: fonts.regular }]}>Next site</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.siteName, { color: colors.white }]} numberOfLines={2}>
              {site.name}
            </Text>
            {stat && (
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.siteState, { color: SITE_STATE_COLOR[stat.state] }]}>
                {SITE_STATE_LABEL[stat.state]}
                {stat.daysAgo != null && stat.state !== 'today' ? ` · rested ${stat.daysAgo} d` : ''}
              </Text>
            )}
          </View>
        </View>
      )}

      {logButton}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.lg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.sm },
  chip: { borderWidth: 1, borderRadius: 5, paddingVertical: 2.5, paddingHorizontal: SPACE.sm },
  chipText: { fontSize: SIZE.xs, fontFamily: fonts.bold, letterSpacing: 0.54, textTransform: 'uppercase' },
  big: { fontSize: SIZE.xxl, lineHeight: 32, fontFamily: fonts.extrabold, letterSpacing: -1.2, marginTop: SPACE.sm },
  sub: { fontSize: SIZE.xs, fontFamily: fonts.mono, marginTop: SPACE.xs },
  site: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, marginTop: SPACE.lg, padding: SPACE.sm, paddingRight: SPACE.md, borderRadius: RADIUS.md, borderWidth: 1 },
  fig: { width: 56, height: 112, borderRadius: RADIUS.md, overflow: 'hidden' },
  siteName: { fontSize: SIZE.sm, fontFamily: fonts.bold, marginTop: SPACE.xs },
  siteState: { fontSize: SIZE.xs, fontFamily: fonts.mono, marginTop: SPACE.xs },
  stacks: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  stacksText: { fontSize: SIZE.xs, fontFamily: fonts.bold, letterSpacing: 0.6, textTransform: 'uppercase' },
  btn: { height: 50, borderRadius: RADIUS.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.sm },
  btnLabel: { fontSize: SIZE.md, fontFamily: fonts.black, color: '#000', letterSpacing: -0.3 },
  tile: { width: 46, height: 52, borderRadius: RADIUS.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  tileDay: { fontSize: SIZE.xs, fontFamily: fonts.bold, letterSpacing: 0.7 },
  tileNum: { fontSize: SIZE.xl, lineHeight: 22, fontFamily: fonts.extrabold },
  compactLine: { fontSize: SIZE.lg, fontFamily: fonts.extrabold, letterSpacing: -0.3, marginTop: SPACE.xs },
});
