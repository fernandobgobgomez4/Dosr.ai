// Site Tracker — body-map diagram, injection-site dots, front/back toggle.
// History lives in each spot's card (10/07: the separate History tab went),
// and every entry there can be edited or removed. Ported fresh from the web build's SiteTrackerScreen
// (App.jsx.txt:12357) plus BodyMap, SelectedSiteCard and SiteLogModal.
import React, { useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, ClipPath, Defs, G, Path, Rect } from 'react-native-svg';
import Animated, {
  FadeIn,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useRouter } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';
import { usePersistentState } from '../../lib/storage';
import { useLocalUserId, scopedKey } from '../../lib/localUserId';
import { haptic } from '../../lib/haptics';
import { useSelectPop } from '../../components/SelectPop';
import { fonts } from '../../lib/theme';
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
  siteStatus,
  type InjectionSite,
  type SiteLog,
  type SiteStatus,
} from '../../lib/sites';
import { useAppData } from '../../lib/AppDataContext';
import { Icon } from '../../components/Icon';
import { useWinFeedback } from '../../components/winFeedback';
import { Bounce } from '../../components/Bounce';
import { DatePickerField } from '../../components/DatePickerField';
import { TimePickerField } from '../../components/TimePickerField';
import { LIBRARY } from '../../lib/compounds';
import { MALE_FRONT_PATHS, MALE_BACK_PATHS } from '../../lib/maleBody';
import {
  FEMALE_FRONT_PATHS,
  FEMALE_BACK_PATHS,
  FEMALE_FRONT_LINES,
  FEMALE_FRONT_FILLS,
  FEMALE_BACK_LINES,
  FEMALE_BACK_FILLS,
  FEMALE_FRONT_FACE,
  FEMALE_FACE_CLIP_Y,
} from '../../lib/femaleBody';

const routeColor = (route: string) => (route === 'IM' ? '#a78bfa' : '#22d3ee');

// Body figure paths by gender, recoloured from the supplied line-art SVG and
// normalised into viewBox 0 0 100 200. The male paths are filled line art
// (fillRule="evenodd" makes the lines); the female paths are a bare outline and
// are stroked instead — filling them draws a solid silhouette (femaleBody.ts).
const FIGURE: Record<'male' | 'female', { front: string[]; back: string[] }> = {
  male: { front: MALE_FRONT_PATHS, back: MALE_BACK_PATHS },
  female: { front: FEMALE_FRONT_PATHS, back: FEMALE_BACK_PATHS },
};
// The hand-drawn female detail that sits on the outline (femaleBody.ts).
const FEMALE_DETAIL: Record<'front' | 'back', { lines: string[]; fills: string[] }> = {
  front: { lines: FEMALE_FRONT_LINES, fills: FEMALE_FRONT_FILLS },
  back: { lines: FEMALE_BACK_LINES, fills: FEMALE_BACK_FILLS },
};
const FIGURE_FILL = '#7c7c86';

// The female figure's shoulders are narrower than the male's, so the catalogue
// spots for these four dots sit off her outline. Her defaults, before any
// position the user dragged in Adjust mode.
const FEMALE_SITE_DEFAULTS: Record<string, { x: number; y: number }> = {
  'delt-l': { x: 32.4, y: 46.4 },
  'delt-r': { x: 67.6, y: 46.4 },
  'shoulder-l': { x: 30.8, y: 52.8 },
  'shoulder-r': { x: 69.2, y: 52.8 },
};

// True now that a real female silhouette exists and FIGURE.female points at
// FEMALE_*_PATHS. When false, female users get a neutral notice in place of the
// silhouette — the body-agnostic site dots still work either way.
const FEMALE_BODY_READY = true;

// ── Draggable dot (adjust mode) ──────────────────────────────────────────────
// Pixel-space overlay dot the user drags to reposition a site. On release the
// translation is converted back into viewBox units (scale px/unit) and saved.
function DraggableDot({
  site,
  color,
  scale,
  onMove,
}: {
  site: InjectionSite;
  color: string;
  scale: number;
  onMove: (id: string, x: number, y: number) => void;
}) {
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const grabbed = useSharedValue(0);
  const TOUCH = 34; // touch square (px)

  const commit = (dx: number, dy: number) => {
    const nx = Math.min(97, Math.max(3, site.x + dx / scale));
    const ny = Math.min(197, Math.max(3, site.y + dy / scale));
    haptic('tick');
    onMove(site.id, Math.round(nx * 10) / 10, Math.round(ny * 10) / 10);
    // Base position re-renders to the new spot in the same JS batch; zero the
    // live translation so the dot doesn't double-offset.
    tx.value = 0;
    ty.value = 0;
  };

  const pan = Gesture.Pan()
    .onBegin(() => {
      grabbed.value = 1;
      runOnJS(haptic)('tick');
    })
    .onUpdate((e) => {
      tx.value = e.translationX;
      ty.value = e.translationY;
    })
    .onEnd((e) => {
      grabbed.value = 0;
      runOnJS(commit)(e.translationX, e.translationY);
    })
    .onFinalize(() => {
      grabbed.value = 0;
    });

  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: tx.value },
      { translateY: ty.value },
      { scale: 1 + 0.25 * grabbed.value },
    ],
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: site.x * scale - TOUCH / 2,
            top: site.y * scale - TOUCH / 2,
            width: TOUCH,
            height: TOUCH,
            borderRadius: TOUCH / 2,
            alignItems: 'center',
            justifyContent: 'center',
          },
          style,
        ]}
      >
        {/* Halo ring marks dots as grabbable */}
        <View
          style={{
            position: 'absolute',
            width: 28,
            height: 28,
            borderRadius: 14,
            borderWidth: 1.5,
            borderColor: 'rgba(255,255,255,0.45)',
            borderStyle: 'dashed',
          }}
        />
        <View
          style={{
            width: 15,
            height: 15,
            borderRadius: 7.5,
            backgroundColor: color,
            borderWidth: 2,
            borderColor: '#fff',
          }}
        />
      </Animated.View>
    </GestureDetector>
  );
}

// ── Body map ─────────────────────────────────────────────────────────────────
function BodyMap({
  view,
  gender,
  sites,
  statuses,
  selectedId,
  editing,
  onSelectSite,
  onMoveSite,
}: {
  view: 'front' | 'back';
  gender: 'male' | 'female';
  sites: InjectionSite[];
  statuses: Record<string, SiteStatus>;
  selectedId: string | null;
  editing: boolean;
  onSelectSite: (id: string) => void;
  onMoveSite: (id: string, x: number, y: number) => void;
}) {
  const { colors } = useTheme();
  const shown = sites.filter((s) => s.view === view);
  // v1.1: remove this branch once FIGURE.female points at real female SVG paths
  // (set FEMALE_BODY_READY = true). Until then, suppress the MALE silhouette for
  // female users and show a neutral notice — the site dots below stay live.
  const femalePlaceholder = gender === 'female' && !FEMALE_BODY_READY;
  const figure = femalePlaceholder ? [] : (FIGURE[gender] ?? FIGURE.male)[view];
  // Container is height:420 / aspectRatio:0.5 → 210×420 px over a 100×200
  // viewBox = 2.1 px/unit; measured at runtime in case the box ever resizes.
  const [scale, setScale] = useState(2.1);
  return (
    <View
      style={{ height: 420, aspectRatio: 0.5, alignSelf: 'center' }}
      onLayout={(e) => setScale(e.nativeEvent.layout.width / 100)}
    >
      {/* Female placeholder: neutral notice where the silhouette would be.
          Non-interactive (pointerEvents none) so the site dots stay tappable
          on top. v1.1: drops out automatically when FEMALE_BODY_READY is true. */}
      {femalePlaceholder && (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 26 },
          ]}
        >
          <Text
            style={{
              fontSize: 12,
              color: colors.mutedHi,
              fontFamily: fonts.regular,
              lineHeight: 18,
              textAlign: 'center',
            }}
          >
            We&apos;re still building the female body map — coming in a future update.
            You can still tap and drag to mark and save your injection sites below.
          </Text>
        </View>
      )}
      <Svg width="100%" height="100%" viewBox="0 0 100 200">
        {/* Line-art body figure — recoloured for the dark theme */}
        {gender === 'female' && !femalePlaceholder ? (
          <>
            {figure.map((d, i) => (
              <Path key={`o${i}`} d={d} fill="none" stroke={FIGURE_FILL} strokeWidth={0.55} strokeLinejoin="round" />
            ))}
            {view === 'front' && (
              <>
                {/* The face outline carries the male hair's outline above the
                    hairline; clip it away, the bun covers the rest. */}
                <Defs>
                  <ClipPath id="femaleFace">
                    <Rect x={0} y={FEMALE_FACE_CLIP_Y} width={100} height={40} />
                  </ClipPath>
                </Defs>
                <G clipPath="url(#femaleFace)">
                  <Path d={FEMALE_FRONT_FACE} fill={FIGURE_FILL} fillRule="evenodd" />
                </G>
              </>
            )}
            {FEMALE_DETAIL[view].lines.map((d, i) => (
              <Path key={`l${i}`} d={d} fill="none" stroke={FIGURE_FILL} strokeWidth={0.38} strokeLinecap="round" />
            ))}
            {FEMALE_DETAIL[view].fills.map((d, i) => (
              <Path key={`f${i}`} d={d} fill={FIGURE_FILL} fillRule="evenodd" />
            ))}
          </>
        ) : (
          figure.map((d, i) => <Path key={i} d={d} fill={FIGURE_FILL} fillRule="evenodd" />)
        )}

        {!editing &&
          shown.map((s) => {
            const stat = statuses[s.id];
            const col = SITE_STATE_COLOR[stat.state];
            const isSelected = selectedId === s.id;
            const r = isSelected ? 3.4 : 2.5;
            return (
              <React.Fragment key={s.id}>
                {isSelected && (
                  <Circle cx={s.x} cy={s.y} r={6} fill="none" stroke={col} strokeWidth={0.55} opacity={0.6} />
                )}
                <Circle cx={s.x} cy={s.y} r={r + 1.8} fill={col} opacity={0.22} />
                <Circle
                  cx={s.x}
                  cy={s.y}
                  r={r}
                  fill={col}
                  stroke={isSelected ? '#fff' : 'rgba(255,255,255,0.4)'}
                  strokeWidth={isSelected ? 0.55 : 0.3}
                />
                {/* Larger transparent hit target */}
                <Circle cx={s.x} cy={s.y} r={9} fill="transparent" onPress={() => onSelectSite(s.id)} />
              </React.Fragment>
            );
          })}
      </Svg>

      {/* Adjust mode — draggable pixel-space dots replace the SVG ones */}
      {editing && (
        <View style={StyleSheet.absoluteFill}>
          {shown.map((s) => (
            <DraggableDot
              key={s.id}
              site={s}
              color={SITE_STATE_COLOR[statuses[s.id].state]}
              scale={scale}
              onMove={onMoveSite}
            />
          ))}
        </View>
      )}
    </View>
  );
}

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
        borderRadius: 7,
        paddingVertical: 9,
        paddingHorizontal: 12,
      }}
    >
      <Animated.View style={popStyle}>
        <Text style={{ fontSize: 12.5, fontWeight: '700', fontFamily: fonts.bold, color: active ? colors.em : colors.mutedHi }}>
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
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 11,
        paddingVertical: 10,
        paddingHorizontal: 8,
        alignItems: 'center',
        overflow: 'hidden',
      }}
    >
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, backgroundColor: color, opacity: 0.7 }} />
      <Text style={{ fontSize: 18, fontWeight: '800', color, fontFamily: fonts.bold, letterSpacing: -0.45 }}>
        {count}
      </Text>
      <Text
        style={{
          fontSize: 9,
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
  const col = SITE_STATE_COLOR[stat.state];
  const [showAll, setShowAll] = useState(false);
  const history = [...logs].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const shown = showAll ? history : history.slice(0, 6);
  const label = {
    fontSize: 9,
    color: colors.mutedHi,
    fontWeight: '700' as const,
    fontFamily: fonts.bold,
    letterSpacing: 0.72,
    textTransform: 'uppercase' as const,
  };

  return (
    <View
      style={{ backgroundColor: colors.cardHi, borderWidth: 1, borderColor: `${col}55`, borderRadius: 14, paddingVertical: 13, paddingHorizontal: 14 }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 9 }}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4, flexWrap: 'wrap' }}>
            <Text style={{ fontSize: 13.5, fontWeight: '800', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.2 }}>
              {site.name}
            </Text>
            <View
              style={{
                backgroundColor: `${routeColor(site.route)}1f`,
                borderWidth: 1,
                borderColor: `${routeColor(site.route)}4d`,
                paddingVertical: 2,
                paddingHorizontal: 6,
                borderRadius: 4,
              }}
            >
              <Text style={{ fontSize: 9, color: routeColor(site.route), fontWeight: '800', fontFamily: fonts.bold, letterSpacing: 0.45 }}>
                {site.route}
              </Text>
            </View>
          </View>
          <View
            style={{ backgroundColor: `${col}1a`, borderWidth: 1, borderColor: `${col}55`, paddingVertical: 2.5, paddingHorizontal: 7, borderRadius: 4, alignSelf: 'flex-start' }}
          >
            <Text style={{ fontSize: 9.5, color: col, fontWeight: '800', fontFamily: fonts.bold, letterSpacing: 0.57, textTransform: 'uppercase' }}>
              {SITE_STATE_LABEL[stat.state]}
            </Text>
          </View>
        </View>
        <Pressable
          onPress={onClose}
          hitSlop={6}
          style={{ backgroundColor: colors.sub, borderWidth: 1, borderColor: colors.border, borderRadius: 8, width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="x" size={11} color={colors.muted} />
        </Pressable>
      </View>

      {/* Stats */}
      <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
        {[
          {
            l: 'Last Used',
            v: stat.last ? (stat.daysAgo === 0 ? 'Today' : stat.daysAgo === 1 ? 'Yesterday' : `${stat.daysAgo}d ago`) : 'Never',
            c: colors.white,
          },
          { l: '30d Uses', v: String(stat.count30), c: stat.count30 >= LIPO_WARN_THRESHOLD ? '#a855f7' : colors.white },
          { l: 'Total', v: String(logs.length), c: colors.white },
        ].map((s) => (
          <View
            key={s.l}
            style={{ flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingVertical: 7, paddingHorizontal: 9 }}
          >
            <Text style={label}>{s.l}</Text>
            <Text style={{ fontSize: 11.5, color: s.c, fontFamily: fonts.mono, fontWeight: '700', marginTop: 2 }}>{s.v}</Text>
          </View>
        ))}
      </View>

      {/* Preferred */}
      {site.preferred.length > 0 && (
        <View style={{ marginBottom: 10 }}>
          <Text style={[label, { marginBottom: 5 }]}>Recommended for</Text>
          <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
            {site.preferred.slice(0, 4).map((c) => (
              <View
                key={c}
                style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, paddingVertical: 2.5, paddingHorizontal: 7, borderRadius: 4 }}
              >
                <Text style={{ fontSize: 9.5, color: colors.text, fontWeight: '600', fontFamily: fonts.regular }}>{c}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* This spot's history: every use, the gap since the one before, editable */}
      <View style={{ marginBottom: 10 }}>
        <Text style={[label, { marginBottom: 5 }]}>History at this spot</Text>
        {history.length === 0 ? (
          <Text style={{ fontSize: 11, color: colors.mutedHi, fontFamily: fonts.regular, paddingVertical: 4 }}>
            Nothing logged here yet.
          </Text>
        ) : (
          <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 10 }}>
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
                    gap: 10,
                    paddingVertical: 8,
                    borderTopWidth: i === 0 ? 0 : 1,
                    borderTopColor: colors.border,
                  }}
                >
                  <View style={{ width: 44 }}>
                    <Text style={{ fontSize: 11, color: colors.white, fontFamily: fonts.mono, fontWeight: '700' }}>
                      {d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                    </Text>
                    <Text style={{ fontSize: 9.5, color: colors.mutedHi, fontFamily: fonts.regular }}>
                      {d.toLocaleDateString(undefined, { weekday: 'short' })}
                    </Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={{ fontSize: 12, color: colors.text, fontFamily: fonts.bold, fontWeight: '700' }}>
                      {log.compound}
                    </Text>
                    <Text numberOfLines={1} style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.mono }}>
                      {log.dose}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.mono }}>{right}</Text>
                  <Pressable
                    onPress={() => onEdit(log)}
                    hitSlop={6}
                    accessibilityLabel={`Edit the ${log.compound} entry`}
                    style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Icon name="edit" size={13} color={colors.mutedHi} />
                  </Pressable>
                </View>
              );
            })}
            {history.length > 6 && (
              <Pressable onPress={() => setShowAll((v) => !v)} style={{ paddingVertical: 9, alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.border }}>
                <Text style={{ fontSize: 11, color: colors.em, fontFamily: fonts.bold, fontWeight: '700' }}>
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
          borderRadius: 8,
          paddingVertical: 8,
          paddingHorizontal: 11,
          marginBottom: 10,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <View>
          <Text style={label}>Rest period</Text>
          <Text style={{ fontSize: 10.5, color: colors.muted, fontFamily: fonts.regular, marginTop: 1 }}>
            Days until &quot;ready&quot; again
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Pressable
            onPress={() => onChangeRest(-1)}
            hitSlop={6}
            style={{ width: 36, height: 36, borderRadius: 7, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ color: colors.mutedHi, fontWeight: '800' }}>−</Text>
          </Pressable>
          <Text style={{ fontSize: 13, color: colors.em, fontFamily: fonts.mono, fontWeight: '800', minWidth: 34, textAlign: 'center' }}>
            {restDays}d
          </Text>
          <Pressable
            onPress={() => onChangeRest(1)}
            hitSlop={6}
            style={{ width: 36, height: 36, borderRadius: 7, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ color: colors.mutedHi, fontWeight: '800' }}>+</Text>
          </Pressable>
        </View>
      </View>

      <Pressable
        onPress={onLog}
        style={{ backgroundColor: colors.em, borderRadius: 10, paddingVertical: 16, minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 }}
      >
        <Icon name="plus" size={15} color="#000" strokeWidth={2.5} />
        <Text style={{ fontSize: 15, fontWeight: '800', fontFamily: fonts.bold, color: '#000', letterSpacing: -0.12 }}>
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
        borderRadius: 9,
        paddingVertical: 8,
        paddingHorizontal: 11,
      }}
    >
      <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', gap: 9 }, popStyle]}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: active ? colors.em : colors.muted }} />
        <Text
          style={{
            flex: 1,
            fontSize: 11.5,
            fontWeight: active ? '700' : '600',
            color: active ? colors.white : colors.text,
            fontFamily: active ? fonts.bold : fonts.regular,
          }}
        >
          {site.name}
        </Text>
        <Text style={{ fontSize: 9, color: routeColor(site.route), fontWeight: '800', fontFamily: fonts.bold, letterSpacing: 0.45 }}>
          {site.route}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

// ── Log injection bottom sheet ───────────────────────────────────────────────
function SiteLogModal({
  preselectSite,
  editing,
  onClose,
  onSave,
  onDelete,
}: {
  preselectSite: string | null;
  /** An existing entry to edit; absent = log a new one. */
  editing?: SiteLog | null;
  onClose: () => void;
  onSave: (log: SiteLog) => void;
  onDelete?: () => void;
}) {
  const { colors } = useTheme();
  const win = useWinFeedback();
  const { protocols, customCompounds } = useAppData();
  const [siteId, setSiteId] = useState(editing?.siteId ?? (preselectSite || ''));
  const [compound, setCompound] = useState(editing?.compound ?? '');
  const [dose, setDose] = useState(editing && editing.dose !== '—' ? editing.dose : '');
  // Only an edit shows date and time; a new entry is "now".
  const [day, setDay] = useState(editing ? localDayOf(editing.date) : '');
  const [time, setTime] = useState(() => {
    if (!editing) return '';
    const d = new Date(editing.date);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [source, setSource] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState('');

  const selectedSite = siteId ? INJECTION_SITES.find((s) => s.id === siteId) : null;
  const compoundHint = compound ? COMPOUND_SITE_HINTS[compound] : undefined;
  const valid = !!siteId && !!compound;

  const submit = () => {
    if (!valid || !selectedSite) return;
    if (editing) {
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
      return;
    }
    win.small({ title: 'Site logged', icon: 'body' });
    onSave({
      id: `sl${Date.now()}`,
      siteId,
      compound,
      dose: dose || '—',
      date: new Date().toISOString(),
      route: selectedSite.route,
    });
  };

  const IS = {
    width: '100%' as const,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 11,
    paddingVertical: 11,
    paddingHorizontal: 13,
    color: colors.white,
    fontSize: 13,
    fontFamily: fonts.regular,
    fontWeight: '500' as const,
    marginBottom: 11,
  };
  const LS = {
    fontSize: 10,
    color: colors.mutedHi,
    fontWeight: '700' as const,
    fontFamily: fonts.bold,
    letterSpacing: 1,
    textTransform: 'uppercase' as const,
    marginBottom: 6,
  };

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
  const libraryMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allLibrary.slice(0, 60);
    return allLibrary
      .filter(
        (c) => c.name.toLowerCase().includes(q) || ((c as any).cls || '').toLowerCase().includes(q),
      )
      .slice(0, 60);
  }, [search, allLibrary]);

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
  const headerTitle = pickerOpen ? 'Pick a compound' : editing ? 'Edit entry' : 'Log injection site';
  const headerSub = pickerOpen
    ? 'From your stacks or the full library'
    : editing
      ? `Logged ${new Date(editing.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}`
      : 'Track which site you used';
  // Hold the sheet at its full height while the picker is up so the long
  // library list scrolls in a stable box instead of the sheet resizing on every
  // keystroke. minHeight (not height) so the ScrollView keeps sizing itself.
  const sheetHeight = pickerOpen ? ({ minHeight: '85%' } as const) : null;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={dismiss}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={dismiss} />
          <View
            style={[
              {
                backgroundColor: colors.surface,
                borderTopLeftRadius: 24,
                borderTopRightRadius: 24,
                borderWidth: 1,
                borderColor: colors.border,
                maxHeight: '85%',
              },
              sheetHeight,
            ]}
          >
            <ScrollView
              contentContainerStyle={{ paddingTop: 22, paddingHorizontal: 20, paddingBottom: 28 }}
              keyboardShouldPersistTaps="handled"
            >
              <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: 16 }} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
                <View>
                  <Text style={{ fontSize: 19, fontWeight: '800', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.475 }}>
                    {headerTitle}
                  </Text>
                  <Text style={{ fontSize: 11.5, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular }}>
                    {headerSub}
                  </Text>
                </View>
                <Pressable
                  onPress={dismiss}
                  hitSlop={6}
                  style={{ backgroundColor: colors.sub, borderWidth: 1, borderColor: colors.border, borderRadius: 9, width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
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
                        gap: 11,
                        backgroundColor: colors.cardHi,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        borderRadius: 12,
                        paddingVertical: 11,
                        paddingLeft: 13,
                        paddingRight: 11,
                        marginBottom: 11,
                      }}
                    >
                      <View
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 9,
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
                        <Text style={{ fontSize: 14, fontWeight: '800', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.2 }}>
                          {compound}
                        </Text>
                        {!!source && (
                          <Text style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500', marginTop: 1 }}>
                            {source}
                          </Text>
                        )}
                      </View>
                      <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10 }}>
                        <Text style={{ fontSize: 10.5, fontWeight: '700', fontFamily: fonts.bold, color: colors.text }}>Change</Text>
                      </View>
                    </Pressable>
                  ) : (
                    <Pressable
                      onPress={() => setPickerOpen(true)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 11,
                        backgroundColor: colors.cardHi,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        borderStyle: 'dashed',
                        borderRadius: 12,
                        paddingVertical: 13,
                        paddingHorizontal: 13,
                        marginBottom: 11,
                      }}
                    >
                      <View
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 9,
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
                        <Text style={{ fontSize: 13, fontWeight: '700', color: colors.white, fontFamily: fonts.bold }}>
                          Pick a compound
                        </Text>
                        <Text style={{ fontSize: 10.5, color: colors.mutedHi, fontFamily: fonts.regular, marginTop: 1 }}>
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
                        borderRadius: 10,
                        paddingVertical: 9,
                        paddingHorizontal: 11,
                        marginBottom: 11,
                        flexDirection: 'row',
                        alignItems: 'flex-start',
                        gap: 9,
                      }}
                    >
                      <Icon name="info" size={13} color={colors.em} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 11, color: colors.text, fontFamily: fonts.regular, lineHeight: 16 }}>
                          <Text style={{ fontWeight: '800', color: colors.em }}>{compoundHint.route}</Text> ·{' '}
                          {compoundHint.note}
                        </Text>
                        {compoundHint.sites.length > 0 && (
                          <Text style={{ fontSize: 10, color: colors.mutedHi, marginTop: 3, fontFamily: fonts.regular }}>
                            Suggested: {compoundHint.sites.join(', ')}
                          </Text>
                        )}
                      </View>
                    </View>
                  )}

                  <Text style={LS}>
                    Dose{' '}
                    <Text style={{ color: colors.muted, textTransform: 'none', letterSpacing: 0, fontWeight: '500' }}>
                      (optional)
                    </Text>
                  </Text>
                  <TextInput
                    value={dose}
                    onChangeText={setDose}
                    placeholder="e.g. 100mg, 0.5mg, 250mcg"
                    placeholderTextColor={colors.muted}
                    style={IS}
                  />

                  {editing && (
                    <>
                      <Text style={LS}>When</Text>
                      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 11 }}>
                        <View style={{ flex: 1 }}>
                          <DatePickerField value={day} onChange={setDay} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <TimePickerField value={time} onChange={setTime} />
                        </View>
                      </View>
                    </>
                  )}

                  <Text style={LS}>Site</Text>
                  <View style={{ gap: 5, marginBottom: 13 }}>
                    {INJECTION_SITES.map((site) => (
                      <SiteOptionRow
                        key={site.id}
                        site={site}
                        active={siteId === site.id}
                        onPress={() => setSiteId(site.id)}
                      />
                    ))}
                  </View>

                  <Bounce
                    onPress={submit}
                    disabled={!valid}
                    haptic={null}
                    style={{ backgroundColor: valid ? colors.em : colors.sub, borderRadius: 11, paddingVertical: 16, minHeight: 52, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Text
                      style={{
                        fontSize: 15,
                        fontWeight: '800',
                        fontFamily: fonts.bold,
                        color: valid ? '#000' : colors.muted,
                        letterSpacing: -0.14,
                      }}
                    >
                      {editing ? 'Save changes' : 'Log Injection'}
                    </Text>
                  </Bounce>
                  {editing && (
                    <Text style={{ fontSize: 10.5, color: colors.mutedHi, textAlign: 'center', marginTop: 8, fontFamily: fonts.regular }}>
                      Updates this entry and the dose it belongs to.
                    </Text>
                  )}
                  {editing && onDelete && (
                    // Two taps, not an Alert: Alert is a no-op on web and this
                    // reads the same everywhere.
                    <Pressable
                      onPress={() => {
                        if (confirmDelete) onDelete();
                        else {
                          haptic('medium');
                          setConfirmDelete(true);
                        }
                      }}
                      style={{ paddingVertical: 14, alignItems: 'center' }}
                    >
                      <Text style={{ fontSize: 13, color: '#ef4444', fontFamily: fonts.bold, fontWeight: '700' }}>
                        {confirmDelete ? 'Tap again to remove it' : 'Remove from this spot\'s history'}
                      </Text>
                      {confirmDelete && (
                        <Text style={{ fontSize: 10.5, color: colors.mutedHi, marginTop: 3, fontFamily: fonts.regular }}>
                          The dose stays in your log, just without a site.
                        </Text>
                      )}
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
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, borderRadius: 11, paddingHorizontal: 13, minHeight: 44, marginBottom: 14 }}>
                    <Icon name="search" size={16} color={colors.mutedHi} />
                    <TextInput
                      autoFocus
                      value={search}
                      onChangeText={setSearch}
                      placeholder="Search compounds…"
                      placeholderTextColor={colors.muted}
                      style={{ flex: 1, paddingVertical: 12, fontSize: 15, color: colors.white, fontFamily: fonts.regular }}
                    />
                    {!!search && (
                      <Pressable onPress={() => setSearch('')} hitSlop={8}>
                        <Icon name="x" size={14} color={colors.muted} />
                      </Pressable>
                    )}
                  </View>

                  {!search && stackPicks.length > 0 && (
                    <>
                      <Text style={[LS, { marginBottom: 7 }]}>From your stacks</Text>
                      <View style={{ gap: 5, marginBottom: 16 }}>
                        {stackPicks.map((it, i) => (
                          <Pressable
                            key={`${it.stackName}-${it.compound}-${i}`}
                            onPress={() => pickCompound(it.compound, it.dose, it.stackName)}
                            style={{ flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 9, paddingVertical: 9, paddingHorizontal: 11 }}
                          >
                            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.em }} />
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.white, fontFamily: fonts.bold }}>
                                {it.compound}
                              </Text>
                              <Text style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500', marginTop: 1 }}>
                                {it.stackName}
                              </Text>
                            </View>
                            {!!it.dose && (
                              <Text style={{ fontSize: 10.5, color: colors.em, fontFamily: fonts.mono, fontWeight: '700' }}>
                                {it.dose}
                              </Text>
                            )}
                          </Pressable>
                        ))}
                      </View>
                    </>
                  )}

                  <Text style={[LS, { marginBottom: 7 }]}>{search ? 'Results' : 'Full library'}</Text>
                  <View style={{ gap: 5 }}>
                    {libraryMatches.map((c) => (
                      <Pressable
                        key={c.id}
                        onPress={() => pickCompound(c.name)}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 9, paddingVertical: 9, paddingHorizontal: 11 }}
                      >
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.white, fontFamily: fonts.bold }}>
                            {c.name}
                          </Text>
                          <Text style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500', marginTop: 1 }}>
                            {(c as any).cls || (c as any).cat || ''}
                          </Text>
                        </View>
                      </Pressable>
                    ))}
                    {libraryMatches.length === 0 && (
                      <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center', paddingVertical: 20, fontFamily: fonts.regular }}>
                        No compounds match &quot;{search}&quot;
                      </Text>
                    )}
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
export default function SiteTrackerScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  // siteLogs + restPeriods + demographics live in AppDataContext now so the
  // Supabase mirror can observe + sync them (same AsyncStorage keys as before).
  const { siteLogs, setSiteLogs, restPeriods, setRestPeriods, demographics, doses, editDose } = useAppData();
  // Body figure follows the user's gender (set in onboarding); default male.
  const gender: 'male' | 'female' = demographics?.gender === 'female' ? 'female' : 'male';
  const { userId } = useLocalUserId();

  const [view, setView] = useState<'front' | 'back'>('front');
  const [filter, setFilter] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showLog, setShowLog] = useState(false);
  const [editingLog, setEditingLog] = useState<SiteLog | null>(null);

  // User-placed dot positions — drag any dot in Adjust mode and it persists
  // here, overriding the catalogue defaults. Reset clears back to defaults.
  const [sitePos, setSitePos] = usePersistentState<Record<string, { x: number; y: number }>>(
    scopedKey('sitePosOverrides', userId),
    {},
  );
  const [adjusting, setAdjusting] = useState(false);
  const positionedSites = useMemo(
    () =>
      INJECTION_SITES.map((s) => {
        const pos = sitePos[s.id] ?? (gender === 'female' ? FEMALE_SITE_DEFAULTS[s.id] : undefined);
        return pos ? { ...s, x: pos.x, y: pos.y } : s;
      }),
    [sitePos, gender],
  );
  const moveSite = (id: string, x: number, y: number) =>
    setSitePos((prev) => ({ ...prev, [id]: { x, y } }));

  const statuses = useMemo(() => {
    const out: Record<string, SiteStatus> = {};
    INJECTION_SITES.forEach((site) => {
      const restDays = restPeriods[site.id] ?? DEFAULT_REST[site.route];
      out[site.id] = siteStatus(site, siteLogs, restDays);
    });
    return out;
  }, [siteLogs, restPeriods]);

  const visibleSites = positionedSites.filter((s) => filter === 'all' || s.route === filter);
  const selected = selectedId ? INJECTION_SITES.find((s) => s.id === selectedId) : null;
  const selStat = selected ? statuses[selected.id] : null;

  const overusedCount = INJECTION_SITES.filter((s) => statuses[s.id].state === 'overused').length;
  const restingCount = INJECTION_SITES.filter((s) => statuses[s.id].state === 'resting').length;
  const readyCount = INJECTION_SITES.filter(
    (s) => statuses[s.id].state === 'ready' || statuses[s.id].state === 'fresh',
  ).length;

  const sectionLabel = {
    fontSize: 9,
    color: colors.mutedHi,
    fontWeight: '800' as const,
    fontFamily: fonts.bold,
    letterSpacing: 1.1,
    textTransform: 'uppercase' as const,
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 138, gap: 12 }}
        showsVerticalScrollIndicator={false}
        // Dragging dots in Adjust mode must own the touches — scroll resumes on Done.
        scrollEnabled={!adjusting}
      >
        {/* Header */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
            <Pressable
              onPress={() => router.back()}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                backgroundColor: colors.sub,
                borderWidth: 1,
                borderColor: colors.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="chevL" size={16} color={colors.muted} strokeWidth={2} />
            </Pressable>
            <View>
              <Text
                style={{
                  fontSize: 11,
                  color: colors.mutedHi,
                  fontWeight: '600',
                  fontFamily: fonts.bold,
                  letterSpacing: 1.1,
                  textTransform: 'uppercase',
                }}
              >
                Tracker
              </Text>
              <Text
                style={{
                  fontSize: 28,
                  fontWeight: '800',
                  color: colors.white,
                  fontFamily: fonts.bold,
                  lineHeight: 30.8,
                  marginTop: 3,
                  letterSpacing: -0.84,
                }}
              >
                Sites
              </Text>
            </View>
          </View>
          <Pressable
            onPress={() => {
              haptic('light');
              setSelectedId(null);
              setShowLog(true);
            }}
            style={{
              backgroundColor: colors.em,
              borderRadius: 10,
              paddingVertical: 12,
              paddingHorizontal: 16,
              minHeight: 44,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Icon name="plus" size={14} color="#000" strokeWidth={2.5} />
            <Text style={{ fontSize: 14, fontWeight: '800', fontFamily: fonts.bold, color: '#000', letterSpacing: -0.115 }}>
              Log Site
            </Text>
          </Pressable>
        </View>

        {/* ── BODY MAP ── */}
        <>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <SiteSummaryStat label="Ready" count={readyCount} color="#10b981" />
              <SiteSummaryStat label="Resting" count={restingCount} color="#f59e0b" />
              <SiteSummaryStat label="Overused" count={overusedCount} color="#a855f7" />
            </View>

            {/* Front/Back + route filter */}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  gap: 3,
                  backgroundColor: colors.card,
                  padding: 4,
                  borderRadius: 10,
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
                        borderRadius: 7,
                        paddingVertical: 11,
                        minHeight: 44,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text style={{ fontSize: 14, fontWeight: '700', fontFamily: fonts.bold, color: active ? colors.em : colors.mutedHi }}>
                        {v.l}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  gap: 3,
                  backgroundColor: colors.card,
                  padding: 4,
                  borderRadius: 10,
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
                borderRadius: 16,
                paddingTop: 14,
                paddingHorizontal: 8,
                paddingBottom: 16,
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
                  gap: 5,
                  backgroundColor: adjusting ? colors.em : colors.sub,
                  borderWidth: 1,
                  borderColor: adjusting ? colors.em : colors.border,
                  borderRadius: 8,
                  paddingVertical: 7,
                  paddingHorizontal: 11,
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
                    fontSize: 11,
                    fontWeight: '800',
                    fontFamily: fonts.bold,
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
                  entering={FadeIn.duration(160)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    marginTop: 4,
                    paddingHorizontal: 6,
                  }}
                >
                  <Text
                    style={{
                      flex: 1,
                      fontSize: 11,
                      color: colors.mutedHi,
                      fontFamily: fonts.regular,
                      lineHeight: 16,
                    }}
                  >
                    Drag any dot to where the site sits on your body. Positions save automatically.
                  </Text>
                  <Pressable
                    onPress={() =>
                      Alert.alert('Reset dot positions', 'Move every dot back to its default spot?', [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Reset',
                          style: 'destructive',
                          onPress: () => {
                            haptic('medium');
                            setSitePos({});
                          },
                        },
                      ])
                    }
                    hitSlop={6}
                    style={{
                      backgroundColor: colors.sub,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: 8,
                      paddingVertical: 9,
                      paddingHorizontal: 13,
                      minHeight: 38,
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '700', fontFamily: fonts.bold, color: colors.text }}>
                      Reset
                    </Text>
                  </Pressable>
                </Animated.View>
              )}
            </View>

            {/* Legend */}
            <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 11 }}>
              {[
                { l: 'Ready', c: '#10b981' },
                { l: 'Resting', c: '#f59e0b' },
                { l: 'Used today', c: '#ef4444' },
                { l: 'Overused', c: '#a855f7' },
                { l: 'Never used', c: '#22d3ee' },
              ].map((item) => (
                <View key={item.l} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: item.c }} />
                  <Text style={{ fontSize: 9.5, color: colors.mutedHi, fontFamily: fonts.regular, fontWeight: '600' }}>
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
                  backgroundColor: 'rgba(168,85,247,0.08)',
                  borderWidth: 1,
                  borderColor: 'rgba(168,85,247,0.28)',
                  borderRadius: 12,
                  paddingVertical: 11,
                  paddingHorizontal: 13,
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  gap: 10,
                }}
              >
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 9,
                    backgroundColor: 'rgba(168,85,247,0.15)',
                    borderWidth: 1,
                    borderColor: 'rgba(168,85,247,0.3)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="warn" size={15} color="#a855f7" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: colors.white, fontFamily: fonts.bold }}>
                    Lipodystrophy risk
                  </Text>
                  <Text style={{ fontSize: 10.5, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular, lineHeight: 15.2 }}>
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
          preselectSite={null}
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
            const dose = linkedDose(editingLog, doses || []);
            setSiteLogs((prev) => prev.filter((l) => l.id !== editingLog.id));
            if (dose) editDose(dose.id, { site: undefined });
            haptic('light');
            setEditingLog(null);
          }}
        />
      )}

      {showLog && (
        <SiteLogModal
          preselectSite={selectedId}
          onClose={() => setShowLog(false)}
          onSave={(log) => {
            setSiteLogs((prev) => [...prev, log]);
            setShowLog(false);
          }}
        />
      )}
    </SafeAreaView>
  );
}
