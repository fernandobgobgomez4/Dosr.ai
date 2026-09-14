> **ARCHIVED — historical record, do not trust for current status.**
> Current as of **2026-08-17**. The spec for the v2 onboarding tour rebuild, as built in August.
>
> For what is true now: code and build facts live in the repo root `CLAUDE.md`;
> business and launch state lives in the vault at `WIKI/Dosr-AI/DOSR-AI.md`;
> open work lives in the vault `WIKI/Queue.md`. Archived 2026-09-14.

# DOSR-AI — Tour Spotlight Rebuild (Spec v2)

**Branch:** `feat/tour-revamp`
**Replaces:** `TOUR_REVAMP_SPEC.md` entirely. Delete that file.
**Status:** design locked, not implemented

---

## 0. Read this before anything else

The v1 build shipped and looks broken. Screenshots confirmed: overlapping text,
halos on the wrong elements, two mascots on screen at once, a progress bar drawn
through page content, and caption bubbles covering the exact thing being
described.

**The cause was architectural, not sloppy coding.** v1 kept the original layout
model — a bubble at a fixed offset, a free-roaming mascot, one halo, a status
chip pinned to the top-left — and no element knew where any other element was.
Collisions were inevitable.

**Nothing from v1 is reused. Not one file.**

- Do not edit `components/InteractiveTutorial.tsx`. Build fresh at
  `components/TourOverlay.tsx`, then delete the old file.
- Do not reuse `lib/tutorialEvents.ts` or `lib/tutorialTargets.ts`. Rebuild both
  as `lib/tourEvents.ts` and `lib/tourTargets.ts`, then delete the originals.
  The v1 target registry is directly implicated in three confirmed bugs — holes
  landed on blank space, above the STACKS link instead of on it, and on the
  Library search bar instead of a compound row. Those are wrong rects. Rebuild
  rather than inherit them.
- Do not reuse the v1 step copy. Two steps were word-for-word identical.

Both new lib files are small and self-contained. Rebuilding costs one stage and
removes every inherited defect.

---

## 0.5 What is fixed and what is yours

This spec constrains **geometry and behaviour only**. Those rules exist because
overlap is a bug, not a style. Everything else is a deliberate creative brief for
the implementer.

**Fixed — do not deviate (§2 has the full list):**

1. The caption card's docking edge is derived from the hole's position (§1.2).
2. No tour element renders outside the card except the scrim and its hole.
3. Exactly one mascot on screen at any time.
4. No hole is drawn until the target's rect is registered.
5. Body text ≥ 17pt.
6. A gated step's target is the only touchable thing on screen.

**Yours — make real choices here:**

- How the spotlight behaves: pulse, breathe, iris-in, sweep, or something else.
- Whether the hole is a rounded rect or traces the target's actual silhouette.
- Scrim treatment: flat, gradient, vignette, blurred. Opacity is yours.
- Card material and depth: solid, blurred, layered, edge-lit, bordered.
- Card entry and exit motion, and how it moves when the dock edge changes
  between steps.
- Mascot presentation inside the card, its expressions, and how it reacts when a
  gate completes.
- Type scale and hierarchy above the 17pt floor. Weight, spacing, the counter's
  treatment.
- Celebration on gate completion — sparkle, bloom, haptic pairing.
- Button micro-interactions.
- New mascot art. Poses, a pointing limb, whatever the direction calls for.

**Read `/mnt/skills/public/frontend-design/SKILL.md` before designing.** It is
the guidance on making an interface feel intentional rather than templated.

**Propose before you build.** Produce a short design plan first — palette as
named hex values, type roles, the motion concept, and the one signature element
this tour will be remembered by. Show that plan to Alex and get a yes before
writing the overlay. Do not skip to implementation.

Two grounding notes for the direction: the app is a dark, technical,
instrument-panel aesthetic — monospace data, thin colored rules, amber accent
(`colors.em`), near-black surfaces. The mascot is a jar. The tour should feel
like it belongs to that world rather than like a generic onboarding library
dropped on top.

---

## 1. The layout model: spotlight

Exactly **three** things render. Nothing else. Ever.

1. **Scrim** — full-screen dark mask with a hole cut over the target
2. **Caption card** — docked to the top OR bottom edge, never floating
3. **Chrome row** — inside the caption card, nothing outside it

That's it. No roaming mascot, no floating progress bar, no top-left step chip.

### 1.1 The scrim

- Full screen, dark enough that page content reads as inactive. Exact opacity
  and whether it's flat or graded is your call.
- One hole over the target's registered rect, padded ~8pt so the element isn't
  clipped.
- **Implement as a single SVG `<Path>` with `fillRule="evenodd"`** — outer rect
  plus inner cut-out. Do not fake it with four positioned Views; that is what
  produces seams and misalignment.
- The hole needs a visible edge in `colors.em`. Treatment is yours.
- `pointerEvents="auto"` on the scrim so it swallows every touch.
- Touches inside the hole reach the app underneath.
- No target → solid scrim, no hole.

### 1.2 The caption card

**This is the rule that fixes the overlap.** The card position is *derived*
from the hole, never fixed:

```
if (holeCenterY > screenHeight / 2) → dock card to TOP
else                                → dock card to BOTTOM
```

- Card spans full width minus a consistent side margin, clear of safe-area
  insets on whichever edge it docks to.
- **No tail, no pointer triangle.** The hole already shows what's being
  discussed; a tail is what made v1's bubbles cover their own targets.
- No target → dock bottom.
- If the hole is close to both edges, dock bottom and shrink the hole padding
  rather than letting the card overlap it.
- Material, radius, border, and shadow are yours.

### 1.3 Card contents, in order

Every one of these lives **inside** the card. Arrangement, sizing, and styling
are yours; presence and containment are not.

1. **Progress indicator** — must convey step N of 16. Whether that's a bar, a
   counter, dots, or a combination is your choice. It may not be drawn on page
   content, which is what v1 did.
2. **Mascot** — one instance, contained. Not roaming, not full-body-over-content.
   Keeps pose changes and gate reactions.
3. **Body text** — **≥17pt with generous line height.** Max 2 sentences, hard cap
   140 characters.
4. **Skip this step** — present on every step, gated ones included.
5. **Skip tour** — inside the card. In v1 it was pinned to the screen corner and
   covered "Goals", "+ Custom", and "+ New Stack" on three different screens.
6. **Next / Finish** — on ungated steps. Gated steps replace it with the hint.

Minimum 44pt touch target on every control.

---

## 2. Hard rules (v1 violated all of these)

1. **One mascot on screen. Ever.** Hide `MascotCorner` and the Home empty-state
   mascot for the entire tour, including the step that teaches the corner
   mascot — for that step, the *hole* over the corner mascot's rect is the
   teaching device.
2. **No element renders outside the caption card** except the scrim and its hole.
   No top-left step chip, no floating "Skip tour", no standalone hint bar, no
   bare progress line.
3. **"Skip tour" lives inside the card**, not pinned to the screen corner. In
   v1 it covered "Goals", "+ Custom", and "+ New Stack" on three different
   screens.
4. **A step with a `target` must not render until that target's rect is
   registered.** Show the card with the scrim solid, then animate the hole in.
   Never draw a hole at a guessed position — v1 haloed empty space on steps 7
   and 9.
5. **Auto-scroll the target into view before cutting the hole.** If the rect is
   off-screen or within 80pt of an edge, scroll first, wait for layout, then
   render.
6. **2000ms fallback.** No registration in 2s → drop the hole, keep the card,
   allow normal advance.

---

## 3. Copy rules

- Max 2 sentences per step. Hard cap 140 characters.
- No two steps may share text. (v1 steps 13 and 14 were identical.)
- Name colors correctly or not at all. The Log Dose button is **amber**, not
  green. Prefer "the big Log Dose button".
- No filler or verbal tics: no "Four-ish minutes", no "in, in the whole app",
  no "mini-me".
- Never instruct the user to take, add, or log a compound. Describe buttons;
  don't tell the user to press them (except the 5 gated targets).
- Gated steps get a `hint` string, max 60 chars, imperative:
  `"Hold More, drag to Calc, release."`

---

## 4. The 16 steps

Gate targets are the only things the user may touch on that step.

| # | Screen | Target (hole) | Gate |
|---|---|---|---|
| 1 | Home | none | — |
| 2 | Home | More button | — |
| 3 | Home | More button | `wheel:released` → `calc` |
| 4 | Calc | none | — |
| 5 | Calc | More button | `wheel:released` → `progress` |
| 6 | Progress | none | — |
| 7 | Home | streak flame | — |
| 8 | Home | Log Dose button | — |
| 9 | Home | STACKS link | `nav:arrived` → `/more/stacks` |
| 10 | Stacks | none | — |
| 11 | Home | corner mascot | `mascot:tapped` |
| 12 | Learn | Learn tab | — |
| 13 | Library | first compound row | `compound:opened` |
| 14 | Compound detail | Add to Stack button | — |
| 15 | Nutrition | none | — |
| 16 | Profile | none | — |

**Step 7 caution:** the streak flame only renders once a streak exists. On a
fresh account there is no flame — v1 drew a hole over blank space. Register the
flame target only when it renders; otherwise the 2s fallback drops the hole.

**Steps 3 and 5 (wheel gates):** the wheel opens *above* the scrim. Suppress the
scrim's hole and dim while `wheel.active` is true, keep the caption card docked
to top, and show the hint in it. The wheel is its own visual focus.

---

## 5. Files

**New:** `components/TourOverlay.tsx`, `components/TourScrim.tsx`,
`components/TourCard.tsx`, `lib/tourEvents.ts`, `lib/tourTargets.ts`,
`lib/tourSteps.ts`

**Deleted once the new overlay works:** `components/InteractiveTutorial.tsx`,
`lib/tutorialEvents.ts`, `lib/tutorialTargets.ts`, `lib/tutorialSteps.ts`

**Modified:** `components/Mascot.tsx` (new poses / art),
`app/_layout.tsx` (mount `TourOverlay`), `app/(tabs)/_layout.tsx` and
`app/(tabs)/index.tsx` (hide both mascots for the whole tour),
`components/TabBar.tsx` + `components/MoreWheel.tsx` (emit + geometry exports),
`app/(tabs)/library.tsx`, `app/(tabs)/profile.tsx` (register targets, emit)

---

## 6. Build order

Ask the user to paste the files each stage needs. Do not reconstruct files from
project-knowledge fragments — say so and ask.

0. **Design plan.** Read the frontend-design skill. Produce the palette, type
   roles, motion concept, and signature element per §0.5. **Get Alex's approval
   before writing any code.**
1. **`lib/tourEvents.ts` + `lib/tourTargets.ts`** — rebuilt from scratch. Needs
   no files. Registry must store measured rects only, never computed guesses.
2. **`TourScrim.tsx`** — SVG evenodd mask, hole from a rect prop. Needs
   `lib/theme.ts`.
3. **`TourCard.tsx`** — docked card, all chrome contained. Needs `lib/theme.ts`,
   `lib/motion.ts`, `components/Mascot.tsx`.
4. **`TourOverlay.tsx`** — wires scrim + card, the dock rule, gating, resume,
   skip confirm. Needs stages 1–3.
5. **`lib/tourSteps.ts`** — 16 steps, fresh copy per §3.
6. **Mascot art** — new poses and expressions. Independent of 2–5.
7. **Wiring** — mount, hide both existing mascots, emit sites, and verify every
   target in §4 registers a real rect on device.

Ask Alex to paste the files each stage needs. If a file isn't in hand, say so and
ask — do not reconstruct from project-knowledge fragments.

---

## 7. Acceptance checklist

Check each on a device before calling this done:

- [ ] Exactly one mascot visible at all times
- [ ] Caption card never covers its own target
- [ ] No tour element overlaps any screen's header or buttons
- [ ] Progress bar sits inside the card, never on page content
- [ ] Every hole lands on a real element, never blank space
- [ ] Body text is 17pt and readable at arm's length
- [ ] Tapping outside the hole does nothing
- [ ] All 5 gates block until the action is performed
- [ ] "Skip this step" works on every step including gated ones
- [ ] Quitting mid-tour resumes at the same step
