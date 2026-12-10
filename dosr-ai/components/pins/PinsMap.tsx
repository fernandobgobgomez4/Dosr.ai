// The Pins page's map (D13, his pick C1 in the compounds-v1 lab): Sites and the dose History became one
// page, so the body map sits over the list of every pin. Dots keep their rest colours; tap one and the
// list under it shows only that spot's pins (Front/Back lives on the page, so Calendar and back keep it) (tap it again, or "Show all", to clear). Moving dots,
// rest days and the per-spot card stay on the full map, one tap away ("Spots and rest days").
import React, { useMemo } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { BodyMap, useSitePositions } from '../BodyMap';
import { useTheme } from '../../lib/ThemeContext';
import { useDoses, useFoodSetup } from '../../lib/AppDataContext';
import { CARD_DEPTH } from '../../lib/depth';
import { fonts, RADIUS, SIZE, SPACE } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { INJECTION_SITES, SITE_STATE_COLOR, SITE_STATE_LABEL, allSiteStatuses, type SiteState } from '../../lib/sites';

const LEGEND: SiteState[] = ['ready', 'resting', 'today', 'overused', 'fresh'];

export function PinsMap({ selectedId, onSelect, count, view, onView }: { selectedId: string | null; onSelect: (id: string | null) => void; count: number; view: 'front' | 'back'; onView: (v: 'front' | 'back') => void }) {
  const router = useRouter();
  const { colors } = useTheme();
  const { siteLogs, restPeriods } = useDoses();
  const { demographics } = useFoodSetup();
  const gender: 'male' | 'female' = demographics?.gender === 'female' ? 'female' : 'male';
  const { sites } = useSitePositions(gender);
  const statuses = useMemo(() => allSiteStatuses(siteLogs, restPeriods), [siteLogs, restPeriods]);
  const visible = useMemo(() => sites.filter((s) => s.view === view), [sites, view]);
  const sel = selectedId ? INJECTION_SITES.find((s) => s.id === selectedId) : null;
  const st = sel ? statuses[sel.id] : null;
  const rest = st?.daysAgo == null ? 'never used' : st.daysAgo === 0 ? 'used today' : `last ${st.daysAgo}d ago`;

  return (
    <View style={{ backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, padding: SPACE.md, gap: SPACE.sm }}>
      <View style={{ flexDirection: 'row', alignSelf: 'center', backgroundColor: colors.sub, borderRadius: RADIUS.sm, padding: 2 /* own geometry: segmented inset */ }}>
        {(['front', 'back'] as const).map((v) => (
          <Pressable
            key={v}
            onPress={() => {
              haptic('tick');
              onView(v);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: view === v }}
            style={{ paddingHorizontal: SPACE.lg, paddingVertical: SPACE.xs, minHeight: 44, justifyContent: 'center', borderRadius: RADIUS.sm, backgroundColor: view === v ? colors.card : 'transparent' }}
          >
            <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.bold, color: view === v ? colors.white : colors.mutedHi }}>{v === 'front' ? 'Front' : 'Back'}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ alignItems: 'center' }}>
        <BodyMap
          view={view}
          gender={gender}
          sites={visible}
          statuses={statuses}
          selectedId={selectedId}
          onSelectSite={(id) => onSelect(id === selectedId ? null : id)}
          height={300}
        />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: SPACE.md }}>
        {LEGEND.map((k) => (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs }}>
            <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: SITE_STATE_COLOR[k] }} />
            <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.regular }}>{k === 'overused' ? 'Overused' : SITE_STATE_LABEL[k]}</Text>
          </View>
        ))}
      </View>
      {sel ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, borderTopWidth: 1, borderTopColor: colors.sub, paddingTop: SPACE.sm }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: st ? SITE_STATE_COLOR[st.state] : colors.muted }} />
          <Text style={{ flex: 1, fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.white }} numberOfLines={1}>
            {sel.name}
            <Text style={{ fontFamily: fonts.mono, color: colors.mutedHi }}>{`  ${count} pin${count === 1 ? '' : 's'} · ${rest}`}</Text>
          </Text>
          <Pressable onPress={() => onSelect(null)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Show every spot's pins" style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.em }}>Show all</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          onPress={() => router.push('/more/sites' as never)}
          accessibilityRole="button"
          accessibilityLabel="Spots and rest days"
          style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, borderTopWidth: 1, borderTopColor: colors.sub, paddingTop: SPACE.sm, minHeight: 44 }}
        >
          <Text style={{ flex: 1, fontSize: SIZE.xs, fontFamily: fonts.regular, color: colors.mutedHi }}>Tap a spot to see only its pins</Text>
          <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.mutedHi }}>Spots and rest days</Text>
          <Icon name="chevR" size={13} color={colors.muted} strokeWidth={2} />
        </Pressable>
      )}
    </View>
  );
}
