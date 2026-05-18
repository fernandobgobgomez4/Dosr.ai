// Profile tab — account card, lifetime stats, achievement badges and
// preferences. Ported from the web build's ProfileScreen (App.jsx.txt:14653).
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';
import { useAppData } from '../../lib/AppDataContext';
import { usePersistentState } from '../../lib/storage';
import { computeStreak } from '../../lib/streak';
import { haptic } from '../../lib/haptics';
import { Icon, type IconName } from '../../components/Icon';

type NotePrefs = { dose: boolean; weekly: boolean; safety: boolean };

export default function ProfileScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { userName, setUserName, doses, protocols } = useAppData();
  const [notes, setNotes] = usePersistentState<NotePrefs>('notifyPrefs', {
    dose: true,
    weekly: true,
    safety: true,
  });
  const [editOpen, setEditOpen] = useState(false);
  const [draftName, setDraftName] = useState('');

  const streak = useMemo(() => computeStreak(doses), [doses]);
  const displayName = userName || 'Friend';
  const initials = displayName
    .split(' ')
    .map((w) => w[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();

  const badges: { ic: IconName; label: string; unlocked: boolean }[] = [
    { ic: 'flame', label: '7-Day Streak', unlocked: streak >= 7 },
    { ic: 'star', label: '30-Day Champ', unlocked: streak >= 30 },
    { ic: 'spark', label: '100 Doses', unlocked: doses.length >= 100 },
    { ic: 'shield', label: 'Year One', unlocked: streak >= 365 },
  ];

  const noteRows: { key: keyof NotePrefs; label: string; sub: string }[] = [
    { key: 'dose', label: 'Dose reminders', sub: 'Nudge when a scheduled dose is due' },
    { key: 'weekly', label: 'Weekly summary', sub: 'Recap of streak and adherence' },
    { key: 'safety', label: 'Safety check-ins', sub: 'Prompt to log how you feel' },
  ];

  const saveName = () => {
    haptic('success');
    if (draftName.trim()) setUserName(draftName.trim());
    setEditOpen(false);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View>
          <Text style={[styles.kicker, { color: colors.mutedHi }]}>ACCOUNT</Text>
          <Text style={[styles.screenTitle, { color: colors.white }]}>Profile</Text>
        </View>

        {/* Profile card */}
        <View style={[styles.profileCard, { backgroundColor: colors.card, borderColor: colors.emLine }]}>
          <View style={[styles.avatar, { backgroundColor: colors.em }]}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.name, { color: colors.white }]}>{displayName}</Text>
            <Text style={[styles.handle, { color: colors.em }]}>
              @{displayName.toLowerCase().replace(/\s+/g, '_')}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              setDraftName(userName);
              setEditOpen(true);
            }}
            style={[styles.editBtn, { backgroundColor: colors.emDim, borderColor: colors.emLine }]}
          >
            <Icon name="edit" size={12} color={colors.em} strokeWidth={2} />
            <Text style={[styles.editText, { color: colors.em }]}>Edit</Text>
          </Pressable>
        </View>

        {/* Stats */}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {[
            { label: 'DOSES', value: String(doses.length) },
            { label: 'STREAK', value: `${streak}d` },
            { label: 'STACKS', value: String(protocols.length) },
          ].map((s) => (
            <View key={s.label} style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.statValue, { color: colors.white }]}>{s.value}</Text>
              <Text style={[styles.statLabel, { color: colors.mutedHi }]}>{s.label}</Text>
            </View>
          ))}
        </View>

        {/* Badges */}
        <Text style={[styles.sectionLabel, { color: colors.mutedHi }]}>ACHIEVEMENTS</Text>
        <View style={styles.badgeGrid}>
          {badges.map((b) => (
            <View
              key={b.label}
              style={[
                styles.badge,
                {
                  backgroundColor: colors.card,
                  borderColor: b.unlocked ? colors.emLine : colors.border,
                  opacity: b.unlocked ? 1 : 0.45,
                },
              ]}
            >
              <Icon name={b.ic} size={22} color={b.unlocked ? colors.em : colors.muted} filled={b.unlocked} />
              <Text style={[styles.badgeLabel, { color: b.unlocked ? colors.white : colors.muted }]}>
                {b.label}
              </Text>
            </View>
          ))}
        </View>

        {/* Notifications */}
        <Text style={[styles.sectionLabel, { color: colors.mutedHi }]}>NOTIFICATIONS</Text>
        <View style={{ gap: 8 }}>
          {noteRows.map((r) => (
            <View key={r.key} style={[styles.noteRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.noteTitle, { color: colors.white }]}>{r.label}</Text>
                <Text style={[styles.noteSub, { color: colors.mutedHi }]}>{r.sub}</Text>
              </View>
              <Switch
                value={notes[r.key]}
                onValueChange={(v) => setNotes({ ...notes, [r.key]: v })}
                trackColor={{ true: colors.em, false: colors.border }}
                thumbColor="#fff"
              />
            </View>
          ))}
        </View>
        {/* TODO: schedule real local notifications via expo-notifications. */}

        {/* Actions */}
        <Pressable
          onPress={() => router.push('/more/settings')}
          style={[styles.actionRow, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <Icon name="edit" size={16} color={colors.text} />
          <Text style={[styles.actionText, { color: colors.text }]}>Settings</Text>
          <Icon name="chevR" size={14} color={colors.mutedHi} />
        </Pressable>
        <Pressable
          onPress={() => {
            haptic('soft');
            router.replace('/sign-in');
          }}
          style={[styles.actionRow, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <Icon name="arrowR" size={16} color={colors.red} />
          <Text style={[styles.actionText, { color: colors.red }]}>Sign out</Text>
          <View style={{ flex: 1 }} />
        </Pressable>
      </ScrollView>

      <Modal visible={editOpen} transparent animationType="fade" onRequestClose={() => setEditOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setEditOpen(false)}>
          <View style={[styles.editCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.editTitle, { color: colors.white }]}>Edit name</Text>
            <TextInput
              value={draftName}
              onChangeText={setDraftName}
              placeholder="Your name"
              placeholderTextColor={colors.muted}
              autoFocus
              style={[styles.editInput, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.white }]}
            />
            <Pressable onPress={saveName} style={[styles.saveBtn, { backgroundColor: colors.em }]}>
              <Text style={styles.saveBtnText}>Save</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, gap: 14, paddingBottom: 120 },
  kicker: { fontSize: 11, fontWeight: '600', letterSpacing: 1.2 },
  screenTitle: { fontSize: 28, fontWeight: '800', letterSpacing: -0.8, marginTop: 3 },
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderRadius: 16, padding: 16 },
  avatar: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#000', fontSize: 20, fontWeight: '800' },
  name: { fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
  handle: { fontSize: 12, fontWeight: '600', marginTop: 1 },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderRadius: 9, paddingHorizontal: 11, paddingVertical: 7 },
  editText: { fontSize: 11, fontWeight: '700' },
  statCard: { flex: 1, borderWidth: 1, borderRadius: 12, padding: 12, alignItems: 'center' },
  statValue: { fontSize: 20, fontWeight: '800', letterSpacing: -0.4 },
  statLabel: { fontSize: 9.5, fontWeight: '700', letterSpacing: 1, marginTop: 3 },
  sectionLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  badge: { width: '48%', borderWidth: 1, borderRadius: 12, padding: 14, alignItems: 'center', gap: 8 },
  badgeLabel: { fontSize: 12, fontWeight: '700' },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 12, padding: 13 },
  noteTitle: { fontSize: 13.5, fontWeight: '700' },
  noteSub: { fontSize: 11.5, marginTop: 1 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 14 },
  actionText: { fontSize: 14, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 28 },
  editCard: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 12 },
  editTitle: { fontSize: 16, fontWeight: '800' },
  editInput: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14 },
  saveBtn: { borderRadius: 11, paddingVertical: 13, alignItems: 'center' },
  saveBtnText: { color: '#000', fontSize: 14, fontWeight: '800' },
});
