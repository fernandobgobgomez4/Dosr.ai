// Compound search for the dose-tool pickers (Log Dose, Stacks, Sites; audit C8 #14). Spaces,
// hyphens and dots don't matter, so "bpc 157", "BPC157" and "mk 677" find "BPC-157" / "MK-677",
// and a name's aliases count. Lists open on the first CAP compounds; a search covers all of them.
import { compoundAliases } from './compounds';

export const PICKER_CAP = 40;

const key = (s: string) => (s || '').toLowerCase().replace(/[\s\-_.]+/g, '');

export function searchCompounds<T extends { name: string; cls?: string }>(all: T[], query: string): T[] {
  const q = key(query);
  if (!q) return all.slice(0, PICKER_CAP);
  return all.filter(
    (c) => key(c.name).includes(q) || key(c.cls || '').includes(q) || compoundAliases(c.name).some((a) => key(a).includes(q)),
  );
}
