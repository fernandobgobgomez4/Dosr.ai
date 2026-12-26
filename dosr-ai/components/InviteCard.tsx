// Invite friends card on the Settings page (11-08, lab "DOSR-AI Invite Card Lab",
// layout A adapted to Fernando's reward call: every friend who joins with your
// code and logs their first dose = 2 weeks of Pro, up to 12 friends).
//
// Shows counts only, never who the friends are. All counting and granting is
// server-side (lib/referrals.ts → supabase/functions/referrals). A new account
// also gets a "Have a friend's code?" field for its first 3 days.
// No idle animation: nothing here loops.
import React, { useCallback, useRef, useState } from 'react';
import { MOTION } from '../lib/motion';
import {
  Text,
  View,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect } from 'expo-router';
import { Pressable } from './Pressable';
import { Icon, type IconName } from './Icon';
import { useTheme } from '../lib/ThemeContext';
import { CARD_DEPTH } from '../lib/depth';
import { RADIUS, SIZE, SPACE, fonts, TYPE } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { useSession } from '../lib/SessionContext';
import { readPersistentValue, usePersistentState } from '../lib/storage';
import { scopedKey } from '../lib/localUserId';
import { supabase } from '../lib/supabase';
import {
  clearPendingInviteCode,
  fetchReferralStatus,
  getPendingInviteCode,
  normalizeInviteCode,
  redeemInviteCode,
  shareInvite,
  type RedeemResult,
  type ReferralStatus,
} from '../lib/referrals';

import { AppTextInput } from './Input';
const REDEEM_COPY: Record<Exclude<RedeemResult, 'ok'>, string> = {
  bad_code: "That code doesn't match anyone. Check the letters and try again.",
  own_code: "That's your own code. Enter a friend's code instead.",
  already: 'You already added a friend\'s code.',
  too_late: 'Friend codes can only be added in your first 3 days.',
  offline: "Couldn't reach the server. Check your connection and try again.",
};

// Matches the cap in migration 0030 (12 friends × 2 weeks = 24 weeks).
const MAX_REWARDS = 12;

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** The key the card keeps the last status under, per account. */
const referralStatusKey = (userId: string) => scopedKey('referralStatus', userId);

/**
 * Loads the saved status into memory ahead of the Settings page (D24: the More wheel calls it on open, the
 * invite link before it opens Settings), so the card is there on first paint instead of after a storage
 * read. Local only, no network.
 */
export function warmReferralStatus() {
  void supabase.auth
    .getSession()
    .then(({ data }) => {
      const id = data.session?.user?.id;
      if (id) return readPersistentValue<ReferralStatus | null>(referralStatusKey(id), null);
    })
    .catch(() => {});
}

export function InviteCard({ delay = 0 }: { delay?: number }) {
  const { colors } = useTheme();
  const { session } = useSession();
  // The last status is kept per account, so the card is there on first paint and the rows below
  // it don't jump down once the network answers (S7). Each visit still refreshes it.
  const [status, setStatus] = usePersistentState<ReferralStatus | null>(referralStatusKey(session?.user?.id ?? ''), null);
  const [copied, setCopied] = useState(false);
  const [entryOpen, setEntryOpen] = useState(false);
  const [entry, setEntry] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false); // Return then Add must not send the code twice (S8)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Refresh on every visit: a friend may have logged their first dose since.
  useFocusEffect(
    useCallback(() => {
      if (!session) return;
      let live = true;
      fetchReferralStatus().then((s) => live && s && setStatus(s));
      // A code from an invite link opened while signed in: pre-fill the field.
      getPendingInviteCode().then((c) => {
        if (live && c) {
          setEntry(c);
          setEntryOpen(true);
        }
      });
      return () => {
        live = false;
      };
    }, [session, setStatus]),
  );

  if (!session || !status) return null;

  const copy = async () => {
    try {
      await Clipboard.setStringAsync(status.code);
      haptic('light');
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {}
  };

  const redeem = async () => {
    if (busyRef.current) return;
    const code = normalizeInviteCode(entry);
    if (!code) {
      setMsg({ ok: false, text: 'Codes are 6 letters and numbers, like K7QM2P.' });
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setMsg(null);
    const r = await redeemInviteCode(code);
    busyRef.current = false;
    setBusy(false);
    if (r.status) setStatus(r.status);
    if (r.result === 'ok') {
      haptic('success');
      clearPendingInviteCode();
      setMsg({ ok: true, text: 'Code added. Your friend gets credit once you log your first dose.' });
      setEntryOpen(false);
    } else {
      haptic('error');
      if (r.result === 'already' || r.result === 'too_late') clearPendingInviteCode();
      setMsg({ ok: false, text: REDEEM_COPY[r.result] });
    }
  };

  const { counted, joined, rewards, proUntil } = status;
  const maxed = rewards >= MAX_REWARDS;
  const title =
    counted === 0 ? 'Get 2 weeks of Pro for each friend' : `${counted} friend${counted === 1 ? '' : 's'} counted`;
  const body = maxed
    ? `You've earned the most Pro we give for invites (${MAX_REWARDS * 2} weeks). Friends can still join with your code.`
    : joined > 0
      ? `${joined} more joined. They count once they log their first dose.`
      : counted === 0
        ? 'When a friend joins with your code and logs their first dose, you get 2 weeks of Pro.'
        : 'Each new friend who logs their first dose adds 2 more weeks.';

  const tiles: { ic: IconName; v: string; l: string; on: boolean; wait?: boolean }[] = [
    { ic: 'check', v: String(counted), l: 'Counted', on: counted > 0 },
    { ic: 'user', v: String(joined), l: 'Joined', on: false, wait: joined > 0 },
    { ic: 'star', v: `${rewards * 2} wk`, l: 'Pro earned', on: rewards > 0 },
  ];

  return (
    <Animated.View
      entering={FadeInDown.duration(MOTION.duration.base).delay(delay)}
      style={{
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: RADIUS.lg,
        paddingVertical: SPACE.lg,
        paddingHorizontal: SPACE.lg,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginBottom: SPACE.sm }}>
        <View style={{ width: 14, height: 1, backgroundColor: colors.em }} />
        <Text style={{ ...TYPE.kicker, color: colors.mutedHi }}>Invite friends</Text>
      </View>
      <Text style={{ ...TYPE.rowTitle, color: colors.ink }}>{title}</Text>
      <Text style={{ ...TYPE.body, color: colors.mutedHi, marginTop: SPACE.xs }}>{body}</Text>

      <View style={{ flexDirection: 'row', gap: SPACE.sm, marginTop: SPACE.md }}>
        {tiles.map((t) => (
          <View
            key={t.l}
            style={{
              flex: 1,
              borderRadius: RADIUS.md,
              borderWidth: 1,
              borderStyle: t.on || t.wait ? 'solid' : 'dashed',
              borderColor: t.on ? colors.emLine : colors.border,
              backgroundColor: t.on ? colors.emDim : colors.surface,
              paddingTop: 10, // own geometry: three-up tile
              paddingBottom: SPACE.sm,
              alignItems: 'center',
              gap: SPACE.xs,
            }}
          >
            <Icon name={t.ic} size={16} color={t.on ? colors.em : t.wait ? colors.mutedHi : colors.muted} strokeWidth={2} />
            <Text style={{ fontFamily: fonts.mono, fontSize: SIZE.md, color: t.on ? colors.ink : colors.text }}>{t.v}</Text>
            <Text style={{ fontSize: 10.5 /* own geometry: three-up tile label */, fontFamily: fonts.bold, fontWeight: '700', letterSpacing: 0.3, color: t.on ? colors.em : colors.muted }}>
              {t.l}
            </Text>
          </View>
        ))}
      </View>

      {proUntil && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: SPACE.md,
            marginTop: SPACE.md,
            borderWidth: 1,
            borderColor: colors.emLine,
            backgroundColor: colors.emDim,
            borderRadius: RADIUS.md,
            paddingVertical: SPACE.md,
            paddingHorizontal: SPACE.md,
          }}
        >
          <Icon name="star" size={18} color={colors.em} strokeWidth={1.6} filled />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ ...TYPE.rowTitle, fontSize: SIZE.sm, color: colors.ink }}>Pro until {shortDate(proUntil)}</Text>
            <Text style={{ ...TYPE.caption, color: colors.mutedHi }}>
              {maxed ? 'That is the most invites can earn.' : 'Each new friend adds 2 more weeks.'}
            </Text>
          </View>
        </View>
      )}

      <View style={{ flexDirection: 'row', gap: SPACE.sm, marginTop: SPACE.md }}>
        <Pressable
          onPress={copy}
          accessibilityRole="button"
          accessibilityLabel={`Your invite code ${status.code.split('').join(' ')}. Tap to copy`}
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: 44,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface,
            borderRadius: RADIUS.md,
            paddingHorizontal: SPACE.md,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Text style={{ flexShrink: 1, fontFamily: fonts.mono, fontSize: SIZE.md, color: colors.ink, letterSpacing: 1.5 }}>{status.code}</Text>
          <Text style={{ fontSize: 10.5 /* own geometry: status word */, fontFamily: fonts.semibold, fontWeight: '600', color: copied ? colors.em : colors.mutedHi }}>
            {copied ? 'Copied' : 'Copy'}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => {
            haptic('light');
            shareInvite(status.code);
          }}
          accessibilityRole="button"
          accessibilityLabel="Share your invite code"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: SPACE.sm,
            minHeight: 44,
            paddingHorizontal: SPACE.md,
            borderRadius: RADIUS.md,
            backgroundColor: proUntil ? colors.emDim : colors.em,
            borderWidth: proUntil ? 1 : 0,
            borderColor: colors.emLine,
          }}
        >
          <Icon name="share" size={14} color={proUntil ? colors.em : '#000'} strokeWidth={2.2} />
          <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: proUntil ? colors.em : '#000' }}>Share</Text>
        </Pressable>
      </View>

      {/* A new account's first 3 days: enter the code of the friend who invited you. */}
      {status.canRedeem && (
        <View style={{ marginTop: SPACE.md, paddingTop: SPACE.md, borderTopWidth: 1, borderTopColor: colors.sub, gap: SPACE.sm }}>
          {!entryOpen ? (
            <Pressable onPress={() => setEntryOpen(true)} accessibilityRole="button" feel="dim" hitSlop={8}>
              <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, fontWeight: '600', color: colors.em }}>
                Have a friend&apos;s code?
                {status.redeemUntil ? (
                  <Text style={{ color: colors.mutedHi, fontFamily: fonts.regular, fontWeight: '400' }}>
                    {`  Add it by ${shortDate(status.redeemUntil)}`}
                  </Text>
                ) : null}
              </Text>
            </Pressable>
          ) : (
            <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
              <AppTextInput
                value={entry}
                onChangeText={(t) => {
                  setEntry(t.toUpperCase());
                  setMsg(null);
                }}
                placeholder="Friend's code"
                placeholderTextColor={colors.muted}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={8}
                returnKeyType="done"
                onSubmitEditing={redeem}
                accessibilityLabel="Friend's invite code"
                style={{
                  flex: 1,
                  minWidth: 0,
                  minHeight: 44,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.bg,
                  borderRadius: RADIUS.md,
                  paddingHorizontal: SPACE.md,
                  color: colors.ink,
                  fontFamily: fonts.mono,
                  fontSize: SIZE.md,
                  letterSpacing: 1.5,
                }}
              />
              <Pressable
                onPress={redeem}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel="Add friend's code"
                style={{
                  minHeight: 44,
                  paddingHorizontal: SPACE.lg,
                  borderRadius: RADIUS.md,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.emDim,
                  borderWidth: 1,
                  borderColor: colors.emLine,
                  opacity: busy ? 0.5 : 1,
                }}
              >
                <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: colors.em }}>Add</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}
      {msg && (
        <Text style={{ ...TYPE.caption, color: msg.ok ? colors.em : colors.amber, marginTop: SPACE.sm }}>{msg.text}</Text>
      )}
    </Animated.View>
  );
}
