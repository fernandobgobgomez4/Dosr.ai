// Progress grace week's one note (E7, his call C12): an account that had Progress free in 1.0.x reads,
// on its first 1.1 open, that Progress is now part of Pro, that its logs and History stay free, and that
// Progress stays open 7 more days. Decides the account's mark once (lib/progressGrace.ts), then shows the
// note on the open that started the week. Mounted once at the root (app/_layout.tsx), beside TrialNotice.
import React, { useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';
import { LiteSheet } from './home/LiteSheet';
import { Btn } from './nutrition/kit';
import { useTheme } from '../lib/ThemeContext';
import { fonts, SIZE, TEXT_SCALE_CAP } from '../lib/theme';
import { useRevenueCat } from '../lib/RevenueCatContext';
import { useSession } from '../lib/SessionContext';
import { supabase } from '../lib/supabase';
import { graceEnd, useGraceMark } from '../lib/progressGrace';
import { useGymBusy } from '../lib/gymSession';
import { isTourEventsActive } from '../lib/tourEvents';
import { useUpdateCardUp } from './UpdateNudge';
import { useLiteSheetOpen } from '../lib/liteSheetOpen';
import { useSheetComing } from '../lib/sheetComing';

const AFTER_OPEN_MS = 2500;

function endDay(endsAt: number): string {
  try {
    return new Date(endsAt).toLocaleDateString(undefined, { weekday: 'long' });
  } catch {
    return 'next week';
  }
}

export function ProgressGraceNote() {
  const { colors } = useTheme();
  const { session } = useSession();
  const { isPaid, trial, entitlementsKnown, paywallVisible, welcomeVisible } = useRevenueCat();
  const { mark, server, setLocal, hydrated } = useGraceMark();
  const userId = session?.user?.id ?? '';
  const [due, setDue] = useState<number>(0); // the end of a week this open just started
  const [open, setOpen] = useState(false);

  // Account switch: a note started for the last account isn't this one's. Before the decision below.
  const lastUser = useRef(userId);
  useEffect(() => {
    if (lastUser.current === userId) return;
    lastUser.current = userId;
    setDue(0);
    setOpen(false);
  }, [userId]);

  // Decide once per account. The live server copy first (a session restored from storage can carry old
  // metadata, and a second phone must never start a second week); offline = no decision, next launch.
  // Then: a subscriber or an account in its reverse trial = 'none'; anyone else (free, past the trial,
  // first seen by 1.1) had Progress free and starts the week now. Once per account per run.
  const decidedFor = useRef('');
  useEffect(() => {
    if (!hydrated || !userId || !entitlementsKnown || mark || decidedFor.current === userId) return;
    decidedFor.current = userId;
    const forUser = userId;
    supabase.auth.getUser().then(async ({ data, error }) => {
      if (error || data.user?.id !== forUser || lastUser.current !== forUser) return;
      const had = data.user.user_metadata?.progress_grace;
      if (typeof had === 'string') { setLocal(had); return; }
      const next = isPaid || trial ? 'none' : new Date().toISOString();
      setLocal(next);
      const { error: e } = await supabase.auth.updateUser({ data: { progress_grace: next } });
      if (e) console.warn('[progressGrace] server write failed:', e.message);
      if (next !== 'none' && lastUser.current === forUser) setDue(graceEnd(next));
    });
  }, [hydrated, userId, entitlementsKnown, mark, isPaid, trial, setLocal]);

  // A local mark the server never got (that write failed): copy it up. Once per account per run.
  const wroteFor = useRef('');
  useEffect(() => {
    if (!userId || !mark || server || decidedFor.current === userId || wroteFor.current === userId) return;
    wroteFor.current = userId;
    supabase.auth.updateUser({ data: { progress_grace: mark } }).then(({ error }) => {
      if (error) console.warn('[progressGrace] server write failed:', error.message);
    });
  }, [userId, mark, server]);

  const updateUp = useUpdateCardUp();
  const liteOpen = useLiteSheetOpen();
  const sheetComing = useSheetComing();
  const gymBusy = useGymBusy();
  const covered = paywallVisible || welcomeVisible || gymBusy || updateUp || liteOpen || sheetComing;
  useEffect(() => {
    if (!due || covered || open) return;
    const t = setTimeout(() => {
      if (isTourEventsActive()) return;
      setOpen(true);
    }, AFTER_OPEN_MS);
    return () => clearTimeout(t);
  }, [due, covered, open]);

  if (!open || !due) return null;
  const close = () => { setOpen(false); setDue(0); };
  return (
    <LiteSheet
      title="Progress is now part of Pro"
      sub="Your logs and History stay free."
      onClose={close}
      footer={<Btn kind="primary" size="xl" label="Got it" style={{ height: 56 }} onPress={close} />}
    >
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.regular, color: colors.text, textAlign: 'center', lineHeight: 20 }}>
        {`You had Progress free, so it stays open for you until ${endDay(due)}.`}
      </Text>
    </LiteSheet>
  );
}
