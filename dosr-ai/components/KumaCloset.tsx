// Kuma's closet (E28; Kuma lab 7zjwped4H1unrti3LVJyN9, section 3). Tapping Kuma anywhere he peeks
// opens this: "Ask Kuma" on top (the coach, as the tap did before), then his six outfits. Each is
// earned by what you log (lib/kuma.ts OUTFITS) and stays earned. Tap an earned one to put it on;
// tap it again to take it off. Until an outfit's art lands, its tile shows the proud pose with the
// item's icon, and wearing it changes nothing on screen yet.
import React, { useEffect, useMemo, useRef } from 'react';
import { Image, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { Icon } from './Icon';
import { Btn, BOLD, Sheet, SheetTitle, useKit, A } from './nutrition/kit';
import { fonts, RADIUS, SIZE, SPACE } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { useFoodLogs, useLiftSessions } from '../lib/AppDataContext';
import { usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { useStreak } from '../lib/useStreak';
import { useWater } from '../lib/water';
import { useLearnProgress } from '../lib/learn/progress';
import { prsWithin, summarise } from '../lib/liftStats';
import { EMPTY_CLOSET, OUTFITS, withUnlocks, type Closet, type KumaStats, type OutfitId } from '../lib/kuma';
import { useMascot } from './Mascot';
import { useGymLive } from '../lib/gymSession';
import { BUNDLED_LESSONS } from '../lib/learn/content';

const PROUD = require('../assets/mascot/proud.png');
const CLOSET_KEY = 'kumaCloset';

/** The stored closet, read-only: what he's wearing (Panda's full-body poses swap to it once art exists). */
export function useKumaWearing(): OutfitId | null {
  const { userId } = useLocalUserId();
  const [closet] = usePersistentState<Closet>(scopedKey(CLOSET_KEY, userId), EMPTY_CLOSET);
  return closet?.wearing ?? null;
}

/** The closet plus today's numbers. Mounted with the corner Kuma: new unlocks land as they're earned,
 *  and he tells you once. */
export function useKumaCloset() {
  const { userId } = useLocalUserId();
  const [closet, setCloset, hydrated] = usePersistentState<Closet>(scopedKey(CLOSET_KEY, userId), EMPTY_CLOSET);
  const { nutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  const { streak } = useStreak();
  const water = useWater();
  const learn = useLearnProgress();
  const { say } = useMascot();
  // Mid-workout every saved set changes liftSessions: the numbers (the full-history PR walk included)
  // hold still until the workout ends, and so does any announcement (as PandaWatcher holds reactions).
  const gymLive = useGymLive();
  const held = useRef<KumaStats | null>(null);
  const stats: KumaStats = useMemo(() => {
    if (gymLive && held.current) return held.current;
    const waterDays = Object.values(water.history).filter((oz) => (oz ?? 0) > 0).length + (water.totalOz > 0 && !water.history[water.today] ? 1 : 0);
    // A FoodLog is one food: a meal is a distinct day + meal slot.
    const meals = new Set(nutritionLogs.map((l) => `${l.date}|${l.meal}`)).size;
    // Lessons count once DONE (read and done, lib/learn/progress.ts), not just read.
    const lessons = BUNDLED_LESSONS.filter((l) => learn.stateOf(l) === 'done').length;
    const next = { streak, meals, prs: prsWithin(summarise(liftSessions), 100000), waterDays, lessons };
    held.current = next;
    return next;
  }, [gymLive, streak, nutritionLogs, liftSessions, water.history, water.totalOz, water.today, learn]);

  const c = closet ?? EMPTY_CLOSET;
  useEffect(() => {
    if (!hydrated || !learn.hydrated || gymLive) return;
    const { closet: next, fresh } = withUnlocks(c, stats);
    if (!fresh.length) return;
    setCloset(next);
    const o = OUTFITS.find((x) => x.id === fresh[0])!;
    say(
      fresh.length > 1 ? `${fresh.length} new things in my closet. Tap me to see.` : `New in my closet: ${o.name.toLowerCase()}. Tap me to see it.`,
      { urgent: true, pose: 'proud' },
    );
    // c is read through the stored value; stats changing is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stats, hydrated, learn.hydrated, gymLive]);

  const wear = (id: OutfitId) => setCloset((prev) => {
    const cur = prev ?? EMPTY_CLOSET;
    return { ...cur, wearing: cur.wearing === id ? null : id };
  });
  return { closet: c, stats, wear };
}

export function KumaCloset({ onClose, onAsk }: { onClose: () => void; onAsk: () => void }) {
  const k = useKit();
  const { closet, stats, wear } = useKumaCloset();
  const earned = closet.unlocked.length;
  return (
    <Sheet onClose={onClose} top="full">
      <SheetTitle title="Kuma" sub={`Your coach · ${earned} of ${OUTFITS.length} outfits earned`} onClose={onClose} />
      <Btn
        kind="primary"
        size="lg"
        label="Ask Kuma anything"
        left={<Icon name="msg" size={16} color={k.onAccent} strokeWidth={2.4} />}
        onPress={() => { haptic('light'); onAsk(); }}
      />
      <Text style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 1.1, color: A.muted, marginTop: SPACE.sm }}>HIS CLOSET</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 /* own geometry: three 31.6% tiles */ }}>
        {OUTFITS.map((o) => {
          const on = closet.unlocked.includes(o.id);
          const worn = closet.wearing === o.id;
          const [have, need] = o.need(stats);
          return (
            <Pressable
              key={o.id}
              disabled={!on}
              onPress={() => { haptic('tick'); wear(o.id); }}
              accessibilityRole="button"
              accessibilityState={{ selected: worn, disabled: !on }}
              accessibilityLabel={on ? `${o.name}${worn ? ', wearing. Tap to take it off' : '. Tap to put it on'}` : `${o.name}, locked. ${o.how}: ${Math.min(have, need)} of ${need}`}
              style={{ width: '31.6%', borderRadius: RADIUS.lg, borderWidth: worn ? 2 : 1, borderColor: worn ? k.accent : k.line, backgroundColor: worn ? k.tile : k.bg, padding: SPACE.sm, alignItems: 'center', gap: SPACE.xs }}
            >
              <View style={{ width: '100%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center', opacity: on ? 1 : 0.32 }}>
                <Image source={o.art ?? PROUD} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
                {!o.art && (
                  <View style={{ position: 'absolute', right: 2, bottom: 2, width: 24, height: 24, borderRadius: RADIUS.pill, backgroundColor: k.card, borderWidth: 1, borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name={o.icon} size={12} color={k.white} strokeWidth={2.2} />
                  </View>
                )}
              </View>
              <Text numberOfLines={1} style={{ fontSize: SIZE.xs, ...BOLD, color: on ? k.white : A.muted }}>{o.name}</Text>
              {on ? (
                <Text style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: worn ? k.accent : A.muted }}>{worn ? 'WEARING' : 'WEAR'}</Text>
              ) : (
                <Text numberOfLines={2} style={{ fontSize: SIZE.xs, lineHeight: 14, textAlign: 'center', color: A.muted, fontFamily: fonts.regular }}>
                  {o.how} · {Math.min(have, need)}/{need}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}
