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
import Animated from 'react-native-reanimated';
import { GestureDetector } from 'react-native-gesture-handler';
import { Pressable } from '../Pressable';
import { SheetGrip, SheetRoot, useSheetDrag } from '../SheetDrag';
import { useTheme } from '../../lib/ThemeContext';
import { useOnAccent } from '../nutrition/kit';
import { haptic } from '../../lib/haptics';
import { fonts, RADIUS, SCRIM, SIZE, SPACE, TYPE } from '../../lib/theme';
import { BUNDLED_LESSONS, TERMS } from '../../lib/learn/content';
import { LearnProgressContext } from '../../lib/learn/progress';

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
  // Read from the player's one copy. Outside a lesson there's no provider: terms read as plain text.
  const progress = useContext(LearnProgressContext)?.progress;
  const [open, setOpen] = useState<string | null>(null);

  const parts = useMemo(() => {
    const seen = new Set<string>();
    let lit = 0;
    return split(children).map((p) => {
      if (!p.term) return p;
      const key = p.term;
      const ok = !!progress && !progress.termsOff && TERMS[key] && !progress.known[key] && !seen.has(key) && lit < max;
      seen.add(key);
      if (!ok) return { text: p.text };
      lit += 1;
      return p;
    });
  }, [children, progress, max]);

  return (
    <>
      <Text style={style}>
        {parts.map((p, i) => // index key: items have no identity (text segments)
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
      {/* Mounted only while open, so the drag starts fresh each time (C5 #14). */}
      {open ? <TermSheet term={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

// The app's sheet (components/SheetDrag.tsx): slides in, and the grip and body
// drag down to close, instead of a grabber picture that didn't move (C5 #14).
function TermSheet({ term, onClose }: { term: string; onClose: () => void }) {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C5 #3)
  const learnTerm = useContext(LearnProgressContext)?.learnTerm;
  const current = useContext(CurrentLesson);
  const drag = useSheetDrag(onClose);
  const t = TERMS[term];
  const lesson = t?.lesson && t.lesson !== current ? BUNDLED_LESSONS.find((l) => l.id === t.lesson) : undefined;

  return (
    <Modal visible={!!t} transparent animationType="slide" onRequestClose={onClose}>
      <SheetRoot>
      <View style={{ flex: 1, backgroundColor: SCRIM, justifyContent: 'flex-end' }}>
      <Pressable feel="none" onPress={onClose} accessibilityLabel="Close" style={{ flex: 1 }} />
      <Animated.View
        style={[{
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderColor: colors.borderHi,
          borderTopLeftRadius: RADIUS.sheet,
          borderTopRightRadius: RADIUS.sheet,
          paddingHorizontal: SPACE.lg,
          paddingBottom: SPACE.lg + insets.bottom,
        }, drag.style]}
      >
        <SheetGrip drag={drag} color={colors.borderHi} style={{ gap: SPACE.xs, paddingBottom: SPACE.md }}>
          <Text style={{ ...TYPE.kicker, color: colors.em }}>Glossary</Text>
          <Text style={{ ...TYPE.sheetTitle, color: colors.white }}>{term}</Text>
        </SheetGrip>
        <GestureDetector gesture={drag.grip}>
        <View collapsable={false} style={{ gap: SPACE.md }}>
        <Text style={{ ...TYPE.body, color: colors.text }}>{t?.meaning}</Text>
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
              gap: SPACE.sm,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: RADIUS.md,
              paddingVertical: SPACE.md,
              paddingHorizontal: SPACE.md,
            }}
          >
            <Text style={{ ...TYPE.kicker, color: colors.mutedHi }}>Learn more</Text>
            <Text style={{ ...TYPE.body, flex: 1, color: colors.text }} numberOfLines={1}>
              {lesson.title} · {lesson.minutes} min
            </Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => {
            haptic('light');
            if (term) learnTerm?.(term);
            onClose();
          }}
          style={{
            backgroundColor: colors.em,
            borderRadius: RADIUS.md,
            minHeight: 48,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.md, color: onAccent }}>Got it</Text>
        </Pressable>
        </View>
        </GestureDetector>
      </Animated.View>
      </View>
      </SheetRoot>
    </Modal>
  );
}
