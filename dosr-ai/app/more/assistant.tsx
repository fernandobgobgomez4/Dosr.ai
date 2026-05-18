// AI Coach — conversational assistant. Ported from the web build's
// AssistantScreen (App.jsx.txt:17842).
//
// TODO: replace generateReply() with a real Claude API call. Per project
// rules no backend is wired yet — responses below are generated locally from
// the user's own logged data so the screen is useful offline in the meantime.
import React, { useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTheme } from '../../lib/ThemeContext';
import { useAppData } from '../../lib/AppDataContext';
import { computeStreak } from '../../lib/streak';
import { haptic } from '../../lib/haptics';
import { Mascot } from '../../components/Mascot';
import { Icon } from '../../components/Icon';

type Message = { id: number; role: 'user' | 'coach'; text: string };

export default function AssistantScreen() {
  const { colors } = useTheme();
  const { doses, protocols } = useAppData();
  const scrollRef = useRef<ScrollView>(null);

  const [messages, setMessages] = useState<Message[]>([
    {
      id: 1,
      role: 'coach',
      text: "Hey — I'm your DOSR coach. Ask me about your streak, your stack, or what to log next.",
    },
  ]);
  const [input, setInput] = useState('');

  const streak = useMemo(() => computeStreak(doses), [doses]);

  // Local reply generation grounded in the user's real AppContext data —
  // current stacks, the compounds inside them, doses and streak.
  // TODO: replace with a Claude API call once the backend exists.
  const generateReply = (q: string): string => {
    const t = q.toLowerCase();
    const todayStr = new Date().toISOString().split('T')[0];
    const dosesToday = doses.filter((d) => d.date === todayStr).length;

    // Distinct compounds across every active stack.
    const compounds = Array.from(
      new Set(protocols.flatMap((p) => (p.items || []).map((i) => i.compound))),
    );
    const stackCount = `${protocols.length} stack${protocols.length === 1 ? '' : 's'}`;

    if (t.includes('streak')) {
      return streak > 0
        ? `You're on a ${streak}-day streak. Log at least one dose today to keep it alive.`
        : 'No active streak yet — log a dose today and it starts at day 1.';
    }
    if (t.includes('compound') || t.includes('taking') || t.includes('what am i')) {
      return compounds.length
        ? `You're currently tracking ${compounds.length} compound${compounds.length === 1 ? '' : 's'}: ${compounds.join(', ')}.`
        : "You don't have any compounds in a stack yet — add some from the Library.";
    }
    if (t.includes('stack') || t.includes('protocol')) {
      if (!protocols.length)
        return "You haven't built a stack yet. Head to the Stacks screen or the Library to create one.";
      const detail = protocols
        .map((p) => `${p.name} — ${(p.items || []).map((i) => i.compound).join(', ') || 'empty'}`)
        .join('; ');
      return `You have ${stackCount}: ${detail}.`;
    }
    if (t.includes('how') && (t.includes('doing') || t.includes('week'))) {
      return `${doses.length} doses logged across ${stackCount} (${compounds.length} compound${compounds.length === 1 ? '' : 's'}). Streak: ${streak} days. ${dosesToday > 0 ? "Today's covered." : 'Nothing logged today yet.'}`;
    }
    if (t.includes('today') || t.includes('next') || t.includes('log')) {
      return dosesToday > 0
        ? `You've logged ${dosesToday} dose${dosesToday === 1 ? '' : 's'} today. Nice work.`
        : 'Nothing logged today — tap the Log Dose button on Home when you administer.';
    }
    return `I can answer questions about your streak, your ${stackCount}, the ${compounds.length} compound${compounds.length === 1 ? '' : 's'} you're tracking, and what you've logged. A full AI coach connects once the backend is wired up.`;
  };

  const send = () => {
    const text = input.trim();
    if (!text) return;
    haptic('light');
    const userMsg: Message = { id: Date.now(), role: 'user', text };
    const coachMsg: Message = { id: Date.now() + 1, role: 'coach', text: generateReply(text) };
    setMessages((prev) => [...prev, userMsg, coachMsg]);
    setInput('');
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      >
        {messages.map((m) =>
          m.role === 'coach' ? (
            <View key={m.id} style={styles.coachRow}>
              <Mascot pose="happy" size={40} />
              <View style={[styles.coachBubble, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.msgText, { color: colors.text }]}>{m.text}</Text>
              </View>
            </View>
          ) : (
            <View key={m.id} style={styles.userRow}>
              <View style={[styles.userBubble, { backgroundColor: colors.emDim, borderColor: colors.emLine }]}>
                <Text style={[styles.msgText, { color: colors.text }]}>{m.text}</Text>
              </View>
            </View>
          ),
        )}
      </ScrollView>

      <View style={[styles.inputBar, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Ask your coach…"
          placeholderTextColor={colors.muted}
          style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.white }]}
          onSubmitEditing={send}
          returnKeyType="send"
        />
        <Pressable
          onPress={send}
          style={[styles.sendBtn, { backgroundColor: input.trim() ? colors.em : colors.sub }]}
        >
          <Icon name="send" size={16} color={input.trim() ? '#000' : colors.muted} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, gap: 12, paddingBottom: 24 },
  coachRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, maxWidth: '88%' },
  coachBubble: { flex: 1, borderWidth: 1, borderRadius: 14, borderBottomLeftRadius: 4, padding: 11 },
  userRow: { alignItems: 'flex-end' },
  userBubble: { maxWidth: '85%', borderWidth: 1, borderRadius: 14, borderBottomRightRadius: 4, padding: 11 },
  msgText: { fontSize: 13, lineHeight: 19 },
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 12, borderTopWidth: 1 },
  input: { flex: 1, borderWidth: 1, borderRadius: 11, paddingHorizontal: 13, paddingVertical: 10, fontSize: 14 },
  sendBtn: { width: 42, height: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});
