// Nutrition v2 — Today's meals, built to Alex's canvas (Meals artboard) from
// the kit. The day as a timeline down a rail (sunrise → now → the lift → moon):
// done meals collapse to what you ate, the current one is the hero, the rest
// show their plan. Tap any meal → Quick log on it.
import React, { useState } from 'react';
import { ScrollView, Text, View, type LayoutChangeEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { A, BOLD, MONO, Bar, Btn, Footer, Fraction, HeaderB, IconBtn, Tag, round, useKit } from '../../components/nutrition/kit';
import { PlateCard, PlateMini, Sticker, stickersOf } from '../../components/nutrition/plate';
import { MACROS, timeLabel, toMinutes, useNutrition, type MealState } from '../../lib/nutritionPlan';
import { useKitchen } from '../../lib/kitchen';
import { fromPlanned, sizedLabel, sumSized } from '../../lib/nutritionAi';
import { RADIUS, SIZE, SPACE } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';

const RAIL_W = 26;

export default function MealsScreen() {
  const router = useRouter();
  const k = useKit();
  const n = useNutrition();
  const kitchen = useKitchen();
  // A meal opens Quick log on it (the Plate is retired, E4).
  const open = (m: MealState) => router.push({ pathname: '/more/quick-log', params: { meal: m.id } });

  // Calories not planned into any meal: what a snack could take.
  const spare = Math.max(0, round(n.targets.cal - n.eaten.cal - n.meals.filter((m) => m.status !== 'done').reduce((s, m) => s + Math.max(0, m.target.cal - m.eaten.cal), 0)));
  const diff = n.eaten.cal - n.expectedCal;
  const paceWord = n.eaten.cal >= n.targets.cal && n.targets.cal > 0 ? 'target hit' : diff < -60 ? 'behind' : diff > 150 ? 'ahead' : 'on pace';
  const paceColor = paceWord === 'behind' ? A.amber : k.accent;

  // The lift sits on the rail when training is on the plan for today.
  const lift = n.plan.training && n.trainingDay ? n.plan.training : undefined;
  const liftMin = lift ? toMinutes(lift.time) : null;

  // Row positions, for the rail's now dot, accent fill and the dumbbell.
  const [ys, setYs] = useState<Record<string, { y: number; h: number }>>({});
  const [listH, setListH] = useState(0);
  const onRow = (id: string) => (e: LayoutChangeEvent) => {
    const { y, height } = e.nativeEvent.layout;
    setYs((p) => (p[id]?.y === y && p[id]?.h === height ? p : { ...p, [id]: { y, h: height } }));
  };
  const nowMeal = n.meals.find((m) => m.status === 'now');
  const lastDone = [...n.meals].reverse().find((m) => m.status === 'done');
  const nowY = nowMeal && ys[nowMeal.id] ? ys[nowMeal.id].y + ys[nowMeal.id].h / 2 : lastDone && ys[lastDone.id] ? ys[lastDone.id].y + ys[lastDone.id].h : null;
  // The dumbbell: in the gap above the first meal after the lift (or past every meal before it).
  const afterLift = liftMin !== null ? n.meals.find((m) => toMinutes(m.time) >= liftMin) : undefined;
  const liftY = liftMin === null ? null : afterLift && ys[afterLift.id] ? ys[afterLift.id].y - 5 : listH > 0 ? listH - 30 : null;

  const plannedFor = (m: MealState) => (m.items.length === 0 ? fromPlanned(kitchen.planned[n.date]?.[m.id] ?? [], kitchen.find, kitchen.recipes) : []);

  return (
    // k.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the fixed
    // Obsidian backdrop sits over it, outside the ScrollView, so it never scrolls with it.
    <View style={{ flex: 1, backgroundColor: k.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <View style={{ paddingHorizontal: 20 /* own geometry: screen gutter 20 */, paddingTop: SPACE.md, paddingBottom: SPACE.lg }}>
        <HeaderB
          title="Today's meals"
          sub={
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>
              {n.hasTargets ? (
                <>
                  {round(n.eaten.cal).toLocaleString()} / {round(n.targets.cal).toLocaleString()} cal · <Text style={{ color: paceColor }}>{paceWord}</Text>
                </>
              ) : (
                `${round(n.eaten.cal).toLocaleString()} cal today`
              )}
            </Text>
          }
          onBack={() => router.back()}
          right={
            <IconBtn label="Edit meal schedule" onPress={() => router.push('/more/nutrition-goals')}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={k.white} strokeWidth={2.4} strokeLinecap="round">
                <Path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
                <Circle cx={16} cy={7} r={2.5} />
                <Circle cx={9} cy={17} r={2.5} />
              </Svg>
            </IconBtn>
          }
        />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20 /* own geometry: screen gutter */, paddingBottom: 110 /* own geometry: scroll-end clearance */ }} showsVerticalScrollIndicator={false}>
        {/* DAY RAIL + MEALS */}
        <View style={{ flexDirection: 'row', gap: SPACE.md }}>
          {/* time rail */}
          <View style={{ width: RAIL_W, alignItems: 'center' }}>
            <View style={{ position: 'absolute', top: 22, bottom: 30, width: 4, borderRadius: 2, backgroundColor: k.card }} />
            {nowY !== null && nowY > 22 && <View style={{ position: 'absolute', top: 22, height: nowY - 22, width: 4, borderRadius: 2, backgroundColor: k.accent }} />}
            {/* sunrise */}
            <View style={{ position: 'absolute', top: 8 }}>
              <Svg width={26} height={26} viewBox="0 0 24 24">
                <Circle cx={12} cy={12} r={11} fill={k.bg} />
                <Circle cx={12} cy={13} r={4.5} fill={k.white} />
                <Path d="M12 3v3M4.6 6.6l2 2M19.4 6.6l-2 2M3 13h3M18 13h3" stroke={k.white} strokeWidth={2.2} strokeLinecap="round" />
                <Path d="M5 18h14" stroke={k.white} strokeWidth={2.2} strokeLinecap="round" />
              </Svg>
            </View>
            {/* now dot */}
            {nowMeal && nowY !== null && <View style={{ position: 'absolute', top: nowY - 7, width: 14, height: 14, borderRadius: RADIUS.pill, backgroundColor: k.white, borderWidth: 3, borderColor: k.bg }} />}
            {/* dumbbell at workout */}
            {liftY !== null && (
              <View style={{ position: 'absolute', top: liftY - 13 }}>
                <Svg width={26} height={26} viewBox="0 0 24 24">
                  <Circle cx={12} cy={12} r={11} fill={k.bg} />
                  <Path d="M7 12h10" stroke={A.muted} strokeWidth={2.6} strokeLinecap="round" />
                  <Rect x={3} y={8.5} width={4} height={7} rx={1.5} fill={A.muted} />
                  <Rect x={17} y={8.5} width={4} height={7} rx={1.5} fill={A.muted} />
                </Svg>
              </View>
            )}
            {/* moon */}
            <View style={{ position: 'absolute', bottom: 60 }}>
              <Svg width={26} height={26} viewBox="0 0 24 24">
                <Circle cx={12} cy={12} r={11} fill={k.bg} />
                <Path d="M15.5 4.5a7 7 0 1 0 4 12.8A8 8 0 0 1 15.5 4.5z" fill={A.gray} />
              </Svg>
            </View>
          </View>

          <View style={{ flex: 1, gap: SPACE.md, paddingBottom: 90 /* own geometry: scroll-end clearance */ }} onLayout={(e) => setListH(e.nativeEvent.layout.height)}>
            {n.meals.map((m) => {
              // DONE · collapsed, with what you ate
              if (m.status === 'done') {
                const leftovers = stickersOf(m.items, 3);
                return (
                  <View key={m.id} onLayout={onRow(m.id)}>
                    <Pressable
                      onPress={() => open(m)}
                      accessibilityRole="button"
                      accessibilityLabel={`${m.label}, logged, log more`}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, height: 60, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line2 }}
                    >
                      <View style={{ width: 26, height: 26, borderRadius: RADIUS.pill, backgroundColor: k.accent, alignItems: 'center', justifyContent: 'center' }}>
                        <Icon name="check" size={14} color={k.onAccent} strokeWidth={3.5} />
                      </View>
                      <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
                        <Text style={{ fontSize: SIZE.md, ...BOLD, color: A.gray }} numberOfLines={1}>
                          {m.label} <Text style={{ color: A.dim }}>· {timeLabel(m.time)}</Text>
                        </Text>
                        <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.dim }} numberOfLines={1}>
                          {m.items.map((i) => i.food.name.replace(/\s*\(.*?\)/g, '')).join(', ')} · {round(m.eaten.cal)} cal
                        </Text>
                      </View>
                      {/* sticker leftovers */}
                      {leftovers.length > 0 && (
                        <View style={{ width: 56, height: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' }}>
                          {leftovers.map((s, i) => (
                            <View key={s.key ?? `${s.id}-${i}`} style={{ marginLeft: i === 0 ? 0 : -6 }}>
                              <Sticker id={s.id} size={26} rotate={i === leftovers.length - 1 ? -20 : 0} />
                            </View>
                          ))}
                        </View>
                      )}
                    </Pressable>
                  </View>
                );
              }

              // NOW · hero
              if (m.status === 'now') {
                const gap = MACROS.map((x) => ({ x, g: m.target[x.k] - m.eaten[x.k] })).sort((a, b) => b.g - a.g)[0];
                return (
                  <View key={m.id} onLayout={onRow(m.id)}>
                    <Pressable
                      onPress={() => open(m)}
                      accessibilityRole="button"
                      accessibilityLabel={`${m.label}, now, log food`}
                      feel="dim"
                      style={{ gap: SPACE.md, padding: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 2, borderColor: k.white, borderBottomWidth: 5 }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md }}>
                        <View style={{ gap: 2, flexShrink: 1 }}>
                          <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Now · {timeLabel(m.time)}</Text>
                          <Text style={{ fontSize: SIZE.xl, ...BOLD, color: k.white, letterSpacing: -0.5 }} numberOfLines={1}>
                            {m.label}
                          </Text>
                        </View>
                        {n.hasTargets && gap.g > 2 && (
                          <View style={{ paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: gap.x.color }}>
                            <Text style={{ fontSize: 11.5 /* own geometry: gap pill */, ...BOLD, color: A.ink }}>
                              {round(gap.g)} g {gap.x.l.toLowerCase()} to go
                            </Text>
                          </View>
                        )}
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
                        <PlateCard target={n.hasTargets ? m.target : m.eaten} eaten={m.eaten} width={110} stickers={stickersOf(m.items)} />
                        <View style={{ flex: 1, gap: SPACE.md }}>
                          {n.hasTargets ? (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
                              <View style={{ flex: 1 }}>
                                <Bar pct={m.target.cal > 0 ? m.eaten.cal / m.target.cal : 0} color={k.accent} height={18} />
                              </View>
                              <Fraction value={round(m.eaten.cal)} goal={round(m.target.cal)} color={k.accent} size={14} />
                            </View>
                          ) : (
                            <Text style={{ fontSize: SIZE.md, ...MONO, color: k.accent }}>{round(m.eaten.cal)} kcal</Text>
                          )}
                          <Btn label={m.items.length ? 'Add more' : 'Log this meal'} kind="primary" size="lg" onPress={() => open(m)} style={{ height: 44 }} />
                        </View>
                      </View>
                    </Pressable>
                  </View>
                );
              }

              // NEXT / LATER / MISSED · the plan for it
              const planned = plannedFor(m);
              const recipe = planned.find((p) => p.recipe)?.recipe;
              const missed = m.status === 'missed';
              const when = lift && m.kind === 'post' ? `${timeLabel(m.time)} · after lift` : lift && m.kind === 'pre' ? `${timeLabel(m.time)} · before lift` : timeLabel(m.time);
              const tint = planned.length ? k.accent : m.kind === 'post' ? MACROS[0].color : m.kind === 'pre' ? MACROS[1].color : null;
              return (
                <View key={m.id} onLayout={onRow(m.id)}>
                  <Pressable
                    onPress={() => open(m)}
                    accessibilityRole="button"
                    accessibilityLabel={`${m.label}, ${when}, log food`}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, borderLeftWidth: tint ? 6 : 2, borderLeftColor: tint ?? k.line, opacity: missed ? 0.55 : 1 }}
                  >
                    {recipe ? <Sticker id="bowl" size={44} /> : <PlateMini target={n.hasTargets ? m.target : m.eaten} dashed={!n.hasTargets && !m.items.length} width={48} />}
                    <View style={{ flex: 1, gap: SPACE.xs }}>
                      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: SPACE.sm }}>
                        <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white, flexShrink: 1 }} numberOfLines={1}>
                          {m.label}
                        </Text>
                        <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>
                          {missed ? <Text style={{ color: A.dim }}>skipped? · </Text> : null}
                          {when}
                        </Text>
                      </View>
                      {planned.length ? (
                        <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }} numberOfLines={1}>
                          {planned.map(sizedLabel).join(', ')} · <Text style={{ color: k.accent }}>{recipe ? 'recipe' : 'planned'}</Text> · {round(sumSized(planned).cal)} cal
                        </Text>
                      ) : !n.hasTargets ? (
                        <Text style={{ fontSize: SIZE.sm, ...MONO, color: A.muted }} numberOfLines={1}>
                          {m.items.length ? `${round(m.eaten.cal)} cal logged` : 'Nothing logged yet'}
                        </Text>
                      ) : (
                        <Text style={{ fontSize: 12 /* own geometry: one-line macro row beside the mini plate, numbers must not truncate */, ...MONO, color: A.muted }} numberOfLines={1}>
                          {round(m.target.cal)} cal ·{' '}
                          {MACROS.map((x, i) => (
                            <Text key={x.k} style={{ color: x.color }}>
                              {x.letter} {round(m.target[x.k])}
                              {i < MACROS.length - 1 ? ' ' : ''}
                            </Text>
                          ))}
                        </Text>
                      )}
                    </View>
                    {planned.length ? (
                      <View style={{ paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm, borderRadius: RADIUS.sm, backgroundColor: k.accent }}>
                        <Text style={{ fontSize: 10.5 /* own geometry: status pill */, ...BOLD, color: k.onAccent }}>Ready</Text>
                      </View>
                    ) : (
                      <View style={{ paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm, borderRadius: RADIUS.sm, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line }}>
                        <Text style={{ fontSize: 10.5 /* own geometry: status pill */, ...BOLD, color: k.white }}>Plan</Text>
                      </View>
                    )}
                  </Pressable>
                </View>
              );
            })}

            {/* SNACK · optional · the spare calories */}
            <Pressable
              onPress={() => router.push('/more/nutrition-goals')}
              accessibilityRole="button"
              accessibilityLabel="Add a snack"
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.sm, height: 44, borderRadius: RADIUS.lg, borderWidth: 2, borderStyle: 'dashed', borderColor: k.line }}
            >
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>+ Snack</Text>
              {n.hasTargets && spare > 0 && <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.dim }}>{spare.toLocaleString()} cal to spare</Text>}
            </Pressable>
          </View>
        </View>
      </ScrollView>

      {/* bottom actions */}
      <Footer style={{ paddingBottom: 28 /* own geometry: scroll-end clearance */ }}>
        <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
          <Btn label="+ Add a meal" size="md" flex={1} onPress={() => router.push('/more/nutrition-goals')} style={{ height: 46 }} />
          <Btn
            label="Fill the rest"
            kind="primary"
            size="md"
            flex={1}
            onPress={() => router.push(n.hasTargets ? '/more/fill' : '/more/nutrition-onboarding')}
            style={{ height: 46, gap: 6 /* own geometry: two-up button */ }}
            left={
              <Svg width={14} height={14} viewBox="0 0 24 24" fill={k.onAccent}>
                <Path d="M12 2l2.2 6.3L21 10.5l-6.8 2.2L12 19l-2.2-6.3L3 10.5l6.8-2.2z" />
              </Svg>
            }
            right={<Tag text="Pro" color={k.onAccent} textColor={k.accent} />}
          />
        </View>
      </Footer>
    </SafeAreaView>
    </View>
  );
}
