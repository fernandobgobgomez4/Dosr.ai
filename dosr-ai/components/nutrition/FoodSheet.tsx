// The Plate's food panel (canvas "Sheet · half", "Sheet · full", "Sheet · size").
// Opens half way: the three macro buttons, search, and the foods that fill
// what's left of the macro, sized for you. Tap the handle, search, or browse and
// it goes full height with Pantry / Recent / Favorites / Recipes. Tap a food and
// it opens in place to size it: quick sizes, a gram slider with a mark where it
// fills the macro exactly, and what the macro reads after it.
// Search covers the built-in list (USDA-backed whole foods), USDA FoodData
// Central and Open Food Facts; the barcode button scans or takes a typed UPC.
import React, { startTransition, useEffect, useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { haptic } from '../../lib/haptics';
import { FOOD_DB, portionMult, portionOf, servGrams, type Food } from '../../lib/foods';
import { isBarcode, lookupBarcode, ownFoodForBarcode, searchFoods, searchParts, type FoodSourceId } from '../../lib/foodSearch';
import { LabelFoodForm } from './LabelFoodForm';
import { MACROS, dominantMacro, macroOf, type Macro, type Totals } from '../../lib/nutritionPlan';
import { recipeTotals, useKitchen, type Recipe } from '../../lib/kitchen';
import { useAppData } from '../../lib/AppDataContext';
import { amountLabel, countLabel, fillSuggestions } from './amount';
import { A, BOLD, Btn, IconBtn, Label, MacroDot, MONO, Sheet, Tag, shade, useKit } from './kit';
import { C, RADIUS, SCRIM, SIZE, SPACE } from '../../lib/theme';
import { parseNum } from '../../lib/numericField';

import { AppTextInput } from '../Input';
type Props = {
  mealLabel: string;
  macro: Macro;
  target: Totals;
  eaten: Totals;
  recent: Food[];
  favorites: string[];
  onClose: () => void;
  /** `close` is false when the user added with "Add to plate" and may add more. */
  onAdd: (food: Food, servings: number, close?: boolean) => void;
  /** Open straight on the barcode scanner. */
  startOnScan?: boolean;
  /** The size step's button. Default "Add to plate". */
  addLabel?: string;
  /** Skip the size step: hand back the food as soon as it's tapped (pantry, grocery). */
  pickOnly?: boolean;
  /** The host closes on every add (Home): one Add button, no "add and go back". */
  oneShot?: boolean;
  /** Show the Recipes tab; picking one logs a serving of it. */
  onAddRecipe?: (recipe: Recipe) => void;
};

type Tab = 'pantry' | 'recent' | 'favs' | 'recipes' | 'all';
type Open = { food: Food; servings: number; key: string };

const r0 = (n: number) => Math.round(n);
const FOOD_IDS = new Set(FOOD_DB.map((f) => f.id));

export function FoodSheet({ mealLabel, macro: initialMacro, target, eaten, recent, favorites, onClose, onAdd, startOnScan, addLabel, pickOnly, onAddRecipe, oneShot }: Props) {
  const k = useKit();
  const kitchen = useKitchen();
  const [macro, setMacro] = useState<Macro>(initialMacro);
  const [q, setQ] = useState('');
  const [full, setFull] = useState(false);
  const [tab, setTab] = useState<Tab>('pantry');
  const [open, setOpen] = useState<Open | null>(null);
  const [scan, setScan] = useState(!!startOnScan);
  const [scanned, setScanned] = useState<Food | null>(null);
  // Back from a barcode the database didn't have: the search box opens ready to type.
  const [searchFocus, setSearchFocus] = useState(false);
  // Food search v2: one ranked list from USDA + Open Food Facts, and which source didn't answer.
  const [found, setFound] = useState<Food[]>([]);
  const [down, setDown] = useState<FoodSourceId[]>([]);
  const [blocked, setBlocked] = useState(false);
  const [online, setOnline] = useState<'idle' | 'loading' | 'error'>('idle');
  const [retry, setRetry] = useState(0);
  // A barcode nobody had: the label form, prefilled with the code.
  const [labelCode, setLabelCode] = useState<string | null>(null);
  // Back from the label form: the scanner opens on the same code and its "not found" line.
  const [resumeCode, setResumeCode] = useState('');
  const [resumeError, setResumeError] = useState('');
  const m = macroOf(macro);
  const gap = Math.max(0, target[macro] - eaten[macro]);
  const expanded = full || !!q || !!open;

  // Online search (USDA + Open Food Facts), debounced.
  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) {
      setFound([]);
      setDown([]);
      setBlocked(false);
      setOnline('idle');
      return;
    }
    let cancelled = false;
    setOnline('loading');
    const timer = setTimeout(async () => {
      try {
        // "Try again" (retry > 0) asks past the server's short cache of a partial answer.
        const r = await searchFoods(text, retry > 0);
        if (cancelled) return;
        setFound(r.foods.slice(0, 25));
        setDown(r.down);
        setBlocked(r.blocked);
        setOnline('idle');
      } catch {
        if (cancelled) return;
        setFound([]);
        setDown([]);
        setBlocked(false);
        setOnline('error');
      }
    }, 700); // a typing pause, not every letter: Open Food Facts rate-limits name search (C3 #12)
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // retry is read for its value; q changes reset it below.
  }, [q, retry]);
  useEffect(() => setRetry(0), [q]);

  const inMacro = (f: Food) => dominantMacro(f) === macro && f[macro] > 0;
  // The user's own foods (scans, USDA and Open Food Facts picks) count everywhere FOOD_DB does,
  // so last week's scanned bar comes back offline (C3 #8).
  const { nutritionCustomFoods } = useAppData();
  const allFoods = useMemo(() => [...FOOD_DB, ...nutritionCustomFoods.filter((f) => !FOOD_IDS.has(f.id))], [nutritionCustomFoods]);
  const favFoods = useMemo(() => allFoods.filter((f) => favorites.includes(f.id)), [allFoods, favorites]);
  // Keyed on the pantry and the finder, not `kitchen` (a new object every render), so the ~700-food
  // fills scoring and the browse list don't rerun on every gram-slider step (C3 #13).
  const { pantry, find } = kitchen;
  const pantryFoods = useMemo(
    () => pantry.filter((i) => i.status !== 'out' && i.foodId).map((i) => find(i.foodId!)).filter((f): f is Food => !!f),
    [pantry, find],
  );
  const fills = useMemo(
    () => fillSuggestions([...pantryFoods, ...recent, ...favFoods, ...FOOD_DB].filter(inMacro), macro, gap, pantryFoods.length + recent.length),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [macro, gap, recent, favFoods, pantryFoods],
  );
  const browse = useMemo(() => {
    const base =
      tab === 'pantry' ? pantryFoods.filter(inMacro) : tab === 'recent' ? recent.filter(inMacro) : tab === 'favs' ? favFoods.filter(inMacro) : tab === 'all' ? allFoods.filter(inMacro) : [];
    return base.filter((f) => !fills.some((x) => x.f.id === f.id)).slice(0, 40);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, macro, recent, favFoods, pantryFoods, fills, allFoods]);
  const matches = useMemo(() => {
    const text = q.trim().toLowerCase();
    if (!text) return [];
    const hit = (f: Food) => f.name.toLowerCase().includes(text) || (f.brand ?? '').toLowerCase().includes(text);
    // What they've eaten first, then everything else; one row per food.
    const seen = new Set<string>();
    const whole = [...recent, ...allFoods].filter((f) => hit(f) && !seen.has(f.id) && (seen.add(f.id), true)).slice(0, 30);
    if (whole.length) return whole;
    // Nothing has the whole line: a plate ("two eggs on toast") shows each food's first few, matched
    // at the start of a word, so "mac" never pulls in mackerel (12-07).
    return searchParts(text).flatMap((t) => {
      const starts = (s: string) => ` ${s.toLowerCase()}`.includes(` ${t}`);
      return [...recent, ...allFoods].filter((f) => (starts(f.name) || starts(f.brand ?? '')) && !seen.has(f.id) && (seen.add(f.id), true)).slice(0, 3);
    });
  }, [q, recent, allFoods]);
  const pantryInMacro = pantryFoods.filter(inMacro).length;

  const tap = (food: Food, servings: number, key: string) => {
    haptic('light');
    if (pickOnly) return onAdd(food, servings);
    setOpen(open?.key === key ? null : { food, servings, key });
  };

  const row = (food: Food, sub: React.ReactNode, key: string, servings: number, fillsIt?: boolean) =>
    open?.key === key ? (
      <SizeCard
        key={key}
        food={food}
        servings={open.servings}
        macro={macro}
        target={target}
        eaten={eaten}
        fillsIt={fillsIt}
        label={addLabel ?? 'Add to plate'}
        onChange={(s) => setOpen({ ...open, servings: s })}
        onCollapse={() => setOpen(null)}
        oneShot={oneShot}
        onAdd={(close) => {
          onAdd(food, open.servings, close);
          setOpen(null);
        }}
      />
    ) : (
      <FoodRow key={key} food={food} sub={sub} tag={fillsIt ? m.color : undefined} onPress={() => tap(food, servings, key)} />
    );

  const pickFound = (food: Food) => {
    setScan(false);
    setLabelCode(null);
    setResumeCode('');
    setScanned(food);
    setFull(true);
    if (pickOnly) onAdd(food, portionMult(food));
    else setOpen({ food, servings: portionMult(food), key: `scan-${food.id}` });
  };

  // ── A missed barcode, added from the label ──
  if (labelCode !== null) {
    return (
      <Sheet onClose={onClose} top="full">
        <LabelFoodForm
          code={labelCode}
          onBack={() => {
            setResumeCode(labelCode);
            setLabelCode(null);
            setScan(true);
          }}
          onSave={(food) => {
            // Saved now, not on add: backing out of the size card still leaves it tied to the barcode.
            kitchen.keepFood(food);
            pickFound(food);
          }}
        />
      </Sheet>
    );
  }

  // ── Scan ──
  if (scan) {
    return (
      <Sheet onClose={onClose} top="full">
        <Scanner
          onBack={() => {
            setResumeCode('');
            setScan(false);
          }}
          resume={resumeCode}
          resumeError={resumeError}
          onAddFromLabel={(code, why) => {
            setResumeError(why);
            setLabelCode(code);
          }}
          onSearch={() => {
            setScan(false);
            setFull(true);
            setSearchFocus(true);
          }}
          onFound={pickFound}
        />
      </Sheet>
    );
  }

  return (
    <Sheet onClose={onClose} top={expanded ? 'full' : 'half'} footer={<View style={{ height: 0 }}>
      {/* The floating barcode button, bottom-right, as on the canvas */}
      <Pressable
        onPress={() => {
          haptic('light');
          setScan(true);
        }}
        accessibilityRole="button"
        accessibilityLabel="Scan barcode"
        style={{ position: 'absolute', right: 0, bottom: 24, width: 58, height: 58, borderRadius: RADIUS.lg, backgroundColor: k.accent, borderBottomWidth: 5, borderBottomColor: k.accentEdge, alignItems: 'center', justifyContent: 'center' }}
      >
        <BarcodeIcon color={k.onAccent} />
      </Pressable>
      </View>}>
      {/* The handle grows the panel; the summary only shows full height */}
      {!expanded && (
        <Pressable onPress={() => setFull(true)} accessibilityRole="button" accessibilityLabel="Show more foods" feel="none" style={{ position: 'absolute', top: -18, left: 0, right: 0, height: 26 }} />
      )}
      {expanded && !pickOnly && target[macro] > 0 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, flex: 1 }}>
            <MacroDot k={macro} size={30} />
            <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }} numberOfLines={1}>
              {mealLabel}
            </Text>
            <Text style={{ fontSize: SIZE.sm, ...MONO, color: m.color }}>
              {r0(eaten[macro])}
              <Text style={{ color: A.muted }}> / {r0(target[macro])} g</Text>
            </Text>
          </View>
          <View style={{ paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: k.card, borderWidth: 2, borderColor: k.line }}>
            <Text style={{ fontSize: SIZE.xs, ...BOLD, color: k.white }}>{gap > 0 ? `${r0(gap)} g to go` : 'Filled'}</Text>
          </View>
        </View>
      )}

      <MacroButtons value={macro} onChange={(x) => { setMacro(x); setOpen(null); }} />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, height: 56, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: q ? k.accent : k.line, borderBottomWidth: 4 }}>
        <Icon name="search" size={20} color={k.white} strokeWidth={2.8} />
        <AppTextInput
          maxLength={80}
          autoFocus={searchFocus}
          value={q}
          onChangeText={(v) => {
            setQ(v);
            setOpen(null);
          }}
          placeholder={`Search ${m.l.toLowerCase()}`}
          placeholderTextColor={A.muted}
          style={{ flex: 1, color: k.white, fontSize: SIZE.md, ...BOLD }}
        />
        {!!q && (
          <Pressable onPress={() => setQ('')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear search">
            <Icon name="x" size={15} color={A.muted} strokeWidth={2.6} />
          </Pressable>
        )}
      </View>

      {scanned && !q && (
        <View style={{ gap: SPACE.sm }}>
          <Label text="Scanned" />
          {row(scanned, `${scanned.brand} · ${r0(scanned.cal)} cal per 100 g`, `scan-${scanned.id}`, portionMult(scanned))}
        </View>
      )}

      {!q && !pickOnly && fills.length > 0 && (
        <View style={{ gap: SPACE.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>Fills the {r0(gap)} g</Text>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>sized for you</Text>
          </View>
          {fills.map((x) =>
            row(
              x.f,
              <>
                {sizeWords(x.f, x.servings)} · {r0(x.f.cal * x.servings)} cal ·{' '}
                <Text style={{ color: m.color }}>
                  {r0(x.got)} g {m.l.toLowerCase()}
                </Text>
              </>,
              `fill-${x.f.id}`,
              x.servings,
              true,
            ),
          )}
        </View>
      )}

      {!expanded && (
        <Pressable onPress={() => setFull(true)} accessibilityRole="button" feel="none">
          <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, textAlign: 'center' }}>Tap a food to size it · drag one from the tray onto the plate · see all ›</Text>
        </Pressable>
      )}

      {expanded && !q && (
        <View style={{ gap: SPACE.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 }}>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>Browse</Text>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{pantryInMacro} in your pantry</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
            {(
              [
                ['pantry', 'Pantry'],
                ['recent', 'Recent'],
                ['favs', 'Favorites'],
                ...(onAddRecipe ? ([['recipes', 'Recipes']] as const) : []),
                ['all', `All ${m.l.toLowerCase()}`],
              ] as const
            ).map(([id, l]) => {
              const on = tab === id;
              return (
                <Pressable
                  key={id}
                  onPress={() => {
                    haptic('light');
                    setTab(id);
                    setOpen(null);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  style={{ height: 36, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.md, backgroundColor: on ? A.white : k.tile, borderWidth: on ? 0 : 2, borderColor: k.line, justifyContent: 'center' }}
                >
                  <Text style={{ fontSize: SIZE.sm, ...BOLD, color: on ? A.ink : k.white }}>{l}</Text>
                </Pressable>
              );
            })}
          </View>
          {tab === 'recipes' && onAddRecipe ? (
            kitchen.recipes.length === 0 ? (
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, paddingVertical: SPACE.sm }}>No recipes yet. Make one from Plan → Recipes.</Text>
            ) : (
              kitchen.recipes.map((rc) => {
                const t = recipeTotals(rc, kitchen.find).perServing;
                return (
                  <Pressable
                    key={rc.id}
                    onPress={() => onAddRecipe(rc)}
                    accessibilityRole="button"
                    accessibilityLabel={`Log a serving of ${rc.name}`}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line }}
                  >
                    <View style={{ width: 40, height: 40, borderRadius: RADIUS.md, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="book" size={16} color={k.white} strokeWidth={2.2} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }} numberOfLines={1}>
                        {rc.name || 'Untitled recipe'}
                      </Text>
                      <Text style={{ fontSize: SIZE.xs, ...MONO, color: A.muted }} numberOfLines={1}>
                        1 serving · {r0(t.cal)} cal · P {r0(t.p)} · C {r0(t.c)} · F {r0(t.f)}
                      </Text>
                    </View>
                  </Pressable>
                );
              })
            )
          ) : browse.length === 0 ? (
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, paddingVertical: SPACE.sm }}>
              {tab === 'pantry'
                ? `No ${m.l.toLowerCase()} in your pantry. Add some from Plan → Pantry.`
                : tab === 'recent'
                  ? `Nothing in ${m.l.toLowerCase()} logged yet.`
                  : tab === 'favs'
                    ? 'No favorites here yet.'
                    : 'Nothing here.'}
            </Text>
          ) : (
            browse.map((f) =>
              row(
                f,
                <>
                  {sizeWords(f, portionMult(f))} · {r0(f.cal * portionMult(f))} cal ·{' '}
                  <Text style={{ color: m.color }}>
                    {r0(f[macro] * portionMult(f))} g {m.l.toLowerCase()}
                  </Text>
                </>,
                `b-${f.id}`,
                portionMult(f),
              ),
            )
          )}
        </View>
      )}

      {!!q && (
        <View style={{ gap: SPACE.sm }}>
          {matches.length > 0 && <Label text="In DOSR-AI" right={<Text style={{ fontSize: SIZE.xs, ...MONO, color: A.muted }}>{matches.length}</Text>} />}
          {matches.map((f) => row(f, `${sizeWords(f, portionMult(f))} · ${r0(f.cal * portionMult(f))} cal${f.source === 'usda' ? ' · USDA' : ''}`, `q-${f.id}`, portionMult(f)))}
          {q.trim().length >= 2 && (
            <>
              <Label text="Food databases" right={<Text style={{ fontSize: SIZE.xs, ...MONO, color: A.muted }}>{online === 'loading' ? 'searching…' : online === 'error' ? 'offline' : `${found.length}`}</Text>} />
              {online === 'error' && <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Couldn&apos;t reach the food databases. Check your connection.</Text>}
              {online === 'idle' && down.length > 0 && <SourceDown down={down} blocked={blocked} onRetry={() => setRetry((n) => n + 1)} />}
              {found.map((f) => row(f, onlineSub(f), `o-${f.id}`, portionMult(f)))}
              {found.some((f) => f.source === 'off') && (
                <Text style={{ fontSize: SIZE.xs, ...MONO, color: A.muted }}>Packaged-food data partly from Open Food Facts (ODbL).</Text>
              )}
            </>
          )}
          {/* Nothing anywhere: the package's barcode is the way in. */}
          {q.trim().length >= 2 && online !== 'loading' && matches.length === 0 && found.length === 0 && (
            <Pressable
              onPress={() => {
                haptic('light');
                setScan(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Scan the barcode"
              feel="dim"
              style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line }}
            >
              <View style={{ width: 40, height: 40, borderRadius: RADIUS.md, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}>
                <BarcodeIcon color={k.white} size={18} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>Scan the barcode</Text>
                <Text style={{ fontSize: SIZE.xs, ...MONO, color: A.muted }} numberOfLines={1}>
                  nothing matched &quot;{q.trim()}&quot;
                </Text>
              </View>
              <Icon name="chevR" size={14} color={A.muted} strokeWidth={2.6} />
            </Pressable>
          )}
        </View>
      )}

      <View style={{ height: 64 }} />
    </Sheet>
  );
}

/** "1 medium", "½ cup dry", "3 scoops" — the portion in words; grams when there's no portion. */
/** A search row's second line: whose it is, the numbers, and where they come from. */
function onlineSub(f: Food) {
  const who = f.source === 'usda' && !f.branded ? 'generic' : f.brand;
  const per = f.portion ? `${r0(f.cal * portionMult(f))} cal per ${f.portion.label}` : `${r0(f.cal)} cal per 100 g`;
  return `${who} · ${per} · ${f.source === 'off' ? 'Open Food Facts' : 'USDA'}`;
}

/** One source didn't answer: say which, and that the list may be short, never a silent gap. */
function SourceDown({ down, blocked, onRetry }: { down: FoodSourceId[]; blocked: boolean; onRetry: () => void }) {
  const k = useKit();
  // USDA over its hourly limit: retrying can't help until it lifts, so no button, and the line says when.
  const usdaOnlyBlocked = blocked && down.length === 1 && down[0] === 'usda';
  const what = usdaOnlyBlocked
    ? 'USDA is over its hourly limit, so some foods may be missing for up to an hour. Scanning the barcode still works.'
    : `${down.length > 1 ? "The food databases aren't answering" : down[0] === 'off' ? "Open Food Facts isn't answering" : "USDA isn't answering"}, so some foods may be missing. Try again, or scan the barcode.`;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line }}>
      <Text style={{ flex: 1, fontSize: SIZE.sm, ...BOLD, color: k.text }}>{what}</Text>
      {!usdaOnlyBlocked && <Btn label="Try again" onPress={() => { haptic('light'); onRetry(); }} size="sm" />}
    </View>
  );
}

function sizeWords(f: Food, servings: number) {
  const p = portionOf(f);
  if (p) {
    return countLabel(p.label, servings / portionMult(f));
  }
  return amountLabel(f, servings);
}

export function MacroButtons({ value, onChange }: { value: Macro; onChange: (m: Macro) => void }) {
  const k = useKit();
  // The button lights up on the tap; the food list under it (the slow part:
  // a whole screen of rows) re-renders as a transition right after, so the
  // switch never feels stuck (11-09: "slow between fats, carbs and protein").
  const [shown, setShown] = useState(value);
  useEffect(() => setShown(value), [value]);
  return (
    <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
      {MACROS.map((x) => {
        const on = x.k === shown;
        return (
          <Pressable
            key={x.k}
            onPress={() => {
              haptic('light');
              setShown(x.k);
              startTransition(() => onChange(x.k));
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={{
              flex: 1,
              height: 44,
              borderRadius: RADIUS.lg,
              backgroundColor: on ? x.color : k.card,
              borderWidth: on ? 0 : 2,
              borderColor: k.line,
              borderBottomWidth: 4,
              borderBottomColor: on ? shade(x.color) : k.line,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: SPACE.sm,
            }}
          >
            {!on && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: x.color }} />}
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: on ? A.ink : k.white }}>{x.l}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function FoodRow({ food, sub, tag, onPress }: { food: Food; sub: React.ReactNode; tag?: string; onPress: () => void }) {
  const k = useKit();
  const mc = macroOf(dominantMacro(food)).color;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" feel="dim" style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line }}>
      <View style={{ width: 40, height: 40, borderRadius: RADIUS.md, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: mc }} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }} numberOfLines={1}>
          {food.name}
        </Text>
        <Text style={{ fontSize: SIZE.xs, ...MONO, color: A.muted }} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      {tag ? <Tag text="Fills it" color={tag} textColor={A.ink} /> : null}
    </Pressable>
  );
}

/** The food opened in place to size it (canvas "Sheet · size"). */
function SizeCard({
  food,
  servings,
  macro,
  target,
  eaten,
  fillsIt,
  label,
  onChange,
  onCollapse,
  onAdd,
  oneShot,
}: {
  food: Food;
  servings: number;
  macro: Macro;
  target: Totals;
  eaten: Totals;
  fillsIt?: boolean;
  label: string;
  onChange: (servings: number) => void;
  onCollapse: () => void;
  onAdd: (close: boolean) => void;
  oneShot?: boolean;
}) {
  const k = useKit();
  const m = macroOf(macro);
  const g1 = servGrams(food);
  const portion = portionOf(food);
  const pm = portionMult(food);
  const unit = portion ? portion.label.replace(/^1\s+/, '') : food.serv.replace(/^1\s+/, '');
  const grams = g1 ? servings * g1 : null;
  const [custom, setCustom] = useState(false);
  const [typed, setTyped] = useState('');

  const note = food.name.match(/\((.*?)\)/)?.[1];
  const per = portion && g1 ? `per ${unit} ${r0(portion.grams)} g` : g1 && !/^\d+\s*g$/i.test(food.serv) ? `per ${food.serv} ${r0(g1)} g` : g1 ? `per ${r0(g1)} g` : `per ${food.serv}`;
  const sub = [note, per].filter(Boolean).join(' · ');

  const gap = target[macro] - eaten[macro];
  const fillGrams = g1 && food[macro] > 0 && gap > 0 ? ((gap / food[macro]) * g1) : null;
  const max = g1 ? Math.max(200, Math.ceil(((portion?.grams ?? g1) * 2.5) / 50) * 50, fillGrams ? Math.ceil((fillGrams * 1.6) / 50) * 50 : 0) : 0;
  const after = eaten[macro] + food[macro] * servings;
  const over = after - target[macro];
  const others = MACROS.filter((x) => x.k !== macro).sort((a, b) => food[b.k] - food[a.k])[0];

  // Per-100 g rows (USDA, Open Food Facts, lab rows) read as grams; the rest as count × serving.
  const gramsOnly = !portion && !!g1 && /^\d+(?:\.\d+)?\s*g$/i.test(food.serv);
  const quick = [0.5, 1, 2].map((n) => ({ n, s: n * pm, l: gramsOnly ? `${r0(n * (g1 ?? 0))} g` : countLabel(portion?.label ?? food.serv, n) }));

  return (
    <View style={{ gap: SPACE.md, padding: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: m.color }}>
      <Pressable onPress={onCollapse} accessibilityRole="button" accessibilityLabel={`Close ${food.name}`} feel="none" style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
        <View style={{ width: 40, height: 40, borderRadius: RADIUS.md, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: macroOf(dominantMacro(food)).color }} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }} numberOfLines={1}>
            {food.name.replace(/\s*\(.*?\)/g, '')}
          </Text>
          <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }} numberOfLines={1}>
            {sub}
            {food.source === 'usda' ? ' · USDA' : ''}
          </Text>
        </View>
        {fillsIt ? <Tag text="Fills it" color={m.color} textColor={A.ink} /> : null}
      </Pressable>

      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
        {quick.map((x) => {
          const on = !custom && Math.abs(servings - x.s) < 1e-6;
          return (
            <Pressable
              key={x.n}
              onPress={() => {
                haptic('light');
                setCustom(false);
                onChange(x.s);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={{ flex: 1, height: 38, borderRadius: RADIUS.md, backgroundColor: on ? A.white : k.card, borderWidth: on ? 0 : 2, borderColor: k.line, borderBottomWidth: 4, borderBottomColor: on ? A.whiteEdge : k.line, alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACE.xs }}
            >
              <Text style={{ fontSize: SIZE.xs, ...BOLD, color: on ? A.ink : k.white }} numberOfLines={1}>
                {x.l}
              </Text>
            </Pressable>
          );
        })}
        <Pressable
          onPress={() => {
            haptic('light');
            setCustom(true);
            setTyped(grams ? String(r0(grams)) : String(servings));
          }}
          accessibilityRole="button"
          accessibilityState={{ selected: custom }}
          style={{ flex: 1, height: 38, borderRadius: RADIUS.md, backgroundColor: custom ? A.white : k.card, borderWidth: custom ? 0 : 2, borderColor: k.line, borderBottomWidth: 4, borderBottomColor: custom ? A.whiteEdge : k.line, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontSize: SIZE.xs, ...BOLD, color: custom ? A.ink : k.white }}>Custom</Text>
        </Pressable>
      </View>

      {custom && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
          <AppTextInput
            maxLength={8}
            value={typed}
            autoFocus
            onChangeText={(v) => {
              setTyped(v);
              const n = parseNum(v);
              if (n > 0) onChange(g1 ? n / g1 : n);
            }}
            keyboardType="decimal-pad"
            accessibilityLabel={g1 ? 'Grams' : 'Servings'}
            style={{ flex: 1, height: 42, borderRadius: RADIUS.md, backgroundColor: k.card, borderWidth: 2, borderColor: k.accent, color: k.white, fontSize: SIZE.md, paddingHorizontal: SPACE.md, ...MONO }}
          />
          <Text style={{ fontSize: SIZE.sm, ...MONO, color: A.muted }}>{g1 ? 'g' : `× ${food.serv}`}</Text>
        </View>
      )}

      {g1 ? (
        <View style={{ gap: SPACE.sm }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Text style={{ fontSize: SIZE.xl, ...MONO, color: k.white, letterSpacing: -0.6 }}>
              {r0(grams!)}
              <Text style={{ fontSize: SIZE.sm, color: A.muted, ...BOLD }}> g</Text>
            </Text>
            <Text style={{ fontSize: SIZE.xs, ...MONO, color: A.muted }}>
              {r0(food.cal * servings)} cal · <Text style={{ color: m.color }}>{r0(food[macro] * servings)} g {m.l.toLowerCase()}</Text> · {r0(food[others.k] * servings)} g {others.l.toLowerCase()}
            </Text>
          </View>
          <GramSlider
            grams={grams!}
            max={max}
            fill={fillGrams}
            color={m.color}
            onChange={(g) => {
              setCustom(false);
              onChange(Math.max(1, g) / g1);
            }}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>0 g</Text>
            {fillGrams && fillGrams <= max ? <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>| {r0(fillGrams)} g fills it exactly</Text> : <View />}
            <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>{max} g</Text>
          </View>
        </View>
      ) : (
        <Text style={{ fontSize: SIZE.xs, ...MONO, color: A.muted }}>
          {r0(food.cal * servings)} cal · <Text style={{ color: m.color }}>{r0(food[macro] * servings)} g {m.l.toLowerCase()}</Text>
        </Text>
      )}

      {target[macro] > 0 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: SPACE.md, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: k.card }}>
          <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{m.l} after this</Text>
          <Text style={{ fontSize: SIZE.sm, ...MONO, color: m.color }}>
            {r0(after)}
            <Text style={{ color: A.muted }}> / {r0(target[macro])} g</Text>
            {over > 2 ? <Text style={{ color: A.amber }}> · {r0(over)} g over</Text> : over >= -2 ? <Text style={{ color: A.muted }}> · fills it</Text> : <Text style={{ color: A.muted }}> · {r0(-over)} g to go</Text>}
          </Text>
        </View>
      )}

      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
        <Btn label={label} onPress={() => onAdd(false)} kind="color" color={m.color} size="lg" flex={1} disabled={!(servings > 0)} />
        {!oneShot && <IconBtn label="Add and go back to the plate" onPress={() => onAdd(true)} size={46}>
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={k.white} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M12 5v14M5 12l7-7 7 7" />
          </Svg>
        </IconBtn>}
      </View>
    </View>
  );
}


/** The gram slider: macro-coloured fill, white knob, a muted tick where the food fills the macro exactly. */
function GramSlider({ grams, max, fill, color, onChange }: { grams: number; max: number; fill: number | null; color: string; onChange: (g: number) => void }) {
  const k = useKit();
  const width = useRef(1);
  const startG = useRef(grams);
  const gRef = useRef(grams);
  gRef.current = grams;
  // The parent passes a fresh onChange every render. Read it (and max) through
  // refs so the PanResponder is built ONCE: rebuilding it mid-drag reset the
  // gesture each frame, which is why the slider "fought you" (11-08).
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const maxRef = useRef(max);
  maxRef.current = max;
  const step = max > 400 ? 10 : 5;
  const snap = (g: number) => {
    const m = maxRef.current;
    const st = m > 400 ? 10 : 5;
    return Math.min(m, Math.max(0, Math.round(g / st) * st));
  };
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        // Hold the gesture: the sheet's ScrollView must not take it over.
        onShouldBlockNativeResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          const g = snap((e.nativeEvent.locationX / width.current) * maxRef.current);
          startG.current = g;
          if (g !== gRef.current) onChangeRef.current(g);
        },
        onPanResponderMove: (_e, s) => {
          const g = snap(startG.current + (s.dx / width.current) * maxRef.current);
          if (g !== gRef.current) {
            gRef.current = g;
            haptic('tick');
            onChangeRef.current(g);
          }
        },
      }),
    [],
  );
  const pct = Math.min(1, grams / max);
  return (
    <View
      {...pan.panHandlers}
      onLayout={(e: LayoutChangeEvent) => (width.current = e.nativeEvent.layout.width || 1)}
      accessibilityRole="adjustable"
      accessibilityLabel={`${Math.round(grams)} grams`}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onChange(snap(grams + (e.nativeEvent.actionName === 'increment' ? step : -step)))}
      style={{ height: 30, justifyContent: 'center' }}
    >
      <View style={{ height: 18, borderRadius: RADIUS.pill, backgroundColor: k.card, borderWidth: 2, borderColor: k.line }}>
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct * 100}%`, borderRadius: RADIUS.pill, backgroundColor: color }} />
        <View style={{ position: 'absolute', left: 0, top: 0, width: `${pct * 100}%`, height: 3, borderTopLeftRadius: RADIUS.pill, borderTopRightRadius: RADIUS.pill, backgroundColor: 'rgba(255,255,255,0.25)' }} />
        {fill && fill <= max ? <View style={{ position: 'absolute', left: `${(fill / max) * 100}%`, top: -3, width: 2, height: 20, marginLeft: -1, backgroundColor: A.muted, borderRadius: 1 }} /> : null}
        <View pointerEvents="none" style={{ position: 'absolute', left: `${pct * 100}%`, top: -8, width: 26, height: 26, marginLeft: -13 /* own geometry: centres the 26 px knob */, borderRadius: RADIUS.pill, backgroundColor: A.white, borderWidth: 3, borderColor: A.ink }} />
      </View>
    </View>
  );
}

function BarcodeIcon({ color, size = 26 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round">
      <Path d="M4 7V5a1 1 0 011-1h2M17 4h2a1 1 0 011 1v2M20 17v2a1 1 0 01-1 1h-2M7 20H5a1 1 0 01-1-1v-2M8 9v6M12 9v6M16 9v6" />
    </Svg>
  );
}

/** Live camera scan plus a typed-number fallback. Hands back the looked-up food. */
function Scanner({
  onBack,
  onSearch,
  onFound,
  onAddFromLabel,
  resume = '',
  resumeError = '',
}: {
  onBack: () => void;
  onSearch: () => void;
  onFound: (food: Food) => void;
  /** The code, and the line it was missed with (kept for the way back). */
  onAddFromLabel: (code: string, why: string) => void;
  resume?: string;
  resumeError?: string;
}) {
  const k = useKit();
  // Their own foods first: a barcode they added from the label (or scanned before) is found offline.
  const { nutritionCustomFoods } = useAppData();
  const [permission, requestPermission] = useCameraPermissions();
  // Back from the label form (resume): the same code, its "not found" line, and the camera ignores it.
  const [code, setCode] = useState(resume);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(resume ? resumeError || `${resume} isn't in the food databases yet.` : '');
  // The last code wasn't in the database: offer the name search right under it.
  const [notFound, setNotFound] = useState(!!resume);
  // onBarcodeScanned fires on every frame; one read at a time.
  const lock = useRef(false);
  // A code the database didn't have: the camera ignores it while it stays in view, instead of
  // buzzing and erroring again every 1.2 s (C3 #34). A different code, or typing, still works.
  const missed = useRef(resume);

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
  }, [permission, requestPermission]);

  const look = async (raw: string, fromCamera = false) => {
    const digits = raw.replace(/\D/g, '');
    if (!isBarcode(digits)) {
      setError('Barcodes are 8 to 14 digits. That one looks off.');
      setNotFound(false); // "Add it from the label" belongs to a real miss, not a mistyped number
      setTimeout(() => (lock.current = false), 1200);
      return;
    }
    setBusy(true);
    setError('');
    setNotFound(false);
    const own = ownFoodForBarcode(nutritionCustomFoods, digits);
    if (own) {
      if (fromCamera) haptic('success');
      setBusy(false);
      setTimeout(() => (lock.current = false), 1200);
      onFound(own);
      return;
    }
    try {
      const { food, down } = await lookupBarcode(digits);
      if (food) {
        if (fromCamera) haptic('success'); // the buzz means "found", not just "read"
        onFound(food);
      } else {
        missed.current = digits;
        setError(
          down
            ? `${digits} wasn't found, but one food database isn't answering. Try again in a minute, or add it from the label.`
            : `${digits} isn't in the food databases yet.`,
        );
        setNotFound(true);
      }
    } catch {
      setError("Couldn't reach the food database. Check your connection.");
    } finally {
      setBusy(false);
      setTimeout(() => (lock.current = false), 1200);
    }
  };

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
        <IconBtn name="chevL" label="Back to foods" onPress={onBack} iconSize={16} />
        <Text style={{ flex: 1, fontSize: SIZE.xl, ...BOLD, color: k.white, letterSpacing: -0.6 }}>Scan a barcode</Text>
      </View>
      {permission?.granted ? (
        <View style={{ height: 240, borderRadius: RADIUS.lg, overflow: 'hidden', borderWidth: 2, borderColor: k.line, backgroundColor: '#000' }}>
          <CameraView
            style={{ flex: 1 }}
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39'] }}
            onBarcodeScanned={(r) => {
              if (lock.current || r.data.replace(/\D/g, '') === missed.current) return;
              lock.current = true;
              setCode(r.data);
              void look(r.data, true);
            }}
          />
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: '72%', height: 90, borderWidth: 3, borderColor: 'rgba(255,255,255,0.85)', borderRadius: RADIUS.lg }} />
          </View>
          {busy && (
            <View style={{ position: 'absolute', bottom: 10, alignSelf: 'center', paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm, borderRadius: RADIUS.md, backgroundColor: SCRIM }}>
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: C.white }}>Looking it up…</Text>
            </View>
          )}
        </View>
      ) : (
        <View style={{ padding: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile, gap: SPACE.md }}>
          <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.text }}>
            {permission && !permission.canAskAgain
              ? 'Camera access is off. Turn it on for DOSR-AI in your phone Settings, or type the number below.'
              : 'DOSR-AI needs the camera to read barcodes.'}
          </Text>
          {permission?.canAskAgain !== false && <Btn label="Allow camera" onPress={() => void requestPermission()} kind="primary" size="lg" />}
        </View>
      )}
      <Label text="Or type the number" />
      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
        <AppTextInput
          maxLength={14}
          value={code}
          onChangeText={(v) => {
            setCode(v);
            setError('');
            setNotFound(false);
          }}
          placeholder="8 to 14 digits"
          placeholderTextColor={A.muted}
          keyboardType="number-pad"
          accessibilityLabel="Barcode number"
          style={{ flex: 1, height: 46, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: code ? k.accent : k.line, color: k.white, fontSize: SIZE.md, paddingHorizontal: SPACE.md, ...MONO }}
        />
        <Btn label={busy ? '…' : 'Look up'} onPress={() => void look(code)} disabled={!code.trim() || busy} kind="primary" size="lg" style={{ width: 110 }} />
      </View>
      {!!error && <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.red }}>{error}</Text>}
      {notFound && (
        <>
          <Btn label="Add it from the label" onPress={() => { haptic('light'); onAddFromLabel(missed.current, error); }} kind="primary" size="lg" left={<BarcodeIcon color={k.onAccent} size={18} />} />
          <Btn label="Search by name" onPress={onSearch} left={<Icon name="search" size={16} color={k.white} strokeWidth={2.6} />} size="lg" />
        </>
      )}
    </>
  );
}
