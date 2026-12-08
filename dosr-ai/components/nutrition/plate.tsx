// The plate and the food stickers, ported from Alex's canvas (Plate, Today,
// Pantry, Fill artboards). The plate is drawn at a tilt: a rim, a dark well,
// one wedge per macro sized by that macro's share of the meal's calories and
// filled outward by how much of it is eaten. Logged foods sit on the plate as
// stickers in their macro's wedge.
import React from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { MACROS, dominantMacro, type Macro, type Totals } from '../../lib/nutritionPlan';
import type { Food } from '../../lib/foods';

// ── Stickers ─────────────────────────────────────────────────────────────────
export type StickerId =
  | 'rice' | 'drumstick' | 'salmon' | 'sweetPotato' | 'broccoli' | 'chicken' | 'eggs' | 'yogurt' | 'beef' | 'milk'
  | 'riceJar' | 'oats' | 'bread' | 'banana' | 'potato' | 'oliveOil' | 'peanutButter' | 'avocado' | 'berries' | 'salsa'
  | 'cottageCheese' | 'tofu' | 'tuna' | 'turkeySlices' | 'whey' | 'shrimp' | 'groundTurkey' | 'bowl' | 'leafy' | 'apple' | 'cheese' | 'nuts'
  | 'cup';

const INK = '#070709';
const SW = { stroke: INK, strokeWidth: 2.5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
const SW35 = { stroke: INK, strokeWidth: 3.5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

/** Each sticker is drawn centred on (0,0) and about 44–70 units wide. */
export const STICKERS: Record<StickerId, () => React.ReactElement> = {
  // The plate's rice pile (≈ 68 wide)
  rice: () => (
    <G>
      <Ellipse cx={4} cy={12} rx={34} ry={8} fill="#000" opacity={0.6} />
      <G {...SW35}>
        <Path d="M-34 4 C-32 -14 -16 -22 0 -22 C16 -22 32 -14 34 4 C26 12 12 16 0 16 C-12 16 -26 12 -34 4 Z" fill="#ffffff" />
        <Path d="M-30 6 C-18 13 18 13 30 6 C22 11 10 14 0 14 C-10 14 -22 11 -30 6 Z" fill="#c3ccd9" stroke="none" />
        <G fill="none" stroke="#cbd5e1" strokeWidth={2.5} strokeLinecap="round">
          <Path d="M-14 -6 l6 -3 M2 -12 l6 -3 M14 -4 l6 -3" />
        </G>
      </G>
    </G>
  ),
  // The plate's drumstick (≈ 70 wide)
  drumstick: () => (
    <G>
      <Ellipse cx={2} cy={14} rx={34} ry={8} fill="#000" opacity={0.6} />
      <Ellipse cx={30} cy={26} rx={10} ry={5} fill="#000" opacity={0.55} />
      <G {...SW35}>
        <Path d="M-34 -2 C-34 -20 -16 -30 2 -26 C16 -23 24 -12 20 2 C16 14 2 20 -12 16 C-26 12 -34 8 -34 -2 Z" fill="#f5a623" />
        <Path d="M-30 4 C-20 14 0 18 14 10 C6 16 -8 18 -20 14 C-26 12 -30 8 -30 4 Z" fill="#c9772a" stroke="none" />
        <Path d="M16 6 L34 20" stroke={INK} strokeWidth={11} />
        <Path d="M16 6 L34 20" stroke="#f4f4f5" strokeWidth={5} />
        <Circle cx={36} cy={22} r={5} fill="#f4f4f5" />
        <Circle cx={31} cy={27} r={4.5} fill="#f4f4f5" />
        <Path d="M-24 -8 C-18 -18 -4 -22 6 -18" fill="none" stroke="#ffd27a" strokeWidth={3.5} />
      </G>
    </G>
  ),
  salmon: () => (
    <G stroke={INK} strokeWidth={3} strokeLinejoin="round">
      <Ellipse cx={0} cy={14} rx={30} ry={7} fill="#000" opacity={0.6} stroke="none" />
      <Path d="M-20 0 C-10 -12 10 -12 18 0 C10 12 -10 12 -20 0 Z" fill="#f59e0b" />
      <Path d="M18 0 L28 -9 L28 9 Z" fill="#f59e0b" />
    </G>
  ),
  sweetPotato: () => (
    <G stroke={INK} strokeWidth={3}>
      <Ellipse cx={0} cy={18} rx={24} ry={6} fill="#000" opacity={0.6} stroke="none" />
      <Ellipse cx={0} cy={2} rx={22} ry={11} transform="rotate(-18)" fill="#c2410c" />
    </G>
  ),
  broccoli: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Rect x={-4} y={2} width={8} height={18} rx={3} fill="#a3e635" />
        <Circle cx={-10} cy={-4} r={9} fill="#16a34a" />
        <Circle cx={10} cy={-4} r={9} fill="#16a34a" />
        <Circle cx={0} cy={-12} r={10} fill="#34d399" />
      </G>
    </G>
  ),
  chicken: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Path d="M-18 6 C-18 -10 -4 -16 8 -10 C16 -6 16 6 6 10 C-4 14 -18 14 -18 6 Z" fill="#f5a623" />
        <Path d="M8 -2 L22 -12" stroke={INK} strokeWidth={9} />
        <Path d="M8 -2 L22 -12" stroke="#f4f4f5" strokeWidth={4.5} />
        <Circle cx={24} cy={-14} r={3.5} fill="#f4f4f5" />
        <Circle cx={20} cy={-17} r={3} fill="#f4f4f5" />
      </G>
    </G>
  ),
  eggs: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Rect x={-22} y={-6} width={44} height={22} rx={6} fill="#f4f4f5" />
        <Circle cx={-12} cy={4} r={5} fill="#fde68a" strokeWidth={2} />
        <Circle cx={0} cy={4} r={5} fill="#fde68a" strokeWidth={2} />
        <Circle cx={12} cy={4} r={5} fill="#fde68a" strokeWidth={2} />
      </G>
    </G>
  ),
  yogurt: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Rect x={-14} y={-10} width={28} height={30} rx={7} fill="#f4f4f5" />
        <Rect x={-17} y={-16} width={34} height={10} rx={4} fill="#22d3ee" />
        <Rect x={-8} y={0} width={16} height={10} rx={2} fill="#dbeafe" stroke="none" />
      </G>
    </G>
  ),
  cottageCheese: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Rect x={-14} y={-10} width={28} height={30} rx={7} fill="#f4f4f5" />
        <Rect x={-17} y={-16} width={34} height={10} rx={4} fill="#22d3ee" />
      </G>
    </G>
  ),
  beef: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Rect x={-22} y={-8} width={44} height={26} rx={5} fill="#fecdd3" />
        <Path d="M-16 -2 C-10 -8 10 -8 16 -2 C14 8 -14 8 -16 -2 Z" fill="#ef4444" stroke="none" />
      </G>
    </G>
  ),
  groundTurkey: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Rect x={-22} y={-8} width={44} height={26} rx={5} fill="#fde68a" />
        <Path d="M-16 -2 C-10 -8 10 -8 16 -2 C14 8 -14 8 -16 -2 Z" fill="#fbbf24" stroke="none" />
      </G>
    </G>
  ),
  milk: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Path d="M-16 -14 C-16 -22 16 -22 16 -14 L14 16 L-14 16 Z" fill="#22d3ee" />
        <Ellipse cx={0} cy={-14} rx={16} ry={5} fill="#93c5fd" />
      </G>
    </G>
  ),
  // Drinks (12-08): coffee got the drumstick because stickers fell back to the macro. A mug, same
  // shadow, ink and size as the milk carton; the drink a warm brown, the handle on the right.
  cup: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Path d="M14 -4 C26 -4 26 12 13 11" fill="none" />
        <Path d="M-16 -12 L16 -12 L13 16 C13 19 -13 19 -13 16 Z" fill="#e4e4e7" />
        <Ellipse cx={0} cy={-12} rx={16} ry={4.5} fill="#78350f" />
      </G>
    </G>
  ),
  riceJar: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Rect x={-14} y={-10} width={28} height={30} rx={7} fill="#dbeafe" />
        <Rect x={-10} y={-18} width={20} height={10} rx={3} fill="#71717a" />
        <Rect x={-9} y={-2} width={18} height={14} rx={3} fill="#ffffff" stroke="none" />
      </G>
    </G>
  ),
  oats: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Path d="M-12 -12 L12 -12 L17 18 L-17 18 Z" fill="#fbbf24" />
        <Rect x={-9} y={-18} width={18} height={8} rx={2} fill="#f59e0b" />
        <Circle cx={0} cy={4} r={6} fill="#ffffff" opacity={0.8} stroke="none" />
      </G>
    </G>
  ),
  bread: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Path d="M-20 18 L-20 -2 C-20 -14 -8 -16 0 -16 C8 -16 20 -14 20 -2 L20 18 Z" fill="#d6b88a" />
        <Path d="M-20 -2 C-20 -14 -8 -16 0 -16 C8 -16 20 -14 20 -2 L20 4 L-20 4 Z" fill="#b8864f" stroke="none" />
      </G>
    </G>
  ),
  banana: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Path d="M-20 10 C-14 -6 2 -16 18 -12 C16 -2 4 10 -14 14 Z" fill="#fde047" />
        <Path d="M-16 8 C-10 -2 2 -10 14 -10" fill="none" stroke="#a16207" strokeWidth={2} />
      </G>
    </G>
  ),
  potato: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Ellipse cx={0} cy={2} rx={18} ry={12} fill="#a16207" />
        <Path d="M-10 -2 l4 -3 M2 -6 l4 -3 M8 4 l4 -3" stroke="#78350f" strokeWidth={2} />
      </G>
    </G>
  ),
  oliveOil: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Rect x={-5} y={-22} width={10} height={10} rx={3} fill="#15803d" />
        <Path d="M-12 -10 L12 -10 L14 18 L-14 18 Z" fill="#a3e635" />
        <Rect x={-8} y={-2} width={16} height={12} rx={2} fill="#ffffff" stroke="none" />
      </G>
    </G>
  ),
  peanutButter: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Rect x={-15} y={-8} width={30} height={28} rx={7} fill="#b45309" />
        <Rect x={-12} y={-16} width={24} height={10} rx={3} fill="#ef4444" />
        <Rect x={-9} y={0} width={18} height={12} rx={2} fill="#fde68a" stroke="none" />
      </G>
    </G>
  ),
  avocado: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Ellipse cx={0} cy={2} rx={14} ry={18} fill="#34d399" />
        <Ellipse cx={0} cy={4} rx={9} ry={12} fill="#d9f99d" stroke="none" />
        <Circle cx={0} cy={6} r={5} fill="#a16207" strokeWidth={2} />
      </G>
    </G>
  ),
  berries: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Path d="M-20 0 L20 0 C20 12 12 20 0 20 C-12 20 -20 12 -20 0 Z" fill="#f4f4f5" />
        <Circle cx={-9} cy={-4} r={6} fill="#4338ca" />
        <Circle cx={4} cy={-7} r={6} fill="#4338ca" />
        <Circle cx={12} cy={-1} r={5} fill="#e11d48" />
        <Circle cx={-2} cy={2} r={5} fill="#e11d48" />
      </G>
    </G>
  ),
  salsa: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Rect x={-14} y={-8} width={28} height={28} rx={7} fill="#dc2626" />
        <Rect x={-11} y={-16} width={22} height={10} rx={3} fill="#15803d" />
        <Rect x={-8} y={0} width={16} height={12} rx={2} fill="#ffffff" stroke="none" />
      </G>
    </G>
  ),
  tofu: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Rect x={-16} y={-10} width={32} height={24} rx={4} fill="#fef3c7" />
      </G>
    </G>
  ),
  tuna: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Ellipse cx={0} cy={0} rx={18} ry={10} fill="#94a3b8" />
        <Ellipse cx={0} cy={-4} rx={18} ry={8} fill="#cbd5e1" />
      </G>
    </G>
  ),
  turkeySlices: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Ellipse cx={0} cy={0} rx={18} ry={12} fill="#fecaca" />
        <Ellipse cx={0} cy={-3} rx={18} ry={12} fill="#fee2e2" />
      </G>
    </G>
  ),
  whey: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Rect x={-16} y={-14} width={32} height={34} rx={6} fill="#18181b" />
        <Rect x={-12} y={-20} width={24} height={9} rx={3} fill="#ef4444" />
      </G>
    </G>
  ),
  shrimp: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Path d="M-14 -8 C4 -16 20 -4 14 10 C8 18 -8 16 -10 6" fill="none" stroke="#ef4444" strokeWidth={7} />
      </G>
    </G>
  ),
  // The recipes' bowl (canvas Recipes / Plan tab)
  bowl: () => (
    <G transform="translate(-20 -18)">
      <Ellipse cx={20} cy={28} rx={18} ry={5} fill="#000" opacity={0.5} />
      <Path d="M2 14 L38 14 C38 26 30 32 20 32 C10 32 2 26 2 14 Z" fill="#ef4444" stroke={INK} strokeWidth={2.5} />
      <Ellipse cx={20} cy={14} rx={18} ry={6} fill="#ef4444" stroke={INK} strokeWidth={2.5} />
      <Circle cx={14} cy={13} r={3} fill="#ffffff" />
      <Circle cx={24} cy={12} r={3} fill="#ffffff" />
      <Circle cx={20} cy={16} r={2.5} fill="#fbbf24" />
    </G>
  ),
  leafy: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Path d="M-18 8 C-16 -8 -2 -16 2 -18 C8 -10 10 2 4 12 C-2 18 -12 16 -18 8 Z" fill="#34d399" />
        <Path d="M2 -14 C0 -4 -4 4 -10 10" fill="none" stroke="#166534" strokeWidth={2} />
        <Path d="M6 -2 C14 -8 22 -6 20 2 C16 10 8 8 4 4 Z" fill="#34d399" />
      </G>
    </G>
  ),
  apple: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Path d="M-16 -2 C-16 -14 -6 -16 0 -10 C6 -16 16 -14 16 -2 C16 10 8 18 0 18 C-8 18 -16 10 -16 -2 Z" fill="#ef4444" />
        <Path d="M0 -10 L2 -18" stroke="#78350f" strokeWidth={2.5} />
        <Path d="M2 -16 C8 -20 12 -16 10 -12 C6 -12 4 -14 2 -16 Z" fill="#34d399" stroke="none" />
      </G>
    </G>
  ),
  cheese: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Path d="M-20 12 L-20 -4 L20 -12 L20 12 Z" fill="#fbbf24" />
        <Circle cx={-6} cy={2} r={3.5} fill="#f59e0b" stroke="none" />
        <Circle cx={8} cy={-2} r={2.5} fill="#f59e0b" stroke="none" />
        <Circle cx={6} cy={7} r={2} fill="#f59e0b" stroke="none" />
      </G>
    </G>
  ),
  nuts: () => (
    <G>
      <Ellipse cx={0} cy={22} rx={22} ry={5} fill="#000" opacity={0.5} />
      <G {...SW}>
        <Ellipse cx={-10} cy={4} rx={9} ry={6} transform="rotate(-20 -10 4)" fill="#b45309" />
        <Ellipse cx={8} cy={0} rx={9} ry={6} transform="rotate(25 8 0)" fill="#d97706" />
        <Ellipse cx={0} cy={-10} rx={8} ry={5.5} fill="#92400e" />
      </G>
    </G>
  ),
};

const KEYWORDS: [RegExp, StickerId][] = [
  // Drinks first, so "iced coffee with milk" is a cup and coffee never falls back to a macro.
  // Water only when the drink IS water: "Tuna (canned, water)" and "Whey Shake (water)" keep theirs.
  [/coffee(?!\s*cake|-rubbed)|espresso|latte|cappuccino|americano|macchiato|cold brew|\bmocha\b(?! protein| bar)|\btea\b|matcha|\bchai\b|kombucha|\bsoda\b(?! cracker)|\bcola\b|\bcoke\b|pepsi|sprite|dr\.? pepper|ginger ale|lemonade|juice|energy drink|gatorade|powerade|celsius|seltzer|^(sparkling |tonic |coconut |mineral |flavored )?water\b(?! chestnut)/, 'cup'],
  [/drumstick|thigh|wing|duck/, 'drumstick'],
  [/chicken|turkey breast|tenderloin|tender/, 'chicken'],
  [/salmon|trout|mackerel|sardine|fish|tilapia|cod|halibut|bass|mahi|tuna steak/, 'salmon'],
  [/tuna/, 'tuna'],
  [/shrimp|prawn|scallop|crab|lobster/, 'shrimp'],
  [/ground turkey|turkey/, 'groundTurkey'],
  [/deli|slices|ham|roast beef/, 'turkeySlices'],
  [/beef|steak|sirloin|ribeye|filet|bison|venison|lamb|pork|bacon|sausage|jerky|burger/, 'beef'],
  [/egg/, 'eggs'],
  [/cottage/, 'cottageCheese'],
  [/yogurt|skyr|kefir/, 'yogurt'],
  [/whey|casein|protein powder|isolate|concentrate|collagen|plant protein|gainer/, 'whey'],
  [/tofu|tempeh|seitan|edamame/, 'tofu'],
  [/milk/, 'milk'],
  [/cheese|string|mozzarella|cheddar/, 'cheese'],
  [/oat|granola|cereal|cheerio|cream of/, 'oats'],
  [/bread|toast|bagel|muffin|pita|naan|tortilla|sourdough|wrap/, 'bread'],
  [/sweet potato|yam/, 'sweetPotato'],
  [/potato/, 'potato'],
  [/banana/, 'banana'],
  [/apple|pear|peach|plum/, 'apple'],
  [/berr|strawberr|grape|cherry|mango|pineapple|melon|fruit/, 'berries'],
  [/rice cake/, 'bread'],
  [/rice|quinoa|couscous|farro|bulgur|barley|pasta|noodle|bean|lentil|chickpea|hummus/, 'rice'],
  [/olive oil|oil|butter(?! )|ghee/, 'oliveOil'],
  [/peanut|almond butter|nut butter/, 'peanutButter'],
  [/almond|walnut|cashew|pistachio|pecan|nut|seed/, 'nuts'],
  [/avocado|guac/, 'avocado'],
  [/broccoli|cauliflower|brussels|cabbage|asparagus|green bean|zucchini|pepper|carrot|veg/, 'broccoli'],
  [/spinach|lettuce|kale|salad|greens|arugula|cucumber/, 'leafy'],
  [/salsa|sauce|ketchup|dressing|mayo|mustard/, 'salsa'],
  [/bowl|recipe|tacos|wrap|burrito|curry|stew|soup|chili/, 'bowl'],
];

const FALLBACK: Record<Macro, StickerId> = { p: 'drumstick', c: 'rice', f: 'avocado' };

/** Which sticker a food gets: by name, then by its macro. */
export function stickerFor(food: Pick<Food, 'name' | 'p' | 'c' | 'f'> | string, macro?: Macro): StickerId {
  const name = (typeof food === 'string' ? food : food.name).toLowerCase();
  for (const [re, id] of KEYWORDS) if (re.test(name)) return id;
  return FALLBACK[macro ?? (typeof food === 'string' ? 'c' : dominantMacro(food))];
}

/** One sticker on its own (pantry shelves, rows). `size` is the box it fits in. */
export function Sticker({ id, size = 44, opacity = 1, rotate = 0 }: { id: StickerId; size?: number; opacity?: number; rotate?: number }) {
  const Glyph = STICKERS[id];
  const s = size / 76; // stickers are ≈ 72–76 units across, with the shadow
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <G opacity={opacity} transform={`translate(${size / 2} ${size / 2 - size * 0.04}) scale(${s}) rotate(${rotate})`}>
        <Glyph />
      </G>
    </Svg>
  );
}

// ── The plate ────────────────────────────────────────────────────────────────
export type PlateSticker = { id: StickerId; macro: Macro; weight?: number; key?: string };

function wedge(cx: number, cy: number, r: number, a0: number, a1: number) {
  const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1} Z`;
}
function arc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1}`;
}

function wedgesOf(target: Totals, eaten: Totals) {
  const kcal = MACROS.map((m) => Math.max(0, target[m.k]) * m.kcal);
  const sum = kcal.reduce((s, v) => s + v, 0);
  let a = -Math.PI / 2;
  return MACROS.map((m, i) => {
    const span = sum > 0 ? (kcal[i] / sum) * Math.PI * 2 : (Math.PI * 2) / 3;
    const fill = target[m.k] > 0 ? Math.min(1, eaten[m.k] / target[m.k]) : eaten[m.k] > 0 ? 1 : 0;
    // One macro alone spans the whole plate: stop a hair short of 360°, or SVG drops the arc and the plate looks empty.
    const w = { m, a0: a, a1: a + Math.min(span, Math.PI * 2 - 1e-4), fill };
    a += span;
    return w;
  });
}

/**
 * The tilted plate from the canvas (358 × 300 drawing). `selected` brightens
 * one macro's wedge; `stickers` sit in their macro's wedge, biggest first.
 */
export function PlateArt({
  target,
  eaten,
  selected,
  width = 326,
  stickers = [],
}: {
  target: Totals;
  eaten: Totals;
  selected?: Macro | null;
  width?: number;
  stickers?: PlateSticker[];
}) {
  const W = 358, H = 300;
  const cx = 160, cy = 160, R = 122; // in the wedge group's own space
  const ws = wedgesOf(target, eaten);
  // Sticker spots: spread inside each wedge, from the rim inward.
  const spots: { x: number; y: number; s: number; id: StickerId; key: string }[] = [];
  for (const w of ws) {
    const mine = stickers.filter((s) => s.macro === w.m.k).slice(0, 3);
    mine.forEach((s, i) => {
      const t = (i + 1) / (mine.length + 1);
      const a = w.a0 + (w.a1 - w.a0) * t;
      const r = R * (mine.length === 1 ? 0.52 : 0.36 + 0.3 * (i % 2));
      const x = 179 + r * Math.cos(a);
      const y = 153 + r * 0.76 * Math.sin(a);
      const weight = s.weight ?? 1;
      spots.push({ x, y, s: 0.85 + Math.min(0.55, weight * 0.45), id: s.id, key: s.key ?? `${s.id}-${i}` });
    });
  }
  spots.sort((a, b) => a.y - b.y); // nearer the back drawn first
  return (
    <Svg width={width} height={(width * H) / W} viewBox={`0 0 ${W} ${H}`}>
      <Ellipse cx={179} cy={172} rx={158} ry={118} fill="#000" opacity={0.55} />
      <Ellipse cx={179} cy={160} rx={152} ry={116} fill="#111115" />
      <Ellipse cx={179} cy={150} rx={152} ry={116} fill="#24242c" />
      <Path d="M38 142 A152 116 0 0 1 320 142" fill="none" stroke="#3a3a45" strokeWidth={2} />
      <Ellipse cx={179} cy={152} rx={130} ry={99} fill="#1a1a21" />
      <Ellipse cx={179} cy={153} rx={124} ry={94} fill="#0d0d11" />
      <Path d="M62 150 A124 94 0 0 1 296 150" fill="none" stroke="#000" strokeWidth={3} opacity={0.7} />
      <G transform="translate(179 153) scale(1 0.76) translate(-160 -160)">
        {ws.map(({ m, a0, a1, fill }) => {
          if (a1 - a0 < 0.02) return null;
          const on = !selected || selected === m.k;
          return (
            <G key={m.k}>
              <Path d={wedge(cx, cy, R, a0, a1)} fill={m.color} opacity={on ? 0.1 : 0.05} />
              {fill > 0 && <Path d={wedge(cx, cy, 18 + (R - 18) * fill, a0, a1)} fill={m.color} opacity={on ? 0.22 : 0.08} />}
              <Path d={arc(cx, cy, R, a0, a1)} fill="none" stroke={m.color} strokeWidth={3} strokeLinecap="round" opacity={on ? 1 : 0.18} />
            </G>
          );
        })}
        {ws.map(({ m, a0 }) => {
          const x = cx + R * Math.cos(a0), y = cy + R * Math.sin(a0);
          const next = ws[(ws.indexOf(ws.find((w) => w.m.k === m.k)!) + ws.length - 1) % ws.length];
          const mine = selected === m.k || selected === next.m.k;
          return <Path key={`sep-${m.k}`} d={`M${cx} ${cy} L${x} ${y}`} stroke={mine && selected ? MACROS.find((x) => x.k === selected)!.color : '#22222a'} strokeWidth={mine && selected ? 2.5 : 2} opacity={mine && selected ? 0.9 : 1} />;
        })}
      </G>
      {spots.map((sp) => {
        const Glyph = STICKERS[sp.id];
        return (
          <G key={sp.key} transform={`translate(${sp.x} ${sp.y}) scale(${sp.s})`}>
            <Glyph />
          </G>
        );
      })}
    </Svg>
  );
}

/**
 * The small plate on a card (the Today meal card's 196 × 150 drawing, the
 * Fill proposals): the rim, the wedges, and up to two stickers.
 */
export function PlateCard({ target, eaten, width = 128, stickers = [] }: { target: Totals; eaten: Totals; width?: number; stickers?: PlateSticker[] }) {
  const W = 196, H = 150;
  const ws = wedgesOf(target, eaten);
  const cx = 70, cy = 70, R = 62;
  const spots = stickers.slice(0, 2).map((s, i) => {
    const w = ws.find((x) => x.m.k === s.macro) ?? ws[0];
    const a = (w.a0 + w.a1) / 2;
    const r = R * 0.5;
    return { x: 98 + r * Math.cos(a), y: 77 + r * 0.72 * Math.sin(a), id: s.id, key: s.key ?? `${s.id}-${i}`, s: 0.55 + Math.min(0.2, (s.weight ?? 1) * 0.15) };
  });
  return (
    <Svg width={width} height={(width * H) / W} viewBox={`0 0 ${W} ${H}`}>
      <Ellipse cx={98} cy={88} rx={92} ry={64} fill="#000" opacity={0.55} />
      <Ellipse cx={98} cy={82} rx={90} ry={62} fill="#111115" />
      <Ellipse cx={98} cy={76} rx={90} ry={62} fill="#24242c" />
      <Path d="M14 72 A90 62 0 0 1 182 72" fill="none" stroke="#3a3a45" strokeWidth={1.5} />
      <Ellipse cx={98} cy={77} rx={74} ry={51} fill="#0d0d11" />
      <G transform="translate(98 77) scale(1 0.72) translate(-70 -70)">
        {ws.map(({ m, a0, a1, fill }) => {
          if (a1 - a0 < 0.02) return null;
          return (
            <G key={m.k}>
              <Path d={wedge(cx, cy, R, a0, a1)} fill={m.color} opacity={0.12} />
              {fill > 0 && <Path d={wedge(cx, cy, 12 + (R - 12) * fill, a0, a1)} fill={m.color} opacity={0.24} />}
              <Path d={arc(cx, cy, R, a0, a1)} fill="none" stroke={m.color} strokeWidth={2.5} strokeLinecap="round" />
            </G>
          );
        })}
      </G>
      {spots.map((sp) => {
        const Glyph = STICKERS[sp.id];
        return (
          <G key={sp.key} transform={`translate(${sp.x} ${sp.y}) scale(${sp.s})`}>
            <Glyph />
          </G>
        );
      })}
    </Svg>
  );
}

/** The tiny plate in a week tile or a meal row (the canvas's 40 × 30 glyph): solid wedges. */
export function PlateMini({ target, width = 26, dashed }: { target: Totals; width?: number; dashed?: boolean }) {
  const ws = wedgesOf(target, { cal: 1, p: 1, c: 1, f: 1 });
  const W = 40, H = 30;
  if (dashed)
    return (
      <Svg width={width} height={(width * H) / W} viewBox={`0 0 ${W} ${H}`}>
        <Circle cx={20} cy={15} r={11} fill="none" stroke="#2d2d36" strokeWidth={2} strokeDasharray="3 3" />
      </Svg>
    );
  return (
    <Svg width={width} height={(width * H) / W} viewBox={`0 0 ${W} ${H}`}>
      <Ellipse cx={20} cy={16} rx={18} ry={12} fill="#24242c" />
      <Ellipse cx={20} cy={16} rx={13} ry={8.5} fill="#0d0d11" />
      <G transform="translate(20 16) scale(1 0.65) translate(-12 -12)">
        {ws.map(({ m, a0, a1 }) => (a1 - a0 < 0.02 ? null : <Path key={m.k} d={wedge(12, 12, 12, a0, a1)} fill={m.color} />))}
      </G>
    </Svg>
  );
}

/** Stickers for a meal's logged items, biggest calories first. */
export function stickersOf(items: { food: Food; t: Totals; macro: Macro; log: { id: string } }[], max = 5): PlateSticker[] {
  return [...items]
    .sort((a, b) => b.t.cal - a.t.cal)
    .slice(0, max)
    .map((i) => ({ id: stickerFor(i.food, i.macro), macro: i.macro, weight: Math.min(1.2, i.t.cal / 350), key: i.log.id }));
}
