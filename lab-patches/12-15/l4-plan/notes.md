# L4 · Plan tab lab (2026-12-15)
Artifact: https://claude.ai/artifact/HxYzP4mgWb5Ku158RGyuLx
Base: integration 8511b1f (code/BASE.txt). Patch: code/lab.patch (new components/nutrition/PlanLab.tsx + nutrition-plan.tsx switch).
Lab flag: window.__labVariant = { plan: 'A'|'B' }. Only the Plan hub changes; sub-screens untouched.
A = Your kitchen: targets line (Edit -> goals; empty = dashed cal/P/C/F + "Set my targets · 2 min"), one kitchen card (pantry shelf of real Sticker art, "↓ makes", recipes drawn from their own ingredients via stickerFor + missingFor), week folded to a row.
B = four-row list (targets, pantry, recipes, this week) + "ready now" recipes card.
Seed (cap.mjs): kitchen_v2:demo with 12 pantry items, 3 recipes, 1 planned day.
Calls: C1 A or B (pick A) · C2 phase card goes (phase/goal in Goals) · C3 Fill leaves the hub (stays on Pantry) · C4 Pantry+Recipes visible from day one (faded).
