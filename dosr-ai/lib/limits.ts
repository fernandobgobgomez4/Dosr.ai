// Free-tier cap: max custom compounds a free user can create (paid = unlimited).
// (Locked product spec.) Enforced at both add call sites (the Library and the Dose card) — if a CSV/import
// add-path is ever added (V1.1), the same cap must be applied there too.
export const FREE_CUSTOM_COMPOUND_LIMIT = 5;
