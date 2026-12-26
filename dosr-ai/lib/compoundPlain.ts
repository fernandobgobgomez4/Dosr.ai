// What a compound is, in words a first-timer knows (his 12-25: "confusing for a new user"). `tag` is what it's
// about in two or three words; `line` is one or two short sentences. Facts come from the Library's own entries,
// said as what it's studied or approved for, never as a promise. A compound without one falls back to its class.
import { CATEGORIES, compoundByName, type Compound } from './compounds';

export const COMPOUND_PLAIN: Record<string, { tag: string; line: string }> = {
  'BPC-157': { tag: 'Tissue repair', line: 'A small protein piece first found in stomach fluid. Studied in animals for healing tendons, muscle and the gut.' },
  'TB-500': { tag: 'Tissue repair', line: 'A copy of the working part of a protein your body uses to move cells into injured tissue.' },
  Ipamorelin: { tag: 'Growth hormone', line: 'Tells your body to release a short burst of its own growth hormone.' },
  'CJC-1295 no DAC': { tag: 'Growth hormone', line: 'Makes your own growth hormone pulses bigger. It fades quickly.' },
  'CJC-1295 DAC': { tag: 'Growth hormone', line: 'Raises your own growth hormone for days at a time, not in short pulses.' },
  Sermorelin: { tag: 'Growth hormone', line: 'A copy of the signal your brain sends to release growth hormone.' },
  Tesamorelin: { tag: 'Belly fat', line: 'Raises your own growth hormone. Approved to reduce deep belly fat in people with HIV.' },
  Semaglutide: { tag: 'Appetite, weight', line: 'Copies a gut hormone that makes you feel full. Approved for type 2 diabetes and weight loss.' },
  Tirzepatide: { tag: 'Appetite, weight', line: 'Copies two gut hormones that control hunger and blood sugar. Approved for diabetes and weight loss.' },
  Retatrutide: { tag: 'Appetite, weight', line: 'Copies three hormones that control hunger and energy use. Still in trials.' },
  'GHK-Cu': { tag: 'Skin', line: 'A copper-carrying protein piece your blood already has. Studied for skin and wound healing.' },
};

/** Shown first to someone who hasn't logged one yet. */
export const COMMON_COMPOUNDS = ['Semaglutide', 'Tirzepatide', 'BPC-157', 'TB-500', 'Ipamorelin', 'GHK-Cu', 'Retatrutide', 'Sermorelin'];

export function plainOf(c: { name: string; cat?: string; cls?: string; desc?: string; custom?: boolean } | undefined): { tag: string; line: string } {
  if (!c) return { tag: '', line: '' };
  const hit = COMPOUND_PLAIN[c.name];
  if (hit) return hit;
  const lib: Compound | undefined = c.custom ? undefined : compoundByName(c.name);
  const cat = CATEGORIES.find((x) => x.id === c.cat)?.l ?? '';
  return { tag: c.custom ? 'Yours' : cat, line: ((lib?.desc ?? c.desc ?? '').match(/^.*?[.!?](?=\s|$)/)?.[0] ?? '').trim() };
}
