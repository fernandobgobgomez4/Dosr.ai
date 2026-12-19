// Nutrition v2 Part 4 — Grocery run (canvas "Grocery run"). The list is your
// pantry restocks (anything low or out) + ingredients a recipe or the week's
// plan is missing + your own items, shown as shelves by aisle. Tap a thing to
// drop it in the basket; hold it to see why it's on the list; Done moves the
// basket into the pantry as "have".
import React, { useEffect, useRef, useState } from 'react';
import {
  ScrollView,
  Text,
  View,
} from 'react-native';
import Svg, { Ellipse, G, Path } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { FoodSheet } from '../../components/nutrition/FoodSheet';
import { A, Bar, BOLD, Btn, Card, Chip, Footer, IconBtn, MONO, Sheet, SheetTitle, useKit, useSheetHandle } from '../../components/nutrition/kit';
import { STICKERS, Sticker, stickerFor } from '../../components/nutrition/plate';
import { haptic } from '../../lib/haptics';
import { undoable } from '../../lib/dialogs';
import { MACROS, ZERO, useNutrition } from '../../lib/nutritionPlan';
import { AISLES, useKitchen, type GroceryRow } from '../../lib/kitchen';

import { AppTextInput } from '../../components/Input';
import { RADIUS, SIZE, SPACE } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
type View_ = 'aisle' | 'recipe' | 'restock';
const SHOW = 4;
// iOS won't present a Modal while another is still dismissing (Home uses the same beat).
const MODAL_HANDOFF_MS = 450;

export default function GroceryScreen() {
  const router = useRouter();
  const k = useKit();
  const kitchen = useKitchen();
  const n = useNutrition();
  const [view, setView] = useState<View_>('aisle');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [why, setWhy] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [searching, setSearching] = useState(false);
  // The add sheet -> food list handoff waits a beat; a screen that closes first never opens it.
  const handoff = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (handoff.current) clearTimeout(handoff.current);
  }, []);
  // The timer reads this, not the render it started in: the add sheet reopened = no food list.
  const addingNow = useRef(adding);
  useEffect(() => {
    addingNow.current = adding;
  }, [adding]);
  const [text, setText] = useState('');

  const all = kitchen.grocery;
  const rows = view === 'restock' ? all.filter((g) => g.source === 'restock') : all;
  const inBasket = (g: GroceryRow) => kitchen.basket.includes(g.id);
  const basket = all.filter(inBasket);
  const recipeIds = new Set(all.filter((g) => g.recipeId).map((g) => g.recipeId));
  const restocks = all.filter((g) => g.source === 'restock').length;

  const aisleColor: Record<string, string> = { produce: A.lime, meat: MACROS[0].color, dry: MACROS[1].color, drinks: A.water, other: A.gray };
  const groups: { key: string; label: string; color: string; items: GroceryRow[] }[] =
    view === 'recipe'
      ? [
          ...kitchen.recipes.map((r) => ({ key: r.id, label: r.name, color: k.accent, items: rows.filter((g) => g.recipeId === r.id) })),
          { key: 'restock', label: 'Pantry restocks', color: A.amber, items: rows.filter((g) => g.source === 'restock') },
          { key: 'mine', label: 'Added by you', color: A.gray, items: rows.filter((g) => g.source === 'mine' || (g.source === 'recipe' && !kitchen.recipes.some((r) => r.id === g.recipeId))) },
        ]
      : AISLES.map((a) => ({ key: a.id, label: a.l, color: aisleColor[a.id] ?? A.gray, items: rows.filter((g) => g.aisle === a.id) }));

  const reason = (g: GroceryRow) =>
    g.source === 'restock'
      ? `On the list because it's ${kitchen.pantry.find((p) => p.id === g.pantryId)?.status === 'out' ? 'out' : 'low'} in your pantry.`
      : g.source === 'recipe'
        ? `For ${kitchen.recipes.find((r) => r.id === g.recipeId)?.name ?? 'a recipe'}: not in your pantry.`
        : 'You added this.';

  // Adding falls the sheet away instead of cutting it (E5 confirm moments).
  const addSheet = useSheetHandle();
  const addTyped = () => {
    if (!text.trim() || addSheet.closing) return; // one add per tap while the sheet falls
    kitchen.addOwnToGrocery(text);
    setText('');
    addSheet.drop(() => setAdding(false));
  };

  return (
    // k.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the fixed
    // Obsidian backdrop sits over it, outside the ScrollView, so it never scrolls with it.
    <View style={{ flex: 1, backgroundColor: k.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20 /* own geometry: screen gutter */, paddingTop: SPACE.md, paddingBottom: 130 /* own geometry: scroll-end clearance */, gap: SPACE.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <IconBtn name="chevL" label="Back" onPress={() => router.back()} iconSize={16} />
          <Text style={{ fontSize: SIZE.xl, ...BOLD, color: k.white, letterSpacing: -0.6 }}>Grocery run</Text>
          <IconBtn name="search" label="Find a food to add" onPress={() => setSearching(true)} />
        </View>

        {/* The basket */}
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.lg, paddingVertical: SPACE.lg }}>
          <Basket items={basket.slice(0, 2).map((g) => stickerFor(g.name))} />
          <View style={{ flex: 1, gap: SPACE.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.sm }}>
              <Text style={{ fontSize: SIZE.xxl, ...BOLD, color: k.white, letterSpacing: -1, lineHeight: 32 }}>{basket.length}</Text>
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>of {all.length} in the basket</Text>
            </View>
            <Bar pct={all.length ? basket.length / all.length : 0} color={k.accent} height={16} />
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>
              {recipeIds.size || restocks
                ? [recipeIds.size ? `${recipeIds.size} recipe${recipeIds.size === 1 ? '' : 's'}` : null, restocks ? `${restocks} pantry restock${restocks === 1 ? '' : 's'}` : null].filter(Boolean).join(' + ')
                : 'Restocks and recipe ingredients'}
            </Text>
          </View>
        </Card>

        <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
          {(
            [
              ['aisle', 'By aisle'],
              ['recipe', 'By recipe'],
              ['restock', 'Restock only'],
            ] as const
          ).map(([id, l]) => (
            <Chip key={id} label={l} on={view === id} color="white" height={38} onPress={() => setView(id)} />
          ))}
        </View>

        {all.length === 0 && (
          <Card style={{ gap: SPACE.sm }}>
            <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>Nothing to buy</Text>
            <Text style={{ fontSize: SIZE.sm, lineHeight: 18, ...BOLD, color: A.muted }}>
              Mark things low or out in your pantry and they land here. A recipe&apos;s &quot;Add missing&quot; and planning the week do the same. Or add your own below.
            </Text>
          </Card>
        )}

        {groups
          .filter((g) => g.items.length)
          .map((g) => {
            const got = g.items.filter(inBasket).length;
            const expanded = !!open[g.key];
            const shown = expanded ? g.items : g.items.slice(0, SHOW);
            const shelves: GroceryRow[][] = [];
            for (let i = 0; i < shown.length; i += 4) shelves.push(shown.slice(i, i + 4));
            const whyItem = g.items.find((x) => x.id === why);
            return (
              <View key={g.key} style={{ backgroundColor: k.card, borderWidth: 2, borderColor: k.line, borderRadius: RADIUS.lg, paddingTop: SPACE.lg, paddingHorizontal: SPACE.md, paddingBottom: SPACE.md, gap: SPACE.md }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACE.sm }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, flex: 1 }}>
                    <View style={{ width: 6, height: 22, borderRadius: 3, backgroundColor: g.color }} />
                    <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white, flexShrink: 1 }} numberOfLines={1}>
                      {g.label}
                    </Text>
                    <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>· {g.items.length}</Text>
                  </View>
                  <Text style={{ fontSize: SIZE.xs, ...BOLD, color: got === g.items.length ? k.accent : A.muted }}>
                    {got === 0 ? `${g.items.length} to grab` : got === g.items.length ? 'all in' : `${got} of ${g.items.length} in`}
                  </Text>
                </View>
                {shelves.map((shelf, si) => ( // index key: items have no identity (shelf rows)
                  <View key={si} style={{ flexDirection: 'row', gap: SPACE.sm, paddingHorizontal: SPACE.sm }}>
                    <View style={{ position: 'absolute', left: 10, right: 10, top: 44, height: 8, borderRadius: 4, backgroundColor: k.line }} />
                    <View style={{ position: 'absolute', left: 10, right: 10, top: 44, height: 3, borderRadius: 2, backgroundColor: A.hair }} />
                    {shelf.map((item) => {
                      const on = inBasket(item);
                      return (
                        <Pressable
                          key={item.id}
                          onPress={() => {
                            haptic('light');
                            kitchen.toggleBasket(item.id);
                          }}
                          onLongPress={() => {
                            haptic('medium');
                            setWhy(why === item.id ? null : item.id);
                          }}
                          delayLongPress={350}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: on }}
                          accessibilityLabel={`${item.name}${item.amount ? `, ${item.amount}` : ''}. Hold for why it's here`}
                          feel="none"
                          style={{ width: 78, alignItems: 'center', gap: SPACE.xs }}
                        >
                          <Sticker id={stickerFor(item.name)} size={52} opacity={on ? 0.35 : 1} />
                          <Text style={{ fontSize: SIZE.xs, ...BOLD, color: on ? A.muted : k.white, textAlign: 'center', lineHeight: 13, textDecorationLine: on ? 'line-through' : 'none' }} numberOfLines={2}>
                            {item.name}
                          </Text>
                          {!!item.amount && (
                            <Text style={{ fontSize: 10.5 /* own geometry: 78 px sticker column */, ...MONO, color: g.color }} numberOfLines={1}>
                              {item.amount}
                            </Text>
                          )}
                          <View style={{ width: 26, height: 26, borderRadius: RADIUS.sm, marginTop: 2, backgroundColor: on ? k.accent : k.tile, borderWidth: on ? 0 : 2, borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}>
                            {on && <Icon name="check" size={14} color={k.onAccent} strokeWidth={3.5} />}
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
                {whyItem && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginHorizontal: SPACE.xs, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: k.tile }}>
                    <Text style={{ flex: 1, fontSize: SIZE.sm, ...BOLD, color: A.muted }}>
                      <Text style={{ color: k.white }}>{whyItem.name}</Text> · {reason(whyItem)}
                    </Text>
                    {whyItem.source !== 'restock' && (
                      <Pressable
                        onPress={() => {
                          kitchen.removeFromGrocery(whyItem.id);
                          setWhy(null);
                        }}
                        accessibilityRole="button"
                        hitSlop={6}
                      >
                        <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.red }}>Remove</Text>
                      </Pressable>
                    )}
                  </View>
                )}
                {g.items.length > SHOW && (
                  <Pressable
                    onPress={() => setOpen((o) => ({ ...o, [g.key]: !expanded }))}
                    accessibilityRole="button"
                    style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.sm, height: 40, borderRadius: RADIUS.md, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line, marginHorizontal: SPACE.xs }}
                  >
                    <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>{expanded ? 'Collapse' : `Show all ${g.items.length}`}</Text>
                    {!expanded && <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>· {g.items.length - SHOW} more</Text>}
                    <Icon name="chevD" size={13} color={k.white} strokeWidth={2.6} />
                  </Pressable>
                )}
              </View>
            );
          })}

        <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, textAlign: 'center' }}>Tap an item to drop it in the basket · it restocks your pantry · hold for why it is here</Text>
      </ScrollView>

      <Footer style={{ flexDirection: 'row' }}>
        <Btn label="+ Add item" onPress={() => setAdding(true)} size="xl" flex={1} style={{ height: 50 }} />
        <Btn
          label={basket.length ? `Done · ${basket.length} into pantry` : 'Tap items as you grab them'}
          onPress={() => {
            // Done moves the whole basket in one tap, so it gets the app's Undo (C3 #16).
            const before = kitchen.shopSnapshot();
            const moved = kitchen.finishShop();
            haptic('success');
            undoable({ label: `${moved || basket.length} into your pantry`, restore: () => kitchen.restoreShop(before) });
          }}
          kind="primary"
          size="xl"
          flex={1.2}
          disabled={!basket.length}
          style={{ height: 50 }}
        />
      </Footer>

      {adding && (
        <Sheet onClose={() => setAdding(false)} handle={addSheet}>
          <SheetTitle title="Add an item" sub="type it, or find it in the food list" onClose={() => setAdding(false)} />
          <AppTextInput
            maxLength={80}
            value={text}
            onChangeText={setText}
            onSubmitEditing={addTyped}
            autoFocus
            returnKeyType="done"
            placeholder="e.g. Paper towels"
            placeholderTextColor={A.dim}
            style={{ height: 52, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: text ? k.accent : k.line, borderBottomWidth: 4, color: k.white, fontSize: SIZE.md, paddingHorizontal: SPACE.lg, ...BOLD }}
          />
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            <Btn
              label="Find a food"
              onPress={() => {
                setAdding(false);
                // The food list is its own Modal: iOS won't present it while this sheet is still closing.
                if (handoff.current) clearTimeout(handoff.current);
                handoff.current = setTimeout(() => {
                  if (!addingNow.current) setSearching(true);
                }, MODAL_HANDOFF_MS);
              }}
              size="lg"
              flex={1}
              left={<Icon name="search" size={14} color={k.white} strokeWidth={2.6} />}
            />
            <Btn label="Add" onPress={addTyped} kind="primary" size="lg" flex={1} disabled={!text.trim()} />
          </View>
        </Sheet>
      )}
      {searching && (
        <FoodSheet
          mealLabel="Grocery"
          macro="p"
          target={ZERO}
          eaten={ZERO}
          recent={n.recentFoods}
          favorites={n.favorites}
          pickOnly
          onClose={() => setSearching(false)}
          onAdd={(food) => {
            kitchen.addFoodToGrocery(food);
            setSearching(false);
          }}
        />
      )}
    </SafeAreaView>
    </View>
  );
}

/** The wicker basket (canvas), with what's already in it peeking out. */
function Basket({ items }: { items: (keyof typeof STICKERS)[] }) {
  const ink = '#070709';
  return (
    <Svg width={120} height={96} viewBox="0 0 120 96">
      <Ellipse cx={60} cy={90} rx={46} ry={6} fill="#000" opacity={0.5} />
      {items.map((id, i) => { // index key: static list (two sticker slots, ids can repeat)
        const Glyph = STICKERS[id];
        return (
          <G key={i} transform={`translate(${i ? 74 : 46} ${i ? 32 : 34}) scale(0.55)`}>
            <Glyph />
          </G>
        );
      })}
      <Path d="M14 40 L106 40 L96 86 L24 86 Z" fill="#b8864f" stroke={ink} strokeWidth={3} strokeLinejoin="round" />
      <Path d="M14 40 L106 40 L104 50 L16 50 Z" fill="#d6b88a" stroke={ink} strokeWidth={3} strokeLinejoin="round" />
      <Path d="M26 56 L94 56 M24 66 L96 66 M22 76 L98 76" stroke={ink} strokeWidth={2} opacity={0.35} />
      <Path d="M40 40 C40 14 80 14 80 40" fill="none" stroke={ink} strokeWidth={7} strokeLinecap="round" />
      <Path d="M40 40 C40 14 80 14 80 40" fill="none" stroke="#f4f4f5" strokeWidth={3.5} strokeLinecap="round" />
    </Svg>
  );
}
