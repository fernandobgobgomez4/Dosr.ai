// Quick log, the one food logger (lab "One logger per pillar", 12-06): what used to be
// three (Home's lite sheet, the full Quick log screen, the old Plate's quick log) is this
// one sheet, built to Alex's "Quick log" artboard (QuickLog.dc.html): the meal chips,
// the big text box with "the line" under it (B5, 12-08), the three input modes (snap ·
// say · scan), the Recent row (tap to add, favourites starred), the parsed items with
// their stickers and tags, the "after this" tile, Log. Every food entry point opens it on the
// right meal: Hand Q card, Next up, FocusCard, the Food page, Fill, All meals, the
// Blade and the lesson (through app/more/quick-log.tsx).
// Matching runs on the phone (lib/quickParse.ts). Snap it sends a photo to the AI, which
// only NAMES the foods and guesses grams; that comes back as a line of text and goes
// through the same matcher, so the user sees and fixes it like anything typed. A scan ADDS the
// food to the list, keeping what's typed. Say it (11-10): the mic dictates into the box (lib/voice.ts).
// Once the card is open you stay in it (Fernando + Alex, 12-26): the camera, the scanner, the label
// form and the swap are views inside this card (`panel`), never a sheet over it. X or Android's back
// inside one goes back to the list; everything typed lives here, above them, so nothing is lost.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Linking, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { ShutterLoader } from '../ShutterLoader';
import { A, BOLD, Btn, MONO, NoteBox, Tag, round, useKit } from './kit';
import { Sticker, stickerFor } from './plate';
import { FoodSheet } from './FoodSheet';
import { ScanView, SnapView } from './CardCamera';
import { LabelFoodForm } from './LabelFoodForm';
import { amountLabel, stepOf } from './amount';
import { VoiceButton, VoiceStatus } from './VoiceButton';
import { QuadCard } from '../home/QuadCard';
import { currentMeal } from '../home/HandSheets';
import { UsualCard, UsualEmpty } from './UsualCard';
import { PlannedCard } from './PlannedCard';
import { MealRail } from './MealRail';
import { FoodLine, type LineFood } from './FoodLine';
import { RowAlternates, type Alt } from './RowAlternates';
import { useWinFeedback } from '../winFeedback';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { useLogOpened } from '../../lib/analytics';
import { aiFail, fromPlanned, logSized, photoToText } from '../../lib/nutritionAi';
import { useFoodAiAsk } from '../../lib/foodAiConsent';
import { FoodAiConsent } from './FoodAiConsent';
import { foodCheck } from '../../lib/foodCheck';
import { haptic } from '../../lib/haptics';
import { parseLocalDate } from '../../lib/dates';
import { useFoodSetup, useLiftSessions, useFoodLogs } from '../../lib/AppDataContext';
import { useKitchen } from '../../lib/kitchen';
import { FOOD_DB, portionMult, type Food } from '../../lib/foods';
import { alternatesFor, matchLabel } from '../../lib/alternates';
import { usualFor, usualMissing } from '../../lib/usuals';
import { parseQuickLog, saidMore, sizeFor, type Parsed } from '../../lib/quickParse';
import { NO_CHUNKS, SETTLE_MS, chunkTexts, endsFinished, isSettled, stepChunks, type Chunks } from '../../lib/quickLine';
import { searchFoods } from '../../lib/foodSearch';
import { useDictation } from '../../lib/voice';
import { DEFAULT_MEALS, MACROS, ZERO, type Macro, type Totals, addTotals, dominantMacro, mealsForDay, toMinutes, totalsOf, useNutrition, type MealState } from '../../lib/nutritionPlan';
import { fonts, RADIUS, SPACE, SIZE, TEXT_SCALE_CAP } from '../../lib/theme';
import { AppTextInput } from '../Input';
import { plateOf } from '../home/HandFaces';

// The sheet opens on the macro you're behind on, the one it lights in food amber (E21).
function behindMacro(eaten?: Totals, target?: Totals): Macro {
  const b = eaten && target ? plateOf(eaten, target)?.behind : null;
  return b ? (b.k.toLowerCase() as Macro) : 'p';
}

// Items added from the scanner or the Recent row sit after the parsed chunks, keyed from 1000 up so
// the per-index edits apply to both the same way. Each one keeps its own number for life, so
// taking one off never shifts another's edits.
const EXTRA_BASE = 1000;
const RECENT_CHIPS = 12;

type Item = Parsed & { i: number; pending?: boolean; fromDb?: boolean };

// Quick log asks the same food database as the Food page (searchFoods) for every item the phone
// isn't sure of, or that names a brand: "fairlife 2% milk" was Whole Milk here while the Food page
// listed every Fairlife (12-07). One answer per phrase per app session; a failure isn't kept, so the
// next keystroke tries again. null = the database had nothing.
const dbTop = new Map<string, Food | null>();
const dbAsking = new Map<string, Promise<Food | null>>();
function askDb(phrase: string): Promise<Food | null> {
  const key = phrase.toLowerCase();
  const asking = dbAsking.get(key);
  if (asking) return asking;
  const p = searchFoods(key)
    .then((r) => {
      const top = r.foods[0] ?? null;
      // Kept only when every source answered: an empty answer from a half-down search tries again.
      if (top || !r.down.length) dbTop.set(key, top);
      return top;
    })
    .finally(() => dbAsking.delete(key));
  dbAsking.set(key, p);
  return p;
}
/** The row's source tag: only on database rows (the built-in list has no tag, as on the Food page). */
const sourceTag = (f: Food) => (f.id.startsWith('off_') || f.source === 'off' ? 'Open Food Facts' : f.id.startsWith('usda_') ? 'USDA' : null);
type Extra = { n: number; food: Food; servings: number };
/** A row's edit on top of the parse. `stepped` = sized by hand (+/− or a pick in search): only then does a
 *  swap carry the portion count; until then every swap measures what was said ("200 g") on the new food. */
type Edit = Partial<Parsed> & { stepped?: boolean };

// ── The artboard's own icons (Icon has none of these shapes) ─────────────────
function SnapIcon({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round">
      <Path d="M4 7V5a1 1 0 011-1h2M17 4h2a1 1 0 011 1v2M20 17v2a1 1 0 01-1 1h-2M7 20H5a1 1 0 01-1-1v-2" />
      <Circle cx={12} cy={12} r={3.5} />
    </Svg>
  );
}
function ScanIcon({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round">
      <Path d="M4 7V5a1 1 0 011-1h2M17 4h2a1 1 0 011 1v2M20 17v2a1 1 0 01-1 1h-2M7 20H5a1 1 0 01-1-1v-2M8 9v6M12 9v6M16 9v6" />
    </Svg>
  );
}
/** The 54 px square mode button (snap, scan): card fill, 2 px border, 5 px bottom edge, 18 px radius. */
function ModeSquare({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  const k = useKit();
  return (
    <Pressable
      onPress={() => {
        haptic('light');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ width: 54, height: 54, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, borderBottomWidth: 5, alignItems: 'center', justifyContent: 'center' }}
    >
      {children}
    </Pressable>
  );
}

/**
 * `meal` opens on that plan meal (else the one that's up now); `date` logs into a past day.
 * `above` is Home's played card, drawn lifted over the shade.
 * No keyboard on open, from any entry point (Fernando 12-06): the Recent row stays in view.
 */
/** Common foods by meal, for someone who hasn't logged any yet (FOOD_DB ids). */
const STARTERS: Record<string, string[]> = { breakfast: ['f6', 'f147', 'f30', 'f8', 'f33', 'f10'], lunch: ['f1', 'f20', 'f13', 'f35', 'f34', 'f9'], dinner: ['f4', 'f20', 'f3', 'f35', 'f1', 'f21'], snack: ['f10', 'f30', 'f8', 'f9', 'f33', 'f34'] };

export function QuickLogSheet({
  onClose,
  date,
  meal: mealParam,
  above,
  inFlow = false,
}: {
  onClose: () => void;
  date?: string;
  meal?: string;
  above?: React.ReactNode;
  /** Opened inside a flow that must not be left (onboarding's first log, E3): no links to other screens. */
  inFlow?: boolean;
}) {
  useLogOpened('food');
  const k = useKit();
  const win = useWinFeedback();
  const n = useNutrition(date || undefined);
  const { nutritionCustomFoods } = useFoodSetup();
  const { nutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  const kitchen = useKitchen();
  const { isPro, presentPaywall } = useRevenueCat();

  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  // The meal you picked, else the one that's up now (follows the plan once it loads).
  const [picked, setMeal] = useState<string | undefined>(mealParam);
  // Every meal turned off in the plan (E8): Log used to do nothing. It goes on the plan's meal for this
  // time by the same clock rule, off or not (the defaults' if the plan has none), never a silent no-op.
  // That day's meals (pre/post at the session's times), in time order, as useNutrition gives `meals`.
  const offMeal = n.meals.length
    ? undefined
    : currentMeal(
        (n.plan.meals.length ? mealsForDay(n.plan, n.date, liftSessions.some((s) => s.date === n.date)) : DEFAULT_MEALS)
          .slice()
          .sort((a, b) => toMinutes(a.time) - toMinutes(b.time))
          .map((m) => ({ ...m, target: ZERO, eaten: ZERO, items: [], status: 'later' as const })),
        n.isToday,
      )?.id;
  const meal = picked && n.meals.some((m) => m.id === picked) ? picked : currentMeal(n.meals, n.isToday)?.id ?? offMeal;
  // Edits on top of the parse, keyed by the chunk's position (null = removed).
  const [edits, setEdits] = useState<Record<number, Edit | null>>({});
  // The row showing its alternates (1.0.9, part 4): one at a time, tap again to fold it. Keyed by the
  // row's position like edits, so new text or a removed row folds it rather than opening another.
  const [openRow, setOpenRow] = useState<number | null>(null);
  // New text: carry each pick over to the same item in the new parse (audit 11-18), matched by
  // the chunk's own words (first unused copy, in order), instead of wiping every swap and serving on
  // each keystroke. A chunk whose words changed starts fresh; scanned and Recent extras are kept as is.
  const textNow = useRef(text);
  // The last parse, reused: a keystroke parses the new text once, not three times (C3 #14).
  const lastParse = useRef<{ text: string; foods: typeof nutritionCustomFoods; out: Parsed[] } | null>(null);
  const parseOnce = (t: string) => {
    const c = lastParse.current;
    if (c && c.text === t && c.foods === nutritionCustomFoods) return c.out;
    const out = parseQuickLog(t, nutritionCustomFoods);
    lastParse.current = { text: t, foods: nutritionCustomFoods, out };
    return out;
  };
  // The line's chunks (B5): ids that follow each chunk through edits, and which have settled (lib/quickLine.ts).
  const [chunks, setChunks] = useState<Chunks>(NO_CHUNKS);
  const setTextKeep = (next: string) => {
    const prevText = textNow.current;
    const before = chunkTexts(parseOnce(prevText));
    const after = chunkTexts(parseOnce(next));
    textNow.current = next;
    setText(next);
    setOpenRow(null);
    // A keystroke settles only chunks it finished (a separator after them) and didn't land in; a space never does.
    // The probe parse asks the splitter itself whether the text ends on a separator.
    const finished = endsFinished(next, (t) => parseQuickLog(t, nutritionCustomFoods), after.length);
    setChunks((c) => stepChunks(c, prevText, next, after, 'type', finished));
    setEdits((prev) => {
      const out: Record<number, Edit | null> = {};
      const used = new Set<number>();
      for (const [key, v] of Object.entries(prev)) {
        const i = Number(key);
        if (i >= EXTRA_BASE) {
          out[i] = v;
          continue;
        }
        const words = before[i];
        if (words == null) continue;
        // Edits come in index order, so the first unused copy keeps "egg, egg" picks in order.
        const j = after.findIndex((w, idx) => w === words && !used.has(idx));
        if (j >= 0) {
          used.add(j);
          out[j] = v;
        }
      }
      return out;
    });
  };
  // Foods the scanner or the Recent row added, after the typed ones.
  const [extras, setExtras] = useState<Extra[]>([]);
  const extraN = useRef(0);
  const addExtra = (food: Food, servings: number) => {
    const no = extraN.current++;
    setExtras((xs) => [...xs, { n: no, food, servings }]);
  };

  // Recent row (11-11): favourites first, then what you logged last, each at the amount you had
  // last time. Tapping one adds it to the list below; Log saves.
  const recentRow = useMemo(() => {
    const lastServings = new Map<string, number>();
    for (const l of nutritionLogs) if (l.servings > 0) lastServings.set(l.foodId, l.servings);
    const byId = new Map(n.recentFoods.map((f) => [f.id, f]));
    const favs = n.favorites.map((id) => byId.get(id)).filter((f): f is NonNullable<typeof f> => !!f);
    const seen = new Set<string>();
    return [...favs, ...n.recentFoods]
      .filter((f) => (seen.has(f.id) ? false : (seen.add(f.id), true)))
      .slice(0, RECENT_CHIPS)
      .map((food) => ({ food, servings: lastServings.get(food.id) ?? 1, fav: n.favorites.includes(food.id) }));
  }, [nutritionLogs, n.recentFoods, n.favorites]);

  // Your usual for the meal being logged (1.0.9, part 3): same foods 3+ days in 14, one tap logs it.
  // Only the foods not already in this meal today get logged; all of them there = the card is gone.
  // One you set yourself (per meal) wins over the one found in your logs.
  const setUsuals = n.plan.usuals;
  const [settingUsual, setSettingUsual] = useState(false);
  const { findFood } = n;
  const usual = useMemo(() => {
    const own = (meal ? setUsuals?.[meal] ?? [] : []).flatMap((x) => { const food = findFood(x.foodId); return food ? [{ food, servings: x.servings }] : []; });
    const u = own.length ? { items: own, days: 0, last: n.date } : usualFor(meal, n.date, nutritionLogs, findFood);
    const rest = u && meal ? usualMissing(u, meal, n.date, nutritionLogs) : [];
    return u && rest.length ? { u, rest } : null;
  }, [meal, n.date, nutritionLogs, findFood, setUsuals]);
  const hasUsual = !!meal && ((setUsuals?.[meal] ?? []).some((x) => findFood(x.foodId)) || !!usualFor(meal, n.date, nutritionLogs, n.findFood));

  // What the card shows: the list, or one of its own views (a number = the row being swapped).
  const foodAi = useFoodAiAsk();
  const [at, setPanel] = useState<'scan' | 'snap' | 'label' | number | null>(null);
  const panel = at === 'snap' && !foodAi.available ? null : at; // no photo view signed out, however it was opened (D8)
  useEffect(() => { if (!foodAi.available) setPanel((p) => (p === 'snap' ? null : p)); }, [foodAi.available]); // the camera never reopens on its own
  const [missed, setMissed] = useState(''); // the barcode the label form is for
  const closePanel = () => setPanel(null);
  const listAt = useRef(0); // where the list was, for the way back
  const openPanel = (p: 'scan' | 'snap' | number) => {
    Keyboard.dismiss();
    if (voice.listening) voice.stop();
    setPanel(p);
  };

  const [snap, setSnap] = useState<'idle' | 'busy' | { error: string; paywall?: boolean; settings?: boolean } | 'done'>('idle');
  // Say it: what you say lands in the box after anything already typed, live, and parses like typing.
  const voice = useDictation((t) => {
    setTextKeep(t.slice(0, 1000));
  });

  // The picture being read stays in the camera's box until its foods are in the text.
  const [photo, setPhoto] = useState<string | null>(null);
  const reading = useRef(false);
  const readPhoto = async (uri: string) => {
    if (reading.current) return; // one photo at a time, however it came in
    reading.current = true;
    setSnap('busy');
    setPhoto(uri);
    try {
      // 1024 px wide is plenty to tell rice from quinoa, and keeps the upload small.
      const small = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: 1024 } }], {
        compress: 0.7,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      });
      const r = await photoToText(foodAi.uid, small.base64 ?? '', 'image/jpeg');
      if (!r.ok) {
        const f = aiFail(r.reason, isPro);
        setSnap({ error: f.text, paywall: f.paywall });
        return;
      }
      if (!r.data) {
        setSnap({ error: "Couldn't spot any food in that photo. Try again closer up, or type it." });
        return;
      }
      haptic('success');
      setTextKeep(textNow.current.trim() ? `${textNow.current.trim()}, ${r.data}` : r.data);
      setSnap('done');
    } catch {
      setSnap({ error: 'Something went wrong with that photo. Try again, or type it.' });
    } finally {
      reading.current = false;
      setPhoto(null);
      // Back to the list, unless they already left the camera for something else.
      setPanel((p) => (p === 'snap' ? null : p));
    }
  };
  // The phone's own photo picker opens as itself.
  const picking = useRef(false);
  const pickPhoto = async () => {
    if (picking.current) return;
    picking.current = true;
    try {
      if (!(await ImagePicker.requestMediaLibraryPermissionsAsync()).granted) {
        setSnap({ error: "DOSR-AI can't reach your photos. Turn access on in Settings, or type it.", settings: true });
        setPanel(null);
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({ quality: 0.7, mediaTypes: ['images'] });
      if (!res.canceled && res.assets?.[0]) void readPhoto(res.assets[0].uri);
    } catch {
      setSnap({ error: 'Something went wrong with that photo. Try again, or type it.' });
      setPanel(null);
    } finally {
      picking.current = false;
    }
  };
  const snapIt = () => {
    if (snap === 'busy') return; // one photo at a time
    // A new try starts clean: an old "can't reach your photos" goes once access is back.
    setSnap((s) => (typeof s === 'object' ? 'idle' : s));
    openPanel('snap');
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps -- parseOnce reads the same two inputs
  const parsed = useMemo(() => parseOnce(text), [text, nutritionCustomFoods]);
  // The database's top row per phrase, for items the phone isn't sure of. The phone's guess shows
  // first; the database row takes its place when it lands (same row, same height: nothing jumps).
  // All items ask at once, after a typing pause.
  const [db, setDb] = useState<Record<string, Food | null>>({});
  useEffect(() => {
    const ask = [...new Set(parsed.filter((p) => !p.strong && (p.phrase ?? '').replace(/[^a-z]/gi, '').length >= 2).map((p) => p.phrase!.toLowerCase()))];
    const known = ask.filter((ph) => dbTop.has(ph));
    if (known.length) setDb((d) => ({ ...d, ...Object.fromEntries(known.map((ph) => [ph, dbTop.get(ph) ?? null])) }));
    const need = ask.filter((ph) => !dbTop.has(ph));
    if (!need.length) return;
    let live = true;
    const timer = setTimeout(() => {
      for (const ph of need)
        askDb(ph)
          .then((top) => live && setDb((d) => ({ ...d, [ph]: top })))
          .catch(() => live && setDb((d) => ({ ...d, [ph]: null })));
    }, 600);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [parsed]);
  const withDb = (p: Parsed): Parsed & { pending?: boolean; fromDb?: boolean } => {
    if (p.strong || !p.phrase || p.phrase.replace(/[^a-z]/gi, '').length < 2) return p;
    const key = p.phrase.toLowerCase();
    if (!(key in db)) return { ...p, pending: true };
    const top = db[key];
    if (!top) return p;
    const size = sizeFor(top, p.qty, p.unit);
    // Said words the row doesn't cover keep it "check this": a doubtful swap never looks certain.
    const said = p.phrase.split(" ").filter((w) => w && w !== "and");
    return { ...p, food: top, servings: size.servings, guessedSize: size.guessedSize, unsure: saidMore(said, top), fromDb: true };
  };
  const items: Item[] = [
    ...parsed.map((p, i) => ({ p: withDb(p), i })),
    ...extras.map((e) => ({ p: { text: e.food.name, food: e.food, servings: e.servings, guessedSize: false } as Parsed, i: EXTRA_BASE + e.n })),
  ]
    .map(({ p, i }) => (edits[i] === null ? null : { ...p, ...(edits[i] ?? {}), i }))
    .filter((x): x is Item => !!x);
  const matched = items.filter((x) => x.food && x.servings > 0);

  // The line (B5). After SETTLE_MS without a keystroke every chunk settles (a space restarts the wait too).
  useEffect(() => {
    const t = setTimeout(() => setChunks((c) => stepChunks(c, text, text, chunkTexts(parseOnce(text)), 'idle', false)), SETTLE_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- parseOnce reads the same two inputs
  }, [text, nutritionCustomFoods]);
  // A typed food is on the line once its chunk has settled and the database has answered for it (the
  // phone's guess never flashes up before the database's row). Until then the chunk keeps whatever it
  // showed last, so a correction replaces it in place and nothing else moves. Recent and scanned foods
  // are on it straight away. Keys: a typed food's chunk id (it survives deleting the chunks before it,
  // so an unchanged food never pops again), an added food's own number: stable for life (rule 10).
  const lineKey = (x: Item) => (x.i >= EXTRA_BASE ? `x${x.i}` : chunks.ids[x.i] !== undefined ? `c${chunks.ids[x.i]}` : `p${x.i}`);
  const settledNow = (x: Item) => x.i >= EXTRA_BASE || (chunks.texts[x.i] === parsed[x.i]?.text.toLowerCase() && isSettled(chunks, x.i) && (!x.pending || !!edits[x.i])); // a hand pick doesn't wait for the database
  const [line, setLine] = useState<LineFood[]>([]);
  // What each row would put on the line now: its food, nothing (no match), or "hold" (not settled yet).
  const lineSig = JSON.stringify(
    items.map((x): [string, LineFood | null | 'hold'] => {
      const key = lineKey(x);
      if (!settledNow(x)) return [key, 'hold'];
      return [key, x.food && x.servings > 0 ? { key, name: x.food.name, cal: Math.round(totalsOf(x.food, x.servings).cal) } : null];
    }),
  );
  useEffect(() => {
    const now = JSON.parse(lineSig) as [string, LineFood | null | 'hold'][];
    setLine((prev) => {
      const held = new Map(prev.map((f) => [f.key, f]));
      const next: LineFood[] = [];
      for (const [key, f] of now) {
        const show = f === 'hold' ? held.get(key) : f;
        if (show) next.push(show);
      }
      const same = next.length === prev.length && next.every((f, i) => f.key === prev[i].key && f.name === prev[i].name && f.cal === prev[i].cal);
      return same ? prev : next;
    });
  }, [lineSig]);
  const onList = new Set(items.filter((x) => x.i >= EXTRA_BASE && x.food).map((x) => x.food!.id));
  const target: MealState | undefined = n.meals.find((m) => m.id === meal);
  const after = matched.reduce((s, x) => addTotals(s, totalsOf(x.food!, x.servings)), target?.eaten ?? ZERO);
  const fit = target && target.target.cal > 0 ? after.cal / target.target.cal : 1;
  const verdict = fit > 1.1 ? { text: 'Over', color: A.amber } : fit < 0.9 ? { text: 'Under', color: A.gray } : { text: 'On target', color: k.accent };

  const step = (x: Item, dir: 1 | -1) => {
    const s = stepOf(x.food!);
    const next = x.servings + dir * s;
    // Stepping below half a portion takes the item off the list (the plate does the same).
    if (next < s * 0.5) {
      setEdits((e) => ({ ...e, [x.i]: null }));
      setOpenRow((o) => (o === x.i ? null : o));
    }
    // The food goes with the step, so an item sized by hand stops following a late database answer.
    else setEdits((e) => ({ ...e, [x.i]: { ...(e[x.i] ?? {}), food: x.food, unsure: x.unsure, servings: next, guessedSize: false, stepped: true } }));
  };

  const logged = useRef(false);
  const { height: winH } = useWindowDimensions(); // a short phone shows two recent foods, not four
  // Changing a usual whose foods are partly in this meal already: those are saved with it, not logged twice.
  const inMeal = new Set(settingUsual ? target?.items.map((x) => x.log.foodId) : []);
  const toLog = matched.filter((x) => !inMeal.has(x.food!.id));
  const logAll = () => {
    if (!meal || !matched.length || logged.current) return;
    logged.current = true;
    for (const x of toLog) n.addFood(x.food!, meal, x.servings);
    if (settingUsual) n.saveUsual(meal, matched.map((x) => ({ foodId: x.food!.id, servings: x.servings })));
    win.small({ title: settingUsual ? (toLog.length ? 'Your usual, saved and logged' : 'Your usual, saved') : `${matched.length} logged`, body: target ? `on ${target.label.toLowerCase()}` : undefined, icon: 'flame' });
    onClose();
  };
  // T1 (12-10): today's planned meal (Plan the week) for the meal being logged, until that meal has food.
  // It leads the sheet; with a plan showing, the usual steps back (one suggestion, not two).
  const planned = n.isToday && meal && target && target.items.length === 0 ? fromPlanned(kitchen.planned[n.date]?.[meal] ?? [], kitchen.find, kitchen.recipes) : [];
  const logPlanned = () => {
    if (!meal || !planned.length || logged.current) return;
    logged.current = true;
    logSized(planned, meal, n.addFood, kitchen.find);
    win.small({ title: `${target?.label ?? 'Your meal'} logged`, body: 'from your week plan', icon: 'flame' });
    onClose();
  };
  // The usual goes in through the same save as Log, one addFood per food: totals and sync see it the same.
  const logUsual = () => {
    if (!meal || !usual || logged.current) return;
    logged.current = true;
    for (const x of usual.rest) n.addFood(x.food, meal, x.servings);
    win.small({ title: usual.rest.length < usual.u.items.length ? 'The rest of your usual, logged' : 'Your usual, logged', body: target ? `on ${target.label.toLowerCase()}` : undefined, icon: 'flame' });
    onClose();
  };
  // A swap keeps the amount the row shows now. A typed row nobody stepped keeps what was said
  // ("200 g", "2 slices") measured on the new food, through any number of swaps (a swap is not a
  // step: 200 g chicken → Thigh → Drumstick stays 200 g); anything else keeps its portion count
  // (3 eggs stepped by hand = 3 of the new one, a Recent chip's 2 portions = 2).
  const sizeAlt = (x: Item, food: Food): { servings: number; guessedSize: boolean } => {
    const stepped = !!edits[x.i]?.stepped;
    if (x.i < EXTRA_BASE && !stepped) return sizeFor(food, x.qty, x.unit);
    return { servings: (x.servings / portionMult(x.food!)) * portionMult(food), guessedSize: false };
  };
  // Three foods of the same kind as the row's.
  const altsFor = (x: Item): Alt[] =>
    x.food ? alternatesFor(x.food, x.phrase || x.text, [...nutritionCustomFoods, ...FOOD_DB]).map((food) => ({ food, servings: sizeAlt(x, food).servings })) : [];
  const swapTo = (x: Item, a: Alt) => {
    const size = sizeAlt(x, a.food);
    setEdits((e) => ({ ...e, [x.i]: { food: a.food, servings: size.servings, guessedSize: size.guessedSize, unsure: false, ...(e[x.i]?.stepped ? { stepped: true } : {}) } }));
    setOpenRow(null);
  };

  // A scanned food lands on the list at one portion; its row's + and − size it.
  const addScanned = (food: Food) => {
    addExtra(food, portionMult(food));
    closePanel();
  };
  const swapItem = typeof panel === 'number' ? items.find((x) => x.i === panel) : undefined;
  const itemCount = `${items.length} item${items.length === 1 ? '' : 's'}`;
  // Someone with no foods yet still gets four to tap.
  // Setting a usual shows six, so a whole plate can be tapped together.
  const starters = (STARTERS[meal ?? ''] ?? STARTERS.breakfast).flatMap((id) => { const food = n.findFood(id); return food ? [{ food, servings: portionMult(food), fav: false }] : []; });
  const quickFoods = (recentRow.length >= 4 ? recentRow : [...recentRow, ...starters.filter((x) => !recentRow.some((r) => r.food.id === x.food.id))]).slice(0, settingUsual && winH >= 720 ? 6 : 4);
  const logLabel = settingUsual ? (toLog.length ? 'Save my usual and log it' : 'Save my usual') : `Log ${matched.length} item${matched.length === 1 ? '' : 's'}`;

  // input modes: snap · say · scan
  const modes = (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.md }}>
            {foodAi.available && (
              <ModeSquare label="Snap it: take a photo of your food" onPress={snapIt}>
                {snap === 'busy' ? <ShutterLoader size={16} /> : <SnapIcon color={k.white} />}
              </ModeSquare>
            )}
            {!foodAi.available && voice.available && <View style={{ width: 54 }} />}
            {voice.available && <VoiceButton listening={voice.listening} onPress={() => (voice.listening ? voice.stop() : void voice.start(text))} />}
            <ModeSquare label="Scan a barcode" onPress={() => openPanel('scan')}>
              <ScanIcon color={k.white} />
            </ModeSquare>
          </View>
  );
  const listTitle = settingUsual ? `Your usual ${target?.label.toLowerCase() ?? ''}`.trim() : n.isToday ? 'Quick log' : parseLocalDate(n.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const title = panel === 'snap' ? 'Snap it' : panel === 'scan' ? 'Scan a barcode' : panel === 'label' ? 'From the label' : typeof panel === 'number' ? (swapItem?.food ? 'Swap it' : 'Pick a food') : listTitle;
  // A view inside the card steps back to the list; the list closes the card.
  const back = panel !== null ? closePanel : settingUsual ? () => { setSettingUsual(false); setExtras([]); setTextKeep(''); } : onClose;
  const view =
    panel === 'snap' && !foodAi.allowed ? (
      // The first photo asks, in the card, however the photo view was opened (D7): no camera and no
      // picker before the yes, which turns this view into the camera.
      foodAi.loaded ? <FoodAiConsent onAgree={foodAi.agree} onDismiss={closePanel} /> : <View style={{ flexGrow: 1 }} />
    ) : panel === 'snap' ? (
      <SnapView photo={photo} onPhoto={(uri) => void readPhoto(uri)} onLibrary={() => void pickPhoto()} onType={closePanel} />
    ) : panel === 'scan' ? (
      <ScanView
        onFound={addScanned}
        onType={closePanel}
        onLabel={(code) => {
          setMissed(code);
          setPanel('label');
        }}
      />
    ) : panel === 'label' ? (
      <LabelFoodForm
        bare
        code={missed}
        onSave={(food) => {
          kitchen.keepFood(food); // tied to the barcode, so the next scan finds it
          addScanned(food);
        }}
      />
    ) : typeof panel === 'number' ? (
      <FoodSheet
        inCard
        mealLabel={target?.label ?? 'Meal'}
        macro={swapItem?.food ? dominantMacro(swapItem.food) : behindMacro(target?.eaten, n.hasTargets ? target?.target : undefined)}
        target={n.hasTargets ? target?.target ?? ZERO : ZERO}
        eaten={target?.eaten ?? ZERO}
        recent={n.recentFoods}
        favorites={n.favorites}
        addLabel="Use this"
        query={swapItem && swapItem.i < EXTRA_BASE ? swapItem.phrase || swapItem.text : undefined}
        // A pick from search keeps the amount, as a swap does: "200 g ground turkey" opens at 200 g, not one portion (E7).
        sizeOf={swapItem ? (f) => sizeAlt(swapItem, f).servings : undefined}
        onClose={closePanel}
        onAdd={(food, servings) => {
          setEdits((e) => ({ ...e, [panel]: { food, servings, guessedSize: false, unsure: false, stepped: true } }));
          closePanel();
        }}
      />
    ) : null;
  return (
    <QuadCard
      card="food"
      view={String(panel)}
      keepScroll={panel === null ? listAt : undefined}
      title={title}
      onClose={back}
      onLeave={onClose}
      above={above}
      footer={
        // No footer until there's something to log (no empty band at the bottom), nor under a view of its own.
        panel === null && matched.length > 0 ? <Btn label={logLabel} kind="primary" size="xl" onPress={logAll} /> : undefined
      }
    >
      {view ?? (
        <>
          {/* which meal: the A1 tab rail (12-08) */}
          <MealRail meals={n.meals} meal={meal} onPick={setMeal} />

          {/* Planned (T1): the meal Plan the week saved for this one, first thing under the meal tabs */}
          {planned.length > 0 && <PlannedCard planned={planned} quiet={items.length > 0} mealLabel={target?.label} onLog={logPlanned} />}

          {/* input */}
          <NoteBox minHeight={settingUsual ? 200 : 68} style={{ borderRadius: RADIUS.lg, borderColor: focused || text ? k.white : k.line, ...(items.length === 0 && !settingUsual ? { flexGrow: 1 } : null) }}>
            <AppTextInput
              maxLength={1000}
              value={text}
              onChangeText={setTextKeep}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              multiline
              placeholder={settingUsual ? 'What do you usually have?' : 'What did you eat?'}
              placeholderTextColor={A.muted}
              // The line takes the bottom of the box when it shows, so the box doesn't grow under the finger.
              style={{ fontSize: SIZE.md, ...BOLD, color: k.white, lineHeight: 22, padding: 0, minHeight: 40, textAlignVertical: 'top' }}
            />
            {/* the line (B5): what it's understood so far, right under what's typed, above the keyboard */}
            {line.length > 0 && (
              <View style={{ marginTop: SPACE.xs }}>
                <FoodLine foods={line} />
              </View>
            )}
            {/* snap, say and scan live in the box, at its foot */}
            <View style={{ flexGrow: 1, justifyContent: 'flex-end', paddingTop: SPACE.sm }}>{modes}</View>
          </NoteBox>

          <VoiceStatus listening={voice.listening} error={voice.error} />
          {snap === 'busy' && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, textAlign: 'center' }}>Looking…</Text>}
          {snap === 'done' && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, textAlign: 'center' }}>From your photo. Sizes are estimates, so check them.</Text>}
          {typeof snap === 'object' && (
            <View style={{ alignItems: 'center', gap: SPACE.sm }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 16, ...BOLD, color: k.text, textAlign: 'center' }}>{snap.error}</Text>
              {snap.paywall && <Btn label="See Pro" kind="primary" size="md" onPress={() => void presentPaywall()} style={{ alignSelf: 'stretch' }} />}
              {snap.settings && <Btn label="Open Settings" size="md" onPress={() => void Linking.openSettings()} style={{ alignSelf: 'stretch' }} />}
            </View>
          )}

          {/* Your usual, in one tap. It steps out once the list has foods. */}
          {!inFlow && !settingUsual && items.length === 0 && planned.length === 0 && !hasUsual && <UsualEmpty onSet={() => { haptic('light'); setSettingUsual(true); }} />}
          {usual && !settingUsual && planned.length === 0 && items.length === 0 && <UsualCard onEdit={() => { haptic('light'); setSettingUsual(true); for (const x of usual.u.items) addExtra(x.food, x.servings); }} usual={usual.u} rest={usual.rest.length} onLog={logUsual} />}
          {(items.length === 0 || settingUsual || extras.length > 0) && (
            // They stay put once one is on the plate: tap more, or tap again to take one off.
            // Four foods (recent ones, or common ones on day one) as tiles, two by two like the Hand: picture first, one tap adds it.
            <View style={{ gap: SPACE.sm }}>
              {(winH < 720 && !settingUsual ? [0] : [0, 2, 4]).map((i) => quickFoods.length > i && (
                <View key={i} style={{ flexDirection: 'row', gap: SPACE.sm }}>
                  {quickFoods.slice(i, i + 2).map(({ food, servings }) => { const on = onList.has(food.id); return (
                    <Pressable key={food.id} onPress={() => { haptic('tick'); if (on) setExtras((xs) => xs.filter((x) => x.food.id !== food.id)); else addExtra(food, servings); }} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={on ? `${food.name}, added. Tap to take it off` : `Add ${food.name}, ${amountLabel(food, servings)}`} style={{ flex: 1, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingHorizontal: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: on ? 2 : 1, borderColor: on ? A.amber : k.line }}>
                      <Sticker id={stickerFor(food)} size={32} />
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={2} style={{ flex: 1, fontSize: SIZE.sm, lineHeight: 16, ...BOLD, color: k.white }}>{food.name.replace(/ \(.*\)$/, '')}</Text>
                      {on ? <Icon name="check" size={14} color={A.amber} strokeWidth={3} /> : null}
                    </Pressable>
                  ); })}
                  {quickFoods.length === i + 1 ? <View style={{ flex: 1 }} /> : null}
                </View>
              ))}
            </View>
          )}

          {/* parsed */}
          {items.length > 0 && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Tap to fix</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{itemCount}</Text>
              </View>
              {items.map((x) => {
                const food = x.food;
                const pantry = food ? !!kitchen.inPantry(food) : false;
                const src = food ? sourceTag(food) : null;
                const t = food ? totalsOf(food, x.servings) : null;
                // "Toast · White Bread": what you said, then what it matched (just the name when they're the same).
                const label = food ? matchLabel(x.i < EXTRA_BASE ? x.phrase || x.text : undefined, food.name) : null;
                const open = openRow === x.i && !!food;
                // D17: a scanned/label/AI number that can't be right, or an entry over 3,000 cal: flagged, never blocked.
                const check = food ? foodCheck(food, x.servings) : null;
                return (
                  <View key={x.i} style={{ marginTop: SPACE.xs, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: open ? k.white : k.line }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, padding: SPACE.md }}>
                      {food && (check || pantry || x.guessedSize || x.unsure) && (
                        <Tag
                          text={check ? 'check this · tap' : x.unsure ? 'best guess · tap' : x.guessedSize ? 'guessed size · tap' : 'from pantry'}
                          color={check || x.unsure || x.guessedSize ? A.amber : k.accent}
                          textColor={A.ink}
                          style={{ position: 'absolute', top: -12, right: 12, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm, borderRadius: RADIUS.sm }}
                        />
                      )}
                      {src && (
                        <Tag
                          text={src}
                          color={k.card}
                          textColor={k.white}
                          style={{ position: 'absolute', top: -12, left: 12, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: k.line }}
                        />
                      )}
                      <Pressable
                        onPress={() => (food ? setOpenRow((o) => (o === x.i ? null : x.i)) : openPanel(x.i))}
                        accessibilityRole="button"
                        accessibilityState={food ? { expanded: open } : undefined}
                        accessibilityLabel={food ? `${label?.said ? `${label.said}, matched to ` : ''}${food.name}${x.unsure ? ', a best guess' : ''}. Show other matches` : `Pick a food for ${x.text}`}
                        feel="dim"
                        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}
                      >
                        {food ? <Sticker id={stickerFor(food)} size={40} /> : <View style={{ width: 40, height: 40 }} />}
                        <View style={{ flex: 1, gap: SPACE.xs }}>
                          {food && t ? (
                            <>
                              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, ...BOLD, color: k.white }} numberOfLines={1}>
                                {label?.said ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: A.muted }}>{label.said} · </Text> : null}
                                {food.name}
                              </Text>
                              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 11.5 /* own geometry: one-line amount beside steppers, the cal number must not truncate */, ...MONO, color: A.muted }} numberOfLines={1}>
                                {amountLabel(food, x.servings)} · {round(t.cal)} cal ·{' '}
                                {MACROS.map((m) => (
                                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} key={m.k} style={{ color: m.color }}>
                                    {m.letter} {round(t[m.k])}
                                    {m.k === 'f' ? '' : ' '}
                                  </Text>
                                ))}
                              </Text>
                            </>
                          ) : (
                            <>
                              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, ...BOLD, color: k.white }} numberOfLines={1}>
                                “{x.text}”
                              </Text>
                              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, ...MONO, color: x.pending ? A.muted : k.accent }}>{x.pending ? 'Looking it up…' : 'No match · tap to pick it'}</Text>
                            </>
                          )}
                        </View>
                      </Pressable>
                      {food ? (
                        <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                          {([-1, 1] as const).map((dir) => (
                            <Pressable
                              key={dir}
                              onPress={() => {
                                haptic('light');
                                step(x, dir);
                              }}
                              accessibilityRole="button"
                              accessibilityLabel={dir === 1 ? 'More' : 'Less'}
                              hitSlop={4}
                              style={{ width: 34, height: 34, borderRadius: RADIUS.md, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}
                            >
                              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 16 /* own geometry: glyph in the 34 px stepper */, ...BOLD, color: k.white }}>{dir === 1 ? '+' : '−'}</Text>
                            </Pressable>
                          ))}
                        </View>
                      ) : (
                        <Pressable onPress={() => setEdits((e) => ({ ...e, [x.i]: null }))} hitSlop={8} accessibilityRole="button" accessibilityLabel="Remove" style={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center' }}>
                          <Icon name="x" size={14} color={A.muted} strokeWidth={2.6} />
                        </Pressable>
                      )}
                    </View>
                    {open && check && (
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, ...BOLD, color: A.amber, paddingHorizontal: SPACE.md, paddingBottom: SPACE.sm }}>{check}</Text>
                    )}
                    {open && (
                      <RowAlternates
                        alts={altsFor(x)}
                        onPick={(a) => swapTo(x, a)}
                        onSearch={() => {
                          setOpenRow(null);
                          openPanel(x.i);
                        }}
                      />
                    )}
                  </View>
                );
              })}

              {/* effect on the meal */}
              {/* "after this" compares with targets: only when they're real (11-18). */}
              {target && n.hasTargets && matched.length > 0 && (
                <View style={{ gap: SPACE.md, paddingVertical: SPACE.lg, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>{target.label} after this</Text>
                    <Tag text={verdict.text} color={verdict.color} textColor={A.ink} style={{ borderRadius: RADIUS.sm }} />
                  </View>
                  <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                    <View style={{ flex: 1.1, gap: 1 }}>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 16 /* own geometry: four-up columns, calories never shrink */, ...MONO, color: k.white }}>
                        {round(after.cal)}
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: A.muted, fontFamily: fonts.regular }}> / {round(target.target.cal)}</Text>
                      </Text>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 10.5 /* own geometry: four-up columns */, ...BOLD, color: A.muted }}>calories</Text>
                    </View>
                    {MACROS.map((m) => (
                      <View key={m.k} style={{ flex: 1, gap: 1 }}>
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 16 /* own geometry: four-up columns, macro grams never shrink */, ...MONO, color: m.color }}>
                          {round(after[m.k])}
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: A.muted, fontFamily: fonts.regular }}> / {round(target.target[m.k])}</Text>
                        </Text>
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 10.5 /* own geometry: four-up columns */, ...BOLD, color: A.muted }}>{m.l.toLowerCase()}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}
            </>
          )}
        </>
      )}
    </QuadCard>
  );
}
