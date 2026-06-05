// Profile ("Account") — rebuilt 1:1 from the web original ProfileScreen
// (App.jsx:14653). Profile card, achievement badges, notification toggles,
// data export, retake tutorial, sign out + confirm sheet, brand footer.
//
// Faithful-conversion notes (approved substitutions for web CSS with no 1:1
// React Native equivalent):
//   - Gradients (card bg, avatar, badge tints) -> solid colors.
//   - Glows (box-shadow / radial-gradient blob on the profile card) -> dropped.
//   - The 42x24 sliding-pill toggle is rebuilt by hand; knob slide animated
//     with a Reanimated spring.
//   - Sign-out confirm uses a native Modal (slide); backdrop is a solid dark
//     scrim (web used backdrop-filter blur).
//   - Header is left-aligned, per the web original.
//   - Export buttons are visual only — wired to // TODO (no file APIs added).
//   - Edit + Retake-tutorial buttons are wired to // TODO (modals built later).
import React, { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, type Palette } from '../../lib/theme';
import { useAppData } from '../../lib/AppDataContext';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { computeStreak } from '../../lib/streak';
import { haptic } from '../../lib/haptics';
import { supabase } from '../../lib/supabase';
import { Icon, type IconName } from '../../components/Icon';
import { DosrLogo, DosrWordmark } from '../../components/Brand';
import { useTutorial } from '../../components/InteractiveTutorial';

// Hand-built 42x24 sliding-pill toggle — matches the web original's `Toggle`
// (App.jsx:14667). Knob slide + track/knob colors animate via a Reanimated spring.
function Toggle({ on, onToggle, colors }: { on: boolean; onToggle: () => void; colors: Palette }) {
  const progress = useSharedValue(on ? 1 : 0);

  useEffect(() => {
    progress.value = withSpring(on ? 1 : 0, { damping: 15, stiffness: 210, mass: 0.6 });
  }, [on, progress]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [colors.sub, colors.em]),
  }));
  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * 18 }],
    backgroundColor: interpolateColor(progress.value, [0, 1], [colors.mutedHi, '#000']),
  }));

  return (
    <Pressable onPress={onToggle}>
      <Animated.View style={[{ width: 42, height: 24, borderRadius: 12 }, trackStyle]}>
        <Animated.View
          style={[
            { position: 'absolute', top: 2, left: 2, width: 20, height: 20, borderRadius: 10 },
            knobStyle,
          ]}
        />
      </Animated.View>
    </Pressable>
  );
}

// Uppercase card-section label with the short accent rule — the web `label()`
// helper (App.jsx:2749).
function SectionLabel({ text, colors }: { text: string; colors: Palette }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
      <View style={{ width: 14, height: 1, backgroundColor: colors.em }} />
      <Text
        style={{
          fontSize: 10,
          fontFamily: fonts.bold,
          color: colors.mutedHi,
          fontWeight: '700',
          letterSpacing: 1.2,
          textTransform: 'uppercase',
        }}
      >
        {text}
      </Text>
    </View>
  );
}

const NOTIF: { k: 'dose' | 'weekly' | 'safety'; l: string; s: string }[] = [
  { k: 'dose', l: 'Dose Reminders', s: 'Alert when doses are due' },
  { k: 'weekly', l: 'Weekly Report', s: 'Adherence summary each Monday' },
  { k: 'safety', l: 'Safety Alerts', s: 'Critical warnings & interactions' },
];

export default function ProfileScreen() {
  const router = useRouter();
  const tutorial = useTutorial();
  const { colors } = useTheme();
  const {
    userName,
    nickname,
    bio,
    profilePic,
    username,
    followersCount,
    followingCount,
    doses,
    protocols,
    setUsername,
    setNickname,
    setBio,
    setProfilePic,
    setUsernameLastChanged,
  } = useAppData();

  const { isPaid } = useRevenueCat();

  const [n, setN] = useState({ dose: true, weekly: true, safety: true });
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [authProvider, setAuthProvider] = useState<string | null>(null);

  // Edit Profile modal — drafts are seeded on open and kept separate from the
  // real profile so Cancel discards cleanly. Saving calls the context setters,
  // which trigger SessionContext's debounced push to the profiles table.
  const [editProfileVisible, setEditProfileVisible] = useState(false);
  const [draftNickname, setDraftNickname] = useState('');
  const [draftBio, setDraftBio] = useState('');

  // Account deletion — typed "DELETE" gate + loading state for the irreversible
  // data wipe. This deletes the user's data rows + local storage and signs out;
  // the auth.users record itself is purged server-side later (service-role only).
  const [deleteAccountVisible, setDeleteAccountVisible] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  // Auth provider drives the confirm-sheet label ("Sign out of Google?").
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setAuthProvider(data.session?.user?.app_metadata?.provider ?? null);
    });
  }, []);

  const streak = computeStreak(doses);
  const logCount = doses.length;
  const displayName = nickname || userName || 'Friend';
  const initials = displayName
    .split(' ')
    .map((w) => w[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();
  const handleAt = username ? `@${username}` : '@set_your_handle';
  const providerLabel =
    authProvider === 'google'
      ? 'Google'
      : authProvider === 'apple'
        ? 'Apple'
        : authProvider === 'phone'
          ? 'Phone'
          : 'Account';

  // Achievement badges — outline icon, fills + tints when unlocked.
  const badges: { ic: IconName; l: string; unlocked: boolean; c: string }[] = [
    { ic: 'flame', l: '7-Day Streak', unlocked: streak >= 7, c: colors.amber },
    { ic: 'star', l: '30-Day Champ', unlocked: streak >= 30, c: colors.cyan },
    { ic: 'spark', l: '100 Doses', unlocked: logCount >= 100, c: colors.violet },
    { ic: 'shield', l: 'Year One', unlocked: streak >= 365, c: colors.em },
  ];

  const doSignOut = async () => {
    haptic('medium');
    setShowSignOutConfirm(false);
    // Web onSignOut cleared the profile (username/nickname/bio/photo).
    setUsername('');
    setNickname('');
    setBio('');
    setProfilePic('');
    setUsernameLastChanged(0);
    await supabase.auth.signOut();
    router.replace('/sign-in');
  };

  // ── Data export (Pro-only) ────────────────────────────────────────────────
  // No paywall component is wired into this screen, so non-Pro users get a
  // simple upgrade prompt (building/wiring the Paywall is separate work).
  const promptUpgrade = () => {
    Alert.alert('Pro feature', 'Data export is available with Dosr.ai Pro.', [{ text: 'OK' }]);
  };

  // CSV field escaping: stringify non-primitives, then quote+escape any field
  // containing a comma, double-quote, or newline (per RFC 4180). Peptide names
  // and notes routinely contain commas/quotes, so this matters.
  const csvEscape = (val: unknown): string => {
    const s = val == null ? '' : typeof val === 'object' ? JSON.stringify(val) : String(val);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const toCsv = (rows: Record<string, unknown>[]): string => {
    const headers = Object.keys(rows[0]);
    const out = [headers.map(csvEscape).join(',')];
    for (const row of rows) out.push(headers.map((h) => csvEscape(row[h])).join(','));
    return out.join('\n');
  };

  const handleExportProtocols = async () => {
    if (!isPaid) {
      promptUpgrade();
      return;
    }
    if (!protocols || protocols.length === 0) {
      Alert.alert('No protocols to export', 'You have no protocols saved yet.');
      return;
    }
    try {
      haptic('light');
      const csv = toCsv(protocols as unknown as Record<string, unknown>[]);
      const uri = `${FileSystem.documentDirectory}dosr-protocols.csv`;
      await FileSystem.writeAsStringAsync(uri, csv);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'text/csv',
          UTI: 'public.comma-separated-values-text',
        });
      }
    } catch {
      Alert.alert('Export failed', 'Could not export your protocols. Please try again.');
    }
  };

  const handleExportLogs = async () => {
    if (!isPaid) {
      promptUpgrade();
      return;
    }
    if (!doses || doses.length === 0) {
      Alert.alert('No logs to export', 'You have no dose logs to export yet.');
      return;
    }
    try {
      haptic('light');
      const json = JSON.stringify(doses, null, 2);
      const uri = `${FileSystem.documentDirectory}dosr-logs.json`;
      await FileSystem.writeAsStringAsync(uri, json);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/json', UTI: 'public.json' });
      }
    } catch {
      Alert.alert('Export failed', 'Could not export your logs. Please try again.');
    }
  };

  // ── Account deletion (Option B: data + local wipe + sign out) ─────────────
  // Deletes the user's rows from every per-user table, clears all local
  // storage, then signs out. Does NOT delete the auth.users record (requires a
  // service-role key, which must never be in the client) — that is purged by a
  // server-side job within the policy's 30-day window. Every table below has an
  // RLS "delete using (auth.uid() = user_id)" policy. All are scoped by
  // `user_id` EXCEPT `profiles`, whose primary key is `id`.
  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user?.id;
      if (!userId) {
        Alert.alert('Not signed in', 'Could not determine your account. Please try again.');
        return;
      }

      // 1) Delete cloud data rows. Stop on the first error so deletion never
      //    half-completes silently — the user can retry (re-deleting already
      //    cleared tables is a harmless no-op).
      const userIdTables = [
        'dose_logs',
        'stacks',
        'custom_compounds',
        'symptom_entries',
        'custom_symptoms',
        'weight_entries',
        'lift_sessions',
        'custom_exercises',
        'bloodwork_draws',
        'site_logs',
        'site_rest_periods',
        'nutrition_logs',
        'nutrition_custom_foods',
        'nutrition_prefs',
        'demographics',
        'user_settings',
        'social_posts',
        'post_comments',
        'social_friends',
        'dm_messages',
      ];
      for (const table of userIdTables) {
        const { error } = await supabase.from(table).delete().eq('user_id', userId);
        if (error) {
          Alert.alert(
            'Deletion incomplete',
            `We couldn't delete all your data (${table}: ${error.message}). You have not been signed out — please check your connection and try again.`,
          );
          return; // do NOT proceed to local wipe / sign out
        }
      }
      // profiles is keyed by `id`, not `user_id`.
      const profileDel = await supabase.from('profiles').delete().eq('id', userId);
      if (profileDel.error) {
        Alert.alert(
          'Deletion incomplete',
          `We couldn't delete your profile (${profileDel.error.message}). You have not been signed out — please try again.`,
        );
        return;
      }

      // 2) Clear ALL local storage for this user. getAllKeys + filter catches
      //    every dosr_-prefixed usePersistentState key plus the raw
      //    aiCoach:${userId} chat-history key (written without the prefix).
      try {
        const allKeys = await AsyncStorage.getAllKeys();
        const toRemove = allKeys.filter(
          (k) => k.startsWith('dosr_') || k === `aiCoach:${userId}`,
        );
        if (toRemove.length) await AsyncStorage.multiRemove(toRemove);
      } catch {
        // Best-effort: a failed local wipe shouldn't block sign-out.
      }

      // 3) Clear identity context + sign out (same pattern as doSignOut).
      setUsername('');
      setNickname('');
      setBio('');
      setProfilePic('');
      setUsernameLastChanged(0);
      await supabase.auth.signOut();

      setDeleteAccountVisible(false);
      Alert.alert('Account deleted', 'Your account and all associated data have been deleted.');
      router.replace('/sign-in');
    } catch {
      Alert.alert('Deletion failed', 'Something went wrong while deleting your account. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  const card = {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
  } as const;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 10, paddingBottom: 100, gap: 13 }}>
        {/* Header — left-aligned per the web original */}
        <View style={{ marginBottom: 2 }}>
          <Text
            style={{
              fontSize: 11,
              fontFamily: fonts.bold,
              color: colors.mutedHi,
              fontWeight: '600',
              letterSpacing: 1.1,
              textTransform: 'uppercase',
            }}
          >
            Account
          </Text>
          <Text
            style={{
              fontSize: 28,
              fontFamily: fonts.bold,
              fontWeight: '800',
              color: colors.white,
              lineHeight: 31,
              marginTop: 3,
              letterSpacing: -0.8,
            }}
          >
            Profile
          </Text>
        </View>

        {/* Profile card */}
        <View
          style={{
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.emLine,
            borderRadius: 16,
            padding: 16,
            gap: 12,
            overflow: 'hidden',
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            {profilePic ? (
              <Image
                source={{ uri: profilePic }}
                contentFit="cover"
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 32,
                  borderWidth: 2,
                  borderColor: colors.emLine,
                }}
              />
            ) : (
              <View
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 32,
                  backgroundColor: colors.em,
                  borderWidth: 2,
                  borderColor: colors.emLine,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text
                  style={{
                    fontSize: 20,
                    fontFamily: fonts.bold,
                    fontWeight: '800',
                    color: '#000',
                    letterSpacing: -0.4,
                  }}
                >
                  {initials}
                </Text>
              </View>
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                style={{
                  fontSize: 17,
                  fontFamily: fonts.bold,
                  fontWeight: '800',
                  color: colors.white,
                  letterSpacing: -0.34,
                }}
              >
                {displayName}
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  fontFamily: fonts.mono,
                  color: colors.em,
                  marginTop: 1,
                  fontWeight: '600',
                }}
              >
                {handleAt}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                setDraftNickname(nickname ?? '');
                setDraftBio(bio ?? '');
                setEditProfileVisible(true);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                backgroundColor: colors.emDim,
                borderWidth: 1,
                borderColor: colors.emLine,
                borderRadius: 9,
                paddingVertical: 7,
                paddingHorizontal: 11,
              }}
            >
              <Icon name="edit" size={12} color={colors.em} strokeWidth={2} />
              <Text style={{ fontSize: 11, fontFamily: fonts.bold, fontWeight: '700', color: colors.em }}>
                Edit
              </Text>
            </Pressable>
          </View>

          {bio ? (
            <Text style={{ fontSize: 12.5, fontFamily: fonts.regular, color: colors.text, lineHeight: 19 }}>
              {bio}
            </Text>
          ) : null}

          {/* Followers / Following */}
          <View
            style={{
              flexDirection: 'row',
              gap: 18,
              paddingTop: 6,
              borderTopWidth: 1,
              borderTopColor: colors.sub,
            }}
          >
            {[
              { v: followersCount, l: 'Followers' },
              { v: followingCount, l: 'Following' },
            ].map((s) => (
              <View key={s.l} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5 }}>
                <Text
                  style={{
                    fontSize: 15,
                    fontFamily: fonts.bold,
                    color: colors.white,
                    fontWeight: '800',
                    letterSpacing: -0.3,
                  }}
                >
                  {s.v}
                </Text>
                <Text
                  style={{
                    fontSize: 10.5,
                    fontFamily: fonts.bold,
                    color: colors.mutedHi,
                    fontWeight: '600',
                    letterSpacing: 0.6,
                    textTransform: 'uppercase',
                  }}
                >
                  {s.l}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Achievements */}
        <View style={card}>
          <SectionLabel text="Achievements" colors={colors} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {badges.map((b) => (
              <View
                key={b.l}
                style={{
                  flex: 1,
                  backgroundColor: b.unlocked ? b.c + '1a' : colors.surface,
                  borderWidth: 1,
                  borderColor: b.unlocked ? b.c + '55' : colors.border,
                  borderRadius: 11,
                  paddingTop: 12,
                  paddingBottom: 10,
                  paddingHorizontal: 4,
                  alignItems: 'center',
                  gap: 6,
                  opacity: b.unlocked ? 1 : 0.45,
                }}
              >
                <Icon
                  name={b.ic}
                  size={22}
                  color={b.unlocked ? b.c : colors.muted}
                  strokeWidth={1.8}
                  filled={b.unlocked}
                />
                <Text
                  style={{
                    fontSize: 8.5,
                    fontFamily: fonts.bold,
                    color: b.unlocked ? b.c : colors.muted,
                    fontWeight: '700',
                    letterSpacing: 0.25,
                    lineHeight: 10,
                    textAlign: 'center',
                  }}
                >
                  {b.l}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Notifications */}
        <View style={card}>
          <SectionLabel text="Notifications" colors={colors} />
          {NOTIF.map((x, i) => (
            <View
              key={x.k}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingBottom: i < 2 ? 12 : 0,
                marginBottom: i < 2 ? 12 : 0,
                borderBottomWidth: i < 2 ? 1 : 0,
                borderBottomColor: colors.sub,
              }}
            >
              <View>
                <Text style={{ fontSize: 13, fontFamily: fonts.bold, fontWeight: '600', color: colors.text }}>
                  {x.l}
                </Text>
                <Text
                  style={{ fontSize: 11, fontFamily: fonts.regular, color: colors.mutedHi, marginTop: 1 }}
                >
                  {x.s}
                </Text>
              </View>
              <Toggle on={n[x.k]} colors={colors} onToggle={() => setN((p) => ({ ...p, [x.k]: !p[x.k] }))} />
            </View>
          ))}
        </View>

        {/* Data */}
        <View style={card}>
          <SectionLabel text="Data" colors={colors} />
          <View style={{ gap: 8 }}>
            {[
              { icon: 'file' as IconName, label: 'Export Protocols (CSV)', onPress: handleExportProtocols },
              { icon: 'upload' as IconName, label: 'Export Logs (JSON)', onPress: handleExportLogs },
            ].map((b) => (
              <Pressable
                key={b.label}
                onPress={b.onPress}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 9,
                  paddingVertical: 11,
                  paddingHorizontal: 13,
                }}
              >
                <Icon name={b.icon} size={14} color={colors.em} />
                <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, fontWeight: '600', color: colors.em }}>
                  {b.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Retake tutorial — launches the InteractiveTutorial overlay. */}
        <Pressable
          onPress={() => tutorial.start()}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 11,
            paddingVertical: 12,
            paddingHorizontal: 14,
          }}
        >
          <Icon name="rotate" size={14} color={colors.em} strokeWidth={2} />
          <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, fontWeight: '700', color: colors.text }}>
            Retake tutorial
          </Text>
        </Pressable>

        {/* Sign out */}
        <Pressable
          onPress={() => {
            haptic('light');
            setShowSignOutConfirm(true);
          }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            backgroundColor: 'transparent',
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 11,
            paddingVertical: 12,
            paddingHorizontal: 14,
          }}
        >
          <Icon name="arrowR" size={14} color={colors.red} strokeWidth={2} />
          <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, fontWeight: '700', color: colors.red }}>
            Sign out
          </Text>
        </Pressable>

        {/* Delete account — danger zone. Opens the typed-confirmation modal. */}
        <Pressable
          onPress={() => {
            haptic('light');
            setDeleteConfirmText('');
            setDeleteAccountVisible(true);
          }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            backgroundColor: colors.redDim,
            borderWidth: 1,
            borderColor: colors.redLine,
            borderRadius: 11,
            paddingVertical: 12,
            paddingHorizontal: 14,
          }}
        >
          <Icon name="warn" size={14} color={colors.red} strokeWidth={2} />
          <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, fontWeight: '700', color: colors.red }}>
            Delete account
          </Text>
        </Pressable>

        {/* Brand footer */}
        <View style={{ alignItems: 'center', paddingBottom: 4, gap: 6 }}>
          <DosrLogo size={28} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <DosrWordmark size={11} color={colors.muted} accent={colors.em} />
            <Text
              style={{
                fontSize: 9.5,
                fontFamily: fonts.bold,
                color: colors.muted,
                letterSpacing: 1.33,
                fontWeight: '700',
              }}
            >
              · v2.0 · PEPTIDE EDITION
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Delete account sheet — irreversible. Requires typing DELETE to enable
          the destructive button. */}
      <Modal
        visible={deleteAccountVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!deleting) setDeleteAccountVisible(false);
        }}
      >
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}
          onPress={() => {
            if (!deleting) setDeleteAccountVisible(false);
          }}
        >
          <Pressable
            onPress={() => {}}
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: colors.border,
              paddingHorizontal: 20,
              paddingTop: 22,
              paddingBottom: 26,
            }}
          >
            <View
              style={{
                width: 40,
                height: 4,
                borderRadius: 2,
                backgroundColor: colors.border,
                alignSelf: 'center',
                marginBottom: 18,
              }}
            />
            <View style={{ alignItems: 'center', gap: 10, marginBottom: 16 }}>
              <View
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: 27,
                  backgroundColor: colors.redDim,
                  borderWidth: 1,
                  borderColor: colors.redLine,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="warn" size={26} color={colors.red} strokeWidth={2.2} />
              </View>
              <Text
                style={{
                  fontSize: 19,
                  fontFamily: fonts.bold,
                  fontWeight: '800',
                  color: colors.white,
                  letterSpacing: -0.5,
                  textAlign: 'center',
                }}
              >
                Delete Account
              </Text>
              <Text
                style={{
                  fontSize: 12.5,
                  fontFamily: fonts.regular,
                  color: colors.mutedHi,
                  lineHeight: 19,
                  textAlign: 'center',
                  maxWidth: 320,
                }}
              >
                This permanently deletes your account and all of your data — logs, stacks,
                bloodwork, nutrition, progress, social posts, and messages. This cannot be undone,
                and you will be signed out immediately.
              </Text>
            </View>

            <Text
              style={{
                fontSize: 11,
                fontFamily: fonts.bold,
                color: colors.mutedHi,
                fontWeight: '700',
                letterSpacing: 0.4,
                marginBottom: 6,
                textAlign: 'center',
              }}
            >
              Type DELETE to confirm
            </Text>
            <TextInput
              value={deleteConfirmText}
              onChangeText={setDeleteConfirmText}
              placeholder="DELETE"
              placeholderTextColor={colors.muted}
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!deleting}
              style={{
                backgroundColor: colors.bg,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 11,
                paddingVertical: 12,
                paddingHorizontal: 13,
                color: colors.white,
                fontSize: 14,
                fontFamily: fonts.mono,
                fontWeight: '600',
                textAlign: 'center',
                letterSpacing: 2,
                marginBottom: 18,
              }}
            />

            <View style={{ gap: 8 }}>
              <Pressable
                onPress={handleDeleteAccount}
                disabled={deleteConfirmText.trim() !== 'DELETE' || deleting}
                style={{
                  backgroundColor:
                    deleteConfirmText.trim() === 'DELETE' && !deleting ? colors.red : colors.sub,
                  borderRadius: 11,
                  paddingVertical: 13,
                  alignItems: 'center',
                }}
              >
                <Text
                  style={{
                    fontSize: 13,
                    fontFamily: fonts.bold,
                    fontWeight: '800',
                    color:
                      deleteConfirmText.trim() === 'DELETE' && !deleting ? '#fff' : colors.muted,
                  }}
                >
                  {deleting ? 'Deleting…' : 'Delete My Account'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setDeleteAccountVisible(false)}
                disabled={deleting}
                style={{
                  backgroundColor: 'transparent',
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 11,
                  paddingVertical: 12,
                  alignItems: 'center',
                  opacity: deleting ? 0.5 : 1,
                }}
              >
                <Text style={{ fontSize: 13, fontFamily: fonts.bold, fontWeight: '700', color: colors.text }}>
                  Cancel
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Edit Profile sheet — display name (nickname) + bio. Saving calls the
          context setters; SessionContext mirrors to the profiles table. */}
      <Modal
        visible={editProfileVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEditProfileVisible(false)}
      >
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}
          onPress={() => setEditProfileVisible(false)}
        >
          <Pressable
            onPress={() => {}}
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: colors.border,
              paddingHorizontal: 20,
              paddingTop: 18,
              paddingBottom: 26,
            }}
          >
            <View
              style={{
                width: 40,
                height: 4,
                borderRadius: 2,
                backgroundColor: colors.border,
                alignSelf: 'center',
                marginBottom: 16,
              }}
            />
            <Text
              style={{
                fontSize: 19,
                fontFamily: fonts.bold,
                fontWeight: '800',
                color: colors.white,
                letterSpacing: -0.5,
                marginBottom: 16,
              }}
            >
              Edit Profile
            </Text>

            {/* Display name */}
            <Text
              style={{
                fontSize: 10,
                fontFamily: fonts.bold,
                color: colors.mutedHi,
                fontWeight: '700',
                letterSpacing: 1,
                textTransform: 'uppercase',
                marginBottom: 6,
              }}
            >
              Display name
            </Text>
            <TextInput
              value={draftNickname}
              onChangeText={setDraftNickname}
              placeholder="Your name"
              placeholderTextColor={colors.muted}
              maxLength={40}
              style={{
                backgroundColor: colors.bg,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 11,
                paddingVertical: 12,
                paddingHorizontal: 13,
                color: colors.white,
                fontSize: 13,
                fontFamily: fonts.regular,
                fontWeight: '500',
                marginBottom: 14,
              }}
            />

            {/* Bio */}
            <Text
              style={{
                fontSize: 10,
                fontFamily: fonts.bold,
                color: colors.mutedHi,
                fontWeight: '700',
                letterSpacing: 1,
                textTransform: 'uppercase',
                marginBottom: 6,
              }}
            >
              Bio
            </Text>
            <TextInput
              value={draftBio}
              onChangeText={setDraftBio}
              placeholder="A short bio…"
              placeholderTextColor={colors.muted}
              maxLength={200}
              multiline
              style={{
                backgroundColor: colors.bg,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 11,
                paddingVertical: 12,
                paddingHorizontal: 13,
                color: colors.white,
                fontSize: 13,
                fontFamily: fonts.regular,
                fontWeight: '500',
                minHeight: 80,
                textAlignVertical: 'top',
                marginBottom: 18,
              }}
            />

            {/* Actions */}
            <View style={{ gap: 8 }}>
              <Pressable
                onPress={() => {
                  haptic('light');
                  setNickname(draftNickname.trim());
                  setBio(draftBio.trim());
                  setEditProfileVisible(false);
                }}
                style={{
                  backgroundColor: colors.em,
                  borderRadius: 11,
                  paddingVertical: 13,
                  alignItems: 'center',
                }}
              >
                <Text style={{ fontSize: 13, fontFamily: fonts.bold, fontWeight: '800', color: '#000' }}>
                  Save
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setEditProfileVisible(false)}
                style={{
                  backgroundColor: 'transparent',
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 11,
                  paddingVertical: 12,
                  alignItems: 'center',
                }}
              >
                <Text style={{ fontSize: 13, fontFamily: fonts.bold, fontWeight: '700', color: colors.text }}>
                  Cancel
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Sign-out confirm sheet */}
      <Modal
        visible={showSignOutConfirm}
        transparent
        animationType="slide"
        onRequestClose={() => setShowSignOutConfirm(false)}
      >
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}
          onPress={() => setShowSignOutConfirm(false)}
        >
          <Pressable
            onPress={() => {}}
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: colors.border,
              paddingHorizontal: 20,
              paddingTop: 22,
              paddingBottom: 26,
            }}
          >
            <View
              style={{
                width: 40,
                height: 4,
                borderRadius: 2,
                backgroundColor: colors.border,
                alignSelf: 'center',
                marginBottom: 18,
              }}
            />
            <View style={{ alignItems: 'center', gap: 10, marginBottom: 18 }}>
              <View
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: 27,
                  backgroundColor: colors.redDim,
                  borderWidth: 1,
                  borderColor: colors.redLine,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="warn" size={26} color={colors.red} strokeWidth={2.2} />
              </View>
              <Text
                style={{
                  fontSize: 19,
                  fontFamily: fonts.bold,
                  fontWeight: '800',
                  color: colors.white,
                  letterSpacing: -0.5,
                  textAlign: 'center',
                }}
              >
                Sign out of {providerLabel}?
              </Text>
              <Text
                style={{
                  fontSize: 12.5,
                  fontFamily: fonts.regular,
                  color: colors.mutedHi,
                  lineHeight: 19,
                  textAlign: 'center',
                  maxWidth: 300,
                }}
              >
                Your stack, logs, and protocols stay on this device. Your profile (username,
                nickname, bio, photo) will be cleared and you&apos;ll pick a fresh handle when you
                sign back in.
              </Text>
            </View>
            <View style={{ gap: 8 }}>
              <Pressable
                onPress={doSignOut}
                style={{ backgroundColor: colors.red, borderRadius: 11, paddingVertical: 13, alignItems: 'center' }}
              >
                <Text style={{ fontSize: 13, fontFamily: fonts.bold, fontWeight: '800', color: '#fff' }}>
                  Sign out
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setShowSignOutConfirm(false)}
                style={{
                  backgroundColor: 'transparent',
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 11,
                  paddingVertical: 12,
                  alignItems: 'center',
                }}
              >
                <Text style={{ fontSize: 13, fontFamily: fonts.bold, fontWeight: '700', color: colors.text }}>
                  Cancel
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}
