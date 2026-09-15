> **ARCHIVED — historical record, do not trust for current status.**
> Current as of **2026-06-07**. A fact-check pass over the app's medical copy. Findings may already be fixed in the app.
>
> For what is true now: code and build facts live in the repo root `CLAUDE.md`;
> business and launch state lives in the vault at `WIKI/Dosr-AI/DOSR-AI.md`;
> open work lives in the vault `WIKI/Queue.md`. Archived 2026-09-14.

# DOSR-AI — Medical Accuracy Audit

**Audit type:** Automated, source-cross-referenced fact-check of the app's compound, interaction, lab-range, pharmacokinetic, nutrition, and protocol-template data.
**Date:** 2026-06-07
**Scope:** `lib/compounds.ts`, `lib/compoundDetails.ts`, `lib/interactions.ts`, `lib/bloodworkPanels.ts`, `lib/pk.ts`, `lib/foods.ts`, `lib/demographics.ts`, and protocol/community templates.

---

## ⚠️ Disclaimer

This document is an **automated, source-cross-referenced fact-check** of factual claims, dosing figures, lab reference ranges, half-lives, and citations embedded in the DOSR-AI data files. It catches **factual, dosing, and citation errors** by comparing app content against primary literature, FDA labels, and authoritative references.

**This is NOT medical advice, NOT clinical clearance, and NOT a substitute for professional medical review.** It does not certify the app as safe, complete, or fit for any purpose. The app's own in-product medical disclaimer continues to govern all use. Many subjects covered (research peptides, unapproved SARMs, designer steroids) have **little or no human safety data**, so even a "corrected" entry may carry real risk. Nothing here should be read as an endorsement of using any of these substances.

**No code was changed by this audit.** All findings are reported as recommendations only.

---

## Executive Summary

This audit cross-referenced compound data, interaction rules, lab ranges, pharmacokinetics, nutrition entries, and protocol templates against primary literature and regulatory sources.

The most serious issues fall into three buckets:

1. **A safety-critical missing interaction rule:** the conflict scanner has **no nitrate + PDE5-inhibitor rule** despite the library containing both Sildenafil and Tadalafil. This combination is an FDA absolute contraindication (life-threatening hypotension) and is especially relevant given recreational nitrite ("poppers") use in the user base.
2. **Research chemicals presented with actionable dosing:** Cardarine (GW-501516) and SR9009 appear with specific oral dosing despite being abandoned/unapproved compounds — Cardarine specifically over a cancer signal that caused GSK to halt development and WADA to state approval "will not be given."
3. **An underrated boxed-warning drug:** Raloxifene carries an FDA boxed warning for DVT/PE but is rated "Low" risk — internally inconsistent with the app's own "Medium" rating for the same-class drug Tamoxifen.

Beyond these, several major errors involve **risk-rating undersells** (LL-37, Trenbolone cardiovascular), **mechanism statements that are backwards or unsupported** (MK-677 pulse mechanism, ACP-105 "cleaner lipids"), **route-mismatched half-lives** (Progesterone, Testosterone Suspension), and **sex-blind lab reference ranges** (Hemoglobin, Free Testosterone, Creatinine apply male-only ranges to all users). The minor findings are predominantly evidence-overstatement (absolute words like "universal"/"no"), empty `studies[]` arrays despite specific trial claims in prose, and half-life figures that conflate serum vs. effective/tissue half-life.

**Counts:** 4 critical · 16 major · 35 minor.

| Severity | Count |
|---|---|
| Critical | 4 |
| Major | 16 |
| Minor | 35 |

---

## Critical — Fix Before Launch

Grouped by file.

### `lib/interactions.ts`

#### C1 — Missing rule: Nitrates + PDE5 inhibitors (ABSOLUTE contraindication)
- **Claim in code:** No nitrate + PDE5 interaction rule exists. The library has Sildenafil (`compounds.ts` id 214) and Tadalafil (id 213), both PDE5 inhibitors, but `INTERACTIONS[]` has only the grapefruit/CYP3A4 PDE5 entry.
- **Correction:** Co-administration of any PDE5 inhibitor with an organic nitrate/nitrite is an **absolute contraindication** per FDA labels. Both act on the NO/cGMP pathway (nitrates raise cGMP production; PDE5i block cGMP breakdown), producing profound, potentially fatal hypotension; resulting hypoperfusion can precipitate MI or stroke. Applies to prescribed nitrates (nitroglycerin, isosorbide mono-/dinitrate) **and** recreational inhaled nitrites ("poppers"/amyl nitrite) — the latter especially relevant to this user base. Minimum wait: ≥24 h after sildenafil, ≥48 h after the longer-acting tadalafil.
  - **Fix:** (1) Add a high-severity, context-aware warning to **both** the Sildenafil and Tadalafil entries (`compoundDetails.ts` line ~1908 has a passive nitrate note on Sildenafil only; Tadalafil has none, and neither is surfaced by the scanner). (2) The warning must explicitly name nitroglycerin, isosorbide, and recreational poppers/amyl nitrite — no nitrate compound exists in the library for a two-compound pairing to fire on, so the rule cannot rely on a second matchable compound.
  - **Wording note:** the core label-documented danger is severe/life-threatening hypotension; reflex tachycardia and MI/stroke are downstream consequences, not the primary mechanism.
- **Sources:**
  - https://www.accessdata.fda.gov/drugsatfda_docs/label/2014/20895s039s042lbl.pdf (VIAGRA/sildenafil FDA label — nitrates contraindicated)
  - https://www.accessdata.fda.gov/drugsatfda_docs/label/2011/021368s20s21lbl.pdf (CIALIS/tadalafil FDA label — organic nitrate contraindicated; ≥48 h wait)
  - https://www.ncbi.nlm.nih.gov/books/NBK558978/ (StatPearls, Sildenafil — life-threatening synergistic hypotension; cGMP mechanism; 24 h wait)
  - https://dailymed.nlm.nih.gov/dailymed/lookup.cfm?setid=d887377e-90c5-44dc-8455-b23a6755b36f (DailyMed sildenafil)
  - https://www.ahajournals.org/doi/10.1161/circulationaha.110.944603 (Circulation/AHA — Drug Interactions With PDE5 Inhibitors)
  - https://healthymale.org.au/health-article/dangers-mixing-erectile-dysfunction-medicine-and-poppers (poppers + PDE5i)

### `lib/bloodworkPanels.ts` (AI/SERM-related lab interpretation)

#### C2 — Raloxifene risk rated "Low" (FDA boxed warning for DVT/PE)
> *Note: Raloxifene's risk field lives in the compound data (`compounds.ts` / `compoundDetails.ts`), domain ai-serm. Listed here as critical.*
- **Claim in code:** `risk: 'Low'`
- **Correction:** Change Raloxifene risk from **'Low' to 'Medium'**. Raloxifene (Evista) carries an FDA **BOXED WARNING** for increased DVT and pulmonary embolism and is **contraindicated** with active/prior venous thromboembolism. Trial incidence ~1 in 100 over 2.6 yrs (HR ~2.4 vs placebo), peaking in the first 4 months. This is the same boxed-warning clotting class as Tamoxifen, which the codebase **already rates 'Medium'** — so 'Low' is internally inconsistent and understates a safety-critical risk.
  - **Important reasoning correction:** the upgrade is justified on absolute boxed-warning grounds and parity with Tamoxifen — **NOT** because raloxifene is worse than tamoxifen. The head-to-head STAR P-2 trial found raloxifene had **FEWER** thromboembolic events than tamoxifen (RR ~0.70–0.80, significant).
  - **Also fix:** the `sideEffects` line in `compoundDetails.ts` ("Higher DVT/PE risk than tamoxifen") is factually backwards. Reword to: *"Significant DVT/PE risk (FDA boxed warning); lower than tamoxifen but still contraindicated with any clotting history."*
- **Sources:**
  - https://dailymed.nlm.nih.gov/dailymed/fda/fdaDrugXsl.cfm?setid=c9b60ef1-c88b-4363-9a28-5854b7ff8a50&type=display (DailyMed raloxifene boxed warning)
  - https://www.accessdata.fda.gov/drugsatfda_docs/label/2018/020815s034lbl.pdf (FDA Evista label, 2018)
  - https://pubmed.ncbi.nlm.nih.gov/16754727/ (STAR P-2, Vogel JAMA 2006 — TE events RR 0.70)
  - https://pubmed.ncbi.nlm.nih.gov/20404000/ (STAR P-2 update, Cancer Prev Res 2010 — RR 0.75)
  - https://www.healio.com/news/hematology-oncology/20120331/star-p-2-raloxifene-as-effective-as-tamoxifin-but-with-fewer-side-effects

### Protocol / Community Templates

#### C3 — Cardarine (GW-501516) listed in a dosing protocol template
- **Claim in code:** `Cardarine (GW-501516), dose: '10mg', freq: 'Daily'`
- **Correction:** Cardarine should **not appear in any dosing protocol template**. The "10 mg daily" figure **is real** (Phase 2 RCT, Olson EJ et al., Arterioscler Thromb Vasc Biol 2012;32:2289-94, PMID 22814748, 2.5/5/10 mg/day × 12 wk in 268 subjects) — so the issue is **not** "unverifiable dosing" but the **medical inappropriateness of presenting any dose at all**. GSK abandoned clinical development in 2007 after 2-year rodent carcinogenicity studies showed tumors across multiple organ systems; never approved for human use anywhere; on the WADA Prohibited List since 2009; WADA issued a rare public safety warning that clinical approval "has not, and will not be given for this substance." USADA: "not safe to use."
  - **Fix:** Remove from any protocol template, or (if shown at all) display only as a non-actionable safety/education entry with an explicit "abandoned for cancer risk, no approved human use, WADA-banned" warning and **NO recommended dose**, because listing a dose implies endorsement.
- **Sources:**
  - https://en.wikipedia.org/wiki/GW501516
  - https://pubmed.ncbi.nlm.nih.gov/22814748/ (Olson 2012 Phase 2 RCT)
  - https://www.ahajournals.org/doi/10.1161/atvbaha.112.247890
  - https://www.usada.org/spirit-of-sport/what-should-athletes-know-gw1516/
  - https://www.drugs.com/wada/s4-hormone-and-metabolic-modulators.html

### `lib/compounds.ts` (SARM dosing)

#### C4 — SR9009 (Stenabolic): oral dosing regimen has no clinical basis
- **Claim in code:** `20-40 mg oral split into 4 doses throughout the day (very short half-life)`
- **Correction:** SR9009 is an investigational REV-ERB agonist with **no human PK, efficacy, or safety data** — never studied in humans by any route. The "20–40 mg oral, 4×/day" regimen has no clinical basis. In mice oral bioavailability is only **~2.2%** (vs ~100% by injection), IV t½ ~0.55 h, high clearance; developers (Burris/Scripps) noted the pyrrole series needs "high dosing to achieve meaningful exposure in vivo." **All** foundational efficacy data (Solt et al., Nature 2012) used **100 mg/kg intraperitoneal injection** twice daily in mice, not oral dosing. The short-half-life note is technically correct, but the oral mg figures are unsupported and misleading: most orally ingested SR9009 is not absorbed in the only species studied.
  - **Fix:** Do not present a specific oral therapeutic regimen. At minimum state this is an unapproved research chemical with no validated human dosing and near-zero oral bioavailability in animal models.
- **Sources:**
  - https://pmc.ncbi.nlm.nih.gov/articles/PMC4347663/ (Optimized REV-ERBα probes — oral F=2.2%, IV t½ ~0.55 h)
  - https://pubmed.ncbi.nlm.nih.gov/22460951/ (Solt et al., Nature 2012 — 100 mg/kg i.p. b.i.d. in mice)
  - https://www.nature.com/articles/nature11030
  - https://peptideinsight.com/en/peptides/sr9009

---

## Major — Factual Errors

Grouped by file.

### `lib/compounds.ts` (risk ratings, mechanisms, dosing, benefits)

#### M1 — LL-37 risk rated "Medium" (should be "High")
- **Claim:** `risk: 'Medium'`
- **Correction:** Change to **'High'**. LL-37 (human cathelicidin) is a validated autoantigen in psoriasis and SLE and contributes to RA and atherosclerosis (complexes with self-DNA → TLR9 on plasmacytoid dendritic cells → type I interferon cascade → loss of tolerance; SLE/psoriasis patients form anti-LL-37 autoantibodies). It is also **protumorigenic** in several tissues (ovarian, lung, breast, prostate, melanoma, skin SCC). Not FDA-approved for any indication; no controlled human subcutaneous safety data (human evidence is largely topical/wound plus one small oral COVID safety study); was on the FDA 503A Category 2 "significant safety risks" list (removed April 2026 only because nominations were withdrawn, **not** because deemed safe; PCAC review ~Feb 2027). The existing `sideEffects` note ("can worsen autoimmunity in susceptible users") is correct and is internally inconsistent with a "Medium" rating.
  - **Fix:** 'High' + explicit caution against use in anyone with autoimmune disease or active/prior malignancy.
- **Sources:**
  - https://pmc.ncbi.nlm.nih.gov/articles/PMC3836506/ (LL-37 in inflammation/autoimmunity)
  - https://pmc.ncbi.nlm.nih.gov/articles/PMC7565865/ (Immunomodulatory role, Vaccines 2020)
  - https://www.frontiersin.org/journals/immunology/articles/10.3389/fimmu.2018.01936/full (anti-LL37 antibodies in PsA)
  - https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4713713/ (LL-37 in cancer)
  - https://pmc.ncbi.nlm.nih.gov/articles/PMC6531301/ (LL-37 promotes lung cancer)
  - https://www.fda.gov/drugs/human-drug-compounding/certain-bulk-drug-substances-use-compounding-may-present-significant-safety-risks
  - https://www.frierlevitt.com/articles/fda-peptides-do-not-compound-list-update-2026/

#### M2 — MK-677 (Ibutamoren): GH pulse mechanism stated backwards
- **Claim:** `Does NOT increase the number of GH pulses per day — it amplifies the strength of each natural pulse`
- **Correction:** This is **backwards**. In the key controlled human trial (Copinschi/Chapman et al., JCEM 1996;81(8):2776-82, PMID 8768828; 9 healthy young men, placebo vs 5/25 mg × 7 days, 24-h GH q15min), MK-677 **increased GH pulse FREQUENCY**, "primarily because of an increase in the number of low amplitude pulses," while total amounts secreted were similar (no rise in total 24-h GH). It adds more low-amplitude pulses rather than amplifying each existing pulse.
  - **Accurate wording:** "MK-677 increases the frequency of GH pulses (largely by adding low-amplitude pulses) while preserving the natural pulsatile/circadian pattern; net 24-h IGF-1 rises. It does not work by amplifying the strength of each natural pulse."
  - **Caveat:** human data but limited (small n, young men, total GH unchanged in that study despite IGF-1 rising). Avoid the "increases BOTH frequency and amplitude" framing — the amplitude claim traces mostly to single-dose/older-adult or marketing sources.
- **Sources:**
  - https://pubmed.ncbi.nlm.nih.gov/8768828/
  - https://academic.oup.com/jcem/article/81/8/2776/2875610
  - https://examine.com/other/ibutamoren/
  - https://en.wikipedia.org/wiki/Ibutamoren

#### M3 — S23: HPTA-shutdown reversibility stated as fact (human data does not exist)
- **Claim:** `induces full, reversible HPTA shutdown`
- **Correction:** S23 is strongly HPTA-suppressive: the only published efficacy study (Jones et al., Endocrinology 2009, in **rats**) showed suppressed LH/FSH and complete azoospermia. "Reversible" is supported **only by animal data** — fertility recovered ~100 days after stopping, and that protocol required **co-administered estradiol benzoate**, not S23 alone. S23 has **never had a human clinical trial**, so reversibility in humans is **UNKNOWN**, not fact.
  - **Recommended wording:** "S23 strongly suppresses LH, FSH and spermatogenesis (potent HPTA suppression). Reversibility shown only in rats (with estradiol co-treatment, recovery ~100 days); no human data, so human reversibility is unknown. Plan a recovery/PCT protocol and seek medical guidance."
- **Sources:**
  - https://pubmed.ncbi.nlm.nih.gov/18772237/ (Jones et al., Endocrinology 2009)
  - https://academic.oup.com/endo/article-abstract/150/1/385/2455919
  - https://en.wikipedia.org/wiki/S-23_(drug)

#### M4 — ACP-105: "cleaner lipid profile than older SARMs" is unsupported and misleading
- **Claim:** `benefits: Cleaner lipid profile than older SARMs (early reports)`
- **Correction:** Unsupported. ACP-105 has **no human data of any kind**; it never advanced past preclinical (Acadia, ~2006). The only original research (Bradley et al., FASEB J 2008, in vitro/castrated-rat) measured muscle/bone/prostate selectivity and LH suppression — **it did NOT measure lipids/HDL/LDL/cholesterol**. A 2025 ADME/tox paper (PMC12534238) confirms data is "almost exclusively from experimental studies in animals and in vitro models." The claim is not even an extrapolation from animal lipid data (none exists) — it is a purely anecdotal/vendor assertion. Worse, reputable secondary discussion points the **other way**: like other SARMs, ACP-105 is reported to **suppress HDL**.
  - **Fix:** Remove as a "benefit." If lipids are mentioned: "No human data on lipid effects. ACP-105 is an unapproved research chemical that never reached human trials; like other SARMs it is reported to lower HDL. Any 'cleaner lipid profile' claim is anecdotal and unverified."
- **Sources:**
  - https://pmc.ncbi.nlm.nih.gov/articles/PMC12534238/ (Negreira 2025 — no clinical/human data)
  - https://faseb.onlinelibrary.wiley.com/doi/abs/10.1096/fasebj.22.2_supplement.670 (Bradley 2008 — no lipid endpoints)
  - https://ir.acadia-pharm.com/news-releases/news-release-details/acadia-pharmaceuticals-present-preclinical-data-acp-104-acp-105
  - https://www.bestpricenutrition.com/blog/what-is-acp105/ (ACP-105 may suppress HDL)

#### M5 — Cardarine (GW-501516): risk caveat understates carcinogenicity legitimacy
- **Claim:** `Animal carcinogenicity at supra-physiologic, long-duration doses (~3x human equivalents for 2 years) — debated relevance to short bodybuilding cycles`
- **Correction:** Misleading on two counts. (1) "2 years" is the standard 104-week rodent lifetime carcinogenicity bioassay duration, not a meaningful distinguishing caveat. (2) "~3x human equivalents" is poorly supported: tumors (liver, stomach, tongue, skin, bladder, ovaries, uterus, testes) developed **dose-dependently across ~3–100 mg/kg/day and appeared at the LOWEST tested dose**, so there is no clean no-effect threshold establishing a "safe" margin; the lowest carcinogenic rat dose scales to roughly the same order of magnitude as a 10–20 mg/day bodybuilding dose. "Debated relevance" overstates legitimacy: GSK halted development in 2007 over the cancer signal; WADA says approval "has not, and will not be given"; USADA says it causes cancer and is "not safe to use." **No human safety data of any duration exists.**
  - **Recommended framing:** "Animal studies showed dose-dependent cancers in multiple organs across the full tested dose range, with no established safe threshold. GSK halted development over cancer risk; WADA bans it and states approval will never be granted. Human safety at any dose or cycle length is unproven, not merely 'debated.'"
  - **Nuance:** the mechanism IS reasonably characterized (PPARδ-driven tumorigenic angiogenic/survival pathways) — do not say it was "never fully elucidated."
- **Sources:**
  - https://en.wikipedia.org/wiki/GW501516
  - https://www.usada.org/spirit-of-sport/what-should-athletes-know-gw1516/
  - https://www.wada-ama.org/en/news/wada-issues-alert-gw501516
  - https://www.semanticscholar.org/paper/Mouse-carcinogenicity-study-with-gw501516,-a-ppar-Newsholme-Dunsford/77ac2e3c69e57ca6062d4a8379ca8522eac9fbe6
  - https://pmc.ncbi.nlm.nih.gov/articles/PMC3026990/

### `lib/compoundDetails.ts` (benefits, half-lives)

#### M6 — Raloxifene benefits: overstates breast antagonism and "where tamoxifen has failed"
- **Claim:** `Strong estrogen receptor antagonism specifically in breast tissue — useful for established gynecomastia where tamoxifen has failed.`
- **Correction:** Mechanism half is fine (SERM, ER antagonist in breast/uterus, agonist in bone/lipid). But the rest overstates on three counts:
  1. **"Strong"** — raloxifene is **not** a stronger breast antagonist than tamoxifen; in STAR it was only ~78% as effective at preventing non-invasive breast cancer and is generally second-choice.
  2. **"Established gynecomastia"** — long-standing gynecomastia (>1–2 yr) undergoes fibrosis/hyalinization and is refractory to all SERMs; surgery is definitive. The only meaningful efficacy data is a single small retrospective chart review of **pubertal** gynecomastia (Lawrence 2004, ~25 patients; 86% vs 41% achieved >50% reduction), and the 2022 systematic review flags "insufficient high-quality evidence."
  3. **"Where tamoxifen has failed"** — not merely unsupported but **contradicted**: no trial tested raloxifene as salvage after tamoxifen, and the two are **cross-resistant** preclinically (basis for "raloxifene not recommended after tamoxifen failure").
  - **Suggested rewrite:** "Estrogen-receptor antagonist in breast tissue (a SERM, like tamoxifen). One small retrospective study in pubertal gynecomastia found raloxifene reduced breast tissue more than tamoxifen, but evidence is limited and tamoxifen remains first-line. There is no evidence raloxifene helps where tamoxifen has failed — the two are pharmacologically cross-resistant — and long-standing/fibrotic gynecomastia generally responds to neither and requires surgery."
- **Sources:**
  - https://pubmed.ncbi.nlm.nih.gov/15238910/ (Lawrence 2004)
  - https://www.frontiersin.org/journals/pediatrics/articles/10.3389/fped.2022.978311/full (2022 systematic review)
  - https://pmc.ncbi.nlm.nih.gov/articles/PMC9663914/
  - https://www.cancernetwork.com/view/raloxifene-not-recommended-after-tamoxifen-failure
  - https://en.wikipedia.org/wiki/Raloxifene
  - https://academic.oup.com/oncolo/article/5/5/388/6386072

#### M7 — Progesterone half-life: route mismatch (oral entry shows ~5 min IV/endogenous figure)
- **Claim:** route `'oral'` paired with `hl: '~5min'`
- **Correction:** ~5 min is the **IV/endogenous** circulating half-life (distribution t½ ~4–8 min, terminal ~20–22 min), **not** the oral formulation's half-life. For **oral micronized progesterone** (Prometrium), the FDA label reports Tmax ~3 h and an elimination half-life on the order of **hours**: commonly cited ~16–18 h (older immunoassay) or ~4.6–5.2 h fasted / ~10 h with food (HPLC-MS/MS).
  - **Fix:** Set `hl` to a route-appropriate value (e.g. `'~16-18h'` as conventional upper bound, or `'~5h'` fasted), or relabel the route to clarify that ~5 min refers to IV/endogenous. As written, it understates the oral half-life by 2–3 orders of magnitude and misrepresents once-daily/nightly oral dosing.
- **Sources:**
  - https://en.wikipedia.org/wiki/Pharmacokinetics_of_progesterone
  - https://www.accessdata.fda.gov/drugsatfda_docs/label/2011/019781s017,020843s011lbl.pdf
  - https://www.accessdata.fda.gov/drugsatfda_docs/label/2024/019781s025lbl.pdf
  - https://pmc.ncbi.nlm.nih.gov/articles/PMC8527984/

### `lib/pk.ts` (pharmacokinetics)

#### M8 — Testosterone Suspension half-life "~1d" is wrong
- **Claim:** `Testosterone Suspension, cat: 'steroid', cls: 'Androgen', hl: '~1d'`
- **Correction:** Suspension is aqueous, **unesterified** testosterone ("base") — no ester to slow release. Molecular/terminal elimination half-life is very short (~10 min IV; literature 10–100 min). The **practical injectable** half-life (depot absorption) is ~2–4 h, which is why it needs at least daily (often multiple daily) injections. Some sources report longer/variable duration (parenteral "duration of action" tables ~2–3 days; equine PK median terminal ~39 h due to variable secondary absorption), so the value is genuinely variable.
  - **Fix:** Use `'~2-4h (daily+)'` rather than `'~1d'`.
- **Sources:**
  - https://en.wikipedia.org/wiki/Pharmacokinetics_of_testosterone
  - https://pmc.ncbi.nlm.nih.gov/articles/PMC5182226/
  - https://pubmed.ncbi.nlm.nih.gov/21366623/
  - https://go.drugbank.com/drugs/DB00624 (t½ ~10–100 min)

### `lib/interactions.ts` (interaction rules / severity)

#### M9 — Trenbolone cardiovascular strain rated "medium" (should be "high")
- **Claim:** `Trenbolone — cardiovascular strain [severity: medium]`
- **Correction:** Should be **'high'**. A 2025 structured review of 23 human case reports found cardiovascular complications the most frequent serious adverse effect of trenbolone (heart failure, LVH, dilated cardiomyopathy, MI, coronary stenosis, pulmonary edema, ischemic stroke). Forensic/autopsy series show LVH plus widespread myocardial fibrosis driving fatal arrhythmias/SCD even without coronary disease. Baggish (Circulation 2017) showed AAS users have reduced LV systolic (LVEF 52% vs 63%) and diastolic function, largely irreversible and dose/duration-dependent.
  - **Caveat:** never approved for human use; evidence is case reports + class-level controlled AAS studies, with strong mechanistic plausibility (high AR potency + progesterone/glucocorticoid agonism → RAAS/aldosterone-mediated fibrosis). **Do not assert a specific ">8-week" threshold** (no source establishes that cutoff); frame as dose/duration-dependent.
- **Sources:**
  - https://files.sdiarticle5.com/wp-content/uploads/2025/02/Revised-ms_CA_130026_v1.pdf
  - https://www.frontiersin.org/journals/cardiovascular-medicine/articles/10.3389/fcvm.2025.1585205/full
  - https://www.ahajournals.org/doi/10.1161/circulationaha.116.026945 (Baggish 2017)
  - https://pmc.ncbi.nlm.nih.gov/articles/PMC5614517/
  - https://en.wikipedia.org/wiki/Trenbolone

#### M10 — Missing rule: T3 cardiac monitoring (FDA boxed warning interaction)
- **Claim:** `T3 — protein turnover [severity: low]. T3 burns through muscle as readily as fat in a deficit. Always run with AAS or test base.`
- **Correction:** Keep the existing line (it is correct: at supraphysiologic doses T3 drives muscle proteolysis alongside lipolysis, and an androgen base blunts catabolism). The **gap is cardiac safety**. FDA-labeled adverse reactions include tachycardia, arrhythmias (AF most common), raised pulse/BP, angina, MI, cardiac arrest; the **FDA Boxed Warning** states large doses "may produce serious or even life-threatening manifestations of toxicity, particularly when given in association with **sympathomimetic amines**" — directly relevant because cutting stacks pair T3 with clenbuterol/ephedrine/stimulants. **This stimulant-combination warning is the single most important T3 safety point.**
  - **Suggested addition:** "Cardiac risk: T3 raises HR, contractility and myocardial O₂ demand; sustained TSH suppression raises AF risk. Danger amplified when stacked with stimulants/sympathomimetics (clenbuterol, ephedrine) — an FDA Boxed-Warning interaction. Keep doses low (medical maintenance 25–75 mcg/day), monitor resting HR, watch for palpitations/chest pain, avoid with arrhythmia/uncontrolled hypertension/cardiac history. Do not stop abruptly from a high dose; taper down."
  - **Corrections to prior framing:** ">100 mcg causes AF in young people" is overstated (a single ~52 mcg dose caused no acute HR/BP change in healthy volunteers; 2025 meta-analysis found no increased AF at therapeutic doses, RR 1.10 CI 0.74–1.63). AF is driven by sustained hyperthyroid state, not a specific mg number. Taper rate ("25 mcg per 2–3 days") is community harm-reduction, not validated dosing.
- **Sources:**
  - https://www.accessdata.fda.gov/drugsatfda_docs/label/2018/010379s054lbl.pdf (Liothyronine boxed warning)
  - https://dailymed.nlm.nih.gov/dailymed/fda/fdaDrugXsl.cfm?setid=38ef3766-bb9a-402e-9e4a-ad8bb5b26e4c
  - https://academic.oup.com/jcem/article/110/11/3278/8227161 (2025 meta-analysis)
  - https://pmc.ncbi.nlm.nih.gov/articles/PMC8919711/
  - https://www.ncbi.nlm.nih.gov/pmc/articles/PMC1431605/

#### M11 — Missing rule: AI over-suppression of estrogen (no stack-analyzer rule)
- **Claim:** No interaction rule for E2 over-suppression.
- **Correction:** The danger is real: crashing E2 with too much AI causes joint/MSK pain, accelerated BMD loss, libido/erectile/mood decline, and is associated with sharply increased mortality at very low E2. Jankowska (JAMA 2009, n=501) found a U-shaped curve; lowest E2 quintile (<12.9 pg/mL) HR 4.17 (CI 2.33–7.45) for death. Burnett-Bowie (JCEM 2009): anastrozole dropping E2 15→12 pg/mL caused significant spine BMD decline. Finkelstein (NEJM 2013): E2 independently drives libido/body composition; symptoms emerge below ~20 pg/mL. Target ~20–30 pg/mL on sensitive assay; <~15 pg/mL is the symptomatic danger zone.
  - **Important correction:** the app is **not entirely silent** — `compoundDetails.ts` already warns ("Joint pain if E2 crashed", "Mood/libido tank with low E2", anastrozole "Easy to crash E2…"), `compounds.ts` AI mechanism text says "easy to crash E2 if overdone", and `bloodworkPanels.ts` line ~190 has a low-E2 interpretation note. **The real gaps:** (1) `interactions.ts` has NO stack-analyzer rule for AI over-suppression (only the two HIGH-E2 rules `test_no_ai_awareness` and "No AI/SERM in stack"); (2) the bloodwork E2 marker (line ~36) only has a high alert, no low-E2 alert.
  - **Fix:** Add an `interactions.ts` rule firing when an AI is in the stack (and ideally when labs E2 <15–20 pg/mL): "AI crashes estrogen as easily as it controls it. If E2 <15–20 pg/mL or you have joint pain/low libido/low mood, reduce or hold the AI. Dose to bloodwork, not prophylactically." Add a low-E2 alert to the bloodwork panel. Mirrors the existing lab-driven `aas_lipids` rule.
- **Sources:**
  - https://jamanetwork.com/journals/jama/fullarticle/183891 (Jankowska JAMA 2009)
  - https://pmc.ncbi.nlm.nih.gov/articles/PMC2795655/ (Burnett-Bowie JCEM 2009)
  - https://pmc.ncbi.nlm.nih.gov/articles/PMC3143915/ (de Ronde & de Jong)
  - https://pmc.ncbi.nlm.nih.gov/articles/PMC6341375/ (estrogen + musculoskeletal injury risk)
  - Finkelstein et al., NEJM 2013, DOI:10.1056/NEJMoa1206168

### `lib/bloodworkPanels.ts` (lab reference ranges)

#### M12 — Hemoglobin range is male-only, applied unisex
- **Claim:** `{ id: 'hgb', name: 'Hemoglobin', unit: 'g/dL', range: [13.5, 17.5] }`
- **Correction:** [13.5, 17.5] is a **male** reference range (matches American Red Cross adult male). Not unisex, not valid for women. Adult female Hgb is roughly **12.0–15.5 g/dL** — note all major sources put the female upper bound near 15.0–15.5, **not** 16.0. Consequences for women: (a) androgen-driven erythrocytosis could read "normal" (female ceiling ~15.0–15.5 is well below coded 17.5); (b) 13.5 is flagged as the bottom of normal but is mid-normal for a female.
  - **Fix:** Store sex-specific ranges keyed off profile sex (male 13.5–17.5, female 12.0–15.5), or annotate as male-default. **Same male-only issue affects adjacent CBC markers Hematocrit [38.3, 48.6] and RBC [4.5, 5.9]** — fix panel-wide, not one line.
  - **Severity rationale:** major not critical — panel is TRT/anabolic-oriented (mostly male users); failure mode is a missed/false screening flag, not an acute dosing error.
- **Sources:**
  - https://www.mayoclinic.org/diseases-conditions/iron-deficiency-anemia/diagnosis-treatment/drc-20355040
  - https://www.ncbi.nlm.nih.gov/books/NBK604207/
  - https://my.clevelandclinic.org/health/symptoms/17705-low-hemoglobin
  - https://www.redcrossblood.org/donate-blood/dlp/hematocrit.html

#### M13 — Free Testosterone range is male-only + likely 244→224 typo
- **Claim:** `{ id: 'ft', name: 'Free Testosterone', unit: 'pg/mL', range: [47, 244], priority: true }`
- **Correction:** [47, 244] is an adult-**male**-only interval (closely matches Quest's direct-assay male range 46.0–224.0; **244 appears to be a digit transposition of 224**). Free T is strongly sex-dimorphic; no female range exists. Adult females run ~**0.1–6.4 pg/mL** (~40–50× lower), so any female user with normal free T would be falsely flagged as severely deficient.
  - **Fix:** Stratify by sex (male ~46–224 pg/mL, female ~0.1–6.4 pg/mL) and correct 244→224. Same missing-female-range pattern affects total T, E2, LH, FSH (all male-only). Lab ranges are method-dependent — ideally cite assay/source.
- **Sources:**
  - https://www.labcorp.com/tests/143255/testosterone-free-and-weakly-bound
  - https://onlinelibrary.wiley.com/doi/10.1111/andr.13310
  - https://www.optimaldx.com/research-blog/hormone-biomarkers-free-testosterone-in-women
  - https://nordx.testcatalog.org/show/TESF-18944-Q

---

## Minor / Evidence Overstatement

Terser. Grouped by domain. These were single-pass and **not independently re-verified**.

### Peptides (A & B)
- **BPC-157** (mechanism): systemic dopamine modulation claim exceeds evidence; mostly animal (Russian rat) data. NO modulation is better supported. — PMID 20346694; 31506434
- **TB-500** (class): "Thymosin β4 frag" is ambiguous; it is the synthetic Thymosin β4 fragment (aa 2-17), not the full 43-aa parent. Use "Synthetic Thymosin β4 fragment (2-17)". — PMID 19660482
- **GHRP-6** (half-life): "~30min" overstates; literature ~15–20 min (likely conflates GH-pulse duration with peptide half-life). — PMID 9090894
- **Ipamorelin** (benefits): "No appetite stimulation" too absolute; use "Significantly less appetite stimulation than GHRP-6". — PMID 10396750
- **Hexarelin** (sideEffects): "loses effect within 2-3 weeks" overly deterministic; "Rapid tachyphylaxis possible; many protocols limit to 2-3 week cycles." — PMID 8933013
- **Melanotan II** (sideEffects): nausea/dizziness/flushing "universal" → "most users experience". — PMC3114649
- **Epithalon** (studies): empty `studies[]` despite anti-aging claims; add citations or soften. — PMID 15919209
- **MOTS-c** (studies): empty `studies[]` despite AMPK/metabolic claims; cite e.g. Zhang 2018. — PMID 29848704
- **SS-31** (studies): empty `studies[]` despite Phase 2 (elamipretide/Barth) trial data; cite Karaa 2017–2020. — PMID 28275107; 31431476
- **Cagrilintide** (studies): empty `studies[]` despite CagriSema claims; cite Phase 3 data. — PMID 35859464

### SARMs
- **RAD-140** (half-life): "~16h" likely low; PK data ~18–24 h. — PubChem RAD140; Radius Health Phase 1

### Steroids (A & B)
- **Sustanon 250** (dosing): "250mg every 2-3 weeks" reflects original label; modern clinics favor weekly (125mg) for stability. Note current statement may mislead as modern standard. — PMID 11701431; Endocrine Society 2018
- **Trenbolone Acetate** (mechanism): "~5x testosterone" AR binding is the low end; reported 3–10x by assay. State "3–5x" with assay-variability note. — PMID 6281254
- **Testosterone Cypionate** (dosing): "advanced 600-1000 mg/wk" normalizes dangerous dosing; reframe doses >600 mg/wk as carrying significantly elevated CV/thromboembolic risk. — PMID 25181457; PMC3762624
- **Equipoise (Boldenone)** (benefits): "Significant appetite increase" — qualify as anecdotal; mechanism not established in peer-reviewed literature.
- **Halotestin** (benefits): "Used by world-record holders pre-meet" — anecdotal/unverifiable; soften to "reportedly used" or remove.

### GLP-1
- **Tirzepatide** (benefits): "~22.5% at 15 mg (SURMOUNT-1)" → SURMOUNT-1 (Jastreboff, NEJM 2022) showed **20.9%** at 15 mg vs 3.1% placebo over 72 wk. — NEJM 2022; NCT04657966

### AI / SERM
- **Tamoxifen** (half-life): "~7d" is the effective half-life (active metabolites + enterohepatic recirculation at steady-state); serum is 12–26 h. Clarify or it misleads. — PubChem; NBK482171
- **Enclomiphene** (studies): empty `studies[]` but mechanism references a 2014 BJU Int trial; internally inconsistent — add study or remove prose reference. — compoundDetails.ts line 653-654

### FGFR3 (oncology)
- **Pemigatinib** (half-life): "~15h" upper-end; most label/clinical data cite ~8–10 h. — FDA label 761227
- **Infigratinib** (dosing): "125 mg daily" incomplete; FDA approves 100 or 125 mg by tolerability, with frequent dose reduction to 100 mg for hyperphosphatemia. — FDA label 761181

### Hormones
- **Liothyronine (T3)** (half-life): "~1d" too low; ~2.5 days (range 1.5–3). — Wikipedia/Liothyronine; NBK57907

### Vitamins
- **Boron** (sideEffects): "toxicity >30mg" — UL is **20 mg/day** (NIH ODS), not 30; add reproductive/developmental rationale (animal-data basis). No adverse effects documented from food/water; acute toxicity is gram-level boric acid/borax. Prior agent's ">10-20 mg" overstates risk. — NIH ODS Boron; NBK222322
- **Folate (Methylated)** (half-life): "~3h" is serum only; intracellular/tissue half-life 10–20 days — "~3h" is clinically misleading. — NBK441923; OSU LPI
- **Magnesium Glycinate** (mechanism): "~600 enzymes" — varies by source (300–700+); approximation. — OSU LPI; PMC3414488
- **Zinc Picolinate** (mechanism): "~300 enzymes" — approximate (200–300+). — OSU LPI; PMC5733841

### Supplements (A & B)
- **TUDCA** (benefits): "reduces liver enzyme elevation on orals" — directionally sound but overstates directness. Genuinely hepatoprotective bile acid (ER-stress chaperone; Mrp2/ABCB11 bile flow); RCTs in liver-disease populations lower transaminases. But NO trials in healthy 17-α-alkylated-steroid users; AAS-injury case data uses UDCA (parent), and AAS hepatotoxicity is predominantly **cholestatic** (high bilirubin, modest ALT/AST), so the plausible benefit is on bile flow/bilirubin more than transaminases. Suggested: "May support liver/bile flow during oral cycles (hepatoprotective bile acid). Clinical proof in steroid users is lacking; evidence comes from liver-disease studies and the related drug UDCA; use is not medically established." — PMC6952947; PMID 23592128; PMC9426951
- **Berberine** (interaction): "Strongly inhibits CYP3A4" overstates in vivo effect. Human probe study (Guo 2012): midazolam AUC +40% (~1.4×) = **weak-to-at-most-moderate** CYP3A4 inhibitor. Strongest effect is **CYP2D6** (~9×); CYP2C9 ~2×; also a P-gp substrate/inhibitor. Real concern: cyclosporine trough +89% (Wu 2005) — caution with narrow-TI CYP3A4 substrates and CYP3A4-metabolized statins. Listing only CYP3A4 understates the profile. — PMC4898966; PMID 16133554
- **NR (Nicotinamide Riboside)** (mechanism): "avoids the flushing reaction of high-dose niacin" is misplaced — NR is not niacin and doesn't activate GPR109A; both NR and NMN avoid niacin flush. Compare on bioavailability/NAD+ kinetics. — PMID 28160683
- **Alpha GPC** (sideEffects): "cardiovascular concerns at chronic high doses" — vague/unsupported; no peer-reviewed CV toxicity at 300–1200 mg/day. Reference or remove. — examine.com/alpha-gpc
- **Inositol (Myo)** (dosing): "Anxiety: 12-18 g/day" is research-level; add warning that GI distress is likely and this is not standard supplementation. — PMID 12110006
- **L-Carnitine** (sideEffects): "TMAO elevation and CV risk" conflates confirmed TMAO elevation with the **debated/unproven** TMAO→CVD causal link; distinguish correlation from causation. — Nature 12454; PMID 33577773

### Interactions
- **Missing: Stimulants + AAS CV stacking** — CONFIRMED but **overstated by prior agent (major → minor)**. No rule combines a stimulant with AAS for additive BP/HR load. Component facts sound (modafinil sympathomimetic: Hartley 2005 +9.2 bpm HR, +7.3 SBP; AAS/tren raise BP). But: additivity is inferential (no human study of the combo); the only formal flag is a minor PK CYP note (modafinil + testosterone); the **only trackable stimulant** is Modafinil (id 216) — no caffeine/pre-workout/clen/ephedrine entries; and `tren_cardio` + Test+Tren concern + existing `modafinil_caffeine` rule partly cover it. **Fix (low priority):** add a "Watch/Note" rule matching Modafinil/Armodafinil AND a high-androgen AAS (Trenbolone, Masteron, testosterone) noting pressor effect stacks on AAS-elevated baseline BP/HR. — AHA 0000158267; CHEST S0012-3692(16)46437-8; FDA Provigil label
- **AAS on low HDL** (severity): "high" may be overstated if baseline HDL is 35–39 with no other CV risk factors; rule is overly broad — risk-stratify on comorbidities (hypertension, smoking, obesity, age). — PMID 28270259; 12540246

### Bloodwork
- **Creatinine (crt)** (labRange): [0.7, 1.3] is a valid adult-**male** range but applied unisex; female upper bound is ~0.95–1.1 (not 1.2). Add female range (~0.6–1.1) / label sex-specific. Minor (male-heavy user base, value correct for primary user). — MedlinePlus 003475; Mayo 48216; Medscape 2054342
- **Vitamin D (vd)** (labRange): upper limit 100 ng/mL overstated as "safe" for routine use; consensus <20 deficient / 20-29 insufficient / 30-100 sufficient / >100 at-risk; optimal therapeutic ~30–60. — NBK567734; NAP vitamin-D DRI
- **Reverse T3 (rt3)** (labRange): [8, 25] — lower bound 8 slightly below common ~9.2 ng/dL (LabCorp 9.2–24.4); minor lab variation. — LabCorp 12211; NBK519507

### PK
- **Testosterone Propionate** (half-life): "~2d" is the upper bound of historical data; modern estimate ~0.8–1.2 days (Schürmeyer 1984 as low as 0.8 d). — Schürmeyer 1984; Mooradian 1987

### Nutrition
- **Beer (regular, 12oz) — f316** (macro-to-calorie): individual numbers all **correct** per USDA (153 kcal, 1.6 P, 13 C, 0 F). Defect is internal consistency: the `Food` type (`foods.ts:4-16`) has no alcohol field, so ~14 g ethanol (~98 kcal, >60% of the drink) is invisible to anyone computing calories from macros (P+C+F ≈ 58 kcal). **Fix:** add an optional alcohol-grams field and surface alcohol kcal in macro-to-calorie reconciliation — OR rely on the `cal` field (not summed macros) as source of truth (appears to be the case via independent `GOALS_DEFAULT` cal target). Affects all alcohol entries (f317 light beer, f318 red wine, spirits). Major-tier data-modeling gap but total-calorie number is accurate. — NIAAA standard drink; USDA FDC; FatSecret
- **Fiber guideline — demographics.ts** (dosing): comment "14g per 1000 kcal (USDA)" (line 59) misattributes to USDA. USDA DRI is **14g per 2000 kcal (= 7g/1000)**. The implemented 14g/1000 kcal is an aggressive sports-nutrition guideline (NASM/ISSN, ~8–15 g/1000), not USDA baseline. Fix the comment/attribution. — NASEM 2005 DRI; Helms 2014 JISSN
- **Semaglutide** (dosing, templates): both protocol and community templates correctly cite 0.25mg start → 2.4mg maintenance; community template omits the 16-week titration count. **Note for safety:** GLP-1 escalation must follow the 4-week steps (0.25→0.5→1→1.5→2→2.4 mg) per Wegovy PI; free-form titration risks safety issues. — FDA Wegovy label 215256; novo-pi.com/wegovy.pdf

---

## Methodology & Limitations

**Method.** Each high-severity finding was checked against primary literature and authoritative sources: FDA prescribing information / labels (DailyMed, accessdata.fda.gov), peer-reviewed journals (PubMed/PMC, JAMA, NEJM, Circulation, JCEM, Endocrinology, Nature, FASEB J), regulatory/anti-doping bodies (FDA, WADA, USADA), and reference databases (NIH ODS, MedlinePlus, Mayo Clinic Labs, LabCorp, Quest, DrugBank, PubChem). Each finding records the exact coded claim, the corrected statement, and source URLs. Critical and major findings were grouped by the file in which the data lives so a developer can act directly.

**Limitations.**
1. **Research-peptide and unapproved-SARM evidence is thin.** Many subjects (LL-37, S23, ACP-105, SR9009, Cardarine, MOTS-c, SS-31, Epithalon, Cagrilintide) have little or no controlled human data. A "corrected" entry is still a description of a substance that may be unsafe or unstudied in humans; corrections improve factual accuracy, not safety.
2. **Minor findings were single-pass and NOT independently re-verified.** The 35 minor items (half-life nuances, empty `studies[]` arrays, evidence-overstatement wording, secondary lab-range bounds) should be confirmed before code changes. The critical and major findings were independently re-verified.
3. **Lab reference ranges are method- and population-dependent.** Direct immunoassay vs equilibrium dialysis (free T), and lab-to-lab variation, mean any displayed range should ideally cite its assay/source. The systematic issue across the hormone/CBC panels is **sex-blindness** (male-only ranges applied to all users), not individual wrong numbers.
4. **Scope.** This audit covers factual/dosing/citation accuracy of the data files only. It does not assess UI, the conflict-scanner matching logic beyond noting missing rules, RLS/security, or whether the app's overall medical-disclaimer and consent flow is legally sufficient.
5. **No code was changed.** Every item is a recommendation. The app's own in-product medical disclaimer continues to govern all use; this report is a fact-check, not clinical clearance.
