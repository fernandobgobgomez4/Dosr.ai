// LearnText — lesson copy with glossary terms. A term marked [[like this]] in
// the data draws with a dotted accent underline until the user has learned it;
// tapping it opens a small sheet with the meaning, a link to the lesson that
// teaches it, and "Got it", which removes the underline everywhere.
//
// Anti-clutter rules (lab section 06): only a term's FIRST appearance is
// underlined, at most `max` (2) per block, never once learned, and none at all
// with the switch off. A learned term reads as plain text.
//
// The older components/Glossary.tsx (clinical terms, centred popover) is a
// separate system; this one is Learn's and remembers what you know.
import React, { createContext, useContext, useMemo, useState } from 'react';
import { Modal, Platform, Text, View, type TextStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from '../Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { haptic } from '../../lib/haptics';
import { fonts, TYPE } from '../../lib/theme';
import { BUNDLED_LESSONS, TERMS } from '../../lib/learn/content';
import { useLearnProgress } from '../../lib/learn/progress';

const TERM_RE = /\[\[([^\]]+)\]\]/g;

// The lesson being played, so a term's sheet doesn't offer "Learn more" for
// the lesson the user is already in.
export const CurrentLesson = createContext<string | null>(null);

type Part = { text: string; term?: string };

function split(s: string): Part[] {
  const out: Part[] = [];
  let last = 0;
  for (const m of s.matchAll(TERM_RE)) {
    if (m.index! > last) out.push({ text: s.slice(last, m.index) });
    out.push({ text: m[1], term: m[1] });
    last = m.index! + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}

/** The plain words, markup removed. For titles and anywhere a term must not underline. */
export function plain(s: string): string {
  return s.replace(TERM_RE, '$1');
}

export function LearnText({ children, style, max = 2 }: { children: string; style?: TextStyle; max?: number }) {
  const { colors } = useTheme();
  const { progress } = useLearnProgress();
  const [open, setOpen] = useState<string | null>(null);

  const parts = useMemo(() => {
    const seen = new Set<string>();
    let lit = 0;
    return split(children).map((p) => {
      if (!p.term) return p;
      const key = p.term;
      const ok = !progress.termsOff && TERMS[key] && !progress.known[key] && !seen.has(key) && lit < max;
      seen.add(key);
      if (!ok) return { text: p.text };
      lit += 1;
      return p;
    });
  }, [children, progress.termsOff, progress.known, max]);

  return (
    <>
      <Text style={style}>
        {parts.map((p, i) =>
          p.term ? (
            <Text
              key={i}
              onPress={() => {
                haptic('tick');
                setOpen(p.term!);
              }}
              suppressHighlighting
              style={{
                textDecorationLine: 'underline',
                textDecorationColor: colors.em,
                ...(Platform.OS === 'ios' ? { textDecorationStyle: 'dotted' as const } : null),
              }}
            >
              {p.text}
            </Text>
          ) : (
            <Text key={i}>{p.text}</Text>
          ),
        )}
      </Text>
      <TermSheet term={open} onClose={() => setOpen(null)} />
    </>
  );
}

function TermSheet({ term, onClose }: { term: string | null; onClose: () => void }) {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { learnTerm } = useLearnProgress();
  const current = useContext(CurrentLesson);
  const t = term ? TERMS[term] : null;
  const lesson = t?.lesson && t.lesson !== current ? BUNDLED_LESSONS.find((l) => l.id === t.lesson) : undefined;

  return (
    <Modal visible={!!t} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable feel="none" onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' }} />
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderColor: colors.borderHi,
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          paddingHorizontal: 18,
          paddingTop: 10,
          paddingBottom: 18 + insets.bottom,
          gap: 12,
        }}
      >
        <View style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: colors.borderHi, alignSelf: 'center' }} />
        <Text style={{ ...TYPE.kicker, color: colors.em }}>Glossary</Text>
        <Text style={{ ...TYPE.sheetTitle, color: colors.white, marginTop: -4 }}>{term}</Text>
        <Text style={{ ...TYPE.body, fontSize: 14, lineHeight: 21, color: colors.text }}>{t?.meaning}</Text>
        {lesson ? (
          <Pressable
            feel="dim"
            onPress={() => {
              onClose();
              router.push({ pathname: '/learn/[id]', params: { id: lesson.id } });
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 11,
              paddingVertical: 11,
              paddingHorizontal: 12,
            }}
          >
            <Text style={{ ...TYPE.kicker, fontSize: 9.5, color: colors.mutedHi }}>Learn more</Text>
            <Text style={{ ...TYPE.body, flex: 1, color: colors.text }} numberOfLines={1}>
              {lesson.title} · {lesson.minutes} min
            </Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => {
            haptic('light');
            if (term) learnTerm(term);
            onClose();
          }}
          style={{
            backgroundColor: colors.em,
            borderRadius: 12,
            minHeight: 48,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: '#000' }}>Got it</Text>
        </Pressable>
      </View>
    </Modal>
  );
}
