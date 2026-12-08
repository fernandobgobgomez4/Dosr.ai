// When a typed food joins Quick log's line (B5, 12-08): the "settle" rule, kept apart from the sheet so
// it can be checked keystroke by keystroke without a phone.
//
// Each chunk of the text (what parseQuickLog splits on ",", "and", "with", "+", ";", a new line) has
// an id that stays with it while the text around it changes: deleting "rice, " from "rice, banana"
// keeps Banana's id, so its food on the line never pops again. A chunk is SETTLED when its words were
// marked final; the line shows a settled chunk's food, and an unsettled one keeps whatever it showed.
// A chunk settles:
//   - on a keystroke, only if a separator follows it (a "," or "and" typed after it, or it isn't the
//     last chunk) AND the keystroke didn't land inside it;
//   - never on a whitespace-only change ("peanut" → "peanut " is often "peanut butter" on the way);
//   - after SETTLE_MS of no typing (the sheet's timer): everything settles.
import type { Parsed } from './quickParse';

export const SETTLE_MS = 400;

export type Chunks = {
  /** The chunks' words, lower case, in order. */
  texts: string[];
  /** One id per chunk, stable for its life. */
  ids: number[];
  /** id → the words it had when it settled. Settled = those are still its words. */
  stable: Record<number, string>;
  next: number;
};
export const NO_CHUNKS: Chunks = { texts: [], ids: [], stable: {}, next: 0 };

export const chunkTexts = (ps: Parsed[]) => ps.map((p) => p.text.toLowerCase());
export const isSettled = (c: Chunks, j: number) => c.ids[j] !== undefined && c.stable[c.ids[j]] === c.texts[j];

/** Does the text end on a separator (the last chunk is finished)? Asks the real splitter: one more chunk with a word added. */
export function endsFinished(text: string, parse: (t: string) => Parsed[], count: number): boolean {
  const t = text.replace(/[ \t]+$/, '');
  // The probe is a second full parse, so only when the text could end on a separator at all (most
  // keystrokes are mid-word): a long paste or live dictation then doesn't parse twice per change.
  if (count === 0 || !/(?:[,+;\n]|\band|\bwith|\bon)$/i.test(t)) return false;
  // "mac and" is "mac and cheese" on the way, not a finished Big Mac (queue, 12-08); "big mac and" is.
  if (/(?:^|[^a-z])mac\s+and$/i.test(t) && !/\bbig\s+mac\s+and$/i.test(t)) return false;
  return parse(`${t} zzq`).length > count;
}

/**
 * The chunks after the text changed. `how`: 'type' (a keystroke), 'idle' (SETTLE_MS without one:
 * everything settles). `finished` = the last chunk has a separator after it.
 */
export function stepChunks(prev: Chunks, beforeText: string, afterText: string, after: string[], how: 'type' | 'idle', finished: boolean): Chunks {
  // Ids: the same words keep their id (first unused copy, in order); the rest take the leftover ids
  // in order (the chunk being typed keeps its own); anything beyond that is new.
  const ids: (number | undefined)[] = after.map(() => undefined);
  const used = new Set<number>();
  after.forEach((w, j) => {
    const i = prev.texts.findIndex((b, idx) => b === w && !used.has(idx));
    if (i >= 0) {
      used.add(i);
      ids[j] = prev.ids[i];
    }
  });
  const left = prev.ids.filter((_, i) => !used.has(i));
  let next = prev.next;
  const out = ids.map((id) => (id !== undefined ? id : left.length ? left.shift()! : next++));
  const stable: Record<number, string> = {};
  const wsOnly = beforeText.replace(/\s+/g, ' ').trim() === afterText.replace(/\s+/g, ' ').trim();
  // Where the keystroke landed in the new text: [from, to), empty for a deletion.
  let from = 0;
  while (from < beforeText.length && from < afterText.length && beforeText[from] === afterText[from]) from++;
  let tail = 0;
  while (tail < beforeText.length - from && tail < afterText.length - from && beforeText[beforeText.length - 1 - tail] === afterText[afterText.length - 1 - tail]) tail++;
  const to = afterText.length - tail;
  // Each chunk's place in the new text (in order); a chunk the splitter rewrote has none and waits for the timer.
  const low = afterText.toLowerCase();
  let at = 0;
  const spans = after.map((w) => {
    const a = low.indexOf(w, at);
    if (a < 0) return null;
    at = a + w.length;
    return [a, a + w.length] as const;
  });
  const touched = (j: number) => {
    const sp = spans[j];
    if (!sp) return true;
    return to > from ? from < sp[1] && to > sp[0] : from >= sp[0] && from <= sp[1];
  };
  after.forEach((w, j) => {
    const id = out[j];
    const followed = j < after.length - 1 || finished;
    if (how === 'idle' || (!wsOnly && followed && !touched(j))) stable[id] = w;
    else if (prev.stable[id] !== undefined) stable[id] = prev.stable[id]; // its last settled words: settled only if it reads that again
  });
  return { texts: after, ids: out, stable, next };
}
