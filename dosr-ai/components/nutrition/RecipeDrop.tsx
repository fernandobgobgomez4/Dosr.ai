// Drop in a recipe (Alex 1.0.5): paste a link or the recipe text, or pick a screenshot. The AI
// reads it (nutrition-ai task 'recipe'); the app matches each ingredient to a food and shows
// what it found before anything is saved. Unmatched lines are listed, never guessed.
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { ShutterLoader } from '../ShutterLoader';
import { AppTextInput } from '../Input';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { A, BOLD, Btn, Sheet, SheetTitle, Tag, useKit } from './kit';
import { foodCheck } from '../../lib/foodCheck';
import { RADIUS, SIZE, SPACE } from '../../lib/theme';
import { Icon } from '../Icon';
import { haptic } from '../../lib/haptics';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { useFoodSetup } from '../../lib/AppDataContext';
import { aiFail, recipeFrom, type DroppedRecipe, type RecipeSource } from '../../lib/nutritionAi';

import { useFoodAiAsk } from '../../lib/foodAiConsent';
import { FoodAiConsent } from './FoodAiConsent';

const isLink = (s: string) => /^https?:\/\/\S+$/i.test(s.trim());
// D17: a Reel / TikTok / Short. The server reads its caption; a video with no written recipe says so.
// Same hosts as VIDEO_HOST in supabase/functions/nutrition-ai.
const isVideoLink = (s: string) => isLink(s) && /^https?:\/\/([a-z0-9-]+\.)*(instagram\.com|tiktok\.com|youtube\.com|youtu\.be|facebook\.com|fb\.watch)\//i.test(s.trim());

export function RecipeDrop({ onClose, onSave }: { onClose: () => void; onSave: (r: DroppedRecipe) => void }) {
  const k = useKit();
  const { isPro, presentPaywall } = useRevenueCat();
  const { nutritionCustomFoods } = useFoodSetup();
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ text: string; paywall: boolean } | null>(null);
  const [got, setGot] = useState<DroppedRecipe | null>(null);

  const foodAi = useFoodAiAsk(); // asked in this sheet, before the first link, text or picture is read (D7)

  const run = async (src: RecipeSource) => {
    setBusy(true);
    setErr(null);
    const r = await recipeFrom(foodAi.uid, src, nutritionCustomFoods);
    setBusy(false);
    if (!r.ok) {
      if (r.reason === 'no_recipe' && 'url' in src && isVideoLink(src.url)) {
        // The server can't tell "no caption" from "the page didn't load", so neither is claimed.
        setErr({ text: "Couldn't find a written recipe in this video. Send a screenshot of the recipe instead.", paywall: false });
        return;
      }
      setErr(aiFail(r.reason, isPro));
      return;
    }
    haptic('success');
    setGot(r.data);
  };

  const read = () => {
    const s = input.trim();
    if (!s) return;
    haptic('light');
    foodAi.ask(() => void run(isLink(s) ? { url: s } : { text: s }));
  };

  const screenshot = async () => {
    haptic('light');
    const lib = await ImagePicker.requestMediaLibraryPermissionsAsync();
    // Said out loud instead of a silent nothing (C3 #40).
    if (!lib.granted) return setErr({ text: 'Photo access is off. Turn it on for DOSR-AI in your phone Settings, or paste the recipe.', paywall: false });
    const res = await ImagePicker.launchImageLibraryAsync({ quality: 0.8, mediaTypes: ['images'] });
    if (res.canceled || !res.assets?.[0]) return;
    setBusy(true);
    setErr(null);
    try {
      // Recipe screenshots are text: keep them sharper than a meal photo.
      const small = await ImageManipulator.manipulateAsync(res.assets[0].uri, [{ resize: { width: 1400 } }], { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG, base64: true });
      void run({ image: small.base64 ?? '', mime: 'image/jpeg' });
    } catch {
      // A HEIC or huge image the resize can't open: stop spinning and say so (C3 #40).
      setBusy(false);
      setErr({ text: "Couldn't open that image. Try another screenshot, or paste the recipe.", paywall: false });
    }
  };

  const matched = got?.lines.filter((l) => l.food) ?? [];
  const missed = got?.lines.filter((l) => !l.food) ?? [];
  // D17: each line's share of ONE serving (the AI gives whole-recipe grams), checked like any other entry.
  const checks = matched.map((l) => foodCheck(l.food!, l.servings / Math.max(1, got?.servings ?? 1)));

  return (
    <Sheet onClose={onClose} top="full">
      <SheetTitle title={got ? got.name : 'Drop in a recipe'} sub={got ? `Serves ${got.servings} · ${matched.length} of ${got.lines.length} matched` : 'A link, the recipe text, or a screenshot'} onClose={onClose} />

      {!got && foodAi.asking && <FoodAiConsent onAgree={foodAi.agree} onDismiss={foodAi.dismiss} />}
      {!got && !foodAi.asking && (
        <>
          <AppTextInput
            focusRing={false}
            maxLength={12000}
            value={input}
            onChangeText={setInput}
            multiline
            placeholder={'Paste a link, or the ingredients\ne.g. 1.5 lb ground beef, 1 egg, 1 cup milk…'}
            placeholderTextColor={A.dim}
            style={{ minHeight: 120, maxHeight: 220, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: input ? k.accent : k.line, borderBottomWidth: 4, color: k.white, fontSize: SIZE.md, padding: SPACE.lg, textAlignVertical: 'top', ...BOLD }}
          />
          {busy ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md, justifyContent: 'center' }}>
              <ShutterLoader size={20} label="Reading the recipe" />
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Reading the recipe…</Text>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
              <Btn label="Screenshot" onPress={() => foodAi.ask(() => void screenshot())} kind="secondary" size="lg" flex={1} left={<Icon name="camera" size={16} color={k.white} />} />
              <Btn label={isLink(input) ? 'Read the link' : 'Read it'} onPress={read} kind="primary" size="lg" flex={1.3} disabled={!input.trim()} />
            </View>
          )}
          {err && (
            <View style={{ gap: SPACE.sm }}>
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.amber }}>{err.text}</Text>
              {err.paywall && <Btn label="See Pro" onPress={() => presentPaywall()} kind="primary" size="md" />}
            </View>
          )}
        </>
      )}

      {got && (
        <>
          <View style={{ gap: SPACE.sm }}>
            {matched.map((l, i) => ( // index key: items have no identity (matched lines, read-only)
              <View key={`m${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 44, paddingHorizontal: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 2, borderColor: checks[i] ? A.amber : k.line }}>
                <Icon name="check" size={13} color={k.accent} strokeWidth={3} />
                <Text style={{ flex: 1, fontSize: SIZE.sm, ...BOLD, color: k.white }} numberOfLines={1}>{l.food!.name}</Text>
                {checks[i] ? <Tag text="Check this" color={A.amber} textColor={A.ink} /> : null}
                <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{l.grams > 0 ? `${l.grams} g` : ''}</Text>
              </View>
            ))}
            {checks.some(Boolean) && (
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.amber, marginTop: SPACE.xs }}>
                The marked lines look off for one serving. Save it, then fix them in the recipe.
              </Text>
            )}
            {missed.length > 0 && (
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, marginTop: SPACE.xs }}>
                No match yet for {missed.map((l) => l.name).join(', ')}. They go in the notes so you can add them from the food list.
              </Text>
            )}
          </View>
          <View style={{ flexDirection: 'row', gap: SPACE.sm, marginTop: SPACE.xs }}>
            <Btn label="Try another" onPress={() => { setGot(null); setInput(''); }} kind="secondary" size="lg" flex={1} />
            <Btn label="Save recipe" onPress={() => onSave(got)} kind="primary" size="lg" flex={1.3} disabled={!matched.length} />
          </View>
        </>
      )}
    </Sheet>
  );
}
