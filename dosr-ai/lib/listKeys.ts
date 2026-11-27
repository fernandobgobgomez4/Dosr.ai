/**
 * A React key for row `i` built from a field that can repeat (two stack items of
 * the same compound, two presets with the same name). Every key is `field#n`, where
 * n counts that field's copies up to this row (`Tirz#1`, `Tirz#2`...). The counter is
 * always there, even on the first copy, so a name that itself ends in `#2` can never
 * match another row's key: the name is everything before the last `#`.
 *
 * Deleting a row only moves the keys of its own duplicates, never of the other rows,
 * unlike an index key. For rows that share a name, deleting the first copy still hands
 * its local state (e.g. CompoundEditRow's custom-titration toggle) to the next copy.
 */
export function occurrenceKey<T>(items: readonly T[], i: number, id: (item: T) => string): string {
  const k = id(items[i]);
  let n = 0;
  for (let j = 0; j < i; j++) if (id(items[j]) === k) n++;
  return `${k}#${n + 1}`;
}
