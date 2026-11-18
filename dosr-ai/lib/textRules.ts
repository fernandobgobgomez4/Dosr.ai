// Text rules — what each kind of text box accepts. Every box that takes free
// text runs its value through one of these on every change, and a paste is a
// change, so a dictated paragraph pasted into "First name" comes out as a
// capped name instead of landing whole (Fernando, 10-29, a Wispr Flow paste).
// Text in this app is only ever rendered as text, so this is about clean data
// and layouts that hold, not about code running.
export type TextRule = { max: number; clean: (v: string) => string; hint: string };

const collapse = (v: string) => v.replace(/\s{2,}/g, ' ');
// Latin (with accents), Greek and Cyrillic letters. Spelled out as ranges rather than \p{L},
// which not every Hermes build accepts.
const L = 'A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F\u0370-\u03FF\u0400-\u04FF';
// Names: ANY script's letters (audit 11-18 #3: a Chinese, Arabic or Hindi name came out empty and
// locked onboarding). Strip only what isn't a name: control chars, digits, ASCII and Latin-1
// symbols, general punctuation and symbol blocks, emoji (surrogates) and variation selectors.
// Kept: letters of every script, space, ' - and the curly apostrophe ’ (U+2019, iOS Smart Punctuation).
const NOT_NAME = /[\u0000-\u001F\u0021-\u0026\u0028-\u002C\u002E-\u0040\u005B-\u0060\u007B-\u00BF\u00D7\u00F7\u2000-\u200B\u200E-\u2018\u201A-\u206F\u2190-\u2BFF\uD800-\uDFFF\uFE00-\uFE0F]/g;
// The hyphen goes last in the class: anywhere else it reads as a range.
const NOT_COMPOUND = new RegExp(`[^${L}0-9 +().,/-]`, 'g');

export const TEXT_RULES = {
  // Letters, space, apostrophe, hyphen.
  name: {
    max: 20,
    clean: (v: string) => collapse(v.replace(NOT_NAME, '')).replace(/^\s+/, ''),
    hint: 'Letters only, 20 max',
  },
  // Enough for "CJC-1295 (no DAC)" or "Vitamin B12 / B6".
  compound: {
    max: 40,
    clean: (v: string) => collapse(v.replace(NOT_COMPOUND, '')).replace(/^\s+/, ''),
    hint: 'Letters, numbers and - + ( ) . , / only',
  },
  height: { max: 6, clean: (v: string) => v.replace(/[^0-9'" ]/g, ''), hint: "Like 5'10" },
  digits3: { max: 3, clean: (v: string) => v.replace(/\D/g, ''), hint: 'Numbers only' },
} satisfies Record<string, TextRule>;

/** The cleaned, capped value, and whether anything had to be dropped. */
export function applyRule(rule: TextRule, raw: string): { value: string; trimmed: boolean } {
  const value = rule.clean(raw).slice(0, rule.max);
  return { value, trimmed: value !== raw };
}
