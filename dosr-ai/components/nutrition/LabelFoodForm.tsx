// "Add it from the label" (food search v2, 12-07): a barcode no food database has becomes the
// user's own food, typed once from the package's Nutrition Facts panel. Saved with the id
// bc_<barcode> (lib/foodSearch.ts barcodeKey), so the next scan of the same package finds it,
// offline too. Numbers are typed per serving, as the label prints them, and stored per 100 g with
// the serving as the food's portion, the same shape as a scanned Open Food Facts product.
import React, { useState } from 'react';
import { View, Text } from 'react-native';
import { haptic } from '../../lib/haptics';
import { type Food } from '../../lib/foods';
import { barcodeKey } from '../../lib/foodSearch';
import { decimalInput, parseNum } from '../../lib/numericField';
import { Input } from '../Input';
import { A, BOLD, Btn, IconBtn, MONO, useKit } from './kit';
import { SIZE, SPACE } from '../../lib/theme';

// Free text from a label: no control characters or emoji, spaces collapsed, capped.
const cleanText = (v: string, max: number) =>
  v
    .replace(/[\u0000-\u001f\u007f\ud800-\udfff️]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^\s+/, '')
    .slice(0, max);
const num = (v: string) => decimalInput(v).slice(0, 6);
const r1 = (v: number) => Math.round(v * 10) / 10;

export function LabelFoodForm({ code, onBack, onSave, bare }: { code: string; onBack?: () => void; onSave: (food: Food) => void; /** The card it sits in has the title and the way back. */ bare?: boolean }) {
  const k = useKit();
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [serving, setServing] = useState('');
  const [grams, setGrams] = useState('');
  const [cal, setCal] = useState('');
  const [p, setP] = useState('');
  const [c, setC] = useState('');
  const [f, setF] = useState('');
  const [tried, setTried] = useState(false);

  const g = parseNum(grams);
  const kcal = parseNum(cal);
  const gOk = g > 0 && g <= 1000;
  const calOk = kcal >= 0 && kcal <= 5000 && cal.trim() !== '';
  // A macro left blank is 0 (labels print "0g"); one typed has to be a real amount.
  const macro = (v: string) => (v.trim() === '' ? 0 : parseNum(v));
  const macrosOk = [p, c, f].every((v) => {
    const n = macro(v);
    return n >= 0 && n <= 1000;
  });
  const ok = name.trim().length >= 2 && gOk && calOk && macrosOk;

  const save = () => {
    setTried(true);
    if (!ok) {
      haptic('error');
      return;
    }
    haptic('success');
    const per100 = 100 / g;
    const label = serving.trim() ? (/^\d/.test(serving.trim()) ? serving.trim() : `1 ${serving.trim()}`) : '1 serving';
    onSave({
      id: `bc_${barcodeKey(code)}`,
      name: name.trim(),
      brand: brand.trim() || 'My food',
      serv: '100g',
      cal: Math.round(kcal * per100),
      p: r1(macro(p) * per100),
      c: r1(macro(c) * per100),
      f: r1(macro(f) * per100),
      fib: 0,
      cat: 'scanned',
      source: 'custom',
      portion: { label, grams: g },
    });
  };

  return (
    <>
      {bare ? null : <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
        <IconBtn name="chevL" label="Back to the scanner" onPress={() => onBack?.()} iconSize={16} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: SIZE.xl, ...BOLD, color: k.white, letterSpacing: -0.6 }}>Add it from the label</Text>
          <Text style={{ fontSize: SIZE.xs, ...MONO, color: A.muted }}>barcode {code} · next scan finds it</Text>
        </View>
      </View>}
      <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.text }}>Copy the Nutrition Facts panel, per serving. You only do this once for this package.</Text>

      <Input label="Name" value={name} onChangeText={(v) => setName(cleanText(v, 40))} maxLength={40} placeholder="Chocolate protein bar" error={tried && name.trim().length < 2 ? 'Give it a name' : undefined} />
      <Input label="Brand (optional)" value={brand} onChangeText={(v) => setBrand(cleanText(v, 30))} maxLength={30} placeholder="Brand on the package" />
      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
        <Input containerStyle={{ flex: 1.4 }} label="Serving" value={serving} onChangeText={(v) => setServing(cleanText(v, 16))} maxLength={16} placeholder="1 bar" />
        <Input
          containerStyle={{ flex: 1 }}
          label="Weighs"
          kind="number"
          unit="g"
          keyboardType="decimal-pad"
          value={grams}
          onChangeText={(v) => setGrams(num(v))}
          placeholder="60"
          error={tried && !gOk ? 'Grams or ml on the label' : undefined}
        />
      </View>
      <Input label="Calories" kind="number" unit="cal" keyboardType="decimal-pad" value={cal} onChangeText={(v) => setCal(num(v))} placeholder="210" error={tried && !calOk ? 'Calories per serving' : undefined} />
      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
        <Input containerStyle={{ flex: 1 }} label="Protein" kind="number" unit="g" keyboardType="decimal-pad" value={p} onChangeText={(v) => setP(num(v))} placeholder="0" />
        <Input containerStyle={{ flex: 1 }} label="Carbs" kind="number" unit="g" keyboardType="decimal-pad" value={c} onChangeText={(v) => setC(num(v))} placeholder="0" />
        <Input containerStyle={{ flex: 1 }} label="Fat" kind="number" unit="g" keyboardType="decimal-pad" value={f} onChangeText={(v) => setF(num(v))} placeholder="0" />
      </View>
      {tried && !macrosOk && <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.red }}>Protein, carbs and fat are grams per serving.</Text>}
      <Btn label="Save this food" onPress={save} kind="primary" size="lg" />
    </>
  );
}
