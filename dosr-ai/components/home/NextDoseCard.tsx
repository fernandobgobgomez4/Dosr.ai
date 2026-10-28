// Next dose — Home v2's hero (home lab, 10-28). The next scheduled dose, the
// site the rotation suggests (the same pick Log Dose makes), and Log. The
// small body shows every site in its rest colour, so the reason for the pick
// is visible. No glow: the card stands out by size and an accent hairline.
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { BodyMap, useSitePositions } from '../BodyMap';
import { useTheme } from '../../lib/ThemeContext';
import { useAppData } from '../../lib/AppDataContext';
import { fonts, TYPE } from '../../lib/theme';
import { useDepth } from '../../lib/depth';
import { haptic } from '../../lib/haptics';
import { allSiteStatuses, nextSite, SITE_STATE_COLOR, SITE_STATE_LABEL, type InjectionSite } from '../../lib/sites';
import { parseLocalDate } from '../../lib/dates';
import { rotationNext, rotationSites, useSiteRotation } from '../../lib/siteRotation';
import type { ScheduledItem } from '../../lib/streak';

const slotColor = (slot: string) =>
  slot === 'AM' ? '#fbbf24' : slot === 'PM' ? '#a78bfa' : slot === 'AM/PM' ? '#22d3ee' : '#71717a';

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
}) {
  const { colors } = useTheme();
  const depth = useDepth();
  const { doses } = useAppData();
  const { site, statuses, sites, gender } = useNextSite(next?.compound ?? upcoming?.item.compound);
  const stat = site ? statuses[site.id] : undefined;

  if (!next) {
    // A weekly doser sees this most days, so it counts down to the next dose: when, the last one and where it
    // went, and the site the rotation will suggest. (10-28: the plain "rest day" card read as empty.)
    const c = upcoming?.item.compound;
    const last = c ? [...(doses || [])].filter((d) => d.peptide === c).sort((a, b) => (a.date < b.date ? 1 : -1))[0] : undefined;
    const lastSite = last?.site ? sites.find((x) => x.id === last.site) : undefined;
    const sinceLast = last ? Math.max(0, Math.round((Date.now() - parseLocalDate(last.date).getTime()) / 86400000)) : null;
    const span = upcoming ? Math.min(14, (sinceLast ?? 0) + upcoming.daysAway) : 0;
    return (
      <View style={[styles.card, depth.card, { borderColor: colors.border }]}>
        <View style={styles.head}>
          <Text style={[TYPE.kicker, { color: colors.em }]}>{doneToday ? 'All done today' : upcoming ? 'Next dose' : 'Rest day'}</Text>
          {upcoming && <Text style={[styles.sub, { color: colors.mutedHi, marginTop: 0 }]}>{upcoming.label}</Text>}
        </View>
        {upcoming ? (
          <>
            <Text style={[styles.big, { color: colors.white }]} numberOfLines={1}>
              {upcoming.item.compound}
            </Text>
            <Text style={[styles.sub, { color: colors.mutedHi }]}>
              in {upcoming.daysAway} {upcoming.daysAway === 1 ? 'day' : 'days'}
              {upcoming.item.stackName ? ` · ${upcoming.item.stackName}` : ''}
            </Text>
            {span > 1 && (
              <View style={styles.marks} accessibilityLabel={`${span - upcoming.daysAway} of ${span} days since the last dose`}>
                {Array.from({ length: span }, (_, i) => {
                  const done = i < span - upcoming.daysAway;
                  const isNext = i === span - 1;
                  return (
                    <View
                      key={i}
                      style={[styles.mark, { backgroundColor: done ? colors.em : isNext ? 'transparent' : colors.border, borderColor: isNext ? colors.em : 'transparent' }]}
                    />
                  );
                })}
              </View>
            )}
            {last && (
              <Text style={[styles.lastLine, { color: colors.mutedHi }]} numberOfLines={1}>
                Last: {parseLocalDate(last.date).toLocaleDateString(undefined, { weekday: 'long' })}
                {lastSite ? ` · ${lastSite.name}` : ''}
              </Text>
            )}
            {site && (
              <View style={[styles.site, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={styles.fig}>
                  <BodyMap view={site.view} gender={gender} sites={sites} statuses={statuses} selectedId={site.id} height={112} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[TYPE.kicker, { color: colors.mutedHi, fontSize: 9 }]}>Next site</Text>
                  <Text style={[styles.siteName, { color: colors.white }]} numberOfLines={2}>
                    {site.name}
                  </Text>
                  {stat && (
                    <Text style={[styles.siteState, { color: SITE_STATE_COLOR[stat.state] }]}>
                      {SITE_STATE_LABEL[stat.state]}
                      {stat.daysAgo != null && stat.state !== 'today' ? ` · rested ${stat.daysAgo} d` : ''}
                    </Text>
                  )}
                </View>
              </View>
            )}
          </>
        ) : (
          <Text style={[styles.big, { color: colors.white, fontSize: 24 }]}>Nothing scheduled</Text>
        )}
        <View ref={logRef} onLayout={onLayout} collapsable={false} style={{ marginTop: 14 }}>
          <Pressable
            onPress={() => {
              haptic('light');
              onLog(null);
            }}
            style={[styles.secBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Icon name="plus" size={16} color={colors.white} strokeWidth={2.6} />
            <Text style={[styles.secLabel, { color: colors.white }]}>Log a dose anyway</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.emLine }]}>
      <View style={styles.head}>
        <Text style={[TYPE.kicker, { color: colors.em }]}>Next up</Text>
        {!!next.slot && next.slot !== 'anytime' && (
          <View style={[styles.chip, { backgroundColor: `${slotColor(next.slot)}1a`, borderColor: `${slotColor(next.slot)}33` }]}>
            <Text style={[styles.chipText, { color: slotColor(next.slot) }]}>{next.slot}</Text>
          </View>
        )}
      </View>
      <Text style={[styles.big, { color: colors.white }]} numberOfLines={1}>
        {next.compound}
      </Text>
      <Text style={[styles.sub, { color: colors.mutedHi }]} numberOfLines={1}>
        {[next.dose, next.stackName].filter(Boolean).join(' · ')}
      </Text>

      {site && (
        <View style={[styles.site, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.fig}>
            <BodyMap view={site.view} gender={gender} sites={sites} statuses={statuses} selectedId={site.id} height={112} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[TYPE.kicker, { color: colors.mutedHi, fontSize: 9 }]}>Next site</Text>
            <Text style={[styles.siteName, { color: colors.white }]} numberOfLines={2}>
              {site.name}
            </Text>
            {stat && (
              <Text style={[styles.siteState, { color: SITE_STATE_COLOR[stat.state] }]}>
                {SITE_STATE_LABEL[stat.state]}
                {stat.daysAgo != null && stat.state !== 'today' ? ` · rested ${stat.daysAgo} d` : ''}
              </Text>
            )}
          </View>
        </View>
      )}

      <View ref={logRef} onLayout={onLayout} collapsable={false} style={{ marginTop: 14 }}>
        <Pressable
          onPress={() => {
            haptic('medium');
            onLog({ compound: next.compound, dose: next.dose, siteId: site?.id });
          }}
          style={[styles.btn, { backgroundColor: colors.em }]}
        >
          <Icon name="plus" size={18} color="#000" strokeWidth={2.8} />
          <Text style={styles.btnLabel}>Log dose</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 16 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 5, paddingVertical: 2.5, paddingHorizontal: 7 },
  chipText: { fontSize: 9, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.54, textTransform: 'uppercase' },
  big: { fontSize: 30, lineHeight: 32, fontWeight: '800', fontFamily: fonts.bold, letterSpacing: -1.2, marginTop: 8 },
  sub: { fontSize: 11.5, fontFamily: fonts.mono, marginTop: 4 },
  site: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, padding: 8, paddingRight: 12, borderRadius: 13, borderWidth: 1 },
  fig: { width: 56, height: 112, borderRadius: 9, overflow: 'hidden' },
  marks: { flexDirection: 'row', gap: 4, marginTop: 12 },
  mark: { flex: 1, height: 6, borderRadius: 3, borderWidth: 1.5 },
  lastLine: { fontSize: 11.5, fontFamily: fonts.mono, marginTop: 10 },
  siteName: { fontSize: 13.5, fontWeight: '700', fontFamily: fonts.bold, marginTop: 3 },
  siteState: { fontSize: 11, fontFamily: fonts.mono, marginTop: 3 },
  btn: { height: 50, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  btnLabel: { fontSize: 16, fontWeight: '900', fontFamily: fonts.bold, color: '#000', letterSpacing: -0.3 },
  secBtn: { height: 44, borderRadius: 12, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  secLabel: { fontSize: 14, fontWeight: '800', fontFamily: fonts.bold },
});
