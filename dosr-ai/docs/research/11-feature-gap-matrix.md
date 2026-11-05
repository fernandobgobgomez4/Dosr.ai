# 11 · Feature gap matrix

*Compiled 2026-11-05. DOSR-AI column checked in code (file references in `05-features.md`). Competitor columns come from the vault's `Competitor-Teardown.md` and `UI-Audit.md` (10/16, 9/18) plus sources in this research. **✓** has · **◐** partial · **✗** missing · **?** not verified (check in the app before relying on it) · **—** not applicable to that app.*

Competitors: **MFP** = MyFitnessPal · **MF** = MacroFactor · **Hevy** · **Shotsy** (GLP-1 shot tracker) · **PepPal** = PeptidePal · **WHOOP**.

| Feature | DOSR-AI | MFP | MF | Hevy | Shotsy | PepPal | WHOOP | Worth building? |
|---|---|---|---|---|---|---|---|---|
| **Logging core** | | | | | | | | |
| One-tap dose log | ✓ presets + "Log it" in reminder | — | — | — | ✓ | ◐ ("too many buttons," vault) | — | Built |
| Log from lock screen without opening app | ◐ button opens app | — | — | ✓ sets via Live Activity | ? | ? | — | **Yes**, store build (04 R4) |
| Injection-site rotation map | ✓ male + female | — | — | — | ✓ | ? | — | Built |
| Vial inventory auto-deduct | ✓ | — | — | — | ? | ✗ (vault) | — | Built |
| Reconstitution calculator | ✓ | — | — | — | ◐ shallow (vault) | ✓ | — | Built; watch 1.4.2 wording (10) |
| Estimated level curve | ✓ Serum view | — | — | — | ✓ | ? | — | Built; keep "estimate" label |
| Side-effect / symptom log | ✓ | — | — | — | ✓ | ✗ (vault) | ✓ journal | Built |
| Blood pressure log | ✓ | — | — | — | ? | ? | ◐ (newer hardware) | Built |
| Bloodwork OCR + panels | ✓ (no interpretation) | — | — | — | ✗ | ✗ | ◐ (Advanced Labs add-on) | Built |
| **Nutrition** | | | | | | | | |
| Barcode scan | ✓ | ✓ (Premium) | ✓ | — | ? | — | — | Built |
| Photo food log | ✓ photo → text → foods | ✓ Meal Scan (Premium) | ✓ AI → verified DB | — | ✗ | — | — | Built; show ranges (vault) |
| Nutrition-label scan | ✓ | ? | ✓ | — | — | — | — | Built |
| **Adaptive calorie target** (learns from weight trend) | ✗ fixed formula | ✗ | ✓ core feature | — | ✗ | — | — | **Yes**, OTA (05 F2) |
| AI meal plans / recipes | ✓ | ◐ | ✗ | — | ✗ | — | — | Built |
| **Training** | | | | | | | | |
| Previous values on each set | ✓ "Last time" | — | ✓ | ✓ | — | — | — | Built |
| Progression suggestion | ◐ "Go ↑" | — | ✓ (MF Workouts) | ◐ | — | — | ◐ Strength Trainer | Planner queued, keep rule-based |
| **Rest timer** | ✗ | — | ✓ | ✓ free, on lock screen | — | — | ? | **Yes**, OTA (05 F3) |
| 3D / animated exercise guides | ✓ 235 lifts | — | ? | ◐ videos/GIFs | — | — | — | Built (differentiator) |
| Training plan generator | ✗ (planner queued) | — | ✓ | ◐ routines | — | — | ◐ | Rule-based planner only |
| **Body & recovery** | | | | | | | | |
| Weight + progress photos | ✓ | ✓ | ✓ | ✓ measurements | ✓ | ? | — | Built |
| Recovery / readiness score | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ core | **No** (needs sensors; 1.4.1) |
| Sleep data | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | Only via Apple Health read (05 F6) |
| **Platform** | | | | | | | | |
| Apple Health / Health Connect | ✗ | ✓ | ✓ | ✓ | ✓ (vault) | ? | ✓ | **Yes**, store build (05 F1), queued |
| Home-screen widget | ✗ | ✓ | ✓ | ✓ | ✓ countdown (vault) | ? | ✓ | Later, with SDK upgrade (04 R6) |
| Live Activity | ✗ | ? | ? | ✓ | ? | ? | ✓ workouts | Later, store build |
| Apple Watch app | ✗ | ✓ | ? | ◐ (Wear OS confirmed) | ? | ? | — | No (too big) |
| **Smart layer** | | | | | | | | |
| AI coach grounded in user data | ✓ with sources shown | ◐ | ✓ AI logging | ✗ | ✗ | ✗ | ✓ WHOOP Coach | Built; add evals (06 A2) |
| Weekly recap | ✓ Sunday card | ◐ | ✓ weekly check-in | ✓ | ? | ? | ✓ | Built |
| Doctor-ready report (PDF) | ◐ CSV only | ◐ | ✓ export | ◐ CSV | ? | ✗ (vault) | ✓ PDF | **Yes** (05 F4) |
| Compound-aware focus (GLP-1, TRT, AAS) | ✓ | — | — | — | ◐ GLP-1 only | ✗ | — | Built (differentiator) |
| Learn / education | ✓ paths, fact-checked | ◐ | ✓ articles | ◐ | ? | ? | ✓ | Built |
| **Trust & account** | | | | | | | | |
| Try without account | ✗ account first | ✗ | ✗ | ◐ | ✓ on-device (vault) | ? | — | Consider (02 O3) |
| Sign in with Apple / Google | ✗ email only | ✓ | ✓ | ✓ | ? | ? | ✓ | **Yes**, store build (02 O2) |
| App lock (Face ID) | ✗ | ✗ | ✗ | ✗ | ? | ? | ✗ | Yes, cheap with next build (07 S4) |
| In-app account deletion | ✓ | ✓ | ✓ | ✓ | ✓ | ? | ✓ | Built |
| Review prompt | ✗ | ✓ | ✓ | ✓ | ? | ? | ✓ | **Yes**, store build (10 AS2) |
| Social feed / friends | ✗ (locked off) | ✓ | ✗ | ✓ core | ✗ | ✗ | ✓ teams | Locked until moderation |

## Reading the matrix

- **DOSR-AI is the only app in the set that covers doses + nutrition + lifts + labs.** Its gaps are platform plumbing (Apple Health, sign-in, widgets, review prompt) and two depth features its neighbours treat as basic (adaptive calorie target, rest timer).
- **Most "✗" items that matter need a store build.** Batch them into one native build (see `00-SUMMARY.md`): Apple Health/Health Connect, Sign in with Apple/Google, review prompt, Face ID lock, `expo-print`, background notification action.
- Several competitor cells are **?** on purpose: the vault's own teardown checklists for Shotsy, PeptidePal and WHOOP were never run on a device. Fill them in during a hands-on pass.

Sources for competitor cells: vault `Competitor-Teardown.md` and `UI-Audit.md`; [Hevy Live Activity help](https://help.hevyapp.com/hc/en-us/articles/35649846517399); [MacroFactor expenditure](https://help.macrofactorapp.com/dashboard/expenditure); [MacroFactor AI food logging](https://macrofactor.com/ai-food-logging/). Unsourced competitor ticks for very common features (e.g. MFP Apple Health, widgets) reflect general product knowledge and are the first things to verify.
