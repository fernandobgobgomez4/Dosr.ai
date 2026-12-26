// Nutrition v2 Part 4 — Pantry (canvas "Pantry · shelves" and "Pantry · list").
// Shelves by macro with your food as stickers: tap a thing to cycle
// have → low → out, hold it to remove; "see all" opens that shelf as a list
// with search, sorting and notes. Anything low or out lands on the grocery
// list by itself. "Snap kitchen" photographs your fridge or shelf: the AI names
// what it sees, the food list matches it, and it goes on the shelves.
// ?shelf=protein|carbs|fats|veg opens straight on a list.
import React, { useMemo, useRef, useState } from 'react';
import { useHasTargets } from '../../lib/nutritionPlan';
import {
  Keyboard,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { ShutterLoader } from '../../components/ShutterLoader';
import Svg, { Path } from 'react-native-svg';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { FoodSheet } from '../../components/nutrition/FoodSheet';
import { A, BOLD, Btn, CartIcon, Chev, Chip, Footer, IconBtn, Sheet, SheetTitle, SparkIcon, Tag, useKit, useSheetHandle } from '../../components/nutrition/kit';
import { Sticker, stickerFor } from '../../components/nutrition/plate';
import { haptic } from '../../lib/haptics';
import { undoable } from '../../lib/dialogs';
import { useWinFeedback } from '../../components/winFeedback';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { useFoodLogs } from '../../lib/AppDataContext';
import { MACROS, ZERO, useNutrition, type Macro } from '../../lib/nutritionPlan';
import { aiFail, photoToText } from '../../lib/nutritionAi';
import { useFoodAiAsk } from '../../lib/foodAiConsent';
import { FoodAiConsent } from '../../components/nutrition/FoodAiConsent';
import { parseQuickLog } from '../../lib/quickParse';
import { SHELVES, starterFoods, useKitchen, type PantryItem, type Shelf, type Stock } from '../../lib/kitchen';

import { AppTextInput } from '../../components/Input';
import { RADIUS, SIZE, SPACE } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
type Filter = 'all' | 'low' | 'out' | Shelf;
type Sort = 'az' | 'low' | 'used' | 'recent';
const SHELF_MACRO: Partial<Record<Shelf, Macro>> = { protein: 'p', carbs: 'c', fats: 'f' };

/** Remove a pantry item with the app's Undo (C3 #16): a hold is easy to do by accident. */
function removeWithUndo(kitchen: ReturnType<typeof useKitchen>, i: PantryItem) {
  const inBasket = kitchen.basket.includes(`pantry:${i.id}`);
  kitchen.removeFromPantry(i.id);
  undoable({ label: `${i.name} removed`, restore: () => kitchen.restorePantry(i, inBasket) });
}

export default function PantryScreen() {
  const router = useRouter();
  const hasTargets = useHasTargets(); // Fill sizes plates to THEIR targets (11-18)
  const k = useKit();
  const kitchen = useKitchen();
  const n = useNutrition();
  const { isPro, presentPaywall } = useRevenueCat();
  const params = useLocalSearchParams<{ shelf?: Shelf }>();
  const [list, setList] = useState<Shelf | null>(params.shelf ?? null);
  const [filter, setFilter] = useState<Filter>('all');
  const [adding, setAdding] = useState<{ shelf?: Shelf; scan?: boolean } | null>(null);
  const [own, setOwn] = useState<Shelf | null>(null);
  const [ownText, setOwnText] = useState('');
  const [snap, setSnap] = useState<'idle' | 'busy' | { msg: string; paywall?: boolean }>('idle');

  const shelfColor = (s: Shelf) => (SHELF_MACRO[s] ? MACROS.find((m) => m.k === SHELF_MACRO[s])!.color : A.lime);
  const count = (s: Stock) => kitchen.pantry.filter((i) => i.status === s).length;
  const { recipes, missingFor } = kitchen;
  const makeable = useMemo(() => recipes.filter((r) => r.ingredients.length && missingFor(r).length === 0), [recipes, missingFor]);
  const cycle = (i: PantryItem) => {
    haptic('light');
    kitchen.cycleStock(i.id);
  };
  const remove = (i: PantryItem) => {
    haptic('medium');
    removeWithUndo(kitchen, i);
  };
  // T5 (12-10): an empty pantry says why it exists and fills itself in one tap: the top suggestion
  // from each shelf. After that the shelves and their suggestions take over.
  const win = useWinFeedback();
  const empty = kitchen.ready && kitchen.pantry.length === 0;
  const addBasics = () => {
    const basics = SHELVES.map((s) => starterFoods(s.id)[0]).filter((f): f is NonNullable<typeof f> => !!f);
    for (const f of basics) kitchen.addToPantry(f);
    haptic('success');
    win.small({ title: `${basics.length} basics on your shelves`, body: 'Tap one to mark it low or out', icon: 'check' });
  };

  const foodAi = useFoodAiAsk(); // asked before the camera opens (D7)
  const page = useRef<ScrollView>(null);
  // Snap kitchen: the photo AI names the foods, the food list matches them, they go on the shelves.
  const snapKitchen = async () => {
    haptic('light');
    try {
      const cam = await ImagePicker.requestCameraPermissionsAsync();
      const res = cam.granted
        ? await ImagePicker.launchCameraAsync({ quality: 0.7, mediaTypes: ['images'] })
        : (await ImagePicker.requestMediaLibraryPermissionsAsync()).granted
          ? await ImagePicker.launchImageLibraryAsync({ quality: 0.7, mediaTypes: ['images'] })
          : null;
      if (!res || res.canceled || !res.assets?.[0]) return;
      setSnap('busy');
      const small = await ImageManipulator.manipulateAsync(res.assets[0].uri, [{ resize: { width: 1024 } }], { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true });
      const r = await photoToText(foodAi.uid, small.base64 ?? '', 'image/jpeg');
      if (!r.ok) {
        const f = aiFail(r.reason, isPro);
        return setSnap({ msg: f.text, paywall: f.paywall });
      }
      const found = parseQuickLog(r.data).filter((p) => p.food);
      if (!found.length) return setSnap({ msg: "Couldn't make out any food in that photo. Try closer, or add things by hand." });
      for (const p of found) kitchen.addToPantry(p.food!);
      haptic('success');
      setSnap({ msg: `Added ${found.length}: ${found.map((p) => p.food!.name.replace(/\s*\(.*?\)/g, '')).slice(0, 4).join(', ')}${found.length > 4 ? '…' : ''}` });
    } catch {
      setSnap({ msg: 'Something went wrong with that photo. Try again, or add things by hand.' });
    }
  };

  const foodSheet = adding && (
    <FoodSheet
      startOnScan={adding.scan}
      mealLabel="Pantry"
      macro={(adding.shelf && SHELF_MACRO[adding.shelf]) || 'p'}
      target={ZERO}
      eaten={ZERO}
      recent={n.recentFoods}
      favorites={n.favorites}
      pickOnly
      onClose={() => setAdding(null)}
      onAdd={(food) => {
        haptic('light');
        kitchen.addToPantry(food);
        setAdding(null);
      }}
    />
  );

  // "See all" draws the shelf list over the pantry, which stays mounted underneath, so Back lands
  // where you were instead of at the top (remount audit #6; Library's DetailView pattern).
  const shelfList = list ? <ShelfList shelf={list} color={shelfColor(list)} onBack={() => (params.shelf ? router.back() : setList(null))} onAdd={() => setAdding({ shelf: list })} sheet={foodSheet} /> : null;

  const shelvesShown = SHELVES.filter((s) => !(['protein', 'carbs', 'fats', 'veg'] as Filter[]).includes(filter) || filter === s.id);
  const itemsOf = (s: Shelf) => kitchen.pantry.filter((i) => i.shelf === s && (filter === 'low' ? i.status === 'low' : filter === 'out' ? i.status === 'out' : true)).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <View style={{ flex: 1, backgroundColor: k.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']} accessibilityElementsHidden={!!list} importantForAccessibility={list ? 'no-hide-descendants' : 'auto'}>
      <ScrollView
        ref={page}
        // The question sits near the end and makes the page taller: bring all of it above the footer.
        onContentSizeChange={() => { if (foodAi.asking) page.current?.scrollToEnd({ animated: true }); }}
        automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive" contentContainerStyle={{ paddingHorizontal: 20 /* own geometry: screen gutter */, paddingTop: SPACE.md, paddingBottom: 130 /* own geometry: scroll-end clearance */, gap: SPACE.md }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <IconBtn name="chevL" label="Back" onPress={() => router.back()} iconSize={16} />
          <View style={{ alignItems: 'center', gap: 2 }}>
            <Text style={{ fontSize: SIZE.xl, ...BOLD, color: k.white, letterSpacing: -0.6, lineHeight: 24 }}>Pantry</Text>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>
              {count('have')} in stock · <Text style={{ color: A.amber }}>{count('low')} low</Text> · {count('out')} out
            </Text>
          </View>
          <IconBtn name="search" label="Add to pantry" onPress={() => setAdding({})} />
        </View>

        {empty && (
          <View style={{ backgroundColor: k.card, borderWidth: 2, borderColor: k.accent, borderRadius: RADIUS.lg, padding: SPACE.lg, gap: SPACE.md }}>
            <View style={{ gap: SPACE.xs }}>
              <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>Add what&apos;s in your kitchen</Text>
              <Text style={{ fontSize: SIZE.sm, lineHeight: 19, ...BOLD, color: A.muted }}>We&apos;ll build meals from it: Fill, the recipes you can make, your grocery list.</Text>
            </View>
            <Btn label="Add the basics" kind="primary" size="lg" onPress={addBasics} />
          </View>
        )}

        {!empty && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SPACE.sm, paddingRight: 20 /* own geometry: pairs with the -20 edge bleed */ }} style={{ marginRight: -20 /* own geometry: edge bleed, pairs with paddingRight 20 */ }}>
          <Chip label={`All · ${kitchen.pantry.length}`} on={filter === 'all'} color="white" height={38} onPress={() => setFilter('all')} />
          <Chip label={`Low · ${count('low')}`} dot={A.amber} on={filter === 'low'} color="white" height={38} onPress={() => setFilter('low')} />
          <Chip label={`Out · ${count('out')}`} on={filter === 'out'} color="white" height={38} onPress={() => setFilter('out')} />
          {SHELVES.map((s) => (
            <Chip key={s.id} label={s.id === 'veg' ? 'Veg' : s.l.replace(/ .*/, '')} on={filter === s.id} color="white" height={38} onPress={() => setFilter(filter === s.id ? 'all' : s.id)} />
          ))}
        </ScrollView>
        )}

        {/* The shelves */}
        <View style={{ backgroundColor: k.card, borderWidth: 2, borderColor: k.line, borderRadius: RADIUS.lg, paddingTop: SPACE.lg, paddingBottom: SPACE.md, gap: SPACE.lg }}>
          {shelvesShown.map((shelf) => {
            const items = itemsOf(shelf.id);
            const color = shelfColor(shelf.id);
            // Suggestions on every shelf, not only near-empty ones (Alex 1.0.5); more when you filter to one.
            const starters = filter === 'all' || filter === shelf.id ? starterFoods(shelf.id).filter((f) => !kitchen.inPantry(f)).slice(0, filter === shelf.id ? 8 : 4) : [];
            const total = kitchen.pantry.filter((i) => i.shelf === shelf.id).length;
            return (
              <View key={shelf.id} style={{ gap: SPACE.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACE.lg }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                    <View style={{ width: 6, height: 16, borderRadius: 3, backgroundColor: color }} />
                    <Text style={{ fontSize: SIZE.xs, ...BOLD, color, letterSpacing: 0.4 }}>
                      {shelf.id === 'veg' ? 'VEG & EXTRAS' : shelf.l.toUpperCase()} · {total}
                    </Text>
                  </View>
                  <Pressable onPress={() => { Keyboard.dismiss(); setOwn(null); setList(shelf.id); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={`See all ${shelf.l}`}>
                    <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>see all ›</Text>
                  </Pressable>
                </View>
                <View>
                  {/* the shelf board the stickers stand on */}
                  <View style={{ position: 'absolute', left: 0, right: 0, top: 54, height: 12, borderRadius: RADIUS.sm, backgroundColor: k.line }} />
                  <View style={{ position: 'absolute', left: 0, right: 0, top: 54, height: 4, borderRadius: 2, backgroundColor: A.hair }} />
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: SPACE.lg, gap: 10 /* own geometry: stickers sit on the shelf line at top 54 */, paddingTop: 6 /* own geometry: stickers sit on the shelf line at top 54 */ }}>
                    {items.map((i) => (
                      <Pressable
                        key={i.id}
                        onPress={() => cycle(i)}
                        onLongPress={() => remove(i)}
                        delayLongPress={450}
                        accessibilityRole="button"
                        accessibilityLabel={`${i.name}, ${i.status}. Tap to change, hold to remove.`}
                        feel="scale"
                        style={{ width: 72, alignItems: 'center', gap: SPACE.sm }}
                      >
                        <View>
                          <Sticker id={stickerFor(i.name)} size={56} opacity={i.status === 'out' ? 0.28 : 1} />
                          {i.status !== 'have' && (
                            <View style={{ position: 'absolute', right: -2, top: -2, width: 18, height: 18, borderRadius: RADIUS.pill, backgroundColor: i.status === 'low' ? A.amber : k.tile, borderWidth: 2, borderColor: i.status === 'low' ? A.ink : A.dim, alignItems: 'center', justifyContent: 'center' }}>
                              {i.status === 'low' ? <Text style={{ fontSize: 10 /* own geometry: 18 px badge */, ...BOLD, color: A.ink }}>!</Text> : <Icon name="x" size={9} color={A.muted} strokeWidth={3} />}
                            </View>
                          )}
                        </View>
                        <Text style={{ fontSize: 10 /* own geometry: 72 px sticker column */, ...BOLD, color: i.status === 'low' ? A.amber : i.status === 'out' ? A.dim : k.text, textAlign: 'center' }} numberOfLines={1}>
                          {i.name}
                        </Text>
                      </Pressable>
                    ))}
                    {starters.map((f) => (
                      <Pressable key={f.id} onPress={() => { haptic('light'); kitchen.addToPantry(f); }} accessibilityRole="button" accessibilityLabel={`Add ${f.name}`} style={{ width: 72, alignItems: 'center', gap: SPACE.sm }}>
                        <Sticker id={stickerFor(f)} size={56} opacity={0.3} />
                        <Text style={{ fontSize: 10 /* own geometry: 72 px sticker column */, ...BOLD, color: A.dim, textAlign: 'center' }} numberOfLines={1}>
                          + {f.name.replace(/\s*\(.*?\)/g, '')}
                        </Text>
                      </Pressable>
                    ))}
                    {(filter === 'all' || filter === shelf.id) && (
                      <Pressable onPress={() => setAdding({ shelf: shelf.id })} onLongPress={() => setOwn(shelf.id)} accessibilityRole="button" accessibilityLabel={`Add to ${shelf.l}. Hold to type your own`} style={{ width: 56, height: 56, alignItems: 'center', justifyContent: 'center' }}>
                        <View style={{ width: 36, height: 36, borderRadius: RADIUS.pill, borderWidth: 2.5, borderStyle: 'dashed', borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}>
                          <Text style={{ fontSize: SIZE.lg, ...BOLD, color: A.dim }}>+</Text>
                        </View>
                      </Pressable>
                    )}
                  </ScrollView>
                </View>
                {own === shelf.id && (
                  <View style={{ flexDirection: 'row', gap: SPACE.sm, paddingHorizontal: SPACE.lg }}>
                    <AppTextInput
                      maxLength={80}
                      value={ownText}
                      onChangeText={setOwnText}
                      autoFocus
                      placeholder="e.g. Hot sauce"
                      placeholderTextColor={A.dim}
                      returnKeyType="done"
                      onSubmitEditing={() => {
                        if (ownText.trim()) kitchen.addOwnToPantry(ownText, shelf.id);
                        setOwn(null);
                        setOwnText('');
                      }}
                      style={{ flex: 1, height: 42, borderRadius: RADIUS.md, backgroundColor: k.tile, borderWidth: 2, borderColor: k.accent, color: k.white, fontSize: SIZE.md, paddingHorizontal: SPACE.md, ...BOLD }}
                    />
                    <Btn label="Add" onPress={() => { if (ownText.trim()) kitchen.addOwnToPantry(ownText, shelf.id); setOwn(null); setOwnText(''); }} size="md" />
                  </View>
                )}
              </View>
            );
          })}
        </View>
        <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, textAlign: 'center', marginTop: -2 }}>
          Swipe a shelf for more · tap: have → <Text style={{ color: A.amber }}>low</Text> → out · hold to remove · &quot;see all&quot; opens the list
        </Text>

        {foodAi.asking ? (
          // In place of the button they tapped, brought into view: no sheet for the camera to fight with.
          <View style={{ backgroundColor: k.card, borderWidth: 2, borderColor: k.line, borderRadius: RADIUS.lg, padding: SPACE.lg }}>
            <FoodAiConsent onAgree={foodAi.agree} onDismiss={foodAi.dismiss} />
          </View>
        ) : (
        <View style={{ flexDirection: 'row', gap: SPACE.md, marginTop: SPACE.sm }}>
          {[
            { l: snap === 'busy' ? 'Looking…' : 'Snap kitchen', icon: snap === 'busy' ? <ShutterLoader size={16} /> : <FrameIcon color={k.white} />, on: () => foodAi.ask(() => void snapKitchen()) },
          ].filter(() => foodAi.available).map((b) => (
            <View key={b.l} style={{ flex: 1 }}>
              <Btn label={b.l} onPress={b.on} size="xl" left={b.icon} style={{ height: 52 }} disabled={snap === 'busy'} />
              <Tag text="Pro" style={{ position: 'absolute', top: -9, right: 10, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm, borderRadius: RADIUS.sm }} />
            </View>
          ))}
          <IconBtn label="Scan a barcode" onPress={() => setAdding({ scan: true })} size={52}>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={k.white} strokeWidth={2.4} strokeLinecap="round">
              <Path d="M4 7V5a1 1 0 011-1h2M17 4h2a1 1 0 011 1v2M20 17v2a1 1 0 01-1 1h-2M7 20H5a1 1 0 01-1-1v-2M8 9v6M12 9v6M16 9v6" />
            </Svg>
          </IconBtn>
        </View>
        )}
        {typeof snap === 'object' && (
          <View style={{ gap: SPACE.sm }}>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.text, textAlign: 'center' }}>{snap.msg}</Text>
            {snap.paywall && <Btn label="See Pro" onPress={() => presentPaywall()} kind="primary" size="lg" />}
          </View>
        )}

        <Pressable onPress={() => router.push('/more/recipes')} accessibilityRole="button" feel="dim" style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.lg, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 2, borderColor: k.line }}>
          <Sticker id="bowl" size={42} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>
              {makeable.length ? `${makeable.length} of your recipes ${makeable.length === 1 ? 'is' : 'are'} makeable now` : 'Recipes'}
            </Text>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }} numberOfLines={1}>
              {makeable.length ? `${makeable.slice(0, 2).map((r) => r.name).join(' · ')}${makeable.length > 2 ? ` · +${makeable.length - 2}` : ''}` : 'Save the meals you make and log them in one tap'}
            </Text>
          </View>
          <Chev />
        </Pressable>
      </ScrollView>

      <Footer style={{ flexDirection: 'row' }}>
        <Btn label={`Grocery · ${kitchen.grocery.length}`} onPress={() => router.push('/more/grocery')} size="xl" flex={1} left={<CartIcon color={k.white} />} style={{ height: 50 }} />
        <Btn label="Fill today from this" onPress={() => (hasTargets ? router.push('/more/fill') : router.push({ pathname: '/more/nutrition-onboarding', params: { then: 'fill' } }))} kind={empty ? undefined : 'primary'} size="xl" flex={1.3} left={<SparkIcon color={empty ? k.white : k.onAccent} />} style={{ height: 50 }} />
      </Footer>
      {!list && foodSheet}
    </SafeAreaView>
    {shelfList && <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>{shelfList}</View>}
    </View>
  );
}

/** One shelf as a list (canvas "Pantry · list"). */
function ShelfList({ shelf, color, onBack, onAdd, sheet }: { shelf: Shelf; color: string; onBack: () => void; onAdd: () => void; sheet: React.ReactNode }) {
  // Save / Remove fall the edit sheet away instead of cutting it (E5 confirm moments).
  const editSheet = useSheetHandle();
  const k = useKit();
  const kitchen = useKitchen();
  const { nutritionLogs } = useFoodLogs();
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('az');
  const [editing, setEditing] = useState<PantryItem | null>(null);
  const [note, setNote] = useState('');
  const meta = SHELVES.find((s) => s.id === shelf)!;
  const macro = SHELF_MACRO[shelf];
  const all = kitchen.pantry.filter((i) => i.shelf === shelf);
  const uses = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of nutritionLogs) m.set(l.foodId, (m.get(l.foodId) ?? 0) + 1);
    return m;
  }, [nutritionLogs]);
  const rank: Record<Stock, number> = { out: 0, low: 1, have: 2 };
  const items = all
    .filter((i) => !q.trim() || i.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) =>
      sort === 'low' ? rank[a.status] - rank[b.status] || a.name.localeCompare(b.name) : sort === 'used' ? (uses.get(b.foodId ?? '') ?? 0) - (uses.get(a.foodId ?? '') ?? 0) : sort === 'recent' ? b.addedAt - a.addedAt : a.name.localeCompare(b.name),
    );
  const letters = new Set(items.map((i) => i.name[0]?.toUpperCase()));
  const suggestions = starterFoods(shelf)
    .filter((f) => !kitchen.inPantry(f) && (!q.trim() || f.name.toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <View style={{ flex: 1, backgroundColor: k.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive" contentContainerStyle={{ paddingHorizontal: 20 /* own geometry: screen gutter */, paddingTop: SPACE.md, paddingBottom: 60 /* own geometry: scroll-end clearance */, gap: SPACE.md }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <IconBtn name="chevL" label="Back to shelves" onPress={onBack} iconSize={16} />
          <View style={{ alignItems: 'center', gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
              <View style={{ width: 24, height: 24, borderRadius: RADIUS.pill, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.ink }}>{macro ? MACROS.find((m) => m.k === macro)!.letter : 'V'}</Text>
              </View>
              <Text style={{ fontSize: SIZE.xl, ...BOLD, color: k.white, letterSpacing: -0.6, lineHeight: 24 }}>{shelf === 'veg' ? 'Veg & extras' : meta.l}</Text>
            </View>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>
              {all.length} items · {all.filter((i) => i.status !== 'out').length} in stock
            </Text>
          </View>
          <IconBtn label="Add" onPress={onAdd} primary>
            <Text style={{ fontSize: 20 /* own geometry: glyph in the 42 px IconBtn */, ...BOLD, color: k.onAccent }}>+</Text>
          </IconBtn>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, height: 52, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: q ? k.accent : k.line, borderBottomWidth: 4 }}>
          <Icon name="search" size={18} color={k.white} strokeWidth={2.8} />
          <AppTextInput maxLength={80} value={q} onChangeText={setQ} placeholder={`Search ${shelf === 'veg' ? 'veg & extras' : meta.l.toLowerCase()}`} placeholderTextColor={A.muted} style={{ flex: 1, fontSize: SIZE.md, ...BOLD, color: k.white }} />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SPACE.sm, paddingRight: 20 /* own geometry: pairs with the -20 edge bleed */ }} style={{ marginRight: -20 /* own geometry: edge bleed, pairs with paddingRight 20 */ }}>
          {(
            [
              ['az', 'A–Z'],
              ['low', 'Low first'],
              ['used', 'Most used'],
              ['recent', 'Recently added'],
            ] as const
          ).map(([id, l]) => (
            <Chip key={id} label={l} on={sort === id} color="white" height={38} onPress={() => setSort(id)} />
          ))}
        </ScrollView>

        <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
          <View style={{ flex: 1, gap: SPACE.sm }}>
            {items.length === 0 && <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, paddingVertical: SPACE.sm }}>Nothing on this shelf yet. Tap + to add.</Text>}
            {items.map((i) => {
              const food = i.foodId ? kitchen.find(i.foodId) : undefined;
              return (
                <Pressable
                  key={i.id}
                  onPress={() => {
                    setEditing(i);
                    setNote(i.note ?? '');
                  }}
                  onLongPress={() => {
                    haptic('medium');
                    removeWithUndo(kitchen, i);
                  }}
                  delayLongPress={450}
                  accessibilityRole="button"
                  accessibilityLabel={`${i.name}, ${i.status}. Tap for amount and notes, hold to remove.`}
                  feel="dim"
                  style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, height: 56, paddingHorizontal: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, opacity: i.status === 'out' ? 0.6 : 1 }}
                >
                  <Sticker id={stickerFor(i.name)} size={40} />
                  <View style={{ flex: 1, gap: 1 }}>
                    <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }} numberOfLines={1}>
                      {i.name}
                    </Text>
                    <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }} numberOfLines={1}>
                      {i.note || (food ? (food.source === 'usda' && !food.branded ? 'generic (USDA)' : food.brand === 'Generic' ? 'generic' : food.brand) : 'added by you')}
                    </Text>
                  </View>
                  <Pressable onPress={() => { haptic('light'); kitchen.cycleStock(i.id); }} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${i.status}. Change`}>
                    {i.status === 'out' ? (
                      <View style={{ height: 30, paddingHorizontal: 10 /* own geometry: 30 px status pill */, borderRadius: RADIUS.md, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line, justifyContent: 'center' }}>
                        <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>Out</Text>
                      </View>
                    ) : (
                      <Tag text={i.status === 'low' ? 'Low' : 'Have'} color={i.status === 'low' ? A.amber : undefined} style={{ height: 30, paddingHorizontal: 10 /* own geometry: 30 px status pill */, justifyContent: 'center' }} />
                    )}
                  </Pressable>
                </Pressable>
              );
            })}
          </View>
          {items.length > 6 && (
            <View style={{ width: 14, justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 /* own geometry: A-Z rail */ }}>
              {'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((l) => (
                <Text key={l} style={{ fontSize: 9 /* own geometry: 14 px A-Z rail */, ...BOLD, color: letters.has(l) ? k.white : A.hair }}>
                  {l}
                </Text>
              ))}
            </View>
          )}
        </View>
        {/* Suggestions under the list, in any sort (Alex 1.0.5: "suggestions on A to Z") */}
        {suggestions.length > 0 && (
          <View style={{ gap: SPACE.sm }}>
            <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted, letterSpacing: 0.4, marginTop: SPACE.xs }}>SUGGESTIONS</Text>
            {suggestions.map((f) => (
              <Pressable
                key={f.id}
                onPress={() => {
                  haptic('light');
                  kitchen.addToPantry(f);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Add ${f.name}`}
                feel="dim"
                style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, height: 52, paddingHorizontal: SPACE.md, borderRadius: RADIUS.lg, borderWidth: 2, borderStyle: 'dashed', borderColor: k.line }}
              >
                <Sticker id={stickerFor(f)} size={34} opacity={0.5} />
                <Text style={{ flex: 1, fontSize: SIZE.sm, ...BOLD, color: k.text }} numberOfLines={1}>
                  {f.name.replace(/\s*\(.*?\)/g, '')}
                </Text>
                <Text style={{ fontSize: SIZE.lg, ...BOLD, color }}>+</Text>
              </Pressable>
            ))}
          </View>
        )}
        <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, textAlign: 'center' }}>Tap the pill to cycle · hold a row to remove · tap a row for amount and notes</Text>
      </ScrollView>

      {editing && (
        <Sheet onClose={() => setEditing(null)} handle={editSheet}>
          <SheetTitle title={editing.name} sub="amount and notes" onClose={() => setEditing(null)} />
          <AppTextInput
            maxLength={200}
            value={note}
            onChangeText={setNote}
            autoFocus
            placeholder="e.g. 1.2 lb · breast"
            placeholderTextColor={A.dim}
            style={{ height: 52, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: k.accent, borderBottomWidth: 4, color: k.white, fontSize: SIZE.md, paddingHorizontal: SPACE.lg, ...BOLD }}
          />
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            <Btn
              label="Remove"
              onPress={() => {
                if (editSheet.closing) return; // a second tap while it falls must not remove twice
                removeWithUndo(kitchen, editing);
                editSheet.drop(() => setEditing(null));
              }}
              size="lg"
              flex={1}
              textColor={A.red}
            />
            <Btn
              label="Save"
              onPress={() => {
                if (editSheet.closing) return;
                kitchen.updatePantry(editing.id, { note: note.trim() || undefined });
                editSheet.drop(() => setEditing(null));
              }}
              kind="primary"
              size="lg"
              flex={1}
            />
          </View>
        </Sheet>
      )}
      {sheet}
    </SafeAreaView>
    </View>
  );
}

function FrameIcon({ color }: { color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round">
      <Path d="M4 7V5a1 1 0 011-1h2M17 4h2a1 1 0 011 1v2M20 17v2a1 1 0 01-1 1h-2M7 20H5a1 1 0 01-1-1v-2" />
      <Path d="M12 8.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7z" />
    </Svg>
  );
}

