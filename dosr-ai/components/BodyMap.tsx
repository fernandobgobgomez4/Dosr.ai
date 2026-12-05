// The injection-site body map — figure, status dots, Adjust-mode dragging.
// Shared by the Sites screen (full size, tappable dots) and Log Dose (a small
// map beside the site list, and a full-size picker). Moved out of
// app/more/sites.tsx 10/10 so both draw the same figure and the same dots.
import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Path, Rect } from 'react-native-svg';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useTheme } from '../lib/ThemeContext';
import { updatePersistentValue, usePersistentState } from '../lib/storage';
import { useLocalUserId, scopedKey } from '../lib/localUserId';
import { haptic } from '../lib/haptics';
import { SIZE, fonts, SPACE } from '../lib/theme';
import { INJECTION_SITES, SITE_STATE_COLOR, type InjectionSite, type SiteStatus } from '../lib/sites';
import { MALE_FRONT_PATHS, MALE_BACK_PATHS } from '../lib/maleBody';
import {
  FEMALE_FRONT_PATHS,
  FEMALE_BACK_PATHS,
  FEMALE_FRONT_LINES,
  FEMALE_FRONT_FILLS,
  FEMALE_BACK_LINES,
  FEMALE_BACK_FILLS,
  FEMALE_FRONT_FACE,
  FEMALE_FACE_CLIP_Y,
} from '../lib/femaleBody';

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

/**
 * The site catalogue with the user's own dot positions applied: whatever they
 * dragged in Adjust mode (`sitePosOverrides`), else the female defaults, else
 * the catalogue spot. The same key the Sites screen has always used.
 */
export function useSitePositions(gender: 'male' | 'female') {
  const { userId } = useLocalUserId();
  const key = scopedKey('sitePosOverrides', userId);
  const [sitePos, setSitePos] = usePersistentState<Record<string, { x: number; y: number }>>(key, {});
  /** Put a whole map back (Undo of a reset), against the live value, safe after the screen closed. */
  const restoreSitePos = useCallback((map: Record<string, { x: number; y: number }>) => updatePersistentValue(key, () => map, {}), [key]);
  const sites = useMemo(
    () =>
      INJECTION_SITES.map((s) => {
        const pos = sitePos[s.id] ?? (gender === 'female' ? FEMALE_SITE_DEFAULTS[s.id] : undefined);
        return pos ? { ...s, x: pos.x, y: pos.y } : s;
      }),
    [sitePos, gender],
  );
  return { sites, setSitePos, restoreSitePos };
}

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
// Dots are solid status colours (fixed in every accent). The selected spot is
// a shape, not a colour: bigger, white outline, and a ring in the accent — so
// an amber or cyan accent still reads next to amber and cyan dots.
export function BodyMap({
  view,
  gender,
  sites,
  statuses,
  selectedId,
  editing = false,
  onSelectSite,
  onMoveSite,
  height = 420,
}: {
  view: 'front' | 'back';
  gender: 'male' | 'female';
  sites: InjectionSite[];
  statuses: Record<string, SiteStatus>;
  selectedId: string | null;
  editing?: boolean;
  /** Omit for a display-only map (the small one in Log Dose). */
  onSelectSite?: (id: string) => void;
  onMoveSite?: (id: string, x: number, y: number) => void;
  /** Rendered height in px; the figure is always half as wide as it is tall. */
  height?: number;
}) {
  const { colors } = useTheme();
  const shown = sites.filter((s) => s.view === view);
  // v1.1: remove this branch once FIGURE.female points at real female SVG paths
  // (set FEMALE_BODY_READY = true). Until then, suppress the MALE silhouette for
  // female users and show a neutral notice — the site dots below stay live.
  const femalePlaceholder = gender === 'female' && !FEMALE_BODY_READY;
  const figure = femalePlaceholder ? [] : (FIGURE[gender] ?? FIGURE.male)[view];
  // px per viewBox unit; measured at runtime in case the box ever resizes.
  const [scale, setScale] = useState(height / 200);
  // A small map would shrink its dots to specks; grow them partway (the
  // abdomen dots sit 13 units apart, so full compensation would overlap them).
  const dot = Math.max(1, Math.sqrt(2.1 / scale));
  return (
    <View
      style={{ height, aspectRatio: 0.5, alignSelf: 'center' }}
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
            { justifyContent: 'center', alignItems: 'center', paddingHorizontal: SPACE.xl },
          ]}
        >
          <Text
            style={{
              fontSize: SIZE.sm,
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
            {figure.map((d, i) => ( // index key: static list (body paths)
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
            {FEMALE_DETAIL[view].lines.map((d, i) => ( // index key: static list (body paths)
              <Path key={`l${i}`} d={d} fill="none" stroke={FIGURE_FILL} strokeWidth={0.38} strokeLinecap="round" />
            ))}
            {FEMALE_DETAIL[view].fills.map((d, i) => ( // index key: static list (body paths)
              <Path key={`f${i}`} d={d} fill={FIGURE_FILL} fillRule="evenodd" />
            ))}
          </>
        ) : (
          /* index key: static list (body paths) */ figure.map((d, i) => <Path key={i} d={d} fill={FIGURE_FILL} fillRule="evenodd" />)
        )}

        {!editing &&
          shown.map((s) => {
            const stat = statuses[s.id];
            const col = SITE_STATE_COLOR[stat.state];
            const isSelected = selectedId === s.id;
            const r = (isSelected ? 3.4 : 2.5) * dot;
            return (
              <React.Fragment key={s.id}>
                {isSelected && (
                  <Circle cx={s.x} cy={s.y} r={r + 2 * dot} fill="none" stroke={colors.em} strokeWidth={0.8 * dot} />
                )}
                <Circle
                  cx={s.x}
                  cy={s.y}
                  r={r}
                  fill={col}
                  stroke={isSelected ? '#fff' : colors.bg}
                  strokeWidth={(isSelected ? 0.6 : 0.4) * dot}
                />
                {/* Larger transparent hit target */}
                {onSelectSite && (
                  <Circle cx={s.x} cy={s.y} r={9} fill="transparent" onPress={() => onSelectSite(s.id)} />
                )}
              </React.Fragment>
            );
          })}
      </Svg>

      {/* Adjust mode — draggable pixel-space dots replace the SVG ones */}
      {editing && onMoveSite && (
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
