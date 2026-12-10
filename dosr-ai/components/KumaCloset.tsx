// Kuma's closet (E28; Kuma lab 7zjwped4H1unrti3LVJyN9, section 3; E30 unlock model 12-10). Tapping
// Kuma anywhere he peeks opens this: "Ask Kuma" on top (the coach), then his six outfits. Each is
// earned free (lib/kuma.ts UNLOCKS), Pro gets all six, and earned stays earned. Tap an earned one to
// put it on, again to take it off; tap a locked one (small lock) to see what earns it. Until an
// outfit's proud art lands, its tile shows the proud pose with the item's icon.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { Icon } from './Icon';
import { Btn, BOLD, Sheet, SheetTitle, useKit, A } from './nutrition/kit';
import { fonts, RADIUS, SIZE, SPACE } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { useFoodLogs, useLiftSessions, useDoses, useStack, useBodyLogs, useGymSetup } from '../lib/AppDataContext';
import { useCheckIns } from '../lib/progress/checkins';
import { useRevenueCat } from '../lib/RevenueCatContext';
import { usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { useStreak } from '../lib/useStreak';
import { useWater } from '../lib/water';
import { prsWithin, summarise } from '../lib/liftStats';
import { ALL_OUTFITS_FOR, EMPTY_CLOSET, openWelcome, OUTFITS, outfitArt, UNLOCKS, WELCOME_FIT, withUnlocks, type Closet, type KumaStats, type OutfitId } from '../lib/kuma';
import { useMascot } from './Mascot';
import { useGymLive } from '../lib/gymSession';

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
/** `owner`: the one instance (the corner) that lands unlocks and speaks; the sheet's copy only reads. */
export function useKumaCloset(owner = false) {
  const { userId } = useLocalUserId();
  const [closet, setCloset, hydrated] = usePersistentState<Closet>(scopedKey(CLOSET_KEY, userId), EMPTY_CLOSET);
  const { doses } = useDoses();
  const { protocols } = useStack();
  const { weights, symptomEntries, progressPhotos } = useBodyLogs();
  const { gymPlan } = useGymSetup();
  const { nutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  const { checkins } = useCheckIns();
  const { streak } = useStreak();
  const water = useWater();
  const { isPro, isPaid, entitlementsKnown } = useRevenueCat();
  const allSix = ALL_OUTFITS_FOR === 'paid' ? isPaid : isPro;
  const { say } = useMascot();
  // Mid-workout every saved set changes liftSessions: the numbers (the full-history PR walk included)
  // hold still until the workout ends, and so does any announcement (as PandaWatcher holds reactions).
  const gymLive = useGymLive();
  const held = useRef<KumaStats | null>(null);
  const joined = closet?.welcomed ? 1 : 0;
  // The full-history PR walk only reruns when lifts change, not on every dose, meal or photo.
  const prs = useMemo(() => prsWithin(summarise(liftSessions), 100000), [liftSessions]);
  const stats: KumaStats = useMemo(() => {
    if (gymLive && held.current) return { ...held.current, joined };
    const waterDays = Object.values(water.history).filter((oz) => (oz ?? 0) > 0).length + (water.totalOz > 0 && !water.history[water.today] ? 1 : 0);
    // Any log at all: the same kinds that keep the flame (lib/useStreak.ts).
    const logs = (doses?.length || 0) + nutritionLogs.length + liftSessions.length + (weights?.length || 0) + (symptomEntries?.length || 0) + (progressPhotos?.length || 0) + (checkins?.length || 0) + waterDays;
    // A plan: lifting days they picked (onboarding or the split setup), or a stack with something in it.
    const plan = gymPlan?.daysChosen || (protocols || []).some((p) => (p.items || []).length > 0) ? 1 : 0;
    const next = { joined, logs, plan, photos: progressPhotos?.length || 0, streak, prs };
    held.current = next;
    return next;
  }, [gymLive, joined, doses, nutritionLogs, liftSessions, weights, symptomEntries, progressPhotos, checkins, water.history, water.totalOz, water.today, gymPlan, protocols, streak, prs]);

  const c = closet ?? EMPTY_CLOSET;
  useEffect(() => {
    // Wait for the entitlement: a subscriber's first pass must not run as free (and announce).
    if (!owner || !hydrated || gymLive || !entitlementsKnown) return;
    const { fresh } = withUnlocks(c, stats, allSix);
    if (!fresh.length) return;
    // Built from the latest stored closet, so a WEAR tap or the gift in the same tick isn't lost.
    setCloset((prev) => withUnlocks(prev ?? EMPTY_CLOSET, stats, allSix).closet);
    // Quiet: Pro gets all six (the Pro reaction has its own line), the welcome fit has its own moment,
    // and nothing is announced while the welcome gift is still waiting (one ask at a time).
    if (allSix || !c.welcomed || (fresh.length === 1 && fresh[0] === WELCOME_FIT)) return;
    const o = OUTFITS.find((x) => x.id === fresh[0])!;
    say(
      fresh.length > 1 ? `${fresh.length} new things in my closet. Tap me to see.` : `New in my closet: ${o.name.toLowerCase()}. Tap me to see it.`,
      { urgent: true, pose: 'proud' },
    );
    // c is read through the stored value; stats changing is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner, stats, hydrated, gymLive, allSix, entitlementsKnown]);

  const wear = (id: OutfitId) => setCloset((prev) => {
    const cur = prev ?? EMPTY_CLOSET;
    return { ...cur, wearing: cur.wearing === id ? null : id };
  });
  /** The welcome gift (C20): one time, the fit is his and he puts it on (`quiet`: older accounts). */
  const welcome = (quiet = false) => setCloset((prev) => openWelcome(prev ?? EMPTY_CLOSET, quiet));
  return { closet: c, stats, wear, welcome, hydrated };
}

export function KumaCloset({ onClose, onAsk }: { onClose: () => void; onAsk: () => void }) {
  const k = useKit();
  const { closet, stats, wear } = useKumaCloset();
  const earned = closet.unlocked.length;
  const [asked, setAsked] = useState<OutfitId | null>(null);
  const askedOutfit = OUTFITS.find((o) => o.id === asked);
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
          const art = outfitArt(o.id, 'proud');
          return (
            <Pressable
              key={o.id}
              onPress={() => { haptic('tick'); if (on) { setAsked(null); wear(o.id); } else setAsked(asked === o.id ? null : o.id); }}
              accessibilityRole="button"
              accessibilityState={{ selected: worn }}
              accessibilityLabel={on ? `${o.name}${worn ? ', wearing. Tap to take it off' : '. Tap to put it on'}` : `${o.name}, locked. Earned by ${UNLOCKS[o.rule].how}`}
              style={{ width: '31.6%', borderRadius: RADIUS.lg, borderWidth: worn || asked === o.id ? 2 : 1, borderColor: worn ? k.accent : asked === o.id ? k.white : k.line, backgroundColor: worn ? k.tile : k.bg, padding: SPACE.sm, alignItems: 'center', gap: SPACE.xs }}
            >
              <View style={{ width: '100%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center', opacity: on ? 1 : 0.32 }}>
                <Image source={art ?? PROUD} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
                {!art && (
                  <View style={{ position: 'absolute', right: 2, bottom: 2, width: 24, height: 24, borderRadius: RADIUS.pill, backgroundColor: k.card, borderWidth: 1, borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name={o.icon} size={12} color={k.white} strokeWidth={2.2} />
                  </View>
                )}
              </View>
              {!on && (
                <View style={{ position: 'absolute', top: SPACE.sm, right: SPACE.sm, width: 22, height: 22, borderRadius: RADIUS.pill, backgroundColor: k.card, borderWidth: 1, borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="lock" size={11} color={A.muted} strokeWidth={2.4} />
                </View>
              )}
              <Text numberOfLines={1} style={{ fontSize: SIZE.xs, ...BOLD, color: on ? k.white : A.muted }}>{o.name}</Text>
              <Text style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: worn ? k.accent : A.muted }}>{on ? (worn ? 'WEARING' : 'WEAR') : 'LOCKED'}</Text>
            </Pressable>
          );
        })}
      </View>
      {askedOutfit && (() => {
        const [have, need] = UNLOCKS[askedOutfit.rule].need(stats);
        return (
          <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: k.line, backgroundColor: k.tile, padding: SPACE.md }}>
            <Icon name="lock" size={16} color={k.white} strokeWidth={2.2} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>Earned by {UNLOCKS[askedOutfit.rule].how}</Text>
              {need > 1 && <Text style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: A.muted, marginTop: 2 }}>{Math.min(have, need)} OF {need}</Text>}
            </View>
          </View>
        );
      })()}
    </Sheet>
  );
}
