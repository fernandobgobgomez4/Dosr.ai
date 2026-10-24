// Moved from app/more/food.tsx on feat/nutrition-v2. AddFoodSheet (search, barcode, favorites)
// is reused by the new Plate screen; the rest is the old page, unrouted.
// Nutrition — day navigator, calorie ring, macro tracking, water, meal
// sections. Ported fresh from the web build's NutritionScreen (App.jsx.txt:9905)
// plus its NutritionWaterCard, AddFoodModal and GoalsModal.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Pressable } from '../../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH } from '../../lib/depth';
import { haptic } from '../../lib/haptics';
import { fonts } from '../../lib/theme';
import {
  FOOD_DB,
  MEAL_TYPES,
  OZ_G,
  displayServ,
  portionMult,
  servGrams,
  type Food,
  type Goals,
} from '../../lib/foods';
import { useAppData } from '../../lib/AppDataContext';
import { daysBetween, localDateStr, parseLocalDate, shiftDays } from '../../lib/dates';
import {
  ACTIVITY_FACTORS,
  GOAL_FACTORS,
  computeNutritionGoalsFromDemographics,
  type Demographics,
  type NutritionGoals,
} from '../../lib/demographics';
import { Icon } from '../../components/Icon';
import { useSelectPop } from '../../components/SelectPop';
import { MOTION } from '../../lib/motion';
import { DemographicsSheet } from '../../components/DemographicsSheet';
import { useWinFeedback } from '../../components/winFeedback';
import { Bounce } from '../../components/Bounce';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { AnimatedBar } from '../../components/AnimatedBar';
import { AnimatedRing } from '../../components/AnimatedRing';

// GOALS_DEFAULT moved to lib/foods (shared with AppDataContext).
const MACRO_COLORS = { p: '#fb7185', c: '#fbbf24', f: '#22d3ee', fib: '#84cc16' };

// ── Meal icons — small custom SVGs (not in the shared icon set) ──────────────
function MealIcon({ name, size, color }: { name: string; size: number; color: string }) {
  const props = {
    fill: 'none' as const,
    stroke: color,
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'breakfast' && (
        <>
          <Path d="M3 18h18" {...props} />
          <Path d="M5 14a7 7 0 0114 0" {...props} />
          <Path d="M12 2v4" {...props} />
          <Path d="M4 10l2 1.5" {...props} />
          <Path d="M20 10l-2 1.5" {...props} />
        </>
      )}
      {name === 'lunch' && (
        <>
          <Circle cx={12} cy={12} r={9} {...props} />
          <Circle cx={12} cy={12} r={5} {...props} />
        </>
      )}
      {name === 'dinner' && (
        <Path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" {...props} />
      )}
      {name === 'snack' && (
        <>
          <Path d="M12 6c-2-3-6-3-7 0-1 3 1 8 4 11 1 1 2 1 3 0 1 1 2 1 3 0 3-3 5-8 4-11-1-3-5-3-7 0z" {...props} />
          <Path d="M12 6c0-2 1-3 2-4" {...props} />
        </>
      )}
    </Svg>
  );
}

// ── Calorie progress ring ────────────────────────────────────────────────────
function CalorieRing({ pct, value, goal }: { pct: number; value: number; goal: number }) {
  const { colors, accent } = useTheme();
  return (
    <View
      style={{
        width: 104,
        height: 104,
        borderRadius: 52,
        boxShadow: `0px 0px 20px rgba(${accent.rgb}, 0.6)`,
      }}
    >
      <AnimatedRing pct={pct} size={104} stroke={6} color={colors.em} trackColor={colors.sub}>
        <View style={{ alignItems: 'center', justifyContent: 'center' }}>
          <AnimatedNumber
            value={value}
            style={{ fontSize: 24, fontWeight: '800', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.72 }}
          />
          <Text
            style={{
              fontSize: 8.5,
              color: colors.mutedHi,
              fontWeight: '700',
              fontFamily: fonts.bold,
              letterSpacing: 1,
              textTransform: 'uppercase',
              marginTop: 2,
            }}
          >
            of {goal}
          </Text>
          <Text style={{ fontSize: 8, color: colors.em, fontWeight: '700', fontFamily: fonts.mono, marginTop: 1 }}>
            cal
          </Text>
        </View>
      </AnimatedRing>
    </View>
  );
}

// ── Water card ───────────────────────────────────────────────────────────────
function WaterCard({ water, addWater, goal }: { water: number; addWater: (d: number) => void; goal: number }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 13,
        paddingVertical: 12,
        paddingHorizontal: 14,
        boxShadow: '0px 0px 16px rgba(34,211,238,0.3)',
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 9 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: 9,
              backgroundColor: 'rgba(34,211,238,0.14)',
              borderWidth: 1,
              borderColor: 'rgba(34,211,238,0.32)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="droplet" size={15} color="#22d3ee" />
          </View>
          <View>
            <Text style={{ fontSize: 12.5, color: colors.white, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.13 }}>
              Hydration
            </Text>
            <Text style={{ fontSize: 10.5, color: colors.mutedHi, marginTop: 1, fontFamily: fonts.mono, fontWeight: '500' }}>
              {water * 8}oz of {goal * 8}oz
            </Text>
          </View>
        </View>
        <Text style={{ fontSize: 14, color: '#22d3ee', fontWeight: '800', fontFamily: fonts.mono }}>
          {water}/{goal}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 5 }}>
        {Array.from({ length: goal }).map((_, i) => {
          const filled = i < water;
          return (
            <Pressable
              key={i}
              onPress={() => {
                haptic('light');
                addWater(i < water ? -1 : 1);
              }}
              hitSlop={6}
              style={{ flex: 1, height: 30 }}
            >
              <Svg viewBox="0 0 24 30" width="100%" height="100%">
                <Path
                  d="M5 4 L19 4 L17 26 Q12 28 7 26 Z"
                  fill="none"
                  stroke="rgba(34,211,238,0.4)"
                  strokeWidth={1.5}
                  strokeLinejoin="round"
                />
                {filled && (
                  <Path d="M5.5 4.5 L18.5 4.5 L16.5 25.5 Q12 27.5 7.5 25.5 Z" fill="rgba(34,211,238,0.8)" />
                )}
              </Svg>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// ── Food row (search / favorites list) ──────────────────────────────────────
function FoodRow({
  food,
  fav,
  onPick,
  onToggleFav,
}: {
  food: Food;
  fav: boolean;
  onPick: () => void;
  onToggleFav: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 8,
        paddingHorizontal: 10,
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
      }}
    >
      <Pressable style={{ flex: 1 }} onPress={onPick}>
        <Text style={{ fontSize: 11.5, color: colors.white, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.115 }}>
          {food.name}
        </Text>
        {/* Per natural portion (e.g. "1 breast (172g)"), not per lab-100g. */}
        <Text style={{ fontSize: 10, color: colors.mutedHi, marginTop: 1, fontFamily: fonts.mono, fontWeight: '500' }}>
          {food.brand} · {displayServ(food)} · {Math.round(food.cal * portionMult(food))}cal ·{' '}
          {Math.round(food.p * portionMult(food))}p {Math.round(food.c * portionMult(food))}c{' '}
          {Math.round(food.f * portionMult(food))}f
        </Text>
      </Pressable>
      <Pressable onPress={onToggleFav} hitSlop={6} style={{ padding: 5 }}>
        <Icon name="star" size={14} color={fav ? '#fbbf24' : colors.mutedHi} filled={fav} />
      </Pressable>
    </View>
  );
}

// ── Add Food tab button — own component so useSelectPop runs once per tab ─────
function AddFoodTab({
  tab,
  active,
  onPress,
}: {
  tab: { id: string; l: string; ic: 'search' | 'calc' | 'heart' };
  active: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const pop = useSelectPop(active);
  return (
    <Pressable
      onPress={onPress}
      style={{
        flex: 1,
        backgroundColor: active ? colors.em : 'transparent',
        borderRadius: 8,
        paddingVertical: 12,
        minHeight: 44,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', gap: 5 }, pop]}>
        <Icon name={tab.ic} size={11} color={active ? '#000' : colors.mutedHi} filled={active} />
        <Text
          style={{
            fontSize: 11,
            fontWeight: '700',
            fontFamily: fonts.bold,
            color: active ? '#000' : colors.mutedHi,
          }}
        >
          {tab.l}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

// ── Add Food bottom sheet ────────────────────────────────────────────────────
export function AddFoodSheet({
  mealId,
  mealName,
  initialTab = 'search',
  favorites,
  onToggleFav,
  onClose,
  onSave,
}: {
  mealId: string;
  mealName?: string;
  initialTab?: 'search' | 'barcode' | 'favs';
  favorites: string[];
  onToggleFav: (id: string) => void;
  onClose: () => void;
  onSave: (food: Food, servings: number) => void;
}) {
  const { colors } = useTheme();
  const [tab, setTab] = useState<'search' | 'barcode' | 'favs'>(initialTab);
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<Food | null>(null);
  // Amount + unit — "1.5 servings", "150 g" or "6 oz". Stored as text so the
  // user can type decimals freely; converted to a base-serv multiplier on save.
  const [amount, setAmount] = useState('1');
  const [unit, setUnit] = useState<'serv' | 'g' | 'oz'>('serv');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [offResults, setOffResults] = useState<Food[]>([]);
  const [offLoading, setOffLoading] = useState(false);
  const [camPermission, requestCamPermission] = useCameraPermissions();
  const [scanActive, setScanActive] = useState(false);
  const scanLockRef = useRef(false);

  // Fresh amount each time a food is picked.
  useEffect(() => {
    setAmount('1');
    setUnit('serv');
  }, [picked?.id]);

  // Base-serv gram weight (null = unknown → only "serving" entry available).
  const baseG = picked ? servGrams(picked) : null;
  // Multiplier applied to the picked food's base-serv macros.
  const amountNum = parseFloat(amount.replace(',', '.'));
  const mult =
    !picked || isNaN(amountNum) || amountNum <= 0
      ? 0
      : unit === 'serv'
        ? amountNum * portionMult(picked)
        : baseG
          ? (unit === 'g' ? amountNum : amountNum * OZ_G) / baseG
          : amountNum;
  // Step sizes / quick chips per unit.
  const step = unit === 'serv' ? 0.5 : unit === 'g' ? 25 : 1;
  const minAmt = unit === 'serv' ? 0.5 : unit === 'g' ? 5 : 0.5;
  const quick = unit === 'serv' ? [0.5, 1, 1.5, 2] : unit === 'g' ? [50, 100, 150, 200] : [3, 4, 6, 8];
  const bump = (d: number) => {
    haptic('tick');
    const cur = isNaN(amountNum) ? 0 : amountNum;
    const next = Math.max(minAmt, Math.round((cur + d) * 100) / 100);
    setAmount(String(next));
  };

  // Live Open Food Facts search — millions of openly-licensed (ODbL) products.
  // Runs debounced as the user types (>=2 chars) on the Search tab and is shown
  // below the bundled common-foods list. A picked result persists as a custom
  // food on save (saveFood already handles non-bundled ids), so it resolves in
  // the log + syncs like any other entry.
  useEffect(() => {
    if (tab !== 'search') return;
    const q = search.trim();
    if (q.length < 2) {
      setOffResults([]);
      setOffLoading(false);
      return;
    }
    let cancelled = false;
    setOffLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(
            q,
          )}&search_simple=1&action=process&json=1&page_size=25&fields=code,product_name,brands,nutriments,serving_size`,
        );
        const data = await res.json();
        if (cancelled) return;
        const mapped: Food[] = (data.products || [])
          .map((p: any) => {
            const n = p.nutriments || {};
            const cal = Math.round(
              n['energy-kcal_100g'] ??
                n['energy-kcal'] ??
                (n['energy_100g'] ? n['energy_100g'] / 4.184 : 0),
            );
            return {
              id: `off_${p.code}`,
              name: (p.product_name || '').trim(),
              brand: (p.brands || 'Generic').split(',')[0].trim(),
              serv: p.serving_size || '100g',
              cal,
              p: Math.round((n['proteins_100g'] ?? 0) * 10) / 10,
              c: Math.round((n['carbohydrates_100g'] ?? 0) * 10) / 10,
              f: Math.round((n['fat_100g'] ?? 0) * 10) / 10,
              fib: Math.round((n['fiber_100g'] ?? 0) * 10) / 10,
              cat: 'search',
            } as Food;
          })
          .filter((f: Food) => f.name && f.cal > 0)
          .filter((f: Food) => !FOOD_DB.some((b) => b.name.toLowerCase() === f.name.toLowerCase()));
        setOffResults(mapped);
      } catch {
        if (!cancelled) setOffResults([]);
      } finally {
        if (!cancelled) setOffLoading(false);
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, tab]);

  const filtered = search
    ? FOOD_DB.filter(
        (f) =>
          f.name.toLowerCase().includes(search.toLowerCase()) ||
          f.brand.toLowerCase().includes(search.toLowerCase()),
      ).slice(0, 40)
    : FOOD_DB.slice(0, 50);
  const favs = FOOD_DB.filter((f) => favorites.includes(f.id));
  const mealLabel = mealName ?? (MEAL_TYPES.find((m) => m.id === mealId)?.l || mealId);

  const lookupBarcode = async (code: string) => {
    setScanning(true);
    setScanError('');
    try {
      const res = await fetch(
        `https://world.openfoodfacts.org/api/v0/product/${encodeURIComponent(code)}.json`,
      );
      const data = await res.json();
      if (data.status !== 1 || !data.product) {
        setScanError(`I couldn't find ${code} in the database. Try searching by name instead.`);
        setScanning(false);
        return;
      }
      const p = data.product;
      const n = p.nutriments || {};
      const cal100 =
        n['energy-kcal_100g'] ?? n['energy-kcal'] ?? Math.round((n['energy_100g'] ?? 0) / 4.184);
      setPicked({
        id: `off_${code}`,
        name: p.product_name || p.generic_name || `Product ${code}`,
        brand: p.brands || 'Generic',
        serv: '100g',
        cal: Math.round(cal100 || 0),
        p: Math.round((n['proteins_100g'] ?? 0) * 10) / 10,
        c: Math.round((n['carbohydrates_100g'] ?? 0) * 10) / 10,
        f: Math.round((n['fat_100g'] ?? 0) * 10) / 10,
        fib: Math.round((n['fiber_100g'] ?? 0) * 10) / 10,
        cat: 'scanned',
      });
      setScanning(false);
    } catch {
      setScanError("I couldn't reach the food database. Check your connection and try again.");
      setScanning(false);
    }
  };

  const submitBarcode = () => {
    const code = barcodeInput.replace(/\D/g, '');
    if (code.length < 8 || code.length > 14) {
      setScanError("Barcodes are usually 8-14 digits — looks like that one's off.");
      return;
    }
    lookupBarcode(code);
  };

  // Called by the live camera scanner. onBarcodeScanned fires repeatedly, so a
  // ref locks it after the first read until we've handled the lookup.
  const handleBarcodeScan = (data: string) => {
    if (scanLockRef.current) return;
    scanLockRef.current = true;
    haptic('success');
    setScanActive(false);
    const code = (data || '').replace(/\D/g, '');
    setBarcodeInput(code);
    if (code.length >= 8 && code.length <= 14) lookupBarcode(code);
    else setScanError("That didn't read as a valid barcode — try again or type it in.");
    setTimeout(() => {
      scanLockRef.current = false;
    }, 1500);
  };

  const startScan = async () => {
    haptic('light');
    setScanError('');
    scanLockRef.current = false;
    if (camPermission?.granted) {
      setScanActive(true);
      return;
    }
    const res = await requestCamPermission();
    if (res?.granted) setScanActive(true);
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
  };
  const TABS = [
    { id: 'search', l: 'Search', ic: 'search' as const },
    { id: 'barcode', l: 'Barcode', ic: 'calc' as const },
    { id: 'favs', l: 'Favorites', ic: 'heart' as const },
  ];

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: colors.border,
              maxHeight: '90%',
            }}
          >
            <ScrollView
              contentContainerStyle={{ paddingTop: 22, paddingHorizontal: 20, paddingBottom: 28 }}
              keyboardShouldPersistTaps="handled"
            >
              <View
                style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: 16 }}
              />
              <View
                style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}
              >
                <View>
                  <Text style={{ fontSize: 19, fontWeight: '800', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.475 }}>
                    Add Food
                  </Text>
                  <Text style={{ fontSize: 11.5, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular }}>
                    {mealLabel}
                  </Text>
                </View>
                <Pressable
                  onPress={onClose}
                  hitSlop={6}
                  style={{
                    backgroundColor: colors.sub,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 9,
                    width: 36,
                    height: 36,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="x" size={13} color={colors.muted} />
                </Pressable>
              </View>

              {!picked && (
                <>
                  {/* Tabs */}
                  <View
                    style={{
                      flexDirection: 'row',
                      gap: 5,
                      backgroundColor: colors.card,
                      ...CARD_DEPTH,
                      padding: 4,
                      borderRadius: 11,
                      borderWidth: 1,
                      borderColor: colors.border,
                      marginBottom: 12,
                    }}
                  >
                    {TABS.map((t) => (
                      <AddFoodTab
                        key={t.id}
                        tab={t}
                        active={tab === t.id}
                        onPress={() => setTab(t.id as any)}
                      />
                    ))}
                  </View>

                  {tab === 'search' && (
                    <>
                      <TextInput
                        value={search}
                        onChangeText={setSearch}
                        placeholder="Search foods & drinks…"
                        placeholderTextColor={colors.muted}
                        style={[IS, { marginBottom: 10 }]}
                      />
                      <View style={{ gap: 5 }}>
                        {filtered.map((food) => (
                          <FoodRow
                            key={food.id}
                            food={food}
                            fav={favorites.includes(food.id)}
                            onPick={() => setPicked(food)}
                            onToggleFav={() => onToggleFav(food.id)}
                          />
                        ))}

                        {/* Live Open Food Facts results — the long tail beyond the bundled list */}
                        {search.trim().length >= 2 && (offLoading || offResults.length > 0) && (
                          <>
                            <Text
                              style={{
                                fontSize: 9.5,
                                color: colors.mutedHi,
                                fontWeight: '700',
                                fontFamily: fonts.bold,
                                letterSpacing: 0.6,
                                textTransform: 'uppercase',
                                marginTop: 8,
                                marginBottom: 2,
                              }}
                            >
                              {offLoading ? 'Searching Open Food Facts…' : 'Open Food Facts'}
                            </Text>
                            {offResults.map((food) => (
                              <FoodRow
                                key={food.id}
                                food={food}
                                fav={favorites.includes(food.id)}
                                onPick={() => setPicked(food)}
                                onToggleFav={() => onToggleFav(food.id)}
                              />
                            ))}
                          </>
                        )}

                        {filtered.length === 0 && offResults.length === 0 && !offLoading && !!search && (
                          <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center', paddingVertical: 20, fontFamily: fonts.regular }}>
                            No foods match &quot;{search}&quot;
                          </Text>
                        )}
                      </View>
                    </>
                  )}

                  {tab === 'barcode' && (
                    <View style={{ gap: 10 }}>
                      <View
                        style={{
                          backgroundColor: colors.card,
                          ...CARD_DEPTH,
                          borderWidth: 1,
                          borderColor: colors.border,
                          borderRadius: 13,
                          padding: 14,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 10,
                        }}
                      >
                        <View
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: 10,
                            backgroundColor: colors.emDim,
                            borderWidth: 1,
                            borderColor: colors.emLine,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Icon name="calc" size={16} color={colors.em} strokeWidth={2} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 13, fontWeight: '800', color: colors.white, fontFamily: fonts.bold }}>
                            Barcode lookup
                          </Text>
                          <Text style={{ fontSize: 10.5, color: colors.mutedHi, fontFamily: fonts.regular, marginTop: 1 }}>
                            Scan or type a UPC · OpenFoodFacts (3M+ products)
                          </Text>
                        </View>
                      </View>

                      {/* Live camera scanner */}
                      {scanActive ? (
                        <View
                          style={{
                            height: 220,
                            borderRadius: 14,
                            overflow: 'hidden',
                            borderWidth: 1,
                            borderColor: colors.emLine,
                            backgroundColor: '#000',
                          }}
                        >
                          <CameraView
                            style={{ flex: 1 }}
                            barcodeScannerSettings={{
                              barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39'],
                            }}
                            onBarcodeScanned={(r) => handleBarcodeScan(r.data)}
                          />
                          <View
                            pointerEvents="none"
                            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}
                          >
                            <View style={{ width: '72%', height: 88, borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)', borderRadius: 10 }} />
                          </View>
                          <Pressable
                            onPress={() => setScanActive(false)}
                            hitSlop={6}
                            style={{ position: 'absolute', top: 8, right: 8, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 8, paddingVertical: 12, paddingHorizontal: 16, minHeight: 44, justifyContent: 'center' }}
                          >
                            <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700', fontFamily: fonts.bold }}>Cancel</Text>
                          </Pressable>
                        </View>
                      ) : (
                        <Pressable
                          onPress={startScan}
                          style={{
                            backgroundColor: colors.em,
                            borderRadius: 11,
                            paddingVertical: 16,
                            minHeight: 52,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 7,
                          }}
                        >
                          <Icon name="camera" size={15} color="#000" strokeWidth={2.2} />
                          <Text style={{ fontSize: 13, fontWeight: '800', fontFamily: fonts.bold, color: '#000', letterSpacing: -0.13 }}>
                            Scan barcode
                          </Text>
                        </Pressable>
                      )}

                      {camPermission && !camPermission.granted && camPermission.canAskAgain === false && (
                        <Text style={{ fontSize: 10.5, color: colors.mutedHi, fontFamily: fonts.regular, textAlign: 'center', lineHeight: 15 }}>
                          Camera access is off. Enable it for DOSR in your device Settings to scan barcodes.
                        </Text>
                      )}

                      {/* Manual entry — the side option */}
                      <Text
                        style={{
                          fontSize: 9.5,
                          color: colors.mutedHi,
                          fontWeight: '700',
                          fontFamily: fonts.bold,
                          letterSpacing: 0.6,
                          textTransform: 'uppercase',
                          marginTop: 2,
                        }}
                      >
                        Or enter the number
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        <TextInput
                          value={barcodeInput}
                          onChangeText={(v) => {
                            setBarcodeInput(v);
                            setScanError('');
                          }}
                          placeholder="UPC (8–14 digits)"
                          placeholderTextColor={colors.muted}
                          keyboardType="number-pad"
                          style={[IS, { flex: 1, fontFamily: fonts.mono }]}
                        />
                        <Pressable
                          onPress={submitBarcode}
                          disabled={!barcodeInput.trim() || scanning}
                          style={{
                            backgroundColor: barcodeInput.trim() ? colors.emDim : colors.sub,
                            borderWidth: 1,
                            borderColor: barcodeInput.trim() ? colors.emLine : colors.border,
                            borderRadius: 9,
                            paddingVertical: 12,
                            paddingHorizontal: 16,
                            minHeight: 44,
                            justifyContent: 'center',
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: '800',
                              fontFamily: fonts.bold,
                              color: barcodeInput.trim() ? colors.em : colors.muted,
                            }}
                          >
                            {scanning ? '…' : 'Look up'}
                          </Text>
                        </Pressable>
                      </View>
                      {!!scanError && (
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'flex-start',
                            gap: 8,
                            paddingVertical: 9,
                            paddingHorizontal: 11,
                            backgroundColor: 'rgba(251,113,133,0.08)',
                            borderWidth: 1,
                            borderColor: 'rgba(251,113,133,0.3)',
                            borderRadius: 10,
                          }}
                        >
                          <Icon name="warn" size={12} color="#fb7185" />
                          <Text style={{ flex: 1, fontSize: 11, color: '#fb7185', fontFamily: fonts.regular, fontWeight: '600', lineHeight: 15.4 }}>
                            {scanError}
                          </Text>
                        </View>
                      )}
                    </View>
                  )}

                  {tab === 'favs' &&
                    (favs.length === 0 ? (
                      <View
                        style={{
                          backgroundColor: colors.card,
                          ...CARD_DEPTH,
                          borderWidth: 1,
                          borderColor: colors.border,
                          borderStyle: 'dashed',
                          borderRadius: 12,
                          paddingVertical: 22,
                          paddingHorizontal: 16,
                          alignItems: 'center',
                        }}
                      >
                        <Text style={{ fontSize: 12, color: colors.text, fontWeight: '700', fontFamily: fonts.bold }}>
                          No favorites yet.
                        </Text>
                        <Text style={{ fontSize: 11, color: colors.mutedHi, marginTop: 3, fontFamily: fonts.regular, textAlign: 'center' }}>
                          Tap the star on any food and I&apos;ll keep them here for you.
                        </Text>
                      </View>
                    ) : (
                      <View style={{ gap: 5 }}>
                        {favs.map((food) => (
                          <FoodRow
                            key={food.id}
                            food={food}
                            fav
                            onPick={() => setPicked(food)}
                            onToggleFav={() => onToggleFav(food.id)}
                          />
                        ))}
                      </View>
                    ))}
                </>
              )}

              {picked && (
                <View style={{ gap: 12 }}>
                  <View
                    style={{
                      backgroundColor: colors.card,
                      ...CARD_DEPTH,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: 12,
                      paddingVertical: 13,
                      paddingHorizontal: 14,
                    }}
                  >
                    <Text style={{ fontSize: 14, fontWeight: '700', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.21 }}>
                      {picked.name}
                    </Text>
                    <Text style={{ fontSize: 11, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular }}>
                      {picked.brand} · 1 serving = {displayServ(picked)}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 6, marginTop: 11 }}>
                      {[
                        { l: 'Cal', v: String(Math.round(picked.cal * mult)), c: colors.em },
                        { l: 'P', v: `${Math.round(picked.p * mult)}g`, c: MACRO_COLORS.p },
                        { l: 'C', v: `${Math.round(picked.c * mult)}g`, c: MACRO_COLORS.c },
                        { l: 'F', v: `${Math.round(picked.f * mult)}g`, c: MACRO_COLORS.f },
                      ].map((s) => (
                        <View
                          key={s.l}
                          style={{
                            flex: 1,
                            backgroundColor: colors.surface,
                            borderWidth: 1,
                            borderColor: colors.border,
                            borderRadius: 8,
                            paddingVertical: 7,
                            alignItems: 'center',
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 9,
                              color: colors.mutedHi,
                              fontWeight: '700',
                              fontFamily: fonts.bold,
                              letterSpacing: 0.72,
                              textTransform: 'uppercase',
                            }}
                          >
                            {s.l}
                          </Text>
                          <Text style={{ fontSize: 13, color: s.c, fontWeight: '800', fontFamily: fonts.mono, marginTop: 2 }}>
                            {s.v}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                  <View>
                    <Text
                      style={{
                        fontSize: 10,
                        color: colors.mutedHi,
                        fontWeight: '700',
                        fontFamily: fonts.bold,
                        letterSpacing: 1,
                        textTransform: 'uppercase',
                        marginBottom: 8,
                      }}
                    >
                      How much
                    </Text>

                    {/* Unit selector — servings always; g/oz when the base
                        serving has a known gram weight. */}
                    <View
                      style={{
                        flexDirection: 'row',
                        gap: 4,
                        backgroundColor: colors.bg,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: 11,
                        padding: 4,
                        marginBottom: 10,
                      }}
                    >
                      {([
                        { id: 'serv' as const, l: 'servings' },
                        ...(baseG ? [{ id: 'g' as const, l: 'grams' }, { id: 'oz' as const, l: 'oz' }] : []),
                      ]).map((u) => {
                        const active = unit === u.id;
                        return (
                          <Pressable
                            key={u.id}
                            onPress={() => {
                              if (unit === u.id) return;
                              haptic('tick');
                              // Convert the current amount into the new unit so
                              // switching units never changes what you logged.
                              if (picked && baseG && !isNaN(amountNum) && amountNum > 0) {
                                const grams =
                                  unit === 'serv'
                                    ? amountNum * portionMult(picked) * baseG
                                    : unit === 'g'
                                      ? amountNum
                                      : amountNum * OZ_G;
                                const next =
                                  u.id === 'serv'
                                    ? grams / (portionMult(picked) * baseG)
                                    : u.id === 'g'
                                      ? grams
                                      : grams / OZ_G;
                                setAmount(String(Math.round(next * 10) / 10));
                              }
                              setUnit(u.id);
                            }}
                            hitSlop={6}
                            style={{
                              flex: 1,
                              alignItems: 'center',
                              justifyContent: 'center',
                              paddingVertical: 9,
                              minHeight: 38,
                              borderRadius: 8,
                              backgroundColor: active ? colors.emDim : 'transparent',
                              borderWidth: 1,
                              borderColor: active ? colors.emLine : 'transparent',
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 12.5,
                                fontWeight: '700',
                                fontFamily: fonts.bold,
                                color: active ? colors.em : colors.mutedHi,
                              }}
                            >
                              {u.l}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    {/* Amount: − / direct entry / + */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Pressable
                        onPress={() => bump(-step)}
                        hitSlop={6}
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: 10,
                          backgroundColor: colors.card,
                          ...CARD_DEPTH,
                          borderWidth: 1,
                          borderColor: colors.border,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Text style={{ color: colors.text, fontSize: 18, fontWeight: '600' }}>−</Text>
                      </Pressable>
                      <View
                        style={{
                          flex: 1,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                          backgroundColor: colors.bg,
                          borderWidth: 1,
                          borderColor: colors.border,
                          borderRadius: 10,
                        }}
                      >
                        <TextInput
                          value={amount}
                          onChangeText={setAmount}
                          keyboardType="decimal-pad"
                          selectTextOnFocus
                          style={{
                            paddingVertical: 10,
                            fontSize: 16,
                            fontFamily: fonts.mono,
                            fontWeight: '700',
                            color: colors.white,
                            textAlign: 'center',
                            minWidth: 64,
                          }}
                        />
                        <Text style={{ fontSize: 11, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                          {unit === 'serv' ? (amountNum === 1 ? 'serving' : 'servings') : unit}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => bump(step)}
                        hitSlop={6}
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: 10,
                          backgroundColor: colors.card,
                          ...CARD_DEPTH,
                          borderWidth: 1,
                          borderColor: colors.border,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Text style={{ color: colors.text, fontSize: 18, fontWeight: '600' }}>+</Text>
                      </Pressable>
                    </View>

                    {/* Quick amounts for the active unit */}
                    <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
                      {quick.map((q) => {
                        const active = !isNaN(amountNum) && Math.abs(amountNum - q) < 0.001;
                        return (
                          <Pressable
                            key={q}
                            onPress={() => {
                              haptic('tick');
                              setAmount(String(q));
                            }}
                            hitSlop={6}
                            style={{
                              flex: 1,
                              alignItems: 'center',
                              paddingVertical: 9,
                              borderRadius: 8,
                              backgroundColor: active ? colors.emDim : colors.card,
                              borderWidth: 1,
                              borderColor: active ? colors.emLine : colors.border,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 12,
                                fontWeight: '700',
                                fontFamily: fonts.mono,
                                color: active ? colors.em : colors.text,
                              }}
                            >
                              {q}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                  <Bounce
                    onPress={() => {
                      if (mult <= 0) return;
                      onSave(picked, Math.round(mult * 100) / 100);
                    }}
                    haptic={null}
                    style={{
                      backgroundColor: mult > 0 ? colors.em : colors.sub,
                      paddingVertical: 16,
                      minHeight: 52,
                      borderRadius: 11,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: '800',
                        fontFamily: fonts.bold,
                        color: mult > 0 ? '#000' : colors.muted,
                        letterSpacing: -0.13,
                      }}
                    >
                      Add to {mealLabel}
                    </Text>
                  </Bounce>
                  <Pressable onPress={() => setPicked(null)} hitSlop={6} style={{ alignItems: 'center', justifyContent: 'center', minHeight: 44, padding: 6 }}>
                    <Text style={{ fontSize: 11, fontWeight: '600', fontFamily: fonts.bold, color: colors.mutedHi }}>
                      ← Pick a different food
                    </Text>
                  </Pressable>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Goals bottom sheet ───────────────────────────────────────────────────────
function GoalsSheet({
  goals,
  setGoals,
  demographics,
  onClose,
  onEditDemographics,
}: {
  goals: Goals;
  setGoals: (g: Goals) => void;
  demographics: Demographics | null;
  onClose: () => void;
  onEditDemographics: () => void;
}) {
  const { colors } = useTheme();
  const [g, setG] = useState<Goals>(goals);

  const hasDemo = !!(
    demographics &&
    demographics.age &&
    demographics.gender &&
    demographics.heightCm &&
    demographics.weightKg
  );

  // Personalized presets via the shared computeNutritionGoalsFromDemographics
  // (honours activity + goal). Generic fallback when demographics aren't set.
  const presets = useMemo(() => {
    if (!hasDemo || !demographics) {
      return [
        { l: 'Cut', cal: 2200, p: 200, c: 200, f: 60, fib: 30 },
        { l: 'Recomp', cal: 2600, p: 200, c: 280, f: 75, fib: 35 },
        { l: 'Lean Bulk', cal: 3000, p: 200, c: 350, f: 85, fib: 35 },
        { l: 'Bulk', cal: 3400, p: 200, c: 420, f: 95, fib: 40 },
      ];
    }
    const buildFor = (label: string, goalKey: 'cut' | 'maintain' | 'bulk') => {
      const n =
        computeNutritionGoalsFromDemographics({ ...demographics, goal: goalKey }) ||
        ({ cal: 0, p: 0, c: 0, f: 0, fib: 0 } as NutritionGoals);
      return { l: label, cal: n.cal, p: n.p, c: n.c, f: n.f, fib: n.fib };
    };
    return [
      buildFor('Cut', 'cut'),
      buildFor('Maintain', 'maintain'),
      buildFor('Lean Bulk', 'bulk'),
    ];
  }, [hasDemo, demographics]);

  const activityLabel = demographics?.activity
    ? ACTIVITY_FACTORS[demographics.activity].l
    : null;
  const goalLabel = demographics?.goal ? GOAL_FACTORS[demographics.goal].l : null;

  const LS = {
    fontSize: 10,
    color: colors.mutedHi,
    fontWeight: '700' as const,
    fontFamily: fonts.bold,
    letterSpacing: 1,
    textTransform: 'uppercase' as const,
    marginBottom: 5,
  };
  const FIELDS: { k: keyof Goals; l: string; u: string; c: string }[] = [
    { k: 'cal', l: 'Calories', u: 'kcal', c: colors.em },
    { k: 'p', l: 'Protein', u: 'g', c: MACRO_COLORS.p },
    { k: 'c', l: 'Carbs', u: 'g', c: MACRO_COLORS.c },
    { k: 'f', l: 'Fat', u: 'g', c: MACRO_COLORS.f },
    { k: 'fib', l: 'Fiber', u: 'g', c: MACRO_COLORS.fib },
    { k: 'water', l: 'Water', u: 'cups', c: '#22d3ee' },
  ];

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: colors.border,
              maxHeight: '90%',
            }}
          >
            <ScrollView
              contentContainerStyle={{ paddingTop: 22, paddingHorizontal: 20, paddingBottom: 28 }}
              keyboardShouldPersistTaps="handled"
            >
              <View
                style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: 16 }}
              />
              <View
                style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}
              >
                <View>
                  <Text style={{ fontSize: 19, fontWeight: '800', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.475 }}>
                    Daily Goals
                  </Text>
                  <Text style={{ fontSize: 11.5, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular }}>
                    {hasDemo ? 'Tuned for your body comp' : 'Pick a preset or set your own'}
                  </Text>
                </View>
                <Pressable
                  onPress={onClose}
                  hitSlop={6}
                  style={{
                    backgroundColor: colors.sub,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 9,
                    width: 36,
                    height: 36,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="x" size={13} color={colors.muted} />
                </Pressable>
              </View>

              {/* About-you / demographics CTA */}
              <Pressable
                onPress={onEditDemographics}
                style={{
                  backgroundColor: hasDemo ? colors.card : colors.emDim,
                  borderWidth: 1,
                  borderColor: hasDemo ? colors.border : colors.emLine,
                  borderRadius: 12,
                  paddingVertical: 12,
                  paddingHorizontal: 13,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  marginBottom: 14,
                }}
              >
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    backgroundColor: hasDemo ? colors.emDim : 'transparent',
                    borderWidth: 1,
                    borderColor: hasDemo ? colors.emLine : 'transparent',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon
                    name={hasDemo ? 'check' : 'spark'}
                    size={15}
                    color={colors.em}
                    strokeWidth={2.2}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={{
                      fontSize: 12.5,
                      color: colors.white,
                      fontWeight: '700',
                      fontFamily: fonts.bold,
                      letterSpacing: -0.13,
                    }}
                  >
                    {hasDemo ? 'About you' : 'Personalize your targets'}
                  </Text>
                  <Text
                    style={{
                      fontSize: 10.5,
                      color: colors.mutedHi,
                      marginTop: 1,
                      fontFamily: fonts.regular,
                      fontWeight: '500',
                    }}
                  >
                    {hasDemo
                      ? `${demographics?.age}y · ${demographics?.gender ?? 'unset'}${activityLabel ? ` · ${activityLabel}` : ''}${goalLabel ? ` · ${goalLabel}` : ''} — tap to edit`
                      : 'Add demographics for science-based goals'}
                  </Text>
                </View>
                <Icon name="chevR" size={13} color={colors.mutedHi} />
              </Pressable>

              {/* Presets */}
              <Text style={[LS, { marginBottom: 8 }]}>Quick presets</Text>
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 14 }}>
                {presets.map((p) => (
                  <Pressable
                    key={p.l}
                    onPress={() => setG({ ...g, cal: p.cal, p: p.p, c: p.c, f: p.f, fib: p.fib })}
                    hitSlop={6}
                    style={{
                      flex: 1,
                      backgroundColor: colors.card,
                      ...CARD_DEPTH,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: 10,
                      paddingVertical: 10,
                      paddingHorizontal: 10,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        color: colors.white,
                        fontWeight: '700',
                        fontFamily: fonts.bold,
                        letterSpacing: -0.12,
                      }}
                    >
                      {p.l}
                    </Text>
                    <Text
                      style={{
                        fontSize: 9.5,
                        color: colors.mutedHi,
                        fontFamily: fonts.mono,
                        marginTop: 2,
                        fontWeight: '500',
                      }}
                    >
                      {p.cal} cal
                    </Text>
                    <Text
                      style={{
                        fontSize: 9.5,
                        color: colors.mutedHi,
                        fontFamily: fonts.mono,
                        marginTop: 1,
                        fontWeight: '500',
                      }}
                    >
                      {p.p}p / {p.c}c / {p.f}f
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* Manual fields — colour-coded per macro to match the page's rings/bars */}
              <View style={{ gap: 7 }}>
                {FIELDS.map((field) => (
                  <View
                    key={field.k}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      backgroundColor: colors.card,
                      ...CARD_DEPTH,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: 11,
                      paddingVertical: 10,
                      paddingLeft: 13,
                      paddingRight: 12,
                      overflow: 'hidden',
                    }}
                  >
                    <View
                      style={{
                        position: 'absolute',
                        left: 0,
                        top: 9,
                        bottom: 9,
                        width: 3,
                        backgroundColor: field.c,
                        borderTopRightRadius: 2,
                        borderBottomRightRadius: 2,
                      }}
                    />
                    <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: field.c }} />
                    <Text style={{ flex: 1, fontSize: 12.5, fontWeight: '700', fontFamily: fonts.bold, color: colors.white, letterSpacing: -0.1 }}>
                      {field.l}
                    </Text>
                    <TextInput
                      value={String(g[field.k])}
                      onChangeText={(v) => setG({ ...g, [field.k]: parseInt(v, 10) || 0 })}
                      keyboardType="number-pad"
                      placeholderTextColor={colors.muted}
                      style={{
                        minWidth: 52,
                        textAlign: 'right',
                        backgroundColor: 'transparent',
                        color: field.c,
                        fontSize: 18,
                        fontFamily: fonts.mono,
                        fontWeight: '800',
                        padding: 0,
                        letterSpacing: -0.4,
                      }}
                    />
                    <Text style={{ fontSize: 11, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600', minWidth: 28 }}>
                      {field.u}
                    </Text>
                  </View>
                ))}
              </View>

              <Pressable
                onPress={() => {
                  haptic('success');
                  setGoals(g);
                  onClose();
                }}
                style={{ backgroundColor: colors.em, paddingVertical: 16, minHeight: 52, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 14 }}
              >
                <Text style={{ fontSize: 13, fontWeight: '800', fontFamily: fonts.bold, color: '#000', letterSpacing: -0.13 }}>
                  Save Goals
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Screen ───────────────────────────────────────────────────────────────────
// The pre-v2 Food page, kept whole on this branch for comparison while the
// Plate Planner rework (app/more/food.tsx) replaces it. Not routed.
export function ClassicNutritionScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const win = useWinFeedback();
  // Nutrition data lives in AppDataContext now so the Supabase mirror can
  // observe + sync it (same AsyncStorage keys as before).
  const {
    nutritionLogs: logs,
    setNutritionLogs: setLogs,
    nutritionGoals: goals,
    setNutritionGoals: setGoals,
    water,
    setWater,
    foodFavorites: favorites,
    setFoodFavorites: setFavorites,
    nutritionCustomFoods: customFoods,
    setNutritionCustomFoods: setCustomFoods,
    demographics,
    setDemographics,
  } = useAppData();

  const [showAdd, setShowAdd] = useState(false);
  const [activeMeal, setActiveMeal] = useState('breakfast');
  const [showGoals, setShowGoals] = useState(false);
  const [showDemographics, setShowDemographics] = useState(false);

  const todayStr = localDateStr();
  const [viewDate, setViewDate] = useState(todayStr);
  const isToday = viewDate === todayStr;

  const goDay = (delta: number) => setViewDate(shiftDays(delta, parseLocalDate(viewDate)));
  const dayLabel = (() => {
    if (isToday) return 'Today';
    const diffDays = daysBetween(viewDate, todayStr);
    if (diffDays === 1) return 'Yesterday';
    return parseLocalDate(viewDate).toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  })();

  const allFoods = useMemo(() => [...FOOD_DB, ...customFoods], [customFoods]);
  const findFood = (id: string) => allFoods.find((f) => f.id === id);

  const dayLogs = logs.filter((l) => l.date === viewDate);
  const totals = dayLogs.reduce(
    (acc, l) => {
      const food = findFood(l.foodId);
      if (!food) return acc;
      return {
        cal: acc.cal + food.cal * l.servings,
        p: acc.p + food.p * l.servings,
        c: acc.c + food.c * l.servings,
        f: acc.f + food.f * l.servings,
        fib: acc.fib + food.fib * l.servings,
      };
    },
    { cal: 0, p: 0, c: 0, f: 0, fib: 0 },
  );
  const calPct = Math.min(100, (totals.cal / (goals.cal || 1)) * 100);

  const removeLog = (id: string) => setLogs((prev) => prev.filter((l) => l.id !== id));
  const addWater = (delta: number) => setWater((w) => Math.max(0, w + delta));
  const toggleFav = (id: string) =>
    setFavorites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const saveFood = (food: Food, servings: number) => {
    // Barcode-scanned foods aren't in FOOD_DB — persist them so they resolve.
    if (!FOOD_DB.find((f) => f.id === food.id) && !customFoods.find((f) => f.id === food.id)) {
      setCustomFoods((prev) => [...prev, food]);
    }
    setLogs((prev) => [
      ...prev,
      { id: `n${Date.now()}`, date: viewDate, meal: activeMeal, foodId: food.id, servings },
    ]);
    setShowAdd(false);

    // Emotional feedback: routine "logged" win, upgraded to a milestone the
    // moment this entry pushes the day across the calorie goal for the first
    // time. (haptic is fired inside win.* — don't double-buzz.)
    const goalCal = goals.cal || 0;
    const justHitGoal =
      goalCal > 0 && totals.cal < goalCal && totals.cal + food.cal * servings >= goalCal;
    if (justHitGoal) {
      win.milestone({
        title: 'Daily goal hit!',
        body: `You reached your ${Math.round(goalCal)} kcal target.`,
        icon: 'check',
        pose: 'cheering',
        line: "Nailed your calories today — that's how it's done.",
      });
    } else {
      win.small({ title: 'Logged', icon: 'flame' });
    }
  };

  const macros = [
    { l: 'Protein', v: totals.p, gv: goals.p, c: MACRO_COLORS.p },
    { l: 'Carbs', v: totals.c, gv: goals.c, c: MACRO_COLORS.c },
    { l: 'Fat', v: totals.f, gv: goals.f, c: MACRO_COLORS.f },
    { l: 'Fiber', v: totals.fib, gv: goals.fib, c: MACRO_COLORS.fib },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 138, gap: 12 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header — centered title, Goals pinned right */}
        <View style={{ minHeight: 50, justifyContent: 'center', alignItems: 'center' }}>
          <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, justifyContent: 'center' }}>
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
          </View>
          <Text
            style={{
              fontSize: 11,
              color: colors.mutedHi,
              fontWeight: '600',
              fontFamily: fonts.bold,
              letterSpacing: 1.1,
              textTransform: 'uppercase',
              textAlign: 'center',
            }}
          >
            Health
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
              textAlign: 'center',
            }}
          >
            Nutrition
          </Text>
          <View style={{ position: 'absolute', right: 0, top: 0, bottom: 0, justifyContent: 'center' }}>
            <Pressable
              onPress={() => setShowGoals(true)}
              hitSlop={6}
              style={{
                backgroundColor: colors.card,
                ...CARD_DEPTH,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 10,
                paddingVertical: 12,
                paddingHorizontal: 16,
                minHeight: 44,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <Icon name="spark" size={12} color={colors.text} strokeWidth={2} />
              <Text style={{ fontSize: 11.5, fontWeight: '700', fontFamily: fonts.bold, color: colors.text }}>
                Goals
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Day navigator */}
        <Animated.View
          entering={FadeInDown.duration(360).delay(0)}
          style={{
            backgroundColor: colors.card,
            ...CARD_DEPTH,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 11,
            padding: 6,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <Pressable
            onPress={() => goDay(-1)}
            hitSlop={6}
            style={{
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 8,
              paddingVertical: 7,
              paddingHorizontal: 9,
            }}
          >
            <Icon name="chevL" size={14} color={colors.text} strokeWidth={2.2} />
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={{ fontSize: 13, fontWeight: '800', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.13 }}>
              {dayLabel}
            </Text>
            <Text style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500', marginTop: 1 }}>
              {viewDate}
            </Text>
          </View>
          <Pressable
            onPress={() => !isToday && goDay(1)}
            disabled={isToday}
            hitSlop={6}
            style={{
              backgroundColor: isToday ? 'transparent' : colors.surface,
              borderWidth: 1,
              borderColor: isToday ? 'transparent' : colors.border,
              borderRadius: 8,
              paddingVertical: 7,
              paddingHorizontal: 9,
              opacity: isToday ? 0.35 : 1,
            }}
          >
            <Icon name="chevR" size={14} color={isToday ? colors.muted : colors.text} strokeWidth={2.2} />
          </Pressable>
          {!isToday && (
            <Pressable
              onPress={() => setViewDate(todayStr)}
              hitSlop={6}
              style={{
                backgroundColor: colors.emDim,
                borderWidth: 1,
                borderColor: colors.emLine,
                borderRadius: 8,
                paddingVertical: 9,
                paddingHorizontal: 12,
              }}
            >
              <Text style={{ fontSize: 10.5, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>
                Today
              </Text>
            </Pressable>
          )}
        </Animated.View>

        {/* Hero ring + macros */}
        <Animated.View
          entering={FadeInDown.duration(360).delay(55)}
          style={{
            backgroundColor: colors.cardHi,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 18,
            paddingVertical: 18,
            paddingHorizontal: 18,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 18,
          }}
        >
          <CalorieRing pct={calPct} value={Math.round(totals.cal)} goal={goals.cal} />
          <View style={{ flex: 1, gap: 7 }}>
            {macros.map((m) => {
              const pct = Math.min(100, (m.v / (m.gv || 1)) * 100);
              return (
                <View key={m.l}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 3 }}>
                    <Text
                      style={{
                        fontSize: 9.5,
                        color: colors.mutedHi,
                        fontWeight: '700',
                        fontFamily: fonts.bold,
                        letterSpacing: 0.76,
                        textTransform: 'uppercase',
                      }}
                    >
                      {m.l}
                    </Text>
                    <Text style={{ fontSize: 10.5, color: colors.white, fontWeight: '700', fontFamily: fonts.mono }}>
                      <AnimatedNumber
                        value={m.v}
                        style={{ fontSize: 10.5, color: colors.white, fontWeight: '700', fontFamily: fonts.mono }}
                      />
                      <Text style={{ color: colors.mutedHi, fontWeight: '500' }}>
                        /{m.gv}g
                      </Text>
                    </Text>
                  </View>
                  <AnimatedBar pct={pct} color={m.c} trackColor={colors.sub} height={5} radius={3} />
                </View>
              );
            })}
          </View>
        </Animated.View>

        {/* Water */}
        <Animated.View entering={FadeInDown.duration(360).delay(110)}>
          <WaterCard water={water} addWater={addWater} goal={goals.water || 8} />
        </Animated.View>

        {/* Meals */}
        <Animated.View entering={FadeInDown.duration(360).delay(165)} style={{ gap: 12 }}>
          <Text
            style={{
              fontSize: 10,
              color: colors.mutedHi,
              fontWeight: '700',
              fontFamily: fonts.bold,
              letterSpacing: 1.2,
              textTransform: 'uppercase',
              marginTop: 2,
              textAlign: 'center',
            }}
          >
            {isToday ? "Today's Meals" : 'Meals'}
          </Text>
          {MEAL_TYPES.map((meal) => {
          const items = dayLogs.filter((l) => l.meal === meal.id);
          const mealCal = items.reduce((s, l) => s + (findFood(l.foodId)?.cal || 0) * l.servings, 0);
          return (
            <View
              key={meal.id}
              style={{
                backgroundColor: colors.card,
                ...CARD_DEPTH,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 13,
                paddingVertical: 12,
                paddingHorizontal: 13,
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: items.length ? 9 : 0,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
                  <View
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 9,
                      backgroundColor: colors.emDim,
                      borderWidth: 1,
                      borderColor: colors.emLine,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <MealIcon name={meal.ic} size={16} color={colors.em} />
                  </View>
                  <View>
                    <Text style={{ fontSize: 13, color: colors.white, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.13 }}>
                      {meal.l}
                    </Text>
                    <Text style={{ fontSize: 10.5, color: colors.mutedHi, marginTop: 1, fontFamily: fonts.mono, fontWeight: '500' }}>
                      {items.length > 0
                        ? `${items.length} item${items.length !== 1 ? 's' : ''} · ${Math.round(mealCal)} cal`
                        : 'Empty'}
                    </Text>
                  </View>
                </View>
                <Pressable
                  onPress={() => {
                    haptic('light');
                    setActiveMeal(meal.id);
                    setShowAdd(true);
                  }}
                  hitSlop={6}
                  style={{
                    backgroundColor: colors.emDim,
                    borderWidth: 1,
                    borderColor: colors.emLine,
                    borderRadius: 8,
                    paddingVertical: 12,
                    paddingHorizontal: 16,
                    minHeight: 44,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <Icon name="plus" size={11} color={colors.em} strokeWidth={2.5} />
                  <Text style={{ fontSize: 11, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>Add</Text>
                </Pressable>
              </View>
              {items.length > 0 && (
                <View style={{ gap: 5 }}>
                  {items.map((item) => {
                    const food = findFood(item.foodId);
                    if (!food) return null;
                    return (
                      <Animated.View
                        key={item.id}
                        entering={FadeInDown.duration(MOTION.duration.base)}
                        exiting={FadeOut.duration(MOTION.duration.fast)}
                        layout={LinearTransition.springify()}
                        style={{
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          paddingVertical: 8,
                          paddingHorizontal: 10,
                          backgroundColor: colors.surface,
                          borderWidth: 1,
                          borderColor: colors.border,
                          borderRadius: 9,
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 11.5, color: colors.text, fontWeight: '600', fontFamily: fonts.regular, letterSpacing: -0.115 }}>
                            {food.name}
                          </Text>
                          {/* Show the logged amount in grams when the base
                              serving has a known weight (handles fractional
                              multipliers from the g/oz picker cleanly);
                              otherwise fall back to N× the serving label. */}
                          <Text style={{ fontSize: 9.5, color: colors.mutedHi, marginTop: 1, fontFamily: fonts.mono, fontWeight: '500' }}>
                            {servGrams(food)
                              ? `${Math.round((servGrams(food) as number) * item.servings)}g`
                              : `${item.servings === 1 ? '' : `${Math.round(item.servings * 100) / 100}× `}${food.serv}`}
                            {' · '}
                            {Math.round(food.cal * item.servings)}cal ·{' '}
                            {Math.round(food.p * item.servings)}p {Math.round(food.c * item.servings)}c{' '}
                            {Math.round(food.f * item.servings)}f
                          </Text>
                        </View>
                        <Pressable onPress={() => removeLog(item.id)} hitSlop={6} style={{ padding: 5 }}>
                          <Icon name="x" size={11} color={colors.muted} />
                        </Pressable>
                      </Animated.View>
                    );
                  })}
                </View>
              )}
              </View>
            );
          })}
        </Animated.View>
      </ScrollView>

      {showAdd && (
        <AddFoodSheet
          mealId={activeMeal}
          favorites={favorites}
          onToggleFav={toggleFav}
          onClose={() => setShowAdd(false)}
          onSave={saveFood}
        />
      )}
      {showGoals && (
        <GoalsSheet
          goals={goals}
          setGoals={setGoals}
          demographics={demographics}
          onClose={() => setShowGoals(false)}
          onEditDemographics={() => {
            // Close Goals BEFORE opening Demographics. Two RN <Modal>s visible
            // at once don't present reliably on iOS and can wedge the screen's
            // touch handling afterwards (the "personalize does nothing" +
            // "buttons stop working after Goals" bugs). The short delay lets the
            // Goals sheet finish its slide-out before Demographics presents.
            setShowGoals(false);
            setTimeout(() => setShowDemographics(true), 320);
          }}
        />
      )}
      {showDemographics && (
        <DemographicsSheet
          initial={demographics}
          onClose={() => setShowDemographics(false)}
          onSave={(demo, computed) => {
            setDemographics(demo);
            // Persisted nutrition goals jump to the new personalized numbers
            // immediately, matching the web build's "Save & compute targets".
            if (computed) {
              setGoals({
                cal: computed.cal,
                p: computed.p,
                c: computed.c,
                f: computed.f,
                fib: computed.fib,
                water: computed.water,
              });
            }
            setShowDemographics(false);
          }}
        />
      )}
    </SafeAreaView>
  );
}
