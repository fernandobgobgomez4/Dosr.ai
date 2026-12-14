// Progress grace week's one note (E7, his call C12): an account that had Progress free in 1.0.x reads,
// on its first 1.1 open, that Progress is now part of Pro, that its logs and History stay free, and that
// Progress stays open 7 more days. Decides the account's mark once (lib/progressGrace.ts), then shows the
// note once per account while the week runs. Mounted once at the root (app/_layout.tsx), beside TrialNotice.
import React, { useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';
import { LiteSheet } from './home/LiteSheet';
import { Btn } from './nutrition/kit';
import { useTheme } from '../lib/ThemeContext';
import { fonts, SIZE, TEXT_SCALE_CAP } from '../lib/theme';
import { useRevenueCat } from '../lib/RevenueCatContext';
import { supabase } from '../lib/supabase';
import { usePersistentState } from '../lib/storage';
import { scopedKey } from '../lib/localUserId';
import { graceActive, graceDaysLeft, useGraceMark } from '../lib/progressGrace';
import { useGymBusy } from '../lib/gymSession';
import { isTourEventsActive } from '../lib/tourEvents';
import { useUpdateCardUp } from './UpdateNudge';
import { useLiteSheetOpen } from '../lib/liteSheetOpen';
import { useSheetComing } from '../lib/sheetComing';

const AFTER_OPEN_MS = 2500;
const RETRY_MS = 4000; // the tour was up when the timer fired: look again a little later

export function ProgressGraceNote() {
  const { colors } = useTheme();
  const { isPaid, isPro, trial, entitlementsKnown, entitlementsFor, paywallVisible, welcomeVisible } = useRevenueCat();
  const { userId, mark, server, setLocal, hydrated } = useGraceMark();
  const [seen, setSeen, seenHydrated] = usePersistentState<boolean>(scopedKey('progressGraceSeen', userId), false);
  const [open, setOpen] = useState(false);
  const [retry, setRetry] = useState(0);

  // Read inside async callbacks, so a late answer uses the latest entitlement, never a stale closure.
  const ent = useRef({ isPaid, isPro, trial });
  ent.current = { isPaid, isPro, trial };
  const lastUser = useRef(userId);
  useEffect(() => {
    if (lastUser.current === userId) return;
    lastUser.current = userId;
    setOpen(false);
  }, [userId]);

  // Decide once per account, only once RevenueCat answers for THIS account (not the anonymous read a
  // fresh install has before logIn lands: a subscriber must never be told "you had it free"). Then the
  // live server copy (a session restored from storage can carry old metadata, and a second phone must
  // never start a second week); offline = no decision, next launch. Then: a subscriber or an account in
  // its reverse trial = 'none'; anyone else (free, past the trial, first seen by 1.1) had Progress free
  // and starts the week now. Once per account per run.
  const identified = entitlementsKnown && (entitlementsFor === userId || entitlementsFor === '*');
  const decidedFor = useRef('');
  useEffect(() => {
    if (!hydrated || !identified || mark || decidedFor.current === userId) return;
    decidedFor.current = userId;
    const forUser = userId;
    supabase.auth.getUser().then(async ({ data, error }) => {
      if (error || data.user?.id !== forUser || lastUser.current !== forUser) return;
      const had = data.user.user_metadata?.progress_grace;
      if (typeof had === 'string') { setLocal(had); return; }
      const next = ent.current.isPaid || ent.current.trial ? 'none' : new Date().toISOString();
      setLocal(next);
      const { error: e } = await supabase.auth.updateUser({ data: { progress_grace: next } });
      if (e) console.warn('[progressGrace] server write failed:', e.message);
    });
  }, [hydrated, identified, userId, mark, setLocal]);

  // A local mark the server never got (that write failed): copy it up. Once per account per run.
  const wroteFor = useRef('');
  useEffect(() => {
    if (!hydrated || !mark || server || decidedFor.current === userId || wroteFor.current === userId) return;
    wroteFor.current = userId;
    supabase.auth.updateUser({ data: { progress_grace: mark } }).then(({ error }) => {
      if (error) console.warn('[progressGrace] server write failed:', error.message);
    });
  }, [hydrated, userId, mark, server]);

  // The note: once per account, any open while the week still runs (so a tour, a killed app or a busy
  // first open only delays it). Never for an account that is Pro on its own.
  const due = hydrated && seenHydrated && !seen && graceActive(mark) && entitlementsKnown && !(isPro && !trial);
  const updateUp = useUpdateCardUp();
  const liteOpen = useLiteSheetOpen();
  const sheetComing = useSheetComing();
  const gymBusy = useGymBusy();
  const covered = paywallVisible || welcomeVisible || gymBusy || updateUp || liteOpen || sheetComing;
  useEffect(() => {
    if (!due || covered || open) return;
    const t = setTimeout(() => {
      if (isTourEventsActive()) { setRetry((n) => n + 1); return; }
      const e = ent.current;
      if (e.isPro && !e.trial) return;
      setSeen(true);
      setOpen(true);
    }, retry ? RETRY_MS : AFTER_OPEN_MS);
    return () => clearTimeout(t);
  }, [due, covered, open, retry, setSeen]);

  if (!open) return null;
  const left = graceDaysLeft(mark);
  const close = () => setOpen(false);
  return (
    <LiteSheet
      title="Progress is now part of Pro"
      sub="Your logs and History stay free."
      onClose={close}
      footer={<Btn kind="primary" size="xl" label="Got it" style={{ height: 56 }} onPress={close} />}
    >
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.regular, color: colors.text, textAlign: 'center', lineHeight: 20 }}>
        {`You had Progress free, so it stays open for you ${left === 1 ? 'one more day' : `${left} more days`}.`}
      </Text>
    </LiteSheet>
  );
}
