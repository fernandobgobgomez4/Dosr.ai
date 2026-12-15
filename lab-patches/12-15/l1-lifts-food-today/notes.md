# L1 · Lifts + Food Today lab (2026-12-15)

Ask (Fernando 12-15): Lifts top card smaller + page explains itself to a new user above the fold (no rework). Food Today: fix the order ("two cards, then breakfast, out of order").

How it's built: every phone is the real app. Render worktree Desktop\dosr-ai-wt\l1-lab (detached 971b407), Expo web :8115 (its Metro watcher misses edits: restart with --clear after any change). Patch in code\lab.patch; variants via window.__labVariant = {lifts, food}. Captures: cap.mjs (WHO=new = "Jordan" day one 9:10 AM, onboarding UL plan + targets, nothing logged; WHO=pro = Marcus store seed 1:40 PM). Lab page: index.html, checked with labshot.mjs.

Lifts
- A (pick): GymModeCard as a small K card (lift border, inner frame, K pip), today's day + week strip + one-line lift preview ("All 5" opens list, coach switch, Edit day) + Change split / Start. ~590pt -> ~260pt. Fresh user: "How this page works" 3 steps + an EXAMPLE lift row; 0/0/0 tiles and sort chips hidden until data.
- B: one-line bar (day + Start), week/split/coach open below. Fresh user: one sentence + 2 EXAMPLE rows.
- Both: PR count, sort pick, sparkline, gains in lift red (Sparkline got an optional color prop).

Food Today
- A (pick): Q card unchanged -> one "Today's meals" card in clock order, the up-next meal opened up in its slot (Log button, plan, still eating) -> J card -> Fine-tune (food colour).
- B: DayMini + JackMini side by side (Glass key kept) -> same ordered meals -> Fine-tune.
- Both: Q pace kicker "On pace" white instead of the accent; Fine-tune card in food amber.

Calls: C1 Lifts A/B · C2 Food A/B · C3 Food A moves water under meals (undoes 12-08 B1 spot) · C4 Lifts A puts Panda coach behind "All 5" · C5 lift-domain marks go red.
