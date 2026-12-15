// LearnText — lesson copy with glossary terms. A term marked [[like this]] in
// the data draws with a dotted accent underline until the user has learned it;
// tapping it opens a small sheet with the meaning, a link to the lesson that
// teaches it, and "Got it", which removes the underline everywhere.
//
// Anti-clutter rules (lab section 06): only a term's FIRST appearance is
// underlined, at most `max` (2) per block, never once learned, and none at all
// with the switch off. A learned term reads as plain text.
//
// It is the app's only glossary: the older components/Glossary.tsx (unsourced, centred popover) was
// retired in D13, its compound words moved here with sources (lib/learn/compoundTerms.ts).
//
// Glossary everywhere (E12, plan WIKI/Dosr-AI/Glossary-Everywhere-Plan.md): it works on any screen, not only
// in a lesson, reading the same Learn progress (so "Got it" anywhere counts everywhere). A screen opts in to
// the few words it wants with `terms` (whole words, first match each); there is never one global match.
// A term with no lesson names its `source` in the sheet.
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
import { fonts, RADIUS, SCRIM, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { BUNDLED_LESSONS, TERMS } from '../../lib/learn/content';
import { LearnProgressContext, useLearnProgress, type LearnProgressApi } from '../../lib/learn/progress';
import { FACT_SOURCE } from '../../lib/nutrientFacts';

const TERM_RE = /\[\[([^\]]+)\]\]/g;

// The lesson being played, so a term's sheet doesn't offer "Learn more" for
// the lesson the user is already in.
export const CurrentLesson = createContext<string | null>(null);

type Part = { text: string; term?: string };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Plain copy → the [[ ]] markup, for the opted-in words only: each word's first whole-word match. The
 *  match keeps its own case on screen ("Macros"), the sheet keys on the term ("macros"). */
function markTerms(s: string, terms: string[]): string {
  let out = s;
  for (const t of terms) {
    const re = new RegExp(`(^|[^\\w\\[|])(${esc(t)})(?![\\w\\]|])`, 'i');
    out = out.replace(re, (_m, pre: string, word: string) => `${pre}[[${word}|${t}]]`);
  }
  return out;
}

function split(s: string): Part[] {
  const out: Part[] = [];
  let last = 0;
  for (const m of s.matchAll(TERM_RE)) {
    if (m.index! > last) out.push({ text: s.slice(last, m.index) });
    // [[shown|key]] when the words on screen differ from the term's key (markTerms), else [[term]].
    const [shown, key] = m[1].split('|');
    out.push({ text: shown, term: key ?? shown });
    last = m.index! + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}

/** The plain words, markup removed. For titles and anywhere a term must not underline. */
export function plain(s: string): string {
  return s.replace(TERM_RE, (_m, inner: string) => inner.split('|')[0]);
}

type Props = { children: string; style?: TextStyle; max?: number; terms?: string[] };
type Api = Pick<LearnProgressApi, 'progress' | 'learnTerm'>;

export function LearnText({ children, style, max = 2, terms }: Props) {
  // Inside a lesson: the player's one copy of progress (C5 #16: one hook per lesson, not one per block).
  const inLesson = useContext(LearnProgressContext);
  const marked = useMemo(() => (terms?.length ? markTerms(children, terms) : children), [children, terms]);
  if (inLesson) return <LearnTextBody api={inLesson} style={style} max={max}>{marked}</LearnTextBody>;
  // Elsewhere (E12): plain text costs nothing; only copy that has a term reads progress itself.
  if (!marked.includes('[[')) return <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={style}>{children}</Text>;
  return <LearnTextOwn style={style} max={max}>{marked}</LearnTextOwn>;
}

/** Outside a lesson: the app's own read of the same stored progress ("Got it" here counts everywhere). */
function LearnTextOwn({ children, style, max }: { children: string; style?: TextStyle; max: number }) {
  const own = useLearnProgress();
  return <LearnTextBody api={own} style={style} max={max}>{children}</LearnTextBody>;
}

function LearnTextBody({ api, children, style, max }: { api: Api; children: string; style?: TextStyle; max: number }) {
  const { colors } = useTheme();
  const progress = api.progress;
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
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={style}>
        {parts.map((p, i) => // index key: items have no identity (text segments)
          p.term ? (
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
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
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} key={i}>{p.text}</Text>
          ),
        )}
      </Text>
      {/* Mounted only while open, so the drag starts fresh each time (C5 #14). */}
      {open ? <TermSheet term={open} learnTerm={api.learnTerm} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

// The app's sheet (components/SheetDrag.tsx): slides in, and the grip and body
// drag down to close, instead of a grabber picture that didn't move (C5 #14).
function TermSheet({ term, learnTerm, onClose }: { term: string; learnTerm: Api['learnTerm']; onClose: () => void }) {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C5 #3)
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
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.em }}>Glossary</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.sheetTitle, color: colors.white }}>{term}</Text>
        </SheetGrip>
        <GestureDetector gesture={drag.grip}>
        <View collapsable={false} style={{ gap: SPACE.md }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.body, color: colors.text }}>{t?.meaning}</Text>
        {t?.source ? (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>Source: {FACT_SOURCE[t.source] ?? t.source}</Text>
        ) : null}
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
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.mutedHi }}>Learn more</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.body, flex: 1, color: colors.text }} numberOfLines={1}>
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
            borderRadius: RADIUS.md,
            minHeight: 48,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.bold, fontSize: SIZE.md, color: onAccent }}>Got it</Text>
        </Pressable>
        </View>
        </GestureDetector>
      </Animated.View>
      </View>
      </SheetRoot>
    </Modal>
  );
}
