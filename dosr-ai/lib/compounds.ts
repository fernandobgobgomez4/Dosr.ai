// Compound catalogue — ported verbatim from the web build's LIBRARY,
// CATEGORIES and ROUTES (App.jsx.txt:194+, 612+, 13838). Pure data, no React.

export type RiskLevel = 'Low' | 'Medium' | 'High';

/** A compound's risk only when someone actually rated it (E16, E17); null = unrated, which shows no badge.
 *  The library's own entries are always rated. Before E16, onboarding saved every name typed there as
 *  'Low' with nothing else filled in (cls '', desc '', hl '—', mg, SubQ): that exact shape reads as
 *  unrated, so an unknown compound is never shown as Low. */
export function riskOf(c: { id?: unknown; risk?: unknown; riskSetByUser?: unknown; custom?: boolean; cls?: string; desc?: unknown; hl?: unknown; unit?: string; route?: string }): RiskLevel | null {
  const r = c.risk === 'Low' || c.risk === 'Medium' || c.risk === 'High' ? c.risk : null;
  if (r !== 'Low' || !c.custom) return r;
  if (c.riskSetByUser === true) return r; // picked by hand in the 1.1+ form (E17b)
  if (!c.cls && !c.desc && c.hl === '—' && c.unit === 'mg' && c.route === 'SubQ') return null;
  // Before E16 the add-compound form STARTED at Low, so a custom Low from then may be nobody's choice
  // (E17, Command's call (b)): it reads as unrated. Custom ids are 1000 + Date.now() at creation.
  // Medium and High always show; hiding a Low is the safe direction.
  if (typeof c.id !== 'number' || c.id < FORM_LOW_CUTOFF) return null;
  return r;
}

/** Custom Lows created before this read as unrated unless marked riskSetByUser (E17b, Command 12-15).
 *  The marker lives on this device only: custom_compounds has no column for it, so a cloud pull drops it
 *  (it then hides, the safe direction). The date covers phones still on the old Low-default form until
 *  1.1 is out; a synced marker would need a migration (one boolean column). */
export const FORM_LOW_CUTOFF = 1000 + Date.UTC(2026, 11, 31);

export type Compound = {
  id: number;
  name: string;
  cat: string;
  cls: string;
  hl: string;
  risk: RiskLevel;
  unit: string;
  route: string;
  desc: string;
  mech: string;
  custom?: boolean;
};

export const ROUTES = [
  'SubQ',
  'IM',
  'oral',
  'sublingual',
  'intranasal',
  'transdermal',
  'topical',
  'IV',
];

export type Category = { id: string; l: string; c: string };

export const CATEGORIES: Category[] = [
  { id: 'peptide', l: 'Peptides', c: '#10b981' },
  { id: 'sarm', l: 'SARMs', c: '#a78bfa' },
  { id: 'steroid', l: 'Steroids', c: '#ef4444' },
  { id: 'glp1', l: 'GLP-1s', c: '#22d3ee' },
  { id: 'ai', l: 'AIs / SERMs', c: '#f59e0b' },
  { id: 'prolactin', l: 'Prolactin', c: '#ef4444' },
  { id: 'fgfr3', l: 'FGFR3', c: '#a78bfa' },
  { id: 'hormone', l: 'Hormones', c: '#f59e0b' },
  { id: 'medication', l: 'Medications', c: '#22d3ee' },
  { id: 'vitamin', l: 'Vitamins', c: '#34d399' },
  { id: 'supplement', l: 'Supplements', c: '#22d3ee' },
  { id: 'other', l: 'Other', c: '#71717a' },
];

/** A real half-life to show. Customs and onboarding save an empty one as '—' (lib/pk treats that as none too). */
export const hasHl = (h?: string | null): h is string => !!h && h.trim() !== '' && h.trim() !== '—';

export const LIBRARY: Compound[] = [
  // ── PEPTIDES ──
  { id: 1, name: 'BPC-157', cat: 'peptide', cls: 'Stable peptide', hl: '~4h', risk: 'Low', unit: 'mcg', route: 'SubQ',
    desc: "Body Protection Compound — a 15-amino-acid pentadecapeptide derived from a protective fragment of human gastric juice. Most-studied 'healing peptide' in the community for tendon, ligament, and gut-lining repair, with growing interest in soft-tissue rehab and inflammatory bowel disease research.",
    mech: 'Promotes angiogenesis (new blood-vessel growth in damaged tissue) and accelerates fibroblast migration and collagen synthesis. Modulates the nitric oxide and dopamine systems systemically, which is why effects are seen far beyond the injection site.' },
  { id: 2, name: 'TB-500', cat: 'peptide', cls: 'Thymosin β4 frag', hl: '~48h', risk: 'Low', unit: 'mg', route: 'SubQ',
    desc: 'Synthetic active fragment of thymosin β4 — a naturally occurring 43-amino-acid peptide. Originally researched in cardiovascular wound-healing contexts; now widely used for soft-tissue injury recovery and inflammation reduction.',
    mech: 'Binds and sequesters G-actin, regulating cytoskeletal dynamics so cells can migrate into damaged tissue. Stimulates endothelial cell migration and capillary formation, accelerating repair throughout the body, not just at the injection site.' },
  { id: 3, name: 'Ipamorelin', cat: 'peptide', cls: 'GHRP', hl: '~2h', risk: 'Low', unit: 'mcg', route: 'SubQ',
    desc: "Selective growth-hormone secretagogue developed in the 1990s. Considered the cleanest GHRP because it doesn't significantly elevate cortisol or prolactin like older agents in its class.",
    mech: 'Mimics ghrelin at the GHSR-1a receptor on pituitary somatotrophs, triggering a sharp, pulsatile release of GH. Selectivity for the GH pathway (sparing the HPA axis) is why cortisol and prolactin stay flat — unlike GHRP-2/6.' },
  { id: 4, name: 'CJC-1295 no DAC', cat: 'peptide', cls: 'GHRH analogue', hl: '~30min', risk: 'Low', unit: 'mcg', route: 'SubQ',
    desc: 'Modified GHRH analogue with four amino-acid substitutions for enzymatic stability. Without the Drug Affinity Complex linker it has a short half-life and is dosed multiple times daily, usually paired with a GHRP.',
    mech: 'Binds the GHRH receptor on pituitary somatotrophs and amplifies endogenous GH pulses. Synergizes with GHRPs because the two pathways (GHRH increases pulse amplitude, GHRP increases frequency) hit the same somatotrophs through different routes.' },
  { id: 5, name: 'CJC-1295 DAC', cat: 'peptide', cls: 'GHRH analogue', hl: '~8d', risk: 'Low', unit: 'mcg', route: 'SubQ',
    desc: "Same modified GHRH backbone as no-DAC, conjugated to a Drug Affinity Complex linker that binds serum albumin. Half-life extends to ~8 days, enabling once-weekly dosing but trading off pulsatility for a steady 'bleed'.",
    mech: 'The DAC linker binds albumin so the peptide circulates much longer, creating continuous GHRH receptor stimulation rather than discrete pulses. Sustained signalling raises IGF-1 baseline but may blunt the natural pulse architecture.' },
  { id: 6, name: 'GHRP-2', cat: 'peptide', cls: 'GHRP', hl: '~17min', risk: 'Low', unit: 'mcg', route: 'SubQ',
    desc: 'Older-generation GH-releasing peptide. Stronger raw GH output than Ipamorelin but with significantly more side-channel activation — cortisol, prolactin, and appetite all rise alongside the GH pulse.',
    mech: 'Ghrelin-mimetic agonist at the GHSR-1a receptor. Has notable secondary effects on the HPA axis (cortisol/prolactin) and central appetite circuits, which Ipamorelin spares — making GHRP-2 the harder-edged option in the class.' },
  { id: 7, name: 'GHRP-6', cat: 'peptide', cls: 'GHRP', hl: '~30min', risk: 'Low', unit: 'mcg', route: 'SubQ',
    desc: 'First-generation GHRP, characterised by a strong hunger pang within 30 minutes of dosing. Sometimes useful where appetite has been suppressed (cuts on stims, GLP-1 transitions); a nuisance otherwise.',
    mech: 'Ghrelin-mimetic GHSR-1a agonist. The strong central ghrelin activation drives both the GH pulse and the hallmark appetite spike. Mild cortisol/prolactin bleed accompanies the GH release.' },
  { id: 8, name: 'Sermorelin', cat: 'peptide', cls: 'GHRH analogue', hl: '~12min', risk: 'Low', unit: 'mcg', route: 'SubQ',
    desc: 'Synthetic version of GHRH 1-29 — the natural active fragment of growth-hormone-releasing hormone. FDA-approved for pediatric GH deficiency; off-label adult use is widespread.',
    mech: "Binds the GHRH receptor on pituitary somatotrophs and stimulates natural pulsatile GH release. Because it's the natural fragment, the body's own feedback loops stay intact and tachyphylaxis is uncommon." },
  { id: 9, name: 'Tesamorelin', cat: 'peptide', cls: 'GHRH analogue', hl: '~26min', risk: 'Low', unit: 'mg', route: 'SubQ',
    desc: 'Modified GHRH analogue with extended stability over native GHRH. FDA-approved (Egrifta) for HIV-associated visceral lipodystrophy; one of the most studied GHRH analogues clinically.',
    mech: 'GHRH receptor agonist on the anterior pituitary, driving GH pulses that preferentially reduce visceral adipose tissue. Visceral fat is GH-receptor-rich, hence the targeted body-composition effect rather than uniform fat loss.' },
  { id: 10, name: 'HGH (Somatropin)', cat: 'peptide', cls: 'Growth hormone', hl: '~3h', risk: 'Medium', unit: 'IU', route: 'SubQ',
    desc: 'Recombinant human growth hormone — synthesized via recombinant DNA in E. coli or mammalian cells. Powerful body-composition and recovery effects, but adds water retention and pushes IGF-1 well above physiological range.',
    mech: 'Binds the GH receptor directly throughout the body, bypassing the pituitary feedback loop. Drives lipolysis in adipocytes, protein synthesis in muscle, and IGF-1 production from the liver — IGF-1 mediates most of the downstream growth effects.' },
  { id: 11, name: 'IGF-1 LR3', cat: 'peptide', cls: 'Growth factor', hl: '~20h', risk: 'Medium', unit: 'mcg', route: 'SubQ',
    desc: 'Long-Arg3 IGF-1 — an analogue of insulin-like growth factor 1 with a 13-amino-acid extension at the N-terminus. Bypasses GH signalling and acts directly on IGF-1 receptors with much longer half-life than native IGF-1.',
    mech: 'Binds IGF-1 receptors on muscle, bone, and other tissues directly. The Arg3 substitution prevents binding to IGFBPs, so circulating activity is dramatically higher than native IGF-1 — but this also means hypoglycaemia risk if the dose is mistimed.' },
  { id: 12, name: 'Hexarelin', cat: 'peptide', cls: 'GHRP', hl: '~55min', risk: 'Low', unit: 'mcg', route: 'SubQ',
    desc: 'Most potent of the natural GHRP class. Powerful GH pulses on first dose but rapid tachyphylaxis — the GH response often blunts within 2-3 weeks of continuous use.',
    mech: 'GHSR-1a ghrelin agonist with stronger receptor affinity than other GHRPs. Also has direct cardiac-protective effects independent of GH. Repeated dosing rapidly downregulates the receptor, hence the short usable cycle length.' },
  { id: 13, name: 'PT-141', cat: 'peptide', cls: 'Melanocortin', hl: '~6h', risk: 'Medium', unit: 'mg', route: 'SubQ',
    desc: 'Bremelanotide — synthetic α-melanocyte-stimulating hormone (α-MSH) analogue. FDA-approved (Vyleesi) for hypoactive sexual desire disorder in premenopausal women; widely used off-label across genders.',
    mech: 'Central melanocortin receptor agonist (MC3R, MC4R) — activates pro-sexual neural circuits in the hypothalamus directly, not via the vascular pathway like PDE5 inhibitors. Transient BP increases come from sympathetic activation associated with melanocortin signalling.' },
  { id: 14, name: 'Melanotan II', cat: 'peptide', cls: 'Melanocortin', hl: '~2h', risk: 'Medium', unit: 'mcg', route: 'SubQ',
    desc: 'Non-selective melanocortin receptor agonist. Used for tanning and appetite suppression. Titration is critical — nausea, dizziness, and flushing are universal on early doses.',
    mech: 'Agonist at MC1R (drives melanogenesis in skin for the tan), MC3R and MC4R (libido, appetite suppression, sympathetic tone). The non-selective receptor binding is why side effects are broad — and why pre-existing moles can darken or enlarge.' },
  { id: 290, name: 'Melanotan I', cat: 'peptide', cls: 'Melanocortin', hl: '~1h', risk: 'Medium', unit: 'mcg', route: 'SubQ',
    desc: 'α-melanocyte-stimulating hormone (α-MSH) analogue, more MC1R-selective than Melanotan II. The parent peptide of afamelanotide (Scenesse) — an FDA-approved implant for the rare photosensitivity disorder erythropoietic protoporphyria. Preferred over MT-II for tanning because the tighter MC1R selectivity brings far less of the MC4R-driven nausea, flushing, and libido effect.',
    mech: 'Agonises the melanocortin-1 receptor (MC1R) on melanocytes, stimulating eumelanin synthesis — the same UV-independent tanning pathway as MT-II but with much greater MC1R selectivity, so appetite and sexual-arousal circuits (MC3R/MC4R) are engaged far less. Visible tanning does not confer proportional UV protection, so sunburn risk remains.' },
  { id: 15, name: 'Epithalon', cat: 'peptide', cls: 'Tetrapeptide', hl: '~1h', risk: 'Low', unit: 'mg', route: 'SubQ',
    desc: 'Russian-developed tetrapeptide (Ala-Glu-Asp-Gly) researched by the Khavinson group for longevity and pineal-gland function. Mainstream literature is sparse; Russian gerontology research has shown modest lifespan effects in animal models.',
    mech: 'Activates telomerase activity in somatic cells in vitro, slowing telomere shortening. Restores natural pineal melatonin rhythm and may improve circadian regulation. Most clinical signal comes from Russian gerontology trials, not Western RCTs.' },
  { id: 16, name: 'Selank', cat: 'peptide', cls: 'Anxiolytic', hl: '~1h', risk: 'Low', unit: 'mg', route: 'intranasal',
    desc: 'Heptapeptide derivative of the immunomodulator tuftsin, developed in Russia. Used clinically there for generalised anxiety with a strikingly clean side-effect profile — no sedation, no dependence, no withdrawal.',
    mech: "Modulates GABAergic signalling and enkephalin/serotonin pathways in the brain. Unlike benzodiazepines, it doesn't bind the GABA-A receptor directly — it modulates the surrounding networks, which is why the anxiolysis comes without sedation or dependence." },
  { id: 17, name: 'Semax', cat: 'peptide', cls: 'Nootropic', hl: '~1h', risk: 'Low', unit: 'mg', route: 'intranasal',
    desc: 'Heptapeptide modeled on the 4-10 fragment of ACTH but without the steroidogenic effects. Russian-developed; used clinically there for stroke recovery and cognitive enhancement.',
    mech: "Raises brain-derived neurotrophic factor (BDNF) and modulates dopaminergic and serotonergic signalling. Provides neuroprotection during ischemic events. Intranasal dosing is required because the peptide doesn't survive oral or transdermal routes." },
  { id: 18, name: 'LL-37', cat: 'peptide', cls: 'Antimicrobial', hl: '~2h', risk: 'Medium', unit: 'mcg', route: 'SubQ',
    desc: 'Human cathelicidin — the only one we produce. Researched for chronic infections (Lyme, post-viral) and immune dysregulation; remains investigational, with limited long-term safety data.',
    mech: 'Disrupts microbial membranes via direct insertion and pore formation, with broad activity against bacteria, fungi, and enveloped viruses. Also modulates host immune signalling — bridges innate immunity and inflammation control bidirectionally.' },
  { id: 19, name: 'Thymosin Alpha-1', cat: 'peptide', cls: 'Immunomodulator', hl: '~2h', risk: 'Low', unit: 'mg', route: 'SubQ',
    desc: '28-amino-acid peptide naturally produced by the thymus. Approved in some countries (Zadaxin) for chronic hepatitis B and C; off-label use spans immune dysfunction, post-viral recovery, and adjuvant cancer support.',
    mech: 'Modulates T-cell maturation and function, restoring balanced immune signalling rather than broadly stimulating or suppressing. Affects dendritic cell maturation and natural killer cell activity, which underlies its use in chronic viral infections.' },
  { id: 20, name: 'DSIP', cat: 'peptide', cls: 'Neuropeptide', hl: '~1h', risk: 'Low', unit: 'mg', route: 'SubQ',
    desc: 'Delta sleep-inducing peptide — a 9-amino-acid neuropeptide originally isolated from rabbit cerebral venous blood during thalamic stimulation. Researched for sleep architecture, stress modulation, and chronic pain.',
    mech: 'Acts on multiple receptor systems involved in delta-wave sleep generation. Lowers cortisol secretion and may improve REM-stage quality. Despite decades of research, the precise receptor target remains incompletely characterised.' },
  { id: 21, name: 'AOD-9604', cat: 'peptide', cls: 'GH fragment', hl: '~4h', risk: 'Low', unit: 'mcg', route: 'SubQ',
    desc: 'Modified C-terminal fragment of growth hormone (residues 176-191). Originally developed by Metabolic Pharmaceuticals as an oral obesity therapy; never achieved drug status but used as a peptide injection today.',
    mech: 'Retains the lipolytic activity of full hGH without binding the GH receptor — so it drives fat loss without IGF-1 elevation or growth-related side effects. Stimulates lipolysis and inhibits lipogenesis at the adipocyte level directly.' },
  { id: 22, name: '5-Amino-1MQ', cat: 'peptide', cls: 'NNMT inhibitor', hl: '~6h', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Small-molecule nicotinamide N-methyltransferase (NNMT) inhibitor. Researched at multiple academic centres for adipocyte energy metabolism and obesity.',
    mech: 'Inhibits NNMT in adipocytes, redirecting methyl-donor SAM and cellular NAD+ flux. Reduces fat-cell expansion and induces an energy-burning phenotype in white adipose tissue. Oral bioavailability sets it apart from injectable peptides.' },
  { id: 23, name: 'GHK-Cu', cat: 'peptide', cls: 'Copper peptide', hl: '~1h', risk: 'Low', unit: 'mg', route: 'SubQ',
    desc: 'Tripeptide (Gly-His-Lys) chelated to copper, naturally present in human plasma. Plasma levels decline ~60% from age 20 to 60, which is the rationale for supplementation.',
    mech: 'Activates collagen, elastin, and proteoglycan production in fibroblasts. Modulates anti-inflammatory cytokines and stimulates hair-follicle stem cells. Topical routes give skin/hair effects; SubQ adds systemic anti-inflammatory action.' },
  { id: 24, name: 'KPV', cat: 'peptide', cls: 'α-MSH fragment', hl: '~1h', risk: 'Low', unit: 'mcg', route: 'SubQ',
    desc: 'Tripeptide (Lys-Pro-Val) — the C-terminal fragment of α-melanocyte-stimulating hormone. Researched primarily for inflammatory conditions of the gut (colitis) and skin (eczema, acne).',
    mech: 'Inhibits pro-inflammatory NF-κB signalling and reduces mast-cell activation. Provides α-MSH-like anti-inflammatory effects without the pigmentation or appetite changes of the full hormone — a clean cytokine-modulating profile.' },
  { id: 25, name: 'MOTS-c', cat: 'peptide', cls: 'Mitochondrial', hl: '~2h', risk: 'Low', unit: 'mg', route: 'SubQ',
    desc: '16-amino-acid mitochondrial-derived peptide encoded within the mitochondrial 12S rRNA gene. Discovered around 2015 and rapidly entered metabolic-health and exercise-capacity research.',
    mech: 'Activates AMPK in skeletal muscle, mimicking exercise-induced metabolic adaptation. Improves insulin sensitivity, glucose uptake, and mitochondrial efficiency. Endogenous MOTS-c levels decline with age — replacement is the therapeutic hypothesis.' },
  { id: 26, name: 'SS-31', cat: 'peptide', cls: 'Mitochondrial', hl: '~3h', risk: 'Low', unit: 'mg', route: 'SubQ',
    desc: 'Elamipretide — tetrapeptide targeting cardiolipin on the inner mitochondrial membrane. Currently in trials for Barth syndrome, heart failure, and primary mitochondrial diseases.',
    mech: "Selectively binds cardiolipin, stabilising the inner mitochondrial membrane and restoring oxidative phosphorylation in stressed cells. Doesn't disrupt healthy mitochondria — only rescues the dysfunctional ones, which is the targeting advantage." },
  { id: 27, name: 'Adipotide', cat: 'peptide', cls: 'Anti-angiogenic', hl: '~3h', risk: 'High', unit: 'mg', route: 'SubQ',
    desc: 'Pro-apoptotic peptidomimetic researched by the MD Anderson group. Significant fat loss in obese primate trials but largely abandoned in mainstream research over kidney toxicity concerns.',
    mech: 'Pro-apoptotic peptide that targets blood vessels supplying adipose tissue — selectively starves fat cells by destroying their blood supply. The same selective vasculature-targeting mechanism is what raised concerns about kidney vasculature off-target effects.' },
  { id: 28, name: 'Cagrilintide', cat: 'peptide', cls: 'Amylin analogue', hl: '~7d', risk: 'Medium', unit: 'mg', route: 'SubQ',
    desc: 'Long-acting analogue of amylin developed by Novo Nordisk. Combined with semaglutide as the CagriSema combination, currently in Phase 3 trials for obesity with weight-loss numbers approaching tirzepatide\'s.',
    mech: 'Activates amylin (AMY1, AMY2, AMY3) and calcitonin receptors. Slows gastric emptying and reduces glucagon secretion. Synergises with GLP-1 agonists because the two appetite-control axes complement rather than overlap.' },

  // ── SARMs ──
  { id: 40, name: 'Ostarine (MK-2866)', cat: 'sarm', cls: 'SARM', hl: '~24h', risk: 'Medium', unit: 'mg', route: 'oral',
    desc: 'Enobosarm — the original tissue-selective androgen receptor modulator, developed by GTx for muscle wasting in cancer and elderly patients. Phase 2 trials never reached approval, but it remains the most-used SARM in off-label fitness contexts.',
    mech: 'Partial agonist at the androgen receptor with high selectivity for muscle and bone tissue. Co-activator recruitment differs between muscle (strong anabolic) and prostate (minimal effect), which is what produces the tissue selectivity. HPTA suppression is real but milder than other SARMs.' },
  { id: 41, name: 'Ligandrol (LGD-4033)', cat: 'sarm', cls: 'SARM', hl: '~24h', risk: 'Medium', unit: 'mg', route: 'oral',
    desc: 'Higher-potency SARM developed by Ligand Pharmaceuticals. Stronger anabolic effect than Ostarine; used widely for bulking phases. Known for meaningful HPTA suppression even at low doses.',
    mech: 'Selective androgen receptor modulator with full agonist activity in muscle and bone tissue. High AR binding affinity drives strong protein synthesis and IGF-1 elevation — but also explains the suppression: pituitary AR signalling fully shuts down LH at typical doses.' },
  { id: 42, name: 'RAD-140 (Testolone)', cat: 'sarm', cls: 'SARM', hl: '~16h', risk: 'High', unit: 'mg', route: 'oral',
    desc: 'Potent SARM developed by Radius Health for breast cancer and muscle wasting. Aggressive strength gains, but the SARM most consistently associated with hepatotoxicity in case reports — multiple liver-injury hospitalisations published.',
    mech: 'High-affinity AR ligand with neuroprotective effects (the original Radius research target). Drives strong muscle protein synthesis with greater tissue selectivity than testosterone. The hepatotoxicity mechanism is unclear — possibly mitochondrial dysfunction in hepatocytes.' },
  { id: 43, name: 'Cardarine (GW-501516)', cat: 'sarm', cls: 'PPARδ agonist', hl: '~24h', risk: 'Medium', unit: 'mg', route: 'oral',
    desc: 'Technically not a SARM but commonly grouped with them. PPARδ agonist developed by GlaxoSmithKline for endurance and metabolic syndrome. GSK abandoned development after rodent carcinogenicity at very high doses; human cancer risk at typical use doses remains debated.',
    mech: 'Activates PPARδ — switches muscle fuel preference from glucose toward fatty-acid oxidation. Increases mitochondrial biogenesis and capillary density in muscle. Endurance, fat-loss, and lipid improvements all result from this metabolic shift.' },
  { id: 44, name: 'MK-677 (Ibutamoren)', cat: 'sarm', cls: 'GH secretagogue', hl: '~24h', risk: 'Medium', unit: 'mg', route: 'oral',
    desc: 'Orally bioavailable ghrelin mimetic developed by Merck. Strong GH and IGF-1 elevation. Studied for sarcopenia in elderly populations; never reached approval due to side-effect concerns.',
    mech: 'Ghrelin receptor agonist acting on the pituitary like an oral GHRP — drives sustained GH pulses without injection. The sustained elevated GH/IGF-1 explains the water retention, insulin resistance, and appetite spike seen at higher doses.' },
  { id: 45, name: 'Andarine (S4)', cat: 'sarm', cls: 'SARM', hl: '~4h', risk: 'Medium', unit: 'mg', route: 'oral',
    desc: 'Older SARM developed by GTx. Notorious for ocular side effects — yellowish tint and reduced night vision — caused by binding to androgen receptors on retinal photoreceptor proteins. Mostly abandoned by users for that reason alone.',
    mech: 'Tissue-selective AR ligand similar to Ostarine but with off-target binding to retinal photoreceptor proteins. The vision changes resolve on discontinuation. Anabolic profile otherwise standard for the SARM class.' },
  { id: 46, name: 'YK-11', cat: 'sarm', cls: 'Myostatin inhibitor', hl: '~12h', risk: 'High', unit: 'mg', route: 'oral',
    desc: 'Misclassified as a SARM — actually a synthetic steroid based on the DHT skeleton with myostatin-inhibiting activity. Strong anabolic effects but concerning hepatotoxicity reports given its steroid backbone.',
    mech: 'Acts on the androgen receptor in muscle AND inhibits myostatin signalling — removing the natural brake on muscle growth. The dual mechanism explains aggressive gains alongside joint stiffness, as muscle outpaces tendon adaptation.' },
  { id: 47, name: 'S23', cat: 'sarm', cls: 'SARM', hl: '~12h', risk: 'High', unit: 'mg', route: 'oral',
    desc: 'Most suppressive SARM ever studied. Originally researched as a male hormonal contraceptive — induces full, reversible HPTA shutdown. Used in animal contraception research; off-label fitness use is fringe and risky.',
    mech: 'Full agonist at the androgen receptor with extreme tissue-selectivity for the HPTA-suppressive effects. Reduces LH and FSH to near-zero, halting spermatogenesis. The anabolic effects are almost an afterthought to the suppression.' },
  { id: 48, name: 'ACP-105', cat: 'sarm', cls: 'SARM', hl: '~9h', risk: 'Medium', unit: 'mg', route: 'oral',
    desc: "Newer non-steroidal SARM with limited long-term human data. Early reports suggest it's milder on lipids than other SARMs but with similar HPTA suppression.",
    mech: 'Selective androgen receptor partial agonist with a neuroprotective profile (original research focus). Cleaner than first-generation SARMs in animal lipid studies, but still meaningfully suppresses LH and FSH at effective doses.' },
  { id: 49, name: 'SR9009 (Stenabolic)', cat: 'sarm', cls: 'REV-ERB agonist', hl: '~4h', risk: 'Medium', unit: 'mg', route: 'oral',
    desc: 'REV-ERB nuclear receptor agonist researched by the Scripps Research Institute for endurance and metabolic syndrome. Often grouped with SARMs commercially but mechanistically unrelated.',
    mech: 'Activates the REV-ERB nuclear receptor, shifting circadian metabolic outputs and increasing mitochondrial biogenesis in muscle. The practical issue: oral bioavailability is poor, so most ingested SR9009 never reaches systemic circulation at meaningful concentrations.' },

  // ── STEROIDS ──
  { id: 60, name: 'Testosterone Cypionate', cat: 'steroid', cls: 'Androgen', hl: '~8d', risk: 'Medium', unit: 'mg', route: 'IM',
    desc: 'Long-ester injectable testosterone — the standard TRT compound in the US. Clinical TRT is typically 100mg total per week split into 2-3 doses; bodybuilding doses range several multiples higher.',
    mech: 'After IM injection the cypionate ester is cleaved by serum esterases over roughly 8 days, releasing free testosterone. Free testosterone binds androgen receptors throughout the body, drives protein synthesis and erythropoiesis, supports libido, and partially aromatizes to estradiol.' },
  { id: 61, name: 'Testosterone Enanthate', cat: 'steroid', cls: 'Androgen', hl: '~7d', risk: 'Medium', unit: 'mg', route: 'IM',
    desc: 'Long-ester testosterone with slightly shorter half-life than cypionate. More common in Europe and bodybuilding contexts; functionally interchangeable with cypionate at the same dose.',
    mech: 'Same downstream mechanism as cypionate — esterase cleavage releases testosterone that binds androgen receptors. The 7-carbon enanthate ester clears slightly faster than the 8-carbon cypionate, requiring marginally more frequent injection to hold stable levels.' },
  { id: 62, name: 'Testosterone Propionate', cat: 'steroid', cls: 'Androgen', hl: '~2d', risk: 'Medium', unit: 'mg', route: 'IM',
    desc: 'Short-ester testosterone — EOD injection required to maintain stable blood levels. Less water retention than long esters because peaks and troughs are shallower over time.',
    mech: '3-carbon propionate ester is cleaved rapidly (~2-day half-life), so testosterone peaks quickly and falls fast. Same downstream androgen-receptor binding; the difference is purely pharmacokinetics — easier to dial in and out of than long esters.' },
  { id: 63, name: 'Testosterone Undecanoate', cat: 'steroid', cls: 'Androgen', hl: '~21d', risk: 'Medium', unit: 'mg', route: 'IM',
    desc: 'Very long-ester testosterone — Aveed in the US, Nebido in Europe. Used in clinical TRT with intervals of 10-14 weeks between injections, prioritising convenience over fine-grained level control.',
    mech: '11-carbon undecanoate ester delivers slow, steady release over weeks. Same downstream androgen-receptor binding as other esters. Formulated in castor oil — requires deep IM injection to minimise oil-embolism risk.' },
  { id: 64, name: 'Testosterone Suspension', cat: 'steroid', cls: 'Androgen', hl: '~1d', risk: 'Medium', unit: 'mg', route: 'IM',
    desc: 'Unesterified testosterone suspended in water. Requires daily (or pre-event) injection. Used acutely pre-workout in some bodybuilding contexts and in hormone-clinic protocols where rapid titration is needed.',
    mech: 'No ester means immediate absorption and clearance — full effect within hours. Same androgen-receptor binding as esterified testosterone, just without the pharmacokinetic delay. Aqueous suspension can be painful at the injection site.' },
  { id: 65, name: 'Sustanon 250', cat: 'steroid', cls: 'Androgen blend', hl: '~varies', risk: 'Medium', unit: 'mg', route: 'IM',
    desc: 'Blend of four testosterone esters (propionate, phenylpropionate, isocaproate, decanoate) in one 250mg/mL preparation. Designed for clinical monthly dosing; bodybuilding protocols use it weekly or more often.',
    mech: 'Four-ester staggered release: propionate peaks first (~1 day), decanoate sustains for ~3 weeks. Same androgen-receptor binding mechanism throughout. Originally formulated to give steadier blood levels with infrequent injection, though weekly use is more practical.' },
  { id: 66, name: 'Trenbolone Acetate', cat: 'steroid', cls: '19-nor', hl: '~3d', risk: 'High', unit: 'mg', route: 'IM',
    desc: 'Highly potent 19-nor anabolic — originally developed as a cattle growth implant. Very strong body-composition effects with notoriously harsh side effects: night sweats, anxiety, insomnia, cardiovascular strain, and aggressive lipid changes.',
    mech: '19-nortestosterone derivative with much higher AR binding affinity than testosterone. Doesn\'t aromatize (no estrogen pathway) but is mildly progestogenic. Cortisol antagonism in muscle and direct AR activation drive the extreme recomposition seen on cycle.' },
  { id: 67, name: 'Trenbolone Enanthate', cat: 'steroid', cls: '19-nor', hl: '~7d', risk: 'High', unit: 'mg', route: 'IM',
    desc: 'Long-ester trenbolone. Less common than acetate but offers smoother blood levels over the dosing interval. The side-effect profile is identical — the ester only changes pharmacokinetics, not the drug action.',
    mech: 'Same 19-nor mechanism as Tren Ace: high AR binding affinity, no aromatization, cortisol antagonism, mild progestogenic activity. The enanthate ester just extends the release window from days to a week-plus.' },
  { id: 68, name: 'Nandrolone Decanoate (Deca)', cat: 'steroid', cls: '19-nor', hl: '~14d', risk: 'Medium', unit: 'mg', route: 'IM',
    desc: "Classic mass-building compound used for decades — original Deca-Durabolin. Long-ester nandrolone with a 14-day half-life. Notorious for 'deca dick' (progestogenic libido suppression) and slow tissue clearance.",
    mech: '19-nortestosterone with mild aromatization but significant progesterone receptor binding. Provides joint relief through collagen synthesis effects on connective tissue. The slow ester means deep tissue stores remain detectable for months after the last dose.' },
  { id: 69, name: 'Nandrolone Phenylpropionate (NPP)', cat: 'steroid', cls: '19-nor', hl: '~3d', risk: 'Medium', unit: 'mg', route: 'IM',
    desc: 'Short-ester nandrolone, EOD dosing. Faster on/off than Deca with the same anabolic profile — much easier to dial in and back out of, which is why bodybuilders prefer it for shorter cycles.',
    mech: "Same 19-nor mechanism as Deca: androgen-receptor binding with progestogenic activity and joint-supportive collagen effects. The phenylpropionate ester clears in ~3 days versus decanoate's ~14, hence the shorter detection and side-effect window." },
  { id: 70, name: 'Masteron (Drostanolone)', cat: 'steroid', cls: 'DHT-derivative', hl: '~2d', risk: 'Medium', unit: 'mg', route: 'IM',
    desc: "DHT-derivative used for aesthetic 'hardening' effects — dry, vascular look prized for stage prep. Has anti-estrogenic activity at the receptor level, sometimes used as an AI alternative on cycle.",
    mech: "DHT derivative with a 2-methyl group that prevents reduction by 3α-HSD. Acts as a weak aromatase inhibitor and binds estrogen receptors competitively. Doesn't aromatize itself — hence the dry, hard look without estrogen-driven water retention." },
  { id: 71, name: 'Primobolan (Methenolone)', cat: 'steroid', cls: 'DHT-derivative', hl: '~10d', risk: 'Low', unit: 'mg', route: 'IM',
    desc: 'Mild DHT-derivative long-ester injectable. Minimal side effects, expensive, and one of the most frequently counterfeited compounds in the underground market — fake Primo is rampant.',
    mech: "DHT derivative with a 1-methyl substitution preventing aromatization. Mild AR binding affinity but strong tissue selectivity for skeletal muscle. The historic association with Olympic-era doping is largely because it's clean enough to use long-term without major side effects." },
  { id: 72, name: 'Equipoise (Boldenone)', cat: 'steroid', cls: 'Bold derivative', hl: '~14d', risk: 'Medium', unit: 'mg', route: 'IM',
    desc: 'Veterinary-origin (originally for horse muscle development) long-ester anabolic. Slow lean gains with notable appetite increase. Best known for raising red blood cell count significantly.',
    mech: "Boldenone is testosterone with an additional double bond, which reduces aromatization to ~50% of testosterone's. Strong erythropoietic effect — meaningfully elevates hematocrit (sometimes too far, raising stroke risk). Moderate AR binding affinity overall." },
  { id: 73, name: 'Anavar (Oxandrolone)', cat: 'steroid', cls: 'DHT-derivative', hl: '~9h', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Mild oral DHT-derivative with a reputation as the cleanest oral steroid. Strength and recomposition effects with comparatively low hepatotoxicity versus other 17aa orals at moderate doses.',
    mech: "DHT-derivative with 17α-methylation for oral bioavailability AND an oxygen-substituted A-ring. The oxygen substitution reduces liver burden compared to standard 17aa orals — that's what makes Anavar tolerable for longer cycles. Doesn't aromatize." },
  { id: 74, name: 'Dianabol (Methandrostenolone)', cat: 'steroid', cls: '17aa', hl: '~5h', risk: 'High', unit: 'mg', route: 'oral',
    desc: 'Classic 17α-methylated oral developed in the 1950s as the original athletic doping compound. Strong mass-builder with significant water retention, prominent estrogen conversion, and meaningful liver burden.',
    mech: 'Modified testosterone with a 17α-methyl group (for oral bioavailability) and a C1-C2 double bond that increases AR affinity. Aromatizes significantly — hence the estrogen-driven water weight. The 17aa methylation is what drives the hepatotoxicity.' },
  { id: 75, name: 'Anadrol (Oxymetholone)', cat: 'steroid', cls: '17aa', hl: '~9h', risk: 'High', unit: 'mg', route: 'oral',
    desc: 'Strongest oral steroid by raw mass and strength gains. Massive water retention, intense BP and lipid effects, and significant liver burden. Used in extreme bulking phases and clinically for HIV-associated wasting.',
    mech: "DHT-derivative with 17aa methylation and a 2-hydroxymethylene group. Strong AR agonism in muscle PLUS unusual estrogen receptor agonism (despite not aromatizing) — which is why E2 blockers don't fully prevent its 'estrogenic' side effects." },
  { id: 76, name: 'Winstrol (Stanozolol)', cat: 'steroid', cls: '17aa', hl: '~9h', risk: 'High', unit: 'mg', route: 'oral',
    desc: 'Common cutting compound available oral or injectable. Hepatotoxic in both forms because injectable Winstrol is still 17aa-modified, unlike most injectables. Joint dryness is the iconic side effect.',
    mech: "DHT-derivative with a pyrazole ring replacing the A-ring 3-keto group. Doesn't aromatize. Strongly binds SHBG which raises free testosterone fraction, and depletes joint synovial fluid via mechanisms still incompletely understood." },
  { id: 77, name: 'Turinabol', cat: 'steroid', cls: '17aa', hl: '~16h', risk: 'Medium', unit: 'mg', route: 'oral',
    desc: 'Oral T-bol — chlorinated derivative of Dianabol with minimal aromatization. Famous for powering the East German Olympic doping program from the 60s into the 80s before being publicly exposed.',
    mech: 'Dianabol structure with an added chlorine at C4 that blocks aromatization. Maintains the strong AR agonism but eliminates the water retention seen with Dbol. Same 17aa hepatotoxicity as other orals — moderate but real.' },
  { id: 78, name: 'Halotestin (Fluoxymesterone)', cat: 'steroid', cls: '17aa', hl: '~9h', risk: 'High', unit: 'mg', route: 'oral',
    desc: 'Extreme strength and aggression compound used by powerlifters and combat athletes pre-event. Among the most hepatotoxic orals — strictly short-term use only (typically 2-4 weeks).',
    mech: '17aa testosterone derivative with fluorine and hydroxyl substitutions. Very high AR affinity but minimal muscle bulk — pure strength and neural drive. The 9α-fluorine substitution is what drives the extreme liver burden.' },
  { id: 79, name: 'Superdrol', cat: 'steroid', cls: '17aa', hl: '~8h', risk: 'High', unit: 'mg', route: 'oral',
    desc: 'Methasterone — designer steroid sold openly as a supplement until reclassified in 2012. Massive strength and dryness gains; among the harshest orals on the liver per dose.',
    mech: 'DHT-derivative with double 2α,17α-methylation. The dual methylation prevents reduction and provides oral bioavailability — but stacks two liver-stressing modifications, producing severe hepatotoxicity even in short cycles.' },
  { id: 80, name: 'Proviron (Mesterolone)', cat: 'steroid', cls: 'DHT-derivative', hl: '~13h', risk: 'Low', unit: 'mg', route: 'oral',
    desc: "Oral DHT-derivative used as an ancillary in cycles rather than a primary anabolic. Doesn't suppress HPTA meaningfully. Lowers SHBG to raise the free testosterone fraction from other compounds in the stack.",
    mech: '1α-methyl-DHT with strong SHBG binding affinity. By binding SHBG it displaces free testosterone from the binding-protein pool, raising bioavailable testosterone. Mild AR agonism in target tissues; no aromatization.' },
  { id: 81, name: 'DHB (1-Test Cyp)', cat: 'steroid', cls: 'DHB', hl: '~7d', risk: 'Medium', unit: 'mg', route: 'IM',
    desc: 'Dihydroboldenone — the 5α-reduced form of boldenone. Strong recomposition compound with no aromatization. Notorious for painful, persistent injection-site reactions that limit its practical use.',
    mech: "Boldenone minus the C1-C2 double bond — essentially the DHT version of EQ. Strong AR binding affinity without aromatization. The injection pain is a property of the molecule's oil solubility, not the drug action itself." },

  // ── GLP-1s ──
  { id: 100, name: 'Semaglutide', cat: 'glp1', cls: 'GLP-1 agonist', hl: '~7d', risk: 'Medium', unit: 'mg', route: 'SubQ',
    desc: 'Long-acting GLP-1 receptor agonist (Ozempic for diabetes, Wegovy for weight loss). First approved in 2017 and revolutionized weight-loss pharmacotherapy. Strongest non-bariatric weight-loss agent until tirzepatide arrived.',
    mech: 'Activates GLP-1 receptors on pancreatic β-cells (glucose-dependent insulin secretion), gastric tissue (slowed emptying), and central nervous system (appetite suppression). Amino-acid substitutions resist DPP-4 enzymatic degradation, extending half-life to about a week.' },
  { id: 101, name: 'Tirzepatide', cat: 'glp1', cls: 'GIP/GLP-1 dual', hl: '~5d', risk: 'Medium', unit: 'mg', route: 'SubQ',
    desc: 'Dual GIP/GLP-1 receptor agonist (Mounjaro for diabetes, Zepbound for weight loss). Approved 2022. Produced stronger weight-loss numbers than semaglutide in head-to-head trials.',
    mech: 'Activates both GIP and GLP-1 receptors with different relative affinities. The dual incretin action gives stronger glucose control and appetite suppression than either alone. The GIP arm appears to preserve lean mass via its effect on fat metabolism.' },
  { id: 102, name: 'Retatrutide', cat: 'glp1', cls: 'GIP/GLP-1/GCG triple', hl: '~6d', risk: 'Medium', unit: 'mg', route: 'SubQ',
    desc: 'Triple agonist (GIP/GLP-1/glucagon) currently in Phase 3 trials. Strongest weight loss observed in any obesity trial to date — Phase 2 data showed ~24% body weight reduction at 48 weeks.',
    mech: "Hits three incretin/glucose-regulating receptors simultaneously. Adding glucagon agonism on top of GIP/GLP-1 increases energy expenditure via the glucagon side of the loop — this is the mechanistic step toward 'eat less AND burn more' simultaneously." },
  { id: 103, name: 'Liraglutide', cat: 'glp1', cls: 'GLP-1 agonist', hl: '~13h', risk: 'Medium', unit: 'mg', route: 'SubQ',
    desc: 'Daily-injected GLP-1 (Saxenda for weight loss, Victoza for diabetes). The original commercially successful GLP-1 — less effective than weekly options but with shallower peak-trough swings.',
    mech: 'GLP-1 receptor agonist with an albumin-binding fatty-acid side chain that extends half-life to ~13 hours. Same downstream effects as semaglutide — insulin secretion, slowed gastric emptying, central appetite suppression — just smaller in magnitude and shorter in duration.' },
  { id: 104, name: 'Dulaglutide', cat: 'glp1', cls: 'GLP-1 agonist', hl: '~5d', risk: 'Medium', unit: 'mg', route: 'SubQ',
    desc: "Weekly GLP-1 (Trulicity) with smoother appetite suppression than semaglutide due to a flatter PK curve. Often better tolerated for first-time GLP-1 users who struggle with semaglutide's peak nausea.",
    mech: 'GLP-1 receptor agonist fused to an IgG4 Fc fragment for half-life extension to ~5 days. Same incretin mechanism with smoother blood levels — less peak nausea, but also slightly less peak appetite suppression than semaglutide at equivalent doses.' },

  // ── AIs / SERMs ──
  { id: 120, name: 'Anastrozole', cat: 'ai', cls: 'Aromatase inhibitor', hl: '~46h', risk: 'Medium', unit: 'mg', route: 'oral',
    desc: 'Reversible non-steroidal aromatase inhibitor (Arimidex). FDA-approved for hormone-receptor-positive breast cancer; the most common AI used off-label for E2 management during AAS cycles.',
    mech: 'Competitively inhibits the aromatase (CYP19A1) enzyme, blocking the testosterone-to-estradiol conversion step. Reversible binding means E2 returns to baseline within days of stopping — easy to dose, but easy to crash E2 if overdone.' },
  { id: 121, name: 'Exemestane', cat: 'ai', cls: 'Aromatase inhibitor', hl: '~24h', risk: 'Medium', unit: 'mg', route: 'oral',
    desc: "Steroidal 'suicide' aromatase inhibitor (Aromasin). Unlike the reversible AIs, it irreversibly inactivates the enzyme so recovery requires new enzyme synthesis (~3-5 days).",
    mech: 'Substrate analogue of androstenedione — binds aromatase covalently and inactivates it permanently. Mildly androgenic itself (it\'s a steroid), which is sometimes seen as an advantage in PCT contexts where preserving free testosterone matters.' },
  { id: 122, name: 'Letrozole', cat: 'ai', cls: 'Aromatase inhibitor', hl: '~48h', risk: 'High', unit: 'mg', route: 'oral',
    desc: 'Most potent reversible AI clinically available (Femara). Easy to crash E2 into single digits, which is exactly why it\'s used for severe gynecomastia or extreme aromatisers where milder AIs are insufficient.',
    mech: 'Competitive aromatase inhibitor with the highest in-vivo potency in the clinical AI class. Can suppress estradiol >95%. The potency makes it easy to overshoot — common cause of joint pain, lipid issues, and low-E2 symptoms in cycle users.' },
  { id: 123, name: 'Tamoxifen', cat: 'ai', cls: 'SERM', hl: '~7d', risk: 'Medium', unit: 'mg', route: 'oral',
    desc: 'SERM (Nolvadex) — the first-line PCT and gynecomastia treatment. FDA-approved for breast cancer prevention and treatment in women.',
    mech: 'Selective estrogen receptor modulator — antagonist at breast tissue (treats gyno) and pituitary (drives LH/FSH up for PCT), but agonist at bone and lipid receptors (preserves bone density and improves cholesterol). This differential receptor effect is what defines a SERM.' },
  { id: 124, name: 'Clomiphene', cat: 'ai', cls: 'SERM', hl: '~5d', risk: 'Medium', unit: 'mg', route: 'oral',
    desc: 'SERM (Clomid) used for PCT and fertility induction. Mixture of two isomers (enclomiphene + zuclomiphene) that drive its mixed clinical profile.',
    mech: 'Mix of estrogen receptor antagonist (enclomiphene) and agonist (zuclomiphene) isomers. Antagonism at the pituitary raises LH/FSH and downstream testosterone. The zuclomiphene fraction is what causes the mood and vision side effects.' },
  { id: 125, name: 'Enclomiphene', cat: 'ai', cls: 'SERM', hl: '~10h', risk: 'Low', unit: 'mg', route: 'oral',
    desc: "Pure trans-isomer of clomid. Cleaner mood and vision side-effect profile because it lacks the zuclomiphene component that causes most of clomid's notable adverse effects.",
    mech: 'Selective estrogen receptor antagonist at the pituitary. Raises LH and FSH → increased endogenous testosterone production. Used as a TRT alternative in fertility-conscious or younger men who want to preserve their HPTA.' },
  { id: 126, name: 'Raloxifene', cat: 'ai', cls: 'SERM', hl: '~32h', risk: 'Medium', unit: 'mg', route: 'oral',
    desc: 'SERM approved for osteoporosis prevention. Strong estrogen receptor antagonism specifically in breast tissue — useful for established gynecomastia where tamoxifen has failed.',
    mech: "Estrogen receptor antagonist at breast and uterine tissue, agonist at bone. The strong breast-tissue antagonism makes it better than Nolva for older, established gyno cases. Doesn't significantly affect the HPTA, so it isn't useful for PCT." },

  // ── Prolactin control ──
  { id: 140, name: 'Cabergoline', cat: 'prolactin', cls: 'Dopamine agonist', hl: '~65h', risk: 'Medium', unit: 'mg', route: 'oral',
    desc: 'Long-acting dopamine agonist (Dostinex). Used clinically for hyperprolactinemia; in bodybuilding for managing prolactin elevation from 19-nor compounds like nandrolone and trenbolone.',
    mech: "Selective D2 receptor agonist at the pituitary lactotrophs. Suppresses prolactin secretion via dopaminergic inhibition. High-dose, long-term use (>2mg/week, years) has been associated with cardiac valvulopathy in Parkinson's patients." },
  { id: 141, name: 'Bromocriptine', cat: 'prolactin', cls: 'Dopamine agonist', hl: '~6h', risk: 'Medium', unit: 'mg', route: 'oral',
    desc: 'Older D2 agonist used before cabergoline became standard. Shorter half-life requires more frequent dosing and the side-effect profile is heavier — nausea, dizziness, and orthostatic hypotension are common.',
    mech: 'D2 receptor agonist similar to cabergoline but less selective and shorter-acting. Also has weak D1 antagonism that contributes to the nausea and dizziness. Largely supplanted by cabergoline in modern practice.' },

  // ── FGFR3 inhibitors ──
  { id: 160, name: 'Vosoritide', cat: 'fgfr3', cls: 'CNP analogue', hl: '~28min', risk: 'Medium', unit: 'mcg', route: 'SubQ',
    desc: 'FDA-approved in 2021 for achondroplasia in children (Voxzogo). Subcutaneous daily injection; first disease-modifying treatment for the condition.',
    mech: 'Analogue of C-type natriuretic peptide (CNP). Binds NPR-B at the growth plate, antagonizing the FGFR3-mediated bone-growth inhibition characteristic of achondroplasia. Net result: increased endochondral bone elongation.' },
  { id: 161, name: 'Infigratinib', cat: 'fgfr3', cls: 'FGFR inhibitor', hl: '~33h', risk: 'High', unit: 'mg', route: 'oral',
    desc: 'Pan-FGFR inhibitor approved for FGFR2-altered cholangiocarcinoma. Off-label height research is limited by the toxicity profile — significant hyperphosphatemia, retinal toxicity, and nail changes.',
    mech: 'Reversible ATP-competitive inhibitor of FGFR1-4 kinases. In achondroplasia models it blocks the over-active FGFR3 signalling. The pan-FGFR action is why off-target toxicity is so prominent — hitting FGFR1/2/4 alongside the target.' },
  { id: 162, name: 'Erdafitinib', cat: 'fgfr3', cls: 'FGFR inhibitor', hl: '~59h', risk: 'High', unit: 'mg', route: 'oral',
    desc: 'Pan-FGFR inhibitor approved for FGFR-altered urothelial carcinoma. Significant dermatologic and ophthalmic toxicity (retinopathy, nail changes, hand-foot syndrome) — reserved for oncology indications.',
    mech: "ATP-competitive inhibitor of FGFR1-4. Used in cancers with FGFR mutations. The retinal and nail toxicities stem from FGFR2's role in those tissues, which is hit alongside the target FGFR3." },
  { id: 163, name: 'Pemigatinib', cat: 'fgfr3', cls: 'FGFR1-3 inhibitor', hl: '~15h', risk: 'High', unit: 'mg', route: 'oral',
    desc: 'Selective FGFR1-3 inhibitor approved for cholangiocarcinoma. More selective than pan-FGFR inhibitors — sparing FGFR4 reduces hepatic effects.',
    mech: 'Selective ATP-competitive inhibitor of FGFR1, 2, and 3, sparing FGFR4. Reduces hepatic side effects but maintains anti-tumour action. Hyperphosphatemia remains the dominant on-target adverse effect across the FGFR class.' },
  { id: 164, name: 'Futibatinib', cat: 'fgfr3', cls: 'Irreversible FGFR', hl: '~3h', risk: 'High', unit: 'mg', route: 'oral',
    desc: 'Irreversible pan-FGFR inhibitor — covalently binds the kinase domain. Newest entry in the class, approved for FGFR2-rearranged cholangiocarcinoma.',
    mech: 'Covalent inhibitor that binds a cysteine residue in the FGFR kinase domain. Irreversible binding provides prolonged inhibition versus reversible drugs. Same on-target hyperphosphatemia and retinal toxicity profile as the class.' },
  { id: 165, name: 'Derazantinib', cat: 'fgfr3', cls: 'FGFR inhibitor', hl: '~78h', risk: 'High', unit: 'mg', route: 'oral',
    desc: 'Investigational selective FGFR1-3 inhibitor in cholangiocarcinoma trials. Long half-life enables less frequent dosing than other FGFR drugs.',
    mech: 'Reversible inhibitor of FGFR1-3 with FGFR4 sparing. Long plasma half-life simplifies dosing. Phase 2 data shows tumour response in FGFR2-fusion patients; safety profile similar to other class members with hyperphosphatemia as the main on-target issue.' },

  // ── HORMONES ──
  { id: 180, name: 'Liothyronine (T3)', cat: 'hormone', cls: 'Thyroid hormone', hl: '~1d', risk: 'Medium', unit: 'mcg', route: 'oral',
    desc: "Active thyroid hormone (Cytomel). Used clinically for hypothyroidism where T4 doesn't convert effectively. Off-label fat-loss use carries real risks — muscle loss, tachycardia, and possible permanent thyroid axis suppression with prolonged use.",
    mech: 'Binds thyroid hormone receptors (TR-α, TR-β) in the cell nucleus, directly upregulating basal metabolic rate, mitochondrial activity, and protein turnover. Faster onset than T4 because no peripheral conversion step is needed.' },
  { id: 181, name: 'Levothyroxine (T4)', cat: 'hormone', cls: 'Thyroid hormone', hl: '~7d', risk: 'Low', unit: 'mcg', route: 'oral',
    desc: 'Standard thyroid replacement medication (Synthroid). The body converts T4 to active T3 at the appropriate rate via tissue deiodinase enzymes.',
    mech: 'Prohormone — has minimal direct receptor activity. Peripheral deiodinase enzymes (mainly type 2 in tissues) convert T4 to active T3 as needed. The natural conversion rate is what makes T4 safer than direct T3 dosing for replacement therapy.' },
  { id: 182, name: 'Insulin (Humalog)', cat: 'hormone', cls: 'Rapid insulin', hl: '~4h', risk: 'High', unit: 'IU', route: 'SubQ',
    desc: 'Rapid-acting insulin analogue (lispro). Used post-meal in diabetes management. Bodybuilding peri-workout use carries severe hypoglycemia risk — hospitalizations and deaths documented annually.',
    mech: 'Amino-acid swap (lysine-proline) prevents hexamer formation so it absorbs from the injection site fast — onset within 15 minutes. Binds insulin receptors and drives glucose uptake, glycogen synthesis, and protein synthesis in muscle.' },
  { id: 183, name: 'Insulin (Humulin R)', cat: 'hormone', cls: 'Regular insulin', hl: '~6h', risk: 'High', unit: 'IU', route: 'SubQ',
    desc: 'Standard regular human insulin. Slower onset than rapid analogues but a more predictable peri-workout window for the rare bodybuilder who uses it. The hypoglycemia risk is identical and severe.',
    mech: 'Unmodified human insulin in solution. Forms hexamers that must dissociate before absorption — slower onset (~30 minutes) and longer duration than rapid analogues. Same downstream insulin-receptor binding and glucose-uptake mechanism.' },
  { id: 184, name: 'Estradiol', cat: 'hormone', cls: 'Estrogen', hl: '~1-7d', risk: 'Medium', unit: 'mg', route: 'transdermal',
    desc: 'Primary endogenous estrogen. Used in HRT for postmenopausal women and as the cornerstone of feminizing gender-affirming care. Multiple routes (oral, transdermal patch/gel, IM, SubQ) with different metabolic profiles and clotting-risk levels.',
    mech: 'Binds estrogen receptors α and β. ERα mediates breast and uterine effects (and feminizing changes), ERβ mediates many cardiovascular and CNS effects. Transdermal routes bypass first-pass liver metabolism, reducing the clotting risk that\'s tied to oral use.' },
  { id: 185, name: 'Progesterone', cat: 'hormone', cls: 'Progestin', hl: '~5min', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Bioidentical progesterone. Used in HRT (paired with estrogen to protect the endometrium), fertility support, and as a sleep aid via its allosteric GABA-A receptor modulation.',
    mech: 'Binds progesterone receptors A and B for genomic effects (uterine support, breast tissue maturation). Its 5α-reduced metabolite allopregnanolone is a positive allosteric modulator of GABA-A — which is the mechanism behind the sedative/sleep effect.' },
  { id: 186, name: 'DHEA', cat: 'hormone', cls: 'Adrenal hormone', hl: '~12h', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Adrenal hormone — declines from age 30 onward. Available as a supplement in the US; banned in many other countries as a steroid precursor. Effects are modest in younger users, more meaningful in 40+.',
    mech: 'Precursor in the steroid synthesis pathway — converts to androstenedione, then testosterone or estradiol depending on tissue enzyme expression. Direct receptor effects are limited; most benefit comes through downstream sex-hormone production.' },
  { id: 187, name: 'Pregnenolone', cat: 'hormone', cls: 'Neurosteroid', hl: '~1h', risk: 'Low', unit: 'mg', route: 'oral',
    desc: "'Mother hormone' — the upstream precursor in adrenal steroid synthesis. Acts directly on the brain as a neurosteroid in addition to its hormone-precursor role.",
    mech: 'Synthesized from cholesterol; precursor to progesterone, DHEA, and all downstream steroid hormones. Direct modulator at NMDA and GABA-A receptors. Most reported cognitive and mood effects come from this neurosteroid action, not the precursor role.' },
  { id: 188, name: 'Melatonin', cat: 'hormone', cls: 'Hormone', hl: '~40min', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Pineal-gland hormone secreted in darkness. Sleep latency aid — but most consumer doses (3-10mg) are 10-100× the physiological amount, which can paradoxically worsen sleep architecture.',
    mech: 'Binds MT1 and MT2 receptors in the suprachiasmatic nucleus, signalling circadian darkness to the body\'s master clock. Lower doses (0.3-1mg) better mimic the natural pulse than high consumer doses, which produce supraphysiological exposure overnight.' },
  { id: 189, name: 'HCG', cat: 'hormone', cls: 'Gonadotropin', hl: '~33h', risk: 'Low', unit: 'IU', route: 'SubQ',
    desc: 'Human chorionic gonadotropin. Originally extracted from pregnant urine; now recombinant. Used during TRT to maintain testicular function and as part of PCT protocols.',
    mech: 'Structurally similar to LH — binds the same LH/CG receptor on testicular Leydig cells, driving testosterone production and maintaining testicular volume. Sustained HCG eventually desensitizes Leydig cells, which is why pulsed/intermittent dosing is preferred.' },

  // ── MEDICATIONS ──
  { id: 210, name: 'Metformin', cat: 'medication', cls: 'Biguanide', hl: '~6h', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'First-line type-2 diabetes medication for over 60 years. Improves insulin sensitivity with a mild weight effect; growing longevity research interest at lower doses in non-diabetic users.',
    mech: 'Activates AMP-activated protein kinase (AMPK) in liver and skeletal muscle. Suppresses hepatic gluconeogenesis (the main glucose-lowering effect) and increases peripheral insulin sensitivity. Mitochondrial complex I inhibition is the upstream trigger for AMPK activation.' },
  { id: 211, name: 'Finasteride', cat: 'medication', cls: '5α-reductase', hl: '~8h', risk: 'Medium', unit: 'mg', route: 'oral',
    desc: 'Type 2 5α-reductase inhibitor. FDA-approved for BPH (5mg) and male pattern hair loss (1mg). Persistent post-finasteride syndrome has been reported in a minority — the mechanism remains controversial.',
    mech: "Inhibits 5α-reductase type 2, the enzyme that converts testosterone to dihydrotestosterone (DHT). Lowers scalp and prostate DHT by roughly 60%. Doesn't significantly affect type 1, which dominates in skin and brain." },
  { id: 212, name: 'Dutasteride', cat: 'medication', cls: '5α-reductase', hl: '~5wk', risk: 'Medium', unit: 'mg', route: 'oral',
    desc: 'Pan-5α-reductase inhibitor (types 1 + 2). More potent and longer-acting than finasteride. The 5-week half-life means washout takes months because of strong tissue binding.',
    mech: "Inhibits 5α-reductase types 1 AND 2, lowering total DHT by ~90% versus finasteride's ~60%. The added type-1 inhibition reduces DHT in skin and brain, which improves hair outcomes but may explain slightly higher reports of sexual side effects." },
  { id: 213, name: 'Tadalafil', cat: 'medication', cls: 'PDE5 inhibitor', hl: '~17h', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Long-acting PDE5 inhibitor (Cialis). 17-hour half-life enables daily low-dose protocols used for ED, BPH, and cardiovascular research applications.',
    mech: 'Inhibits phosphodiesterase-5, the enzyme that breaks down cGMP. Sustained cGMP means sustained vascular smooth-muscle relaxation (vasodilation). Selective for PDE5 over related isoforms, which is why the side-effect profile is cleaner than sildenafil.' },
  { id: 214, name: 'Sildenafil', cat: 'medication', cls: 'PDE5 inhibitor', hl: '~4h', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Short-acting PDE5 inhibitor (Viagra). The original PDE5 inhibitor — found by accident during cardiovascular research at Pfizer in the 1990s.',
    mech: 'Same mechanism as tadalafil — PDE5 inhibition raises vascular cGMP and produces vasodilation. Less selective than tadalafil, which is why facial flushing and blue-tinged vision (PDE6 cross-reactivity in the retina) are more common.' },
  { id: 215, name: 'Minoxidil', cat: 'medication', cls: 'Vasodilator', hl: '~4h', risk: 'Low', unit: 'mg', route: 'topical',
    desc: 'Originally a vasodilator for hypertension; topical formulation for hair loss is now the dominant use. Oral low-dose minoxidil has become increasingly popular off-label for hair retention.',
    mech: 'Potassium channel opener — relaxes vascular smooth muscle. The hair-loss benefit comes from increased follicle perfusion AND direct prolongation of the anagen (growth) phase. Conversion to the active sulfate form requires the SULT1A1 enzyme, which varies between individuals.' },
  { id: 216, name: 'Modafinil', cat: 'medication', cls: 'Wakefulness agent', hl: '~13h', risk: 'Medium', unit: 'mg', route: 'oral',
    desc: 'Wakefulness-promoting agent (Provigil). FDA-approved for narcolepsy and shift-work disorder; widely used off-label for cognitive enhancement and focus.',
    mech: 'Weak dopamine reuptake inhibitor with selective effects on orexin/hypocretin neurons in the hypothalamus. Promotes wakefulness without the broad CNS stimulation of amphetamines. Tolerance is modest and dependence is rare relative to traditional stimulants.' },
  { id: 217, name: 'Rapamycin', cat: 'medication', cls: 'mTOR inhibitor', hl: '~62h', risk: 'Medium', unit: 'mg', route: 'oral',
    desc: 'Sirolimus — originally isolated from a soil bacterium on Rapa Nui (Easter Island). Approved as an immunosuppressant for transplant rejection; major longevity research interest at lower, pulsed doses.',
    mech: 'Binds FKBP12 and the complex inhibits mTOR complex 1 (mTORC1). mTORC1 suppression triggers autophagy and reduces anabolic signalling — animal studies show robust lifespan extension. High daily doses immunosuppress; weekly pulses may not.' },
  { id: 218, name: 'Acarbose', cat: 'medication', cls: 'α-glucosidase inhibitor', hl: '~2h', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'α-glucosidase inhibitor for type 2 diabetes. Slows post-meal glucose spikes — flatulence is the dominant side effect because undigested carbs ferment in the colon.',
    mech: 'Inhibits α-glucosidase enzymes in the small intestine that break down complex carbohydrates into absorbable monosaccharides. Undigested carbs reach the colon (hence the GI side effects), and the post-meal glucose curve flattens substantially.' },
  { id: 219, name: 'Desmopressin', cat: 'medication', cls: 'Vasopressin analogue', hl: '~3h', risk: 'Medium', unit: 'mcg', route: 'sublingual',
    desc: "Synthetic vasopressin analogue (DDAVP). Used clinically for nocturnal enuresis, central diabetes insipidus, and von Willebrand disease. Off-label bodybuilding use exploits the water retention for muscle 'fullness'.",
    mech: 'Selective V2 vasopressin receptor agonist with minimal V1 (vasoconstriction) activity. Increases kidney water reabsorption via aquaporin channel insertion into collecting duct cells. The water retention can drive hyponatremia if fluid intake isn\'t managed.' },
  { id: 220, name: 'Telmisartan', cat: 'medication', cls: 'ARB / PPARγ partial agonist', hl: '~24h', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Angiotensin II receptor blocker (Micardis). Standard BP medication with a bonus PPARγ partial-agonist effect — improves insulin sensitivity alongside the BP control. Commonly used to manage BP during AAS cycles, especially trenbolone.',
    mech: 'Blocks the AT1 receptor for angiotensin II — vasodilation and reduced aldosterone secretion. Distinguishing feature is PPARγ partial agonism, which adds metabolic benefits (insulin sensitivity, lipid improvements) not seen with other ARBs in its class.' },
  { id: 221, name: 'Lisinopril', cat: 'medication', cls: 'ACE inhibitor', hl: '~12h', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'ACE inhibitor — first-line blood-pressure medication worldwide. Famous ACE-cough side effect occurs in roughly 10-20% of users; switching to an ARB resolves it.',
    mech: 'Inhibits angiotensin-converting enzyme so angiotensin I isn\'t converted to angiotensin II — less vasoconstriction, less aldosterone. ACE also breaks down bradykinin; the accumulated bradykinin is what causes the characteristic dry cough.' },

  // ── VITAMINS & MINERALS ──
  { id: 240, name: 'Vitamin D3', cat: 'vitamin', cls: 'Fat-soluble vitamin', hl: '~weeks', risk: 'Low', unit: 'IU', route: 'oral',
    desc: 'Cholecalciferol — produced in skin from UVB exposure to 7-dehydrocholesterol. Most northern-hemisphere populations are deficient because of latitude, indoor lifestyle, and sunscreen use.',
    mech: 'Converted in the liver to 25-OH-D (the storage form measured on blood panels), then in the kidney to active 1,25-(OH)2-D (calcitriol). Binds the vitamin D receptor (VDR), affecting calcium homeostasis, immune function, and gene expression across ~5% of the human genome.' },
  { id: 241, name: 'Vitamin K2 (MK-7)', cat: 'vitamin', cls: 'Fat-soluble vitamin', hl: '~3d', risk: 'Low', unit: 'mcg', route: 'oral',
    desc: 'Menaquinone-7 — the long-chain K2 form. Essential alongside high-dose D3 to direct supplemented calcium to bone rather than arteries.',
    mech: 'Activates Matrix Gla Protein (MGP), which prevents arterial calcification, AND osteocalcin, which directs calcium into bone matrix. Without sufficient K2, supplemented D3 can drive calcium into the wrong tissues — accelerating vascular calcification.' },
  { id: 242, name: 'Vitamin C', cat: 'vitamin', cls: 'Water-soluble vitamin', hl: '~30min', risk: 'Low', unit: 'mg', route: 'oral',
    desc: "Ascorbic acid — water-soluble antioxidant and cofactor for collagen synthesis. Humans (unlike most mammals) can't synthesize it, but most modern diets provide adequate amounts.",
    mech: 'Cofactor for prolyl and lysyl hydroxylases (collagen cross-linking) and for several biosynthetic and gene-regulatory enzymes. Acts as an electron donor for ROS neutralization. Bowel tolerance (osmotic diarrhea) limits practical high oral dosing.' },
  { id: 243, name: 'Vitamin B12', cat: 'vitamin', cls: 'Water-soluble vitamin', hl: '~6d', risk: 'Low', unit: 'mcg', route: 'sublingual',
    desc: 'Cobalamin — essential for neurological function and red blood cell production. Methylcobalamin is the preferred form for absorption and methylation support. Vegans and long-term metformin users are at deficiency risk.',
    mech: 'Cofactor for methionine synthase (converts homocysteine to methionine, supports methylation cycles) and methylmalonyl-CoA mutase (fat metabolism). Deficiency causes megaloblastic anemia and, if prolonged, irreversible peripheral nerve damage.' },
  { id: 244, name: 'Vitamin B6', cat: 'vitamin', cls: 'Water-soluble vitamin', hl: '~25d', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Pyridoxine. P5P (pyridoxal-5-phosphate) is the active coenzyme form. Critical for neurotransmitter synthesis and amino-acid metabolism — but dangerous in excess.',
    mech: 'Cofactor for over 100 enzymes — including those that synthesize serotonin, dopamine, and GABA. Long-term doses above 100mg/day can paradoxically cause peripheral neuropathy via sensory neuron toxicity, so more isn\'t always better.' },
  { id: 245, name: 'Folate (Methylated)', cat: 'vitamin', cls: 'Water-soluble vitamin', hl: '~3h', risk: 'Low', unit: 'mcg', route: 'oral',
    desc: 'L-methylfolate (5-MTHF) — the active form that bypasses MTHFR enzyme variants. Critical for methylation cycles, DNA synthesis, and red cell production.',
    mech: 'Donates methyl groups in the homocysteine-to-methionine remethylation cycle. The methylated form is needed for the ~40% of people with at least one MTHFR variant who don\'t efficiently convert synthetic folic acid into the active form.' },
  { id: 246, name: 'Magnesium Glycinate', cat: 'vitamin', cls: 'Mineral', hl: '~varies', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Highly bioavailable, well-tolerated magnesium form. The glycine chelation prevents the GI distress that plagues magnesium oxide and other inorganic salts.',
    mech: 'Magnesium is a cofactor for ~600 enzymes — most critically those involving ATP. Glycinate chelation allows transcellular absorption with minimal osmotic load on the gut. Calming effect comes from NMDA receptor modulation and HPA axis attenuation.' },
  { id: 247, name: 'Zinc Picolinate', cat: 'vitamin', cls: 'Mineral', hl: '~varies', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Highly bioavailable zinc form for immune, hormonal, and reproductive function. Critical not to exceed ~40mg/day long-term — chronic high zinc competes with copper absorption and causes deficiency.',
    mech: 'Cofactor for ~300 enzymes including those that modulate 5α-reductase and aromatase activity. Critical for testosterone synthesis in Leydig cells and for immune-cell function. Picolinate chelation provides better absorption than oxide or carbonate forms.' },
  { id: 248, name: 'Boron', cat: 'vitamin', cls: 'Trace mineral', hl: '~21h', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Trace mineral with limited but interesting research suggesting effects on SHBG, free testosterone, and bone/joint health. The doses needed for hormonal effects (~10mg/day) are well above typical dietary intake.',
    mech: 'Mechanism remains incompletely understood. Best evidence: lowers SHBG, raising the free testosterone fraction. Likely also affects vitamin D metabolism and bone matrix integrity through subtle enzymatic effects on steroid and mineral homeostasis.' },

  // ── SUPPLEMENTS ──
  { id: 270, name: 'Omega-3 (EPA/DHA)', cat: 'supplement', cls: 'Essential fatty acid', hl: '~varies', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Fish oil — eicosapentaenoic acid (EPA) and docosahexaenoic acid (DHA). Anti-inflammatory and cardiovascular research foundations are among the strongest in nutritional science.',
    mech: 'Incorporated into cell membranes, shifting eicosanoid synthesis toward anti-inflammatory Series-3 prostaglandins rather than pro-inflammatory Series-2. EPA dominates the mood and triglyceride effects; DHA dominates brain structural support.' },
  { id: 271, name: 'Creatine Monohydrate', cat: 'supplement', cls: 'Performance', hl: '~3h', risk: 'Low', unit: 'g', route: 'oral',
    desc: 'Most-researched supplement in sports nutrition with hundreds of trials. Strength, power, hydration, and increasingly neurological support. Daily 5g maintenance with no need to load.',
    mech: 'Stored as phosphocreatine in muscle and brain — donates a phosphate to ADP to rapidly regenerate ATP during short, intense work. Also raises intracellular water content (cell volumization), which itself signals anabolism through cell-swelling pathways.' },
  { id: 272, name: 'Ashwagandha', cat: 'supplement', cls: 'Adaptogen', hl: '~varies', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Withania somnifera — adaptogenic herb with the largest body of clinical research among Ayurvedic compounds. KSM-66 and Sensoril are the validated, standardized extracts with peer-reviewed efficacy.',
    mech: 'Withanolide-mediated modulation of the HPA axis significantly lowers the cortisol response to stress. Also has modest aromatase-inhibiting and SHBG-lowering effects, accounting for the mild testosterone elevation seen across trials.' },
  { id: 273, name: 'Turkesterone', cat: 'supplement', cls: 'Ecdysteroid', hl: '~varies', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Ecdysteroid from the Ajuga turkestanica plant. Popular online claims around \'natural anabolic\' effects; controlled human studies are sparse and unimpressive.',
    mech: 'Activates estrogen receptor β (NOT androgen receptors despite the marketing). Some effect on protein synthesis via ERβ signalling but nothing comparable to anabolic steroids. Doesn\'t suppress HPTA because it doesn\'t touch the androgen axis at all.' },
  { id: 274, name: 'Berberine', cat: 'supplement', cls: 'Alkaloid', hl: '~5h', risk: 'Low', unit: 'mg', route: 'oral',
    desc: "Plant alkaloid from goldenseal, barberry, and other plants. Glucose-lowering effects rival metformin in mild type-2 diabetes, hence the 'nature's metformin' nickname.",
    mech: 'AMPK activator (same upstream target as metformin). Improves insulin sensitivity, reduces hepatic gluconeogenesis, and lowers lipid levels. Also has direct antimicrobial effects in the gut that may favorably alter the microbiome.' },
  { id: 275, name: 'NAC', cat: 'supplement', cls: 'Amino acid', hl: '~6h', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'N-acetylcysteine — cysteine prodrug with use cases ranging from acetaminophen overdose to mental health (OCD, depression) and respiratory disease.',
    mech: "Donates cysteine for glutathione synthesis, replenishing the cell's main antioxidant. The free thiol group also directly breaks disulfide bonds in mucus (mucolytic action). CNS effects come from glutamate modulation in the prefrontal cortex." },
  { id: 276, name: 'TUDCA', cat: 'supplement', cls: 'Bile acid', hl: '~varies', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Tauroursodeoxycholic acid — bile acid researched for liver protection, endoplasmic-reticulum stress reduction, and cholestatic liver disease.',
    mech: 'Reduces endoplasmic-reticulum stress and prevents apoptosis in hepatocytes. Displaces toxic hydrophobic bile acids in the bile pool with this hydrophilic alternative. Especially useful during oral steroid cycles to mitigate the liver burden.' },
  { id: 277, name: 'CoQ10 (Ubiquinol)', cat: 'supplement', cls: 'Antioxidant', hl: '~33h', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Mitochondrial coenzyme Q10 in its reduced ubiquinol form (the active state). Cellular synthesis declines with age and is inhibited by statins — making supplementation particularly relevant for 40+ or statin users.',
    mech: 'Electron carrier in the mitochondrial electron transport chain (between complex I and III). Also acts as a lipophilic antioxidant protecting membranes from peroxidation. Statin-induced muscle pain is partially mediated by reduced CoQ10 synthesis.' },
  { id: 278, name: 'NMN', cat: 'supplement', cls: 'NAD+ precursor', hl: '~varies', risk: 'Low', unit: 'mg', route: 'oral',
    desc: "Nicotinamide mononucleotide — direct NAD+ precursor popularised by David Sinclair's longevity research at Harvard. Whether oral NMN actually raises tissue NAD+ in humans is still debated.",
    mech: 'Converted to NAD+ via NMNAT enzymes after cellular uptake. NAD+ is required for sirtuin activity, DNA repair (PARPs), and mitochondrial function — all of which decline measurably with age. The supplementation hypothesis is replacement of age-related decline.' },
  { id: 279, name: 'NR (Nicotinamide Riboside)', cat: 'supplement', cls: 'NAD+ precursor', hl: '~varies', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Alternative NAD+ precursor (Tru Niagen). Better-tolerated than niacin — no flushing reaction. Same downstream NAD+ uplift as NMN in human trials.',
    mech: 'Phosphorylated to NMN, then converted to NAD+. The pathway has one extra step versus NMN supplementation but avoids the flushing reaction of high-dose niacin via a separate metabolic route. Similar tissue NAD+ effects in trials.' },
  { id: 280, name: 'Tongkat Ali', cat: 'supplement', cls: 'Botanical', hl: '~varies', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Eurycoma longifolia root extract. Eurycomanone-standardized extracts (e.g., Physta) have the most clinical research support — modest but real testosterone and libido effects.',
    mech: 'Eurycomanone increases steroidogenic enzyme activity and reduces SHBG — modestly raising free testosterone. Also has direct stress-axis effects, which is why fatigue improvement and libido benefits frequently appear together in trials.' },
  { id: 281, name: 'Fadogia Agrestis', cat: 'supplement', cls: 'Botanical', hl: '~varies', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'African shrub root popularized in fitness circles. Rat studies suggest testosterone elevation; human data is virtually absent. Often stacked with Tongkat Ali on theoretical complementarity, not evidence.',
    mech: 'Proposed mechanism is increased Leydig-cell sensitivity to LH and possibly direct LH stimulation — but solid human data is missing. The lack of long-term safety data is the main reason cycling on/off is recommended by users.' },
  { id: 282, name: 'Cistanche', cat: 'supplement', cls: 'Botanical', hl: '~varies', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Desert plant (Cistanche tubulosa) extract. Echinacosides are the standardized constituent. Traditional Chinese Medicine use for kidney/yang tonification with libido and energy claims.',
    mech: 'Echinacosides and acteoside have mixed effects: weak phytoestrogen activity, anti-inflammatory action, and neuroprotection. Effects on libido and energy are likely multifactorial rather than a single clean receptor mechanism.' },
  { id: 283, name: 'Alpha GPC', cat: 'supplement', cls: 'Choline source', hl: '~4h', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'α-glycerophosphocholine — one of the most bioavailable choline forms. Used as a nootropic and in clinical research for age-related cognitive decline.',
    mech: 'Crosses the blood-brain barrier and donates choline for acetylcholine synthesis. Also a phospholipid precursor supporting cell-membrane integrity. Acute focus benefit is dose-dependent; chronic dosing supports the membrane phospholipid pool.' },
  { id: 284, name: 'Apigenin', cat: 'supplement', cls: 'Flavonoid', hl: '~varies', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Flavonoid found in chamomile, parsley, and other plants. Mild aromatase inhibition AND GABA-A modulation explain the sleep and stress effects.',
    mech: 'Binds GABA-A receptors as a positive allosteric modulator (similar mechanism to benzodiazepines but much weaker). Also weakly inhibits aromatase. Provides antioxidant and anti-inflammatory activity at higher doses.' },
  { id: 285, name: 'Inositol (Myo)', cat: 'supplement', cls: 'Pseudovitamin', hl: '~varies', risk: 'Low', unit: 'g', route: 'oral',
    desc: 'Myo-inositol — sugar alcohol that acts as a second messenger for several hormone receptors. Strongest clinical evidence is for PCOS and insulin sensitivity. Typically dosed in grams.',
    mech: 'Component of phosphatidylinositol — the precursor for inositol triphosphate (IP3), a second messenger in insulin and FSH signalling. Restoring cellular inositol normalizes ovarian function in PCOS and improves cellular insulin response.' },
  { id: 286, name: 'L-Carnitine', cat: 'supplement', cls: 'Amino acid', hl: '~varies', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Amino-acid derivative critical for transporting long-chain fatty acids into mitochondria. Endogenous synthesis is usually adequate; supplementation effects are modest. ALCAR (acetyl form) for cognitive use; L-carnitine L-tartrate for performance.',
    mech: 'Shuttles long-chain fatty acids across the inner mitochondrial membrane as carnitine-acylcarnitine for β-oxidation. ALCAR crosses the blood-brain barrier and provides cognitive effects via acetyl-CoA donation in neurons.' },
  { id: 287, name: 'Taurine', cat: 'supplement', cls: 'Amino acid', hl: '~1h', risk: 'Low', unit: 'g', route: 'oral',
    desc: 'Conditionally essential amino acid. Cardioprotective, supports eye health, and recently the subject of major longevity research after a 2023 Cell paper showed lifespan extension in animals.',
    mech: 'Bile-acid conjugation, membrane stabilization, calcium homeostasis modulation, and osmotic regulation. The cramping-relief effect on AAS cycles is via correction of the taurine depletion that some compounds (notably trenbolone) induce.' },
  { id: 288, name: 'Glycine', cat: 'supplement', cls: 'Amino acid', hl: '~varies', risk: 'Low', unit: 'g', route: 'oral',
    desc: 'Simplest amino acid. Functions as an inhibitory neurotransmitter in the spinal cord and brainstem. 3g pre-bed reliably improves sleep depth and reduces core body temperature.',
    mech: 'Binds inhibitory glycine receptors (separate from GABA) and acts as a co-agonist at NMDA receptors. Pre-bed dosing drops core body temperature by promoting peripheral vasodilation — which improves sleep onset and depth.' },
  { id: 289, name: 'Spermidine', cat: 'supplement', cls: 'Polyamine', hl: '~varies', risk: 'Low', unit: 'mg', route: 'oral',
    desc: 'Endogenous polyamine that declines with age. Wheat-germ-derived extracts are the most studied for autophagy induction and lifespan support.',
    mech: 'Induces autophagy through inhibition of acetyltransferase EP300 — autophagy is the cellular cleanup process that maintains protein quality across the lifespan. Animal studies show robust lifespan extension; human data is suggestive but early.' },
];

// Search aliases — alternate names a user is likely to type that a compound's
// `name` doesn't already contain (brand names, gym slang, no-hyphen / alt
// spellings, chemical synonyms). Keyed by exact compound name; folded into the
// Library search alongside name + class. Not shown anywhere in the UI. Terms that
// are already a substring of the name are omitted (the name search covers them).
export const COMPOUND_ALIASES: Record<string, string[]> = {
  // Peptides
  'BPC-157': ['BPC', 'BPC157', 'Body Protection Compound'],
  'TB-500': ['TB500', 'TB-4', 'TB4', 'Thymosin Beta-4'],
  'CJC-1295 no DAC': ['CJC1295', 'Mod GRF 1-29', 'Modified GRF'],
  'CJC-1295 DAC': ['CJC1295'],
  Sermorelin: ['GRF 1-29', 'Geref'],
  Tesamorelin: ['Egrifta'],
  'HGH (Somatropin)': ['Human Growth Hormone', 'Growth Hormone'],
  'IGF-1 LR3': ['IGF1', 'LR3', 'Long R3 IGF-1'],
  'PT-141': ['Bremelanotide', 'Vyleesi'],
  'Melanotan II': ['MT2', 'MT-2', 'MTII', 'Melanotan 2'],
  'Melanotan I': ['MT1', 'MT-1', 'MTI', 'Melanotan 1', 'Afamelanotide', 'Scenesse'],
  Epithalon: ['Epitalon', 'Epithalone'],
  'AOD-9604': ['AOD'],
  'GHK-Cu': ['GHK', 'Copper Peptide', 'Copper Tripeptide'],
  Cagrilintide: ['Cagri'],
  'Thymosin Alpha-1': ['Thymalfasin', 'Zadaxin'],

  // SARMs
  'Ostarine (MK-2866)': ['MK2866', 'Enobosarm', 'Ostabolic'],
  'Ligandrol (LGD-4033)': ['LGD4033', 'Anabolicum'],
  'RAD-140 (Testolone)': ['RAD140'],
  'Cardarine (GW-501516)': ['GW501516', 'GW1516', 'Endurobol'],
  'MK-677 (Ibutamoren)': ['MK677', 'Nutrobal'],
  'Andarine (S4)': ['S-4', 'GTx-007'],
  'SR9009 (Stenabolic)': ['SR-9009'],
  S23: ['S-23'],

  // Steroids
  'Testosterone Cypionate': ['Test C', 'Test Cyp', 'Depo-Testosterone'],
  'Testosterone Enanthate': ['Test E', 'Test Enanthate'],
  'Testosterone Propionate': ['Test P', 'Test Prop'],
  'Testosterone Undecanoate': ['Test U', 'Nebido', 'Aveed', 'Andriol'],
  'Testosterone Suspension': ['Test Susp', 'Aquaviron'],
  'Sustanon 250': ['Sust', 'Omnadren'],
  'Trenbolone Acetate': ['Tren', 'Tren Ace', 'Finaplix'],
  'Trenbolone Enanthate': ['Tren', 'Tren E'],
  'Nandrolone Decanoate (Deca)': ['Deca-Durabolin', 'Deca Durabolin'],
  'Nandrolone Phenylpropionate (NPP)': ['Durabolin'],
  'Masteron (Drostanolone)': ['Drostanolone Propionate', 'Drostanolone Enanthate'],
  'Primobolan (Methenolone)': ['Methenolone Enanthate', 'Methenolone Acetate'],
  'Equipoise (Boldenone)': ['Boldenone Undecylenate'],
  'Dianabol (Methandrostenolone)': ['Dbol', 'D-bol', 'Methandienone', 'Naposim'],
  'Anadrol (Oxymetholone)': ['Drol', 'Anadrol-50', 'A-bombs'],
  'Winstrol (Stanozolol)': ['Winny', 'Winnie', 'Stromba'],
  Turinabol: ['Tbol', 'T-bol', 'Oral Turinabol'],
  'Halotestin (Fluoxymesterone)': ['Halo'],
  Superdrol: ['Methasterone', 'Methyldrostanolone'],
  'DHB (1-Test Cyp)': ['Dihydroboldenone', '1-Testosterone'],

  // GLP-1s
  Semaglutide: ['Ozempic', 'Wegovy', 'Rybelsus'],
  Tirzepatide: ['Mounjaro', 'Zepbound'],
  Liraglutide: ['Victoza', 'Saxenda'],
  Dulaglutide: ['Trulicity'],

  // AIs / SERMs
  Anastrozole: ['Arimidex', 'Adex'],
  Exemestane: ['Aromasin'],
  Letrozole: ['Femara'],
  Tamoxifen: ['Nolvadex', 'Nolva'],
  Clomiphene: ['Clomid'],
  Raloxifene: ['Evista'],

  // Prolactin
  Cabergoline: ['Dostinex'],
  Bromocriptine: ['Parlodel', 'Cycloset'],

  // FGFR3
  Vosoritide: ['Voxzogo'],
  Infigratinib: ['Truseltiq'],
  Erdafitinib: ['Balversa'],
  Pemigatinib: ['Pemazyre'],
  Futibatinib: ['Lytgobi'],

  // Hormones
  'Liothyronine (T3)': ['Cytomel'],
  'Levothyroxine (T4)': ['Synthroid'],
  'Insulin (Humalog)': ['Lispro'],
  'Insulin (Humulin R)': ['Regular Insulin'],
  Estradiol: ['Estrogen', 'E2', 'Oestradiol'],
  DHEA: ['Dehydroepiandrosterone'],
  HCG: ['Human Chorionic Gonadotropin', 'Pregnyl', 'Novarel', 'Ovidrel'],

  // Medications
  Metformin: ['Glucophage'],
  Finasteride: ['Propecia', 'Proscar'],
  Dutasteride: ['Avodart'],
  Tadalafil: ['Cialis'],
  Sildenafil: ['Viagra'],
  Minoxidil: ['Rogaine'],
  Modafinil: ['Provigil'],
  Rapamycin: ['Sirolimus', 'Rapamune'],
  Acarbose: ['Precose', 'Glucobay'],
  Desmopressin: ['DDAVP'],
  Telmisartan: ['Micardis'],
  Lisinopril: ['Prinivil', 'Zestril'],

  // Vitamins & minerals
  'Vitamin D3': ['Cholecalciferol', 'Vit D'],
  'Vitamin K2 (MK-7)': ['Menaquinone', 'Vit K'],
  'Vitamin C': ['Ascorbic Acid', 'Vit C'],
  'Vitamin B12': ['Cobalamin', 'Methylcobalamin'],
  'Vitamin B6': ['Pyridoxine', 'P5P'],
  'Folate (Methylated)': ['Folic Acid', 'Methylfolate', '5-MTHF', 'L-Methylfolate'],

  // Supplements
  'Omega-3 (EPA/DHA)': ['Fish Oil', 'Omega 3', 'Omega3'],
  Ashwagandha: ['KSM-66', 'Withania'],
  NAC: ['N-Acetylcysteine', 'N-Acetyl Cysteine', 'Acetylcysteine'],
  TUDCA: ['Tauroursodeoxycholic Acid'],
  'CoQ10 (Ubiquinol)': ['Coenzyme Q10', 'Ubiquinone'],
  NMN: ['Nicotinamide Mononucleotide'],
  'NR (Nicotinamide Riboside)': ['Niagen'],
  'Tongkat Ali': ['Longjack', 'Eurycoma'],
  'Alpha GPC': ['Alpha-GPC', 'Choline Alfoscerate'],
  'Inositol (Myo)': ['Myo-Inositol', 'Myoinositol'],
  'L-Carnitine': ['L-Carnitine L-Tartrate', 'Acetyl-L-Carnitine', 'ALCAR'],
};

// Alternate search terms for a catalogue compound (empty for customs / no aliases).
export const compoundAliases = (name: string): string[] => COMPOUND_ALIASES[name] ?? [];

// Lookup helpers.
export const compoundByName = (name: string): Compound | undefined =>
  LIBRARY.find((c) => c.name === name);

// Match key for compound names: lowercase, letters and digits only, so
// "BPC 157", "bpc-157" and "BPC157 " are the same key (C7 #3, #5).
export const compoundKey = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '');

// Library search (C7 #5): a compound matches when the query's key is inside the
// key of its name, class or an alias. Keys come from compoundSearchKeys once per
// list, not per keystroke.
export const compoundSearchKeys = (c: Pick<Compound, 'name' | 'cls'>): string[] =>
  [c.name, c.cls || '', ...compoundAliases(c.name)].map(compoundKey).filter(Boolean);
export const compoundMatchesQuery = (keys: string[], query: string): boolean => {
  const k = compoundKey(query);
  return !k || keys.some((x) => x.includes(k));
};

// Catalogue entry for a name as a person might type it: the exact name, else the
// same name or one of its aliases under compoundKey ("Aromasin" -> Exemestane).
export const resolveCompound = (name: string): Compound | undefined => {
  const exact = compoundByName(name);
  if (exact) return exact;
  const k = compoundKey(name);
  if (!k) return undefined;
  return LIBRARY.find((c) => compoundKey(c.name) === k || compoundAliases(c.name).some((a) => compoundKey(a) === k));
};

// A stack row's compound: the catalogue entry, else one of the user's own (same key rule).
export const findCompound = (name: string, customs: { name: string }[]): Compound | undefined => {
  const hit = resolveCompound(name);
  if (hit) return hit;
  const k = compoundKey(name);
  return k ? (customs.find((c) => compoundKey(c.name) === k) as Compound | undefined) : undefined;
};

export const categoryMeta = (catId: string): Category =>
  CATEGORIES.find((c) => c.id === catId) || { id: catId, l: catId, c: '#52525b' };
