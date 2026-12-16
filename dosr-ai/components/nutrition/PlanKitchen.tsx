// The Plan tab's front page, "Your kitchen" (L4 option A, E25): targets as one line, Pantry and Recipes as
// ONE card where what you have flows into what you can make, the week folded to a row. Pantry and Recipes
// show from day one (C67); the phase card lives in Goals (C65); "Fill the rest of today" lives on Pantry (C66).
// Same screens behind every tap. Ingredient art = the app's own pantry stickers (plate.tsx), never redrawn.
// Domain colour only: food amber (the screen is in PartScope food); macros labelled, not coloured.
import React from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from '../Pressable';
import { A, BOLD, Btn, Card, Chev, MONO, Rule, useKit } from './kit';
import { Sticker, stickerFor, type StickerId } from './plate';
import { useNutrition } from '../../lib/nutritionPlan';
import { recipeTotals, useKitchen } from '../../lib/kitchen';
import { RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';

type Day = { date: string; hasLogs: boolean; hasPlanned: boolean; cal: number; isToday: boolean };
const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
// What an empty kitchen shows, faded: the same stickers the Pantry offers as its basics.
const SAMPLE: StickerId[] = ['chicken', 'eggs', 'riceJar', 'oats', 'banana', 'avocado', 'oliveOil', 'broccoli'];

function useData() {
  const n = useNutrition();
  const kitchen = useKitchen();
  const pantry = kitchen.pantry;
  const low = pantry.filter((i) => i.status !== 'have').length;
  const recipes = kitchen.recipes.map((r) => {
    const missing = kitchen.missingFor(r);
    const art = r.ingredients
      .map((g) => kitchen.find(g.foodId))
      .filter(Boolean)
      .slice(0, 3)
      .map((f) => stickerFor(f!));
    const cal = Math.round(recipeTotals(r, kitchen.find).perServing.cal);
    const miss = missing.map((m) => kitchen.find(m.foodId)?.name.split(/[(,]/)[0].trim().toLowerCase()).filter(Boolean) as string[];
    return { r, art, cal, ok: missing.length === 0, miss };
  });
  recipes.sort((a, b) => Number(b.ok) - Number(a.ok) || b.r.made - a.r.made);
  return { n, kitchen, pantry, low, recipes, makeable: recipes.filter((x) => x.ok).length };
}
type Data = ReturnType<typeof useData>;

/** Targets as one obvious line: the day's calories and the three macros, Edit on the right. */
function TargetsLine({ d, onEdit, onSet }: { d: Data; onEdit: () => void; onSet: () => void }) {
  const k = useKit();
  const t = d.n.targets;
  if (!d.n.hasTargets) {
    return (
      <Card style={{ gap: SPACE.md }}>
        <View style={{ gap: 2 }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Your targets</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xl, ...BOLD, color: k.white, letterSpacing: -0.6 }}>How much to eat each day</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
          {['cal', 'P', 'C', 'F'].map((l) => (
            <View key={l} style={{ flex: l === 'cal' ? 1.4 : 1, height: 48, borderRadius: RADIUS.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: k.line2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.sm }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, ...MONO, color: A.dim }}>—</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{l}</Text>
            </View>
          ))}
        </View>
        <Btn label="Set my targets · 2 min" kind="primary" size="lg" onPress={onSet} />
      </Card>
    );
  }
  return (
    <Card pad={16} onPress={onEdit} accessibilityLabel="Your daily targets. Edit" style={{ gap: SPACE.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Your targets · every day</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>Edit</Text>
          <Chev size={12} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: SPACE.md, rowGap: SPACE.xs }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xxl, ...MONO, color: k.white, letterSpacing: -1 }}>{Math.round(t.cal).toLocaleString()}<Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: A.muted }}> cal</Text></Text>
        <View style={{ flexGrow: 1 }} />
        {(['p', 'c', 'f'] as const).map((m) => (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} key={m} style={{ fontSize: SIZE.md, ...MONO, color: k.white }}>
            {Math.round(t[m])}<Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: A.muted }}>{m.toUpperCase()}</Text>
          </Text>
        ))}
      </View>
    </Card>
  );
}

/** A shelf of the app's own stickers: the pantry at a glance. Low = amber dot, out = faded. */
function Shelf({ d, size = 40, max = 7 }: { d: Data; size?: number; max?: number }) {
  const k = useKit();
  const items = d.pantry.slice(0, max);
  const empty = !items.length;
  return (
    <View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2 }}>
        {(empty ? SAMPLE.slice(0, max) : items).map((it, i) => {
          const id = typeof it === 'string' ? it : stickerFor(it.name);
          const status = typeof it === 'string' ? 'sample' : it.status;
          return (
            <View key={i} style={{ width: size }}>
              <Sticker id={id} size={size} opacity={status === 'sample' ? 0.28 : status === 'out' ? 0.4 : 1} />
              {status === 'low' && <View style={{ position: 'absolute', right: 0, top: 2, width: 10, height: 10, borderRadius: 5, backgroundColor: A.amber, borderWidth: 2, borderColor: A.ink }} />}
            </View>
          );
        })}
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: k.line, marginTop: -4 }} />
    </View>
  );
}

function RecipeRow({ x, onPress }: { x: Data['recipes'][number]; onPress: () => void }) {
  const k = useKit();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={x.r.name} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 48 }}>
      <View style={{ width: 64, height: 36, flexDirection: 'row' }}>
        {x.art.map((id, i) => (
          <View key={i} style={{ marginLeft: i ? -14 : 0 }}><Sticker id={id} size={36} opacity={x.ok ? 1 : 0.55} /></View>
        ))}
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.md, ...BOLD, color: x.ok ? k.white : A.muted }}>{x.r.name}</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, ...MONO, color: A.muted }}>{x.cal} cal · {x.r.minutes ?? '—'} min</Text>
      </View>
      {x.ok ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, ...BOLD, color: k.white }}>can make</Text> : <Text numberOfLines={1} maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flexShrink: 1, maxWidth: '40%', fontSize: SIZE.xs, ...BOLD, color: A.amber }}>need {x.miss[0] ?? 'one thing'}</Text>}
    </Pressable>
  );
}

/** The week, folded: seven dots and one way in. For people who plan meals ahead. */
type Copy = { label: string; run: () => void } | null;
function WeekRow({ days, onOpen, onPlan, copy }: { days: Day[]; onOpen: () => void; onPlan: () => void; copy: Copy }) {
  const k = useKit();
  const filled = days.filter((d) => d.hasLogs || d.hasPlanned).length;
  return (
    <Card pad={16} onPress={onOpen} accessibilityLabel="This week" style={{ gap: SPACE.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
        <View style={{ flex: 1, gap: 1 }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>This week</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Optional · plan meals ahead, day by day</Text>
        </View>
        <Btn label="Plan" kind="secondary" size="sm" right={<Chev size={12} />} onPress={onPlan} />
      </View>
      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
        {days.map((d, i) => {
          const has = d.hasLogs || d.hasPlanned;
          return (
            <View key={d.date} style={{ flex: 1, alignItems: 'center', gap: SPACE.xs }}>
              <View style={{ width: '100%', height: 8, borderRadius: 4, backgroundColor: d.hasLogs ? k.white : 'transparent', borderWidth: has ? 1.5 : 1, borderStyle: d.hasPlanned && !d.hasLogs ? 'dashed' : 'solid', borderColor: has ? k.white : k.line2 }} />
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, ...BOLD, color: d.isToday ? k.white : A.dim }}>{LETTERS[i]}</Text>
            </View>
          );
        })}
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, ...MONO, color: A.muted }}>{filled} of 7 days · solid eaten · dashed planned</Text>
      {copy && <Btn label={`Copy today → ${copy.label}`} kind="secondary" size="md" onPress={copy.run} accessibilityLabel={`Copy today's foods to ${copy.label}`} />}
    </Card>
  );
}

export function PlanKitchen({ days, showWeek, copy }: { days: Day[]; showWeek: boolean; copy: Copy }) {
  const k = useKit();
  const router = useRouter();
  const d = useData();
  const go = (p: string) => () => router.push(p as never);
  const fresh = !d.pantry.length && !d.recipes.length;
  const noPantry = !d.pantry.length;
  return (
    <>
      <TargetsLine d={d} onEdit={go('/more/nutrition-goals')} onSet={go('/more/nutrition-onboarding')} />
      <Card style={{ gap: SPACE.lg }}>
        <View style={{ gap: 2 }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Your kitchen</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xl, ...BOLD, color: k.white, letterSpacing: -0.6 }}>{fresh ? 'What you have, and what it makes' : d.makeable ? `${d.makeable} meal${d.makeable === 1 ? '' : 's'} you can make now` : 'What you have, and what it makes'}</Text>
        </View>
        <Pressable onPress={go('/more/pantry')} accessibilityRole="button" accessibilityLabel="Pantry" style={{ gap: SPACE.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>Pantry</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
              {noPantry ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>empty</Text> : <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{d.pantry.length} items{d.low ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: A.amber }}> · {d.low} running low</Text> : null}</Text>}
              <Chev size={12} />
            </View>
          </View>
          <Shelf d={d} />
          {noPantry && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Add the food you keep at home. Tap a thing to mark it low; it goes on your grocery list.</Text>}
        </Pressable>
        {/* the join: pantry flows into recipes */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
          <Rule style={{ flex: 1 }} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, ...MONO, color: A.muted }}>↓ makes</Text>
          <Rule style={{ flex: 1 }} />
        </View>
        <View style={{ gap: SPACE.xs }}>
          <Pressable onPress={go('/more/recipes')} accessibilityRole="button" accessibilityLabel="Recipes" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>Recipes</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{d.recipes.length ? `${d.recipes.length} saved` : 'none yet'}</Text>
              <Chev size={12} />
            </View>
          </Pressable>
          {d.recipes.length ? (
            d.recipes.slice(0, 3).map((x) => <RecipeRow key={x.r.id} x={x} onPress={() => router.push({ pathname: '/more/recipe', params: { id: x.r.id } })} />)
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 48 }}>
              <View style={{ width: 64, flexDirection: 'row' }}>
                {(['chicken', 'riceJar', 'broccoli'] as StickerId[]).map((id, i) => <View key={id} style={{ marginLeft: i ? -14 : 0 }}><Sticker id={id} size={36} opacity={0.28} /></View>)}
              </View>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Save a meal you make once, like a chicken rice bowl. Its macros add up for you.</Text>
            </View>
          )}
        </View>
        <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
          <Btn label={fresh ? 'Add my basics' : 'Add food'} kind={fresh ? 'primary' : 'secondary'} size="lg" flex={1} onPress={go('/more/pantry')} />
          <Btn label="New recipe" kind="secondary" size="lg" flex={1} onPress={go('/more/recipes')} />
        </View>
      </Card>
      {showWeek ? (
        <WeekRow days={days} onOpen={go('/more/week')} onPlan={go('/more/plan-week')} copy={copy} />
      ) : (
        <View style={{ paddingHorizontal: SPACE.lg }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>This week fills in once you log a few days. Planning meals ahead is optional.</Text>
        </View>
      )}
    </>
  );
}
