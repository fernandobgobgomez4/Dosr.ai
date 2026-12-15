// Deep compound detail data — mechanism, benefits, side effects and
// studies. Ported verbatim from the web build's COMPOUND_DETAILS
// (App.jsx.txt:634-2140). Keyed by compound name; compounds without an entry
// fall back to the basic LIBRARY record via getCompoundDetail().

export type Study = { year: number; finding: string; journal: string };

export type CompoundDetail = {
  mechanism: string;
  benefits: string[];
  sideEffects: string[];
  studies: Study[];
};

export const COMPOUND_DETAILS: Record<string, CompoundDetail> = {
  'BPC-157': {
    mechanism: 'Pentadecapeptide derived from human gastric juice. Promotes angiogenesis (new blood vessel formation), accelerates fibroblast proliferation, and modulates the nitric oxide / dopamine systems for systemic healing effects.',
    benefits: [
      'Accelerated tendon and ligament healing',
      'Improved gut lining repair (used in IBD and ulcer research)',
      'Reduced systemic inflammation',
      'Joint pain relief, especially knee and elbow',
      'Faster post-surgical recovery in animal models',
    ],
    sideEffects: [
      'Generally very well tolerated — one of the cleanest peptides',
      'Mild injection site irritation',
      'Rare reports of dizziness or nausea at higher doses',
      'No documented long-term human safety data',
    ],
    studies: [
      { year: 2018, finding: 'Significantly accelerated Achilles tendon healing in rat model versus saline control', journal: 'J Orthop Res' },
      { year: 2014, finding: 'Demonstrated protective effect on gastric mucosa from NSAID-induced damage', journal: 'Curr Pharm Des' },
      { year: 2011, finding: 'Counteracted muscle crush injury and improved functional recovery', journal: 'Med Sci Monit' },
    ],
  },
  'TB-500': {
    mechanism: "Synthetic version of Thymosin Beta-4's active region. Binds to actin and promotes cell migration, accelerating tissue repair and reducing inflammation systemically rather than locally.",
    benefits: [
      'Systemic soft-tissue and connective tissue repair',
      'Improved flexibility and reduced muscle stiffness',
      'Hair regrowth (anecdotal)',
      'Anti-inflammatory effects',
    ],
    sideEffects: [
      'Lethargy and head fog in the first weeks (commonly reported)',
      'Mild flu-like symptoms first week',
      "Theoretical cancer risk — TB-4 promotes cell migration, which is why it's banned in WADA sports",
      'Limited human safety data',
    ],
    studies: [
      { year: 2010, finding: 'Improved cardiac function recovery after myocardial infarction in mouse model', journal: 'Ann NY Acad Sci' },
      { year: 2008, finding: 'Promoted dermal wound healing through angiogenesis', journal: 'Wound Repair Regen' },
    ],
  },
  Ipamorelin: {
    mechanism: 'Pentapeptide ghrelin-receptor agonist (GHSR1a). Selectively triggers pulsatile GH release from the pituitary without significantly elevating cortisol, prolactin, or aldosterone — distinguishing it from older GHRPs.',
    benefits: [
      'Increased natural GH pulses without IGF-1 spikes',
      'Improved sleep depth and REM',
      'Better recovery and fat metabolism',
      'Cleaner side-effect profile than GHRP-2 or GHRP-6',
      'No appetite stimulation (unlike GHRP-6)',
    ],
    sideEffects: [
      'Tingling/numbness in extremities (transient)',
      'Mild head rush after injection',
      'Water retention at higher doses',
      'Tachyphylaxis if dosed too frequently',
    ],
    studies: [
      { year: 2003, finding: 'Selectively stimulated GH release without affecting cortisol or prolactin in healthy humans', journal: 'Eur J Endocrinol' },
      { year: 1998, finding: 'Initial characterization showing high specificity for ghrelin receptor', journal: 'Peptides' },
    ],
  },
  'CJC-1295 no DAC': {
    mechanism: "Modified GHRH analogue (1-29 fragment). Stimulates the pituitary's somatotrophs to release GH in natural pulses. The 'no DAC' variant has a short half-life, preserving pulsatile signaling.",
    benefits: [
      'Amplifies natural GH pulses synergistically with GHRPs',
      'Short half-life preserves natural pulse pattern',
      'Improved body composition and recovery',
      'No DAC modification means cleaner pharmacokinetics',
    ],
    sideEffects: ['Site irritation (rare)', 'Headache early in cycle', 'Fatigue if dosed too late in day'],
    studies: [
      { year: 2006, finding: 'Pulsatile GH release patterns preserved with short-acting GHRH analogues', journal: 'J Clin Endocrinol Metab' },
    ],
  },
  Semaglutide: {
    mechanism: 'GLP-1 receptor agonist. Slows gastric emptying, increases insulin secretion in response to glucose, suppresses glucagon, and acts centrally on hypothalamic appetite circuits to reduce hunger and food noise.',
    benefits: [
      'Average 15% body weight loss over 68 weeks (STEP 1 trial)',
      'Significant reduction in food noise / cravings',
      'Improved glycemic control and HbA1c',
      'Cardiovascular risk reduction in patients with established CV disease',
      'Reduced inflammation markers',
    ],
    sideEffects: [
      'Nausea, especially in the first weeks and after dose increases (most common)',
      'Constipation or diarrhea',
      'Gallbladder issues at higher doses',
      'Muscle loss if protein intake inadequate',
      'Pancreatitis risk (rare)',
      'Black box warning: thyroid C-cell tumors in rodents',
    ],
    studies: [
      { year: 2021, finding: 'STEP 1 trial: 14.9% mean body weight loss vs 2.4% placebo over 68 weeks', journal: 'NEJM' },
      { year: 2016, finding: 'SUSTAIN-6 trial showed reduced cardiovascular events in T2D patients', journal: 'NEJM' },
    ],
  },
  Tirzepatide: {
    mechanism: 'Synthetic 39-amino-acid peptide acting as dual agonist at both GIP (glucose-dependent insulinotropic polypeptide) and GLP-1 receptors. The GIP component appears to enhance GLP-1\'s metabolic effects synergistically — outcomes consistently exceed GLP-1 monotherapy across SURPASS and SURMOUNT trials. Brand names: Mounjaro (T2D), Zepbound (obesity).',
    benefits: [
      'Strongest GLP-1-class weight loss to date — ~22.5% body weight at 15 mg (SURMOUNT-1)',
      'Glycemic control superior to semaglutide head-to-head (SURPASS-2)',
      'Cardiovascular and BP benefits documented in trials',
      'Single weekly injection',
      'Significant reduction in MASLD/MAFLD markers',
    ],
    sideEffects: [
      'Nausea, vomiting, diarrhea — most common in the first weeks and after dose increases',
      'Muscle loss (~25-40% of weight lost is lean mass without resistance training and protein focus)',
      'Gallbladder issues (cholelithiasis) — class effect of rapid weight loss',
      'Pancreatitis risk (rare but documented)',
      'Black-box: thyroid C-cell tumors in rodents (not yet observed in humans)',
      'Rebound weight gain on discontinuation in most users',
    ],
    studies: [
      { year: 2022, finding: 'SURMOUNT-1: 20.9% mean weight loss at 15 mg vs 3.1% placebo over 72 weeks', journal: 'NEJM' },
      { year: 2021, finding: 'SURPASS-2: superior HbA1c and weight outcomes vs semaglutide 1 mg in T2D', journal: 'NEJM' },
    ],
  },
  'Testosterone Cypionate': {
    mechanism: 'Long-ester ester of testosterone. Once injected, slowly releases free testosterone over 7-10 days as enzymes cleave the cypionate ester. Activates androgen receptors throughout the body.',
    benefits: [
      'Restored libido, energy, and mood at TRT levels',
      'Increased muscle mass and strength',
      'Improved bone density',
      'Better recovery and red blood cell production',
      'Cognitive and emotional benefits at proper E2',
    ],
    sideEffects: [
      'Hematocrit elevation (thicker blood)',
      'Estradiol (E2) elevation in some users',
      'Acne, oily skin, accelerated hair loss in genetically prone individuals',
      'Testicular atrophy',
      'Suppressed natural production',
      'Cardiovascular risks if E2/lipids/BP poorly managed',
    ],
    studies: [
      { year: 2018, finding: 'TRT in hypogonadal men associated with reduced cardiovascular events vs untreated', journal: 'Eur Heart J' },
      { year: 2010, finding: 'Testosterone replacement improved insulin sensitivity in T2D men', journal: 'Eur J Endocrinol' },
    ],
  },
  'Trenbolone Acetate': {
    mechanism: '19-nor steroid with extreme androgen receptor binding (~5x testosterone). Does not aromatize but activates progesterone receptors. Was originally a veterinary cattle implant (Finaplix-H, 200 mg pellets) — never approved for human use; pharma-grade Parabolan was pulled from the human market in 1997. Acetate ester gives ~3-day half-life.',
    benefits: [
      'Aggressive recomposition — simultaneous fat loss and lean tissue gain',
      'Strength gains disproportionate to mass gains',
      "No water retention ('dry' look)",
      'Strong nutrient partitioning effects',
      "Hardening, vascularity, and cosmetic 'look' pre-contest",
    ],
    sideEffects: [
      'Severe insomnia and night sweats',
      "Anxiety, irritability, aggression ('tren rage') — animal models showed degraded cognition and Aβ42 (amyloid-beta-42) accumulation in male rat brains",
      'Hypertension, severely reduced cardio capacity, endothelial dysfunction',
      'Prolactin elevation',
      'Tren cough on injection',
      'Crashed HDL, elevated kidney stress markers',
      'No human clinical trial data — entire risk/benefit picture is veterinary + anecdote',
    ],
    studies: [
      { year: 2010, finding: 'Greater anabolic-to-androgenic ratio than testosterone in animal models — but never tested clinically in humans', journal: 'Endocrinology' },
      { year: 2018, finding: 'Male rats given trenbolone injections accumulated Aβ42 in brain tissue — implication for cognitive risk in chronic users', journal: 'Behav. Brain Res.' },
    ],
  },
  'Anavar (Oxandrolone)': {
    mechanism: 'DHT-derived oral steroid with mild anabolic activity and very low androgenic effect. Resists aromatization. The 17-alpha alkylation makes it orally bioavailable but mildly hepatotoxic.',
    benefits: [
      'Strength gains without significant water retention',
      'Mild on side effects compared to other orals',
      'Suitable for cuts and lean recomp',
      'Generally safer for women',
      'Improves muscle hardness',
    ],
    sideEffects: [
      'Liver enzyme elevation (mild but real)',
      'Lipid disruption (HDL crash)',
      'HPTA suppression',
      'Mild androgenic sides at higher doses',
      'Often counterfeited',
    ],
    studies: [
      { year: 2003, finding: 'Oxandrolone improved nitrogen retention and lean mass in burn patients', journal: 'J Burn Care Rehabil' },
    ],
  },
  Anastrozole: {
    mechanism: 'Reversible non-steroidal aromatase inhibitor. Blocks the aromatase enzyme that converts androgens to estrogens. Used to manage E2 during testosterone-based protocols.',
    benefits: [
      'Lowers estradiol by blocking aromatase',
      'Prevents gynecomastia development',
      'Reduces water retention',
      'Reversible binding (unlike Aromasin)',
    ],
    sideEffects: [
      'Joint pain if E2 crashed',
      'Mood / libido tank with low E2',
      'Lipid worsening',
      'Bone density concerns long-term',
      'Too much lowers estradiol too far (joint pain, low libido, low mood)',
    ],
    studies: [
      { year: 2008, finding: 'Anastrozole improved testosterone levels in older men with low T', journal: 'J Clin Endocrinol Metab' },
    ],
  },
  Cabergoline: {
    mechanism: 'Long-acting dopamine D2 receptor agonist. Suppresses prolactin secretion from the anterior pituitary. Useful for prolactin-related side effects from 19-nor compounds.',
    benefits: [
      'Effective prolactin suppression',
      'Improves libido and erectile quality (low prolactin enables both)',
      'Long half-life — twice weekly dosing only',
    ],
    sideEffects: [
      'Nausea (common, especially first doses)',
      'Orthostatic hypotension',
      'Headache',
      'Nasal congestion',
      "Cardiac valve issues at high cumulative doses (concern in Parkinson's research)",
      'Mood changes',
    ],
    studies: [
      { year: 1994, finding: 'Cabergoline reduced prolactin levels for >14 days from a single dose', journal: 'J Clin Endocrinol Metab' },
    ],
  },
  'MK-677 (Ibutamoren)': {
    mechanism: 'Oral non-peptide growth hormone secretagogue and ghrelin receptor agonist. Does NOT increase the number of GH pulses per day — it amplifies the strength of each natural pulse. Single oral dose elevates GH and IGF-1 for ~24 h. Not a SARM (commonly miscategorized) and does not suppress endogenous testosterone or HPTA.',
    benefits: [
      'Sustained 24 h IGF-1 elevation from a single oral dose — no injection or refrigeration',
      'Cheaper, more convenient than injectable HGH for similar IGF-1 outcomes in many users',
      'Improved sleep depth, skin, hair, and connective-tissue feel',
      'Anti-catabolic — preserves nitrogen balance even in steep caloric deficits',
      'Strong appetite stimulation (useful for hardgainers)',
    ],
    sideEffects: [
      'Raises fasting blood glucose ~5 mg/dL on average and decreases insulin sensitivity',
      'Reactive hypoglycemia possible in users with developing insulin resistance',
      'Significant water retention, especially first 4-6 weeks',
      'Numbness/tingling in extremities (median nerve compression from edema)',
      'Lethargy if dosed at the wrong time of day',
      'Long-term use in those with poor glucose control accelerates progression toward type 2 diabetes',
    ],
    studies: [
      { year: 2008, finding: '2-year MK-677 in elderly: GH/IGF-1 increased to young-adult levels, modest lean mass gain. Fasting glucose rose ~5 mg/dL and insulin sensitivity fell.', journal: 'Ann Intern Med' },
      { year: 1997, finding: 'In healthy adults on a 14-day caloric deficit (18 kcal/kg/day), 25 mg MK-677 prevented the negative nitrogen balance seen with placebo', journal: 'J Clin Endocrinol Metab' },
    ],
  },
  'Ostarine (MK-2866)': {
    mechanism: 'Selective androgen receptor modulator (SARM). Binds to androgen receptors with tissue-selectivity, promoting muscle and bone effects with reduced androgenic effects vs anabolic steroids.',
    benefits: [
      'Mild lean muscle gains',
      'Joint healing properties',
      'Strength preservation in cuts',
      'Less suppressive than other SARMs',
      'Oral, no injections',
    ],
    sideEffects: [
      'Suppresses natural testosterone at higher doses',
      'Liver enzyme elevation possible',
      'Vision changes (yellow tint, rare)',
      'Long detection window for tested athletes',
      'Counterfeit products common',
    ],
    studies: [
      { year: 2013, finding: 'Ostarine preserved lean mass in cancer cachexia patients', journal: 'J Cachexia Sarcopenia Muscle' },
    ],
  },
  Rapamycin: {
    mechanism: 'mTOR inhibitor. Suppresses the mTORC1 complex involved in cell growth and metabolism. Originally an immunosuppressant, now researched for longevity due to its effects on autophagy and cellular senescence.',
    benefits: [
      'Extended lifespan in mice (most replicated longevity intervention)',
      'Improved cognitive markers in aging research',
      'Enhanced autophagy',
      'May reduce age-related inflammation',
      'Cardioprotective effects in animal studies',
    ],
    sideEffects: [
      'Mouth sores (most common)',
      'Insulin resistance (transient)',
      'Lipid panel changes',
      'Immunosuppression at higher doses',
      'Potential for opportunistic infections',
      'Long-term human longevity data limited',
    ],
    studies: [
      { year: 2009, finding: 'Rapamycin extended median lifespan in genetically heterogeneous mice', journal: 'Nature' },
      { year: 2018, finding: 'Improved immune function in elderly humans (PEARL trial framework)', journal: 'Sci Transl Med' },
    ],
  },
  Metformin: {
    mechanism: 'Biguanide that activates AMPK, suppresses hepatic gluconeogenesis, and improves peripheral insulin sensitivity. Decreases mitochondrial Complex I activity slightly, which may underlie longevity effects.',
    benefits: [
      'Improves insulin sensitivity and glycemic control',
      'Modest weight loss',
      'May reduce cancer risk in epidemiologic data',
      'Cardiovascular protective in T2D',
      'Longevity research applications',
    ],
    sideEffects: [
      'GI upset, especially early (diarrhea, nausea)',
      'B12 depletion long-term — supplement',
      'Lactic acidosis (rare, in renal impairment)',
      'May blunt training adaptations slightly',
    ],
    studies: [
      { year: 2014, finding: 'Metformin users had lower all-cause mortality than non-diabetic controls in retrospective study', journal: 'Diabetes Obes Metab' },
      { year: 2017, finding: 'TAME trial framework: targeting aging with metformin', journal: 'JAGS' },
    ],
  },
  'HGH (Somatropin)': {
    mechanism: 'Recombinant 191-amino acid human growth hormone, identical to pituitary-secreted GH. Stimulates IGF-1 production from the liver, which mediates most growth and metabolic effects.',
    benefits: [
      'Increased lean mass and reduced body fat',
      'Improved skin elasticity and hair quality',
      'Enhanced sleep depth',
      'Faster injury recovery',
      'Bone density improvements',
      'Increased IGF-1 levels',
    ],
    sideEffects: [
      'Carpal tunnel syndrome (very common at higher doses)',
      'Water retention and bloating',
      'Insulin resistance / elevated fasting glucose',
      'Joint pain',
      'Potential acromegaly features at sustained high doses',
      'Cancer concerns for those with active malignancy',
      'Expensive and frequently counterfeit',
    ],
    studies: [
      { year: 2007, finding: 'GH replacement in deficient adults improved body composition and quality of life', journal: 'Endocr Rev' },
      { year: 2003, finding: 'GH in healthy elderly increased lean mass but adverse effects outweighed benefits', journal: 'Ann Intern Med' },
    ],
  },
  'PT-141': {
    mechanism: 'Bremelanotide — synthetic melanocortin receptor agonist (MC3R/MC4R). Acts centrally on brain pathways involved in sexual arousal, distinct from PDE5 inhibitors which act vascularly.',
    benefits: [
      'Works on libido directly (not just erectile mechanics)',
      'Effective in both men and women',
      'Centrally acting — useful when PDE5 inhibitors fail',
      'Increased arousal and sensitivity',
    ],
    sideEffects: [
      'Nausea (very common, especially first doses)',
      'Transient blood pressure spikes',
      'Headache and facial flushing',
      'Lasting erection / arousal beyond preferred time',
      'Skin darkening with frequent use (melanocyte effect)',
    ],
    studies: [
      { year: 2019, finding: 'FDA-approved (as Vyleesi) for hypoactive sexual desire disorder in premenopausal women', journal: 'FDA Approval' },
    ],
  },
  Selank: {
    mechanism: 'Heptapeptide derived from tuftsin. Modulates GABA and serotonin systems for anxiolytic effects without sedation or addiction potential. Russian-developed nootropic.',
    benefits: [
      'Anxiolytic without sedation',
      'Cognitive clarity and focus',
      'No tolerance development',
      'Antidepressant-like effects in research',
      'Non-addictive',
      'Stable mood in stressful periods',
    ],
    sideEffects: ['Generally extremely well-tolerated', 'Mild fatigue (rare)', 'Limited Western clinical data'],
    studies: [
      { year: 2015, finding: 'Selank demonstrated anxiolytic activity comparable to medazepam without sedation', journal: 'Bull Exp Biol Med (Russian)' },
    ],
  },
  Semax: {
    mechanism: 'ACTH(4-10) analogue with neuroprotective and nootropic effects. Increases BDNF and modulates dopamine, serotonin, and noradrenaline systems.',
    benefits: [
      'Improved focus and cognitive performance',
      'Increased BDNF expression',
      'Neuroprotective in stroke research',
      'Stress resilience',
      'May benefit ADHD-style focus issues',
      'Russian medical use for ischemic stroke recovery',
    ],
    sideEffects: [
      'Overstimulation if dosed too late',
      'Mild headache',
      'Nasal irritation (intranasal route)',
      'Limited long-term data',
    ],
    studies: [
      { year: 2013, finding: 'Semax improved neurological recovery in acute ischemic stroke patients', journal: 'Cerebrovasc Dis' },
    ],
  },
  'GHK-Cu': {
    mechanism: 'Copper-binding tripeptide naturally found in human plasma. Promotes wound healing, collagen synthesis, and modulates gene expression involved in aging and DNA repair.',
    benefits: [
      'Increased collagen and elastin synthesis',
      'Hair regrowth research',
      'Wound healing acceleration',
      'Skin tightness and quality',
      'Reduced inflammation',
      'Antioxidant effects',
    ],
    sideEffects: [
      'Generally well tolerated',
      'Site irritation possible',
      'Theoretical copper accumulation concerns at very high doses',
      'Greenish-blue discoloration of solution is normal',
    ],
    studies: [
      { year: 2015, finding: 'GHK-Cu reset gene expression patterns in aged fibroblasts toward youthful state', journal: 'Biomed Res Int' },
    ],
  },
  Tadalafil: {
    mechanism: 'Long-acting PDE5 inhibitor. Blocks degradation of cGMP, enhancing nitric oxide-mediated vasodilation. Effects last up to 36 hours, far longer than sildenafil.',
    benefits: [
      'Reliable erectile function support',
      'BPH symptom improvement',
      'Cardiovascular benefits at low daily doses',
      'Long duration of action',
    ],
    sideEffects: [
      'ABSOLUTE CONTRAINDICATION: do not combine with any nitrate or nitrite — nitroglycerin, isosorbide mono-/dinitrate, OR recreational poppers/amyl nitrite. Both act on the NO/cGMP pathway and the combination can cause life-threatening hypotension (FDA boxed). Tadalafil is long-acting — wait ≥48 hours after the last dose before any nitrate exposure.',
      'Headache (most common)',
      'Facial flushing',
      'Back pain (specific to tadalafil)',
      'Nasal congestion',
      'Dyspepsia',
      'Rare: vision or hearing changes',
    ],
    studies: [
      { year: 2008, finding: 'Daily tadalafil 5 mg improved erectile function and lower urinary tract symptoms', journal: 'Eur Urol' },
    ],
  },
  Finasteride: {
    mechanism: 'Type II 5-alpha reductase inhibitor. Blocks the enzyme that converts testosterone to DHT (the more potent androgen responsible for hair loss and prostate growth).',
    benefits: [
      'Effective hair loss prevention and partial regrowth',
      'BPH symptom improvement',
      'Reduced risk of low-grade prostate cancer',
      'Once-daily oral dosing',
    ],
    sideEffects: [
      'Sexual side effects in a minority (libido, erectile)',
      'Post-finasteride syndrome (controversial, potentially persistent)',
      'Mood changes and depression risk',
      'Gynecomastia (rare)',
      'Reduced semen volume',
      'May mask PSA in prostate cancer screening',
    ],
    studies: [
      { year: 1998, finding: 'Finasteride 1 mg daily produced sustained hair regrowth in men with androgenetic alopecia', journal: 'J Am Acad Dermatol' },
      { year: 2003, finding: 'PCPT trial: 25% reduction in prostate cancer risk on finasteride', journal: 'NEJM' },
    ],
  },
  Modafinil: {
    mechanism: 'Wakefulness-promoting agent that modulates dopamine, histamine, and orexin signaling. Mechanism not fully understood but distinct from traditional stimulants.',
    benefits: [
      'Sustained wakefulness without traditional stimulant side effects',
      'Improved cognitive performance in sleep-deprived states',
      'Approved for narcolepsy and shift work disorder',
      'Lower abuse potential than amphetamines',
      'No significant rebound fatigue',
    ],
    sideEffects: [
      'Insomnia if dosed late',
      'Headache (common)',
      'Anxiety / irritability',
      'Decreased appetite',
      'Stevens-Johnson syndrome (rare but serious — discontinue if rash)',
      'Reduces oral contraceptive effectiveness',
    ],
    studies: [
      { year: 2003, finding: 'Modafinil improved alertness and performance in sleep-deprived military personnel', journal: 'J Sleep Res' },
    ],
  },
  NMN: {
    mechanism: 'Nicotinamide mononucleotide — direct NAD+ precursor. NAD+ levels decline with age, impacting mitochondrial function, sirtuin activity, and DNA repair. NMN supplementation aims to restore those levels.',
    benefits: [
      'Restored NAD+ levels in older individuals',
      'Improved mitochondrial function in research',
      'Endurance and metabolic improvements in animal models',
      'Sirtuin pathway activation',
      'Promising longevity research',
    ],
    sideEffects: [
      'Generally very well tolerated',
      'Mild GI upset at high doses',
      'Effectiveness debated — IV NMN may be required for major effects',
      'Long-term human data limited',
    ],
    studies: [
      { year: 2021, finding: 'NMN improved muscle insulin sensitivity in prediabetic women', journal: 'Science' },
      { year: 2016, finding: 'Oral NMN was bioavailable and increased NAD+ levels in mice', journal: 'Cell Metab' },
    ],
  },
  'Vitamin D3': {
    mechanism: 'Cholecalciferol — fat-soluble secosteroid hormone. Converted to active calcitriol via liver and kidney hydroxylation. Modulates calcium absorption, immune function, and gene expression at thousands of sites.',
    benefits: [
      'Bone health and calcium absorption',
      'Immune system modulation',
      'Mood support (especially seasonal)',
      'Lower risk of multiple chronic diseases',
      'Athletic performance correlation',
      'Hormone modulation including testosterone',
    ],
    sideEffects: [
      'Hypercalcemia at extreme doses (>40,000 IU/day for months)',
      'Without K2 cofactor, calcium may deposit in arteries',
      'Kidney stones risk if hypercalcemia present',
      'Nausea at very high doses',
    ],
    studies: [
      { year: 2017, finding: 'Vitamin D supplementation reduced acute respiratory infection risk', journal: 'BMJ' },
      { year: 2011, finding: 'D3 supplementation increased testosterone in deficient men', journal: 'Horm Metab Res' },
    ],
  },
  'RAD-140 (Testolone)': {
    mechanism: 'Non-steroidal SARM with very high androgen receptor affinity (Ki ~7 nM — stronger than testosterone or DHT). Tissue-selective: strong anabolic action in muscle and bone, partial antagonist at prostate and seminal vesicles. Anabolic:androgenic ratio reportedly ~90:1. No conversion to estrogen or DHT. As of 2025 still in early clinical development (vosilasarm) for AR+ breast cancer; NEVER approved for human bodybuilding use.',
    benefits: [
      "Strong, dry lean tissue gains — frequently described as 'the SARM equivalent of testosterone'",
      'Strength jumps disproportionate to mass',
      'No injections, no aromatization, no DHT conversion',
      'Neuroprotective signal in preclinical models',
      'Animal data: 10% lean mass gain in primates over 28 days',
    ],
    sideEffects: [
      'Hepatotoxicity — elevated ALT/AST/GGT documented in users; oncology trial reports liver injury',
      'Significant suppression of natural testosterone',
      'Crashed HDL and elevated LDL on most users',
      'Aggression, irritability, sleep disruption',
      'Visual disturbances reported anecdotally at higher doses',
      'FDA warning letters issued; quality of black-market product is highly inconsistent',
    ],
    studies: [
      { year: 2011, finding: 'Outperformed testosterone propionate in myotrophic-to-androgenic selectivity in castrated rat model', journal: 'ACS Med Chem Lett' },
      { year: 2022, finding: 'Phase 1 trial in postmenopausal AR+ breast cancer: 100 mg/day max tolerated; liver enzyme elevations dose-limiting', journal: 'Clin Cancer Res' },
    ],
  },
  'Cardarine (GW-501516)': {
    mechanism: 'PPARδ agonist — NOT a SARM despite usually being grouped with them. Activates the PPAR-delta nuclear receptor, shifting muscle fiber metabolism toward fatty acid oxidation and improving endurance markers. No effect on androgen receptors and no HPTA suppression.',
    benefits: [
      'Dramatic endurance/cardio capacity increases — often the standout subjective effect',
      'Improved fat oxidation, especially in deficits',
      'Lipid profile improvements (raised HDL, lowered LDL/triglycerides)',
      'No suppression, no aromatization, no DHT conversion',
    ],
    sideEffects: [
      'Animal carcinogenicity at supra-physiologic, long-duration doses (~3x human equivalents for 2 years) — relevance to people is debated',
      'Long-term human safety data essentially absent',
      'Theoretical concern about accelerating existing tumors',
      'WADA-banned and detectable in drug testing',
    ],
    studies: [
      { year: 2008, finding: 'Increased running endurance in mice via PPARδ-driven shift in muscle fiber type and mitochondrial biogenesis', journal: 'Cell' },
      { year: 2007, finding: 'Two-year rodent study showed multi-organ tumor formation at high chronic doses — basis for GSK halting development', journal: 'GSK regulatory disclosure' },
    ],
  },
  'Anadrol (Oxymetholone)': {
    mechanism: '17α-alkylated DHT-derived oral steroid. Aromatizes weakly but acts as direct estrogen agonist at receptor — paradoxical estrogenic effects without classical AI response. Strong androgen receptor activity; rapid water and glycogen retention.',
    benefits: [
      'Massive strength and size gains within first 2 weeks (water + glycogen + true tissue)',
      'Mood lift in many users (early)',
      'Powerful pumps and training tolerance',
    ],
    sideEffects: [
      'Significant hepatotoxicity — among the most liver-stressful orals available',
      'Severe HDL crash, elevated BP, water retention',
      'Estrogenic side effects despite weak aromatization (gyno, bloating)',
      'Headaches, lethargy, appetite suppression in many users',
      'Significant HPTA suppression',
    ],
    studies: [
      { year: 2003, finding: '50 vs 100 mg/day Anadrol in HIV-wasting patients: similar lean mass gain at both doses, more side effects at 100 mg', journal: 'AIDS' },
    ],
  },
  'Dianabol (Methandrostenolone)': {
    mechanism: "17α-alkylated oral steroid derived from testosterone. Strong androgen receptor activity plus aromatization to a 17α-methylated estrogen. The original 'Ciba pink pill' from the 1950s — ushered in modern bodybuilding.",
    benefits: [
      'Rapid mass and strength gains (5-15 lb in 4 weeks typical)',
      'Excellent for breaking strength plateaus',
      'Pumps and training intensity boost',
      'Long history of use means effects are well-characterized',
    ],
    sideEffects: [
      'Hepatotoxicity (less than Anadrol but real)',
      'Aromatizes to estrogen → gynecomastia risk',
      'Water retention, blood pressure elevation',
      'Crashed HDL, LDL elevation',
      'Acne, hair shed in genetically predisposed',
      'HPTA suppression',
    ],
    studies: [
      { year: 1996, finding: 'Methandrostenolone increased lean mass and strength in supraphysiologic dose study', journal: 'NEJM' },
    ],
  },
  Enclomiphene: {
    mechanism: "The trans-isomer of clomiphene. Pure SERM at the hypothalamus — blocks estrogen negative feedback, increases LH and FSH, raises endogenous testosterone. Lacks the zuclomiphene isomer responsible for most of clomid's mood and visual side effects.",
    benefits: [
      'Restores natural testosterone production via LH/FSH stimulation',
      'Maintains fertility (unlike exogenous TRT)',
      'Cleaner side-effect profile than racemic clomiphene',
      "Raises the body's own testosterone production (LH and FSH)",
    ],
    sideEffects: [
      'Mood changes (less than clomid but possible)',
      'Visual disturbances rare but reported',
      'Estrogen elevation (because total testosterone rises)',
      'Headaches in some users',
      'Long-term safety data still limited',
    ],
    studies: [
      { year: 2014, finding: 'Enclomiphene increased testosterone while preserving sperm parameters in hypogonadal men', journal: 'BJU Int' },
    ],
  },
  Turkesterone: {
    mechanism: 'Phytoecdysteroid extracted from Ajuga turkestanica. Proposed to act through estrogen receptor β (NOT androgen receptor) and MAPK pathways. Anabolic claims rest almost entirely on a single 1988 Soviet study with methodological issues; modern human data is essentially absent.',
    benefits: [
      'No suppression of natural testosterone or androgenic side effects reported',
      'Anecdotal recovery and mild lean tissue support',
      'Adaptogen-like — handles stress and energy claims',
      'Safe profile based on what data exists',
    ],
    sideEffects: [
      'Mild GI upset in a minority of users',
      'Sleep disturbance at high doses',
      'Most commercial products underdosed or contain non-ecdysteroid plant material',
    ],
    studies: [
      { year: 1988, finding: 'Soviet rat study claimed anabolic effects of Ajuga turkestanica extract — methodologically thin and never well-replicated', journal: 'Soviet pharmacology literature' },
      { year: 2019, finding: 'Ecdysteroids elevated protein synthesis in rodent muscle but human translation remains speculative', journal: 'Arch Toxicol' },
    ],
  },
  'Tongkat Ali': {
    mechanism: 'Eurycoma longifolia root extract. Active constituents — eurycomanone, eurypeptides, glycosaponins — appear to inhibit aromatase and free SHBG-bound testosterone, raising free T modestly. Also adaptogenic effects on cortisol.',
    benefits: [
      'Modest free testosterone elevation in clinical studies',
      'Improved erectile function and libido',
      'Reduced cortisol and improved stress markers',
      'Lean mass and strength benefits in older men',
      'Decades of human research behind it (unlike most botanicals)',
    ],
    sideEffects: [
      'Insomnia if taken too late in day',
      'Restlessness, jitteriness in some users',
      'Increased aggression in a minority',
      'Quality varies wildly — non-standardized products are largely useless',
    ],
    studies: [
      { year: 2013, finding: 'Tongkat Ali raised testosterone and reduced cortisol in moderately stressed adults', journal: 'J Int Soc Sports Nutr' },
      { year: 2014, finding: 'Improved sexual function and well-being in older men in placebo-controlled trial', journal: 'Andrologia' },
    ],
  },
  'Fadogia Agrestis': {
    mechanism: 'West African shrub stem extract. Animal data suggests luteinizing hormone and testosterone elevation via direct testicular stimulation. Human data is essentially absent — popularized largely by podcast culture rather than clinical evidence.',
    benefits: [
      'Possible LH and testosterone elevation (extrapolated from rodent studies)',
      'Subjective libido and energy improvements',
    ],
    sideEffects: [
      'Animal study (2023) showed liver necrosis, kidney inflammation, and testicular damage at study doses — translation to human dose unclear',
      'No human clinical trials whatsoever',
      'Quality control extremely poor in supplement market',
      'Long-term safety unknown',
    ],
    studies: [
      { year: 2008, finding: 'Rat study showed elevated serum testosterone after Fadogia Agrestis administration', journal: 'Asian J Androl' },
      { year: 2023, finding: 'Animal study reported organ toxicity at study doses — methodology debated', journal: 'Toxicology Reports' },
    ],
  },
  Ashwagandha: {
    mechanism: 'Withania somnifera root extract. Withanolides modulate the HPA axis — primary action is cortisol reduction. Secondary effects on GABA-ergic signaling explain anxiolytic activity. KSM-66 (root only) and Sensoril (root + leaf) are the two well-studied standardized extracts.',
    benefits: [
      'Robust cortisol reduction in chronically stressed individuals',
      'Mild but real testosterone elevation in stressed men',
      'Improved sleep quality and onset latency',
      'Anxiolytic without sedation',
      'Strength and endurance benefits in resistance-trained users',
    ],
    sideEffects: [
      "Emotional blunting on long-term high doses (the 'ashwa zombie' effect)",
      'Possible GI upset',
      'May worsen hyperthyroid conditions',
      'Can reduce libido in some users despite raising T',
      'Drug interactions with thyroid medication and immunosuppressants',
    ],
    studies: [
      { year: 2019, finding: 'KSM-66 ashwagandha reduced cortisol and raised testosterone in stressed men', journal: 'Am J Mens Health' },
      { year: 2015, finding: 'Improved strength and recovery in resistance-trained men over 8 weeks', journal: 'J Int Soc Sports Nutr' },
    ],
  },
  Retatrutide: {
    mechanism: 'Triple agonist at GIP, GLP-1, and glucagon receptors. Glucagon component adds direct hepatic lipolysis on top of the GIP/GLP-1 metabolic effects — the strongest weight loss profile observed in human trials so far. Phase 3 as of 2025; not yet FDA-approved.',
    benefits: [
      '~24% body weight reduction at 12 mg over 48 weeks (Phase 2 — strongest seen in any trial)',
      'Triple-incretin profile may exceed dual agonists for visceral fat and MASLD',
      'Lipid and BP improvements in trials',
      'Once-weekly dosing',
    ],
    sideEffects: [
      'GI side effects more pronounced than tirzepatide at matched effect size',
      'Glucagon component can elevate fasting glucose transiently — concerning in T2D, requires monitoring',
      'Heart rate elevation observed in trials',
      'Long-term safety data not yet mature',
      'Same muscle-loss and rebound concerns as other GLP-1s',
    ],
    studies: [
      { year: 2023, finding: 'Phase 2 obesity trial: 24.2% weight loss at 12 mg vs 2.1% placebo at 48 weeks', journal: 'NEJM' },
    ],
  },
  'Creatine Monohydrate': {
    mechanism: 'Phosphocreatine stored in muscle is the rate-limiting fuel for explosive ATP regeneration during high-intensity work. Supplementation raises intramuscular creatine ~20%, increasing capacity for repeat efforts. Also has documented neurological, cellular hydration, and emerging cognitive benefits.',
    benefits: [
      'Most extensively researched supplement in sports nutrition',
      'Strength, power, and lean mass gains documented across age groups',
      'Improved cognition under sleep deprivation or stress',
      'Neuroprotective signal in aging research',
      'Cellular hydration supports recovery',
      'Cheap, safe, effective',
    ],
    sideEffects: [
      'Mild GI upset in some users',
      'Water-weight gain (1-2 kg) early on — desirable in muscle, may concern weigh-in athletes',
      "Older 'kidney damage' fears were never substantiated in healthy adults",
      'Raises creatinine artifactually on bloodwork — flag this to your doctor',
    ],
    studies: [
      { year: 2017, finding: 'Creatine monohydrate is the most effective ergogenic supplement for high-intensity exercise (ISSN position stand)', journal: 'J Int Soc Sports Nutr' },
      { year: 2021, finding: 'Cognitive benefit demonstrated under sleep deprivation in healthy adults', journal: 'Exp Brain Res' },
    ],
  },
  'Omega-3 (EPA/DHA)': {
    mechanism: 'EPA and DHA are long-chain omega-3 fatty acids that incorporate into cell membranes, displacing arachidonic acid and shifting prostaglandin production toward less inflammatory series-3 forms. Cardiovascular, neurological, and joint benefits all derive from this fundamental mechanism.',
    benefits: [
      'Modestly raises HDL and lowers triglycerides — important counterweight to AAS lipid impact',
      'Documented anti-inflammatory effects in joints',
      'Cognitive and mood benefits, particularly DHA-heavy formulas',
      'Cardiovascular protection: lower CV mortality in supplemented populations',
    ],
    sideEffects: [
      'Fishy burps from poor-quality or oxidized product',
      'Mild blood-thinning — discuss with surgeon before procedures',
      'GI upset at very high doses (>5 g/day)',
      'Quality is everything — rancid product is pro-oxidant, not anti-inflammatory',
    ],
    studies: [
      { year: 2018, finding: 'REDUCE-IT: high-dose EPA reduced major cardiovascular events vs placebo in high-risk patients', journal: 'NEJM' },
      { year: 2012, finding: 'Omega-3 reduced inflammatory markers in resistance-trained men', journal: 'Br J Nutr' },
    ],
  },
  Berberine: {
    mechanism: "Plant alkaloid that activates AMPK (the cellular energy-sensor pathway) similarly to metformin. Improves glucose disposal, lipid profile, and gut microbiome. Often called 'nature's metformin' — comparable HbA1c reduction in head-to-head trials.",
    benefits: [
      'Comparable glucose-lowering effect to metformin in T2D trials',
      'LDL cholesterol and triglyceride reduction',
      'Gut microbiome modulation (positive in metabolic syndrome)',
      'Inflammation reduction',
      'May potentiate insulin sensitivity for those on growth-hormone-elevating compounds',
    ],
    sideEffects: [
      'GI upset, especially constipation or diarrhea',
      'Strongly inhibits CYP3A4 — major drug interactions (statins, calcium-channel blockers, immunosuppressants)',
      'Lowers blood sugar — can compound with insulin/sulfonylureas',
      'Pregnancy: avoid',
    ],
    studies: [
      { year: 2008, finding: 'Berberine vs metformin in T2D: comparable HbA1c, FBG, and lipid improvements over 3 months', journal: 'Metabolism' },
    ],
  },
  'CJC-1295 DAC': {
    mechanism: "GHRH analogue conjugated to a Drug Affinity Complex linker that binds serum albumin, extending half-life to ~8 days. Continuous GHRH-receptor stimulation creates a sustained GH 'bleed' rather than discrete pulses.",
    benefits: [
      'Once-weekly dosing convenience',
      'Sustained IGF-1 elevation',
      'Improved sleep depth in many users',
      'Body-composition effects similar to other GH-axis peptides',
    ],
    sideEffects: [
      'Water retention and joint puffiness',
      'Blunts natural pulsatile GH architecture with chronic use',
      'Tingling/numbness (carpal-tunnel-like) at higher exposures',
      'Insulin sensitivity decreases over long protocols',
    ],
    studies: [],
  },
  'GHRP-2': {
    mechanism: 'Ghrelin-mimetic agonist at the GHSR-1a receptor on pituitary somatotrophs. Stronger GH-release output than Ipamorelin but with notable secondary activation of the HPA axis (cortisol/prolactin) and central appetite circuits.',
    benefits: [
      'Strong, predictable GH pulse',
      'Synergises with GHRH analogues for amplified pulses',
      'Lower cost than newer peptides in the class',
    ],
    sideEffects: [
      'Cortisol and prolactin elevation alongside GH',
      'Mild appetite increase (less than GHRP-6)',
      'Possible water retention',
      'Tachyphylaxis with daily use over weeks',
    ],
    studies: [],
  },
  'GHRP-6': {
    mechanism: 'First-generation ghrelin-mimetic GHSR-1a agonist. Strong central ghrelin activation drives both the GH pulse and a hallmark appetite spike within 30 minutes of dosing.',
    benefits: [
      'Significant appetite stimulation (useful in lean bulks or post-GLP-1 transitions)',
      'Modest GH pulse',
      'Inexpensive and well-characterised',
    ],
    sideEffects: [
      'Strong, sometimes uncomfortable hunger spike',
      'Cortisol/prolactin bleed similar to GHRP-2',
      'Water retention',
      'Tachyphylaxis with daily use',
    ],
    studies: [],
  },
  Sermorelin: {
    mechanism: 'Synthetic GHRH 1-29 — the natural active fragment of growth-hormone-releasing hormone. Binds the GHRH receptor on pituitary somatotrophs and stimulates natural pulsatile GH release while preserving normal feedback loops.',
    benefits: [
      'Preserves natural pulse architecture',
      'Tachyphylaxis is uncommon (still acts on the natural pathway)',
      'Improved sleep depth and recovery',
      'Cleaner side-effect profile than direct HGH',
    ],
    sideEffects: [
      'Local injection-site flushing or itching',
      'Mild headaches on first doses',
      'Modest fluid retention',
      'Effects diminish if natural pituitary reserve is impaired',
    ],
    studies: [],
  },
  Tesamorelin: {
    mechanism: 'Modified GHRH analogue with extended stability over native GHRH. Drives GH pulses that preferentially reduce visceral adipose tissue because visceral fat is GH-receptor-rich.',
    benefits: [
      'Targeted visceral fat reduction (not just total weight loss)',
      'Improved triglyceride profile',
      'Modest IGF-1 elevation without supraphysiological spikes',
      'FDA-approved safety data over years of use',
    ],
    sideEffects: [
      'Arthralgia and edema in the first few weeks',
      'Mild hyperglycemia in pre-diabetics',
      'Injection-site reactions',
      'Cost — expensive even at trough prescription prices',
    ],
    studies: [],
  },
  'IGF-1 LR3': {
    mechanism: 'Insulin-like growth factor 1 analogue with an N-terminal 13-amino-acid extension and an Arg3 substitution that prevents IGFBP binding. Circulating activity is dramatically higher than native IGF-1, with a half-life of ~20 hours.',
    benefits: [
      'Direct anabolic effect bypassing GH signalling',
    ],
    sideEffects: [
      'Hypoglycemia risk — can cause severe blood sugar drops',
      'Possible receptor downregulation with chronic use',
      'Tumor-growth concerns at supraphysiologic IGF-1 levels',
      'Visceral organ growth (heart, kidneys) over long protocols',
    ],
    studies: [],
  },
  Hexarelin: {
    mechanism: 'Most potent of the natural GHRP class — GHSR-1a ghrelin agonist with stronger receptor affinity than other GHRPs. Also has direct cardiac-protective effects independent of GH release.',
    benefits: [
      'Strongest acute GH pulse of any GHRP',
      'Direct cardioprotective effects in animal models',
      'Useful for short, sharp GH-boosting blocks',
    ],
    sideEffects: [
      'Rapid tachyphylaxis — daily use loses effect within 2-3 weeks',
      'Cortisol elevation more pronounced than other GHRPs',
      'Prolactin bleed at higher doses',
      'Limited usability for long-term protocols',
    ],
    studies: [],
  },
  'Melanotan I': {
    mechanism: 'α-MSH analogue that agonises the melanocortin-1 receptor (MC1R) on melanocytes, driving eumelanin production and skin darkening independent of UV dose. More MC1R-selective than Melanotan II, so it tans with far less MC3R/MC4R-mediated nausea, flushing, and sexual effect. Its pharmaceutical form, afamelanotide (Scenesse), is a sustained-release implant approved for erythropoietic protoporphyria.',
    benefits: [
      'UV-sparing tan with fewer side effects than Melanotan II',
      'Much less nausea, flushing, and appetite change (more MC1R-selective)',
      'No meaningful MC4R libido or erection effect',
      'Photoprotective in erythropoietic protoporphyria as the approved implant afamelanotide',
    ],
    sideEffects: [
      'Darkening and enlargement of moles and new freckles — periodic dermatologist skin checks advised',
      'Facial flushing and mild nausea, mainly on early doses',
      'Injection-site reactions',
      'A visible tan does not equal proportional UV protection — sunburn risk persists',
      'Research-chem material is unregulated and is not the approved afamelanotide product; limited long-term human safety data',
    ],
    studies: [
      { year: 2015, finding: 'Afamelanotide implant significantly increased pain-free light exposure in erythropoietic protoporphyria', journal: 'N Engl J Med' },
      { year: 2006, finding: 'Repeated α-MSH analogue dosing raised melanin density and UV resistance in human skin', journal: 'Arch Dermatol' },
    ],
  },
  'Melanotan II': {
    mechanism: 'Non-selective melanocortin receptor agonist. Hits MC1R (melanogenesis), MC3R/MC4R (libido, appetite suppression, sympathetic tone) — the broad receptor binding explains both the desired tan and the side-effect spread.',
    benefits: [
      'Significant skin pigmentation with minimal UV exposure',
      'Appetite suppression as a secondary effect',
      'Spontaneous erections in many male users',
    ],
    sideEffects: [
      'Nausea, dizziness, and flushing on early doses',
      'Darkening and enlargement of pre-existing moles (melanoma risk concerns)',
      'Persistent skin darkening that can take years to fade',
      'Spontaneous erections (priapism risk in rare cases)',
    ],
    studies: [],
  },
  Epithalon: {
    mechanism: 'Russian-developed tetrapeptide (Ala-Glu-Asp-Gly). Activates telomerase activity in somatic cells in vitro, slowing telomere shortening; also restores natural pineal melatonin rhythm.',
    benefits: [
      'Telomerase activation (in vitro and animal data)',
      'Improved sleep quality via melatonin-rhythm normalisation',
      'Reported anti-aging effects in Russian gerontology literature',
    ],
    sideEffects: [
      'Limited Western clinical safety data',
      'Effects modest and slow to appear',
      'Some users report initial fatigue or vivid dreams',
      'Quality varies widely between suppliers',
    ],
    studies: [],
  },
  'LL-37': {
    mechanism: 'Human cathelicidin antimicrobial peptide — the only one humans produce. Disrupts microbial membranes via direct pore formation while also modulating innate immune signalling bidirectionally.',
    benefits: [
      'Broad-spectrum activity against bacteria, fungi, and enveloped viruses',
      'Bridges innate immunity and inflammation control',
      'Researched for chronic Lyme and post-viral conditions',
    ],
    sideEffects: [
      'Possible immune dysregulation with long-term use',
      'Local inflammatory reactions at injection site',
      'Lack of long-term human safety data',
      'Bidirectional immune effects — can worsen autoimmunity in susceptible users',
    ],
    studies: [],
  },
  'Thymosin Alpha-1': {
    mechanism: '28-amino-acid peptide naturally produced by the thymus. Modulates T-cell maturation and function, restoring balanced immune signalling rather than broadly stimulating or suppressing.',
    benefits: [
      'Restores immune balance in chronic viral states (HBV, HCV)',
      'Adjuvant evidence in some cancers',
      'Generally well tolerated long-term',
    ],
    sideEffects: [
      'Local injection-site reactions',
      'Transient fatigue in the first weeks',
      'Rare reports of muscle aches',
      'Cost — expensive when sourced as clinical-grade Zadaxin',
    ],
    studies: [],
  },
  DSIP: {
    mechanism: 'Delta sleep-inducing peptide — 9-amino-acid neuropeptide acting on multiple receptors involved in delta-wave sleep generation. Lowers cortisol secretion and may improve REM-stage quality.',
    benefits: ['Improved sleep onset and depth', 'Reduced cortisol overnight', 'Possible chronic-pain modulation'],
    sideEffects: [
      'Effects inconsistent between users (likely receptor variation)',
      'Vivid dreams in some users',
      'Mechanism still incompletely understood after decades of research',
      'Quality varies between suppliers',
    ],
    studies: [],
  },
  'AOD-9604': {
    mechanism: 'Modified C-terminal fragment of hGH (residues 176-191). Retains lipolytic activity of full GH without binding the GH receptor — so it drives fat loss without IGF-1 elevation.',
    benefits: [
      'Targeted fat loss without IGF-1 elevation',
      'No water retention or visceral organ growth',
      'Safe across long studies (originally trialled as an oral obesity drug)',
    ],
    sideEffects: [
      'Effects slow — full result takes 2-3 months',
      'Modest magnitude versus GH or GLP-1s',
      'Some users report no measurable change',
      'Cost-per-result is high relative to alternatives',
    ],
    studies: [],
  },
  '5-Amino-1MQ': {
    mechanism: 'Small-molecule nicotinamide N-methyltransferase (NNMT) inhibitor. Redirects methyl-donor SAM and cellular NAD+ flux in adipocytes, reducing fat-cell expansion.',
    benefits: [
      'Targets adipose tissue NAD+ metabolism directly',
      'Oral bioavailability (unlike injectable peptides)',
      'Investigational interest in obesity and metabolic syndrome',
    ],
    sideEffects: [
      'Limited long-term human safety data',
      'Effects modest in available trials',
      'Possible interactions with other NAD+-active compounds',
      'Cost — investigational compound, quality varies',
    ],
    studies: [],
  },
  KPV: {
    mechanism: 'Tripeptide (Lys-Pro-Val) — C-terminal fragment of α-melanocyte-stimulating hormone. Inhibits pro-inflammatory NF-κB signalling and reduces mast-cell activation.',
    benefits: [
      'Anti-inflammatory in gut (researched for colitis) and skin',
      'No pigmentation or appetite changes (unlike full α-MSH)',
      'Clean cytokine-modulating profile',
    ],
    sideEffects: [
      'Limited large-trial data',
      'Effects modest in chronic inflammation cases',
      'Quality variable between suppliers',
      'Oral bioavailability is poor for systemic effects',
    ],
    studies: [],
  },
  'MOTS-c': {
    mechanism: '16-amino-acid mitochondrial-derived peptide encoded within the mitochondrial 12S rRNA gene. Activates AMPK in skeletal muscle, mimicking exercise-induced metabolic adaptation.',
    benefits: [
      'Improved insulin sensitivity and glucose uptake',
      'Increased exercise capacity and recovery',
      'AMPK activation similar to metformin',
    ],
    sideEffects: [
      'Limited long-term human safety data',
      'Effects modest and slow to appear',
      'Cost — among the more expensive peptides',
      'Possible mild GI effects via AMPK pathway',
    ],
    studies: [],
  },
  'SS-31': {
    mechanism: "Elamipretide — tetrapeptide that selectively binds cardiolipin on the inner mitochondrial membrane, restoring oxidative phosphorylation in stressed cells. Doesn't disrupt healthy mitochondria — only rescues dysfunctional ones.",
    benefits: [
      'Targeted restoration of damaged mitochondria',
      'Strong cardioprotective effects in trial data',
      'Researched across multiple primary mitochondrial diseases',
    ],
    sideEffects: [
      'Injection-site reactions (common)',
      'Limited safety data outside clinical trials',
      'Cost — extremely expensive even versus other peptides',
      'Effects vary between mitochondrial disease subtypes',
    ],
    studies: [],
  },
  Adipotide: {
    mechanism: 'Pro-apoptotic peptidomimetic that targets blood vessels supplying adipose tissue. Selectively starves fat cells by destroying their vascular supply.',
    benefits: [
      'Significant fat loss in obese primate trials',
      'Mechanism is selective to adipose vasculature (in theory)',
    ],
    sideEffects: [
      'Significant kidney toxicity concerns — largely abandoned in mainstream research',
      'Off-target effects on kidney vasculature',
      'Severely limited human safety data',
      'Not recommended for off-label use',
    ],
    studies: [],
  },
  Cagrilintide: {
    mechanism: 'Long-acting analogue of amylin. Activates amylin (AMY1, AMY2, AMY3) and calcitonin receptors — slows gastric emptying and reduces glucagon secretion.',
    benefits: [
      'Synergistic appetite control with GLP-1 agonists',
      'Different mechanism than GLP-1 — additive, not redundant',
      'Weight loss approaching tirzepatide in CagriSema trials',
    ],
    sideEffects: [
      'Nausea (additive with GLP-1)',
      'Slowed gastric emptying can cause early satiety/reflux',
      'Limited long-term safety data outside trials',
      'Currently not commercially available outside trials',
    ],
    studies: [],
  },
  'Ligandrol (LGD-4033)': {
    mechanism: 'Selective androgen receptor modulator with full agonist activity in muscle and bone tissue. High AR binding affinity drives strong protein synthesis and IGF-1 elevation — but also explains the meaningful HPTA suppression.',
    benefits: [
      'Strong lean tissue gains for a SARM (1-3 kg in 8 weeks)',
      'Strength improvements in compound lifts',
      'Better tissue selectivity than testosterone (less prostate effect)',
    ],
    sideEffects: [
      'Significant suppression of natural testosterone',
      'Drop in HDL cholesterol',
      'Possible elevation in liver enzymes (less than orals)',
      'Estrogen-related effects via aromatization in some users',
    ],
    studies: [],
  },
  'Andarine (S4)': {
    mechanism: 'Tissue-selective AR ligand similar to Ostarine but with off-target binding to retinal photoreceptor proteins. Vision changes are reversible on discontinuation; otherwise standard SARM anabolic profile.',
    benefits: [
      'Strength and lean tissue effects similar to other SARMs',
      'Anti-resorptive bone effects in research',
      'Inexpensive compared to newer SARMs',
    ],
    sideEffects: [
      'Yellow tint to vision (signature side effect)',
      'Difficulty with night vision and dim light adaptation',
      'Suppresses natural testosterone with longer use',
      'Lipid changes — lower HDL',
    ],
    studies: [],
  },
  'YK-11': {
    mechanism: 'DHT-derivative misclassified as a SARM. Acts on the androgen receptor in muscle AND inhibits myostatin signalling — removing the natural brake on muscle growth.',
    benefits: [
      'Aggressive muscle growth from dual AR + myostatin inhibition',
      'Strength gains beyond typical SARM range',
      'Tendon stiffness as muscle outpaces connective tissue',
    ],
    sideEffects: [
      'Hepatotoxic given steroid backbone (true steroid, not a SARM)',
      'Joint stiffness from rapid muscle growth',
      'Strong suppression of natural testosterone',
      'Lipid disruption common',
    ],
    studies: [],
  },
  S23: {
    mechanism: 'Full agonist at the androgen receptor with extreme tissue-selectivity for the HPTA-suppressive effects. Originally researched as a male contraceptive — induces near-complete reversible HPTA shutdown.',
    benefits: ['Strong lean tissue gains', 'Dry, hard look without water retention', 'Strength improvements'],
    sideEffects: [
      'Near-total HPTA shutdown — confirmed in fertility research',
      'Aggressive mood effects in some users',
      'Possible permanent fertility/HPTA issues with extended use',
      'Lipid disruption',
    ],
    studies: [],
  },
  'ACP-105': {
    mechanism: 'Selective androgen receptor partial agonist with a neuroprotective profile (the original research focus). Cleaner than first-generation SARMs in animal lipid studies, but still meaningfully suppresses LH and FSH.',
    benefits: [
      'Cleaner lipid profile than older SARMs (early reports)',
      'Lean tissue and strength gains',
      'Potential neuroprotective effects',
    ],
    sideEffects: [
      'Suppresses natural testosterone',
      'Limited long-term human data',
      'Quality varies between underground sources',
      'Possible cognitive side effects in some users',
    ],
    studies: [],
  },
  'SR9009 (Stenabolic)': {
    mechanism: 'Activates the REV-ERB nuclear receptor, shifting circadian metabolic outputs and increasing mitochondrial biogenesis in muscle. NOT actually a SARM despite the commercial classification.',
    benefits: [
      'Endurance/mitochondrial-biogenesis findings in rodent studies (no human evidence)',
      'No HPTA suppression (not an AR modulator)',
    ],
    sideEffects: [
      'No human safety data of any kind',
      'Near-zero oral bioavailability in the only species studied (~2.2% in mice)',
      'Very short serum half-life (~0.55 h IV in mice) — therapeutic exposure from oral dosing is implausible',
      'Inconsistent self-reports between users; no clinical trials',
    ],
    studies: [],
  },
  'Testosterone Enanthate': {
    mechanism: 'After IM injection the enanthate ester is cleaved by serum esterases over ~7 days, releasing free testosterone. Free testosterone binds androgen receptors throughout the body, drives protein synthesis and erythropoiesis, supports libido, and partially aromatizes to estradiol.',
    benefits: [
      'Steady blood testosterone between injections',
      'Standard TRT compound with decades of clinical data',
      'Strong baseline anabolic effect',
      'Improved libido, mood, and recovery',
    ],
    sideEffects: [
      'Estrogen elevation via aromatization',
      'Hematocrit elevation (thicker blood)',
      'HPTA suppression — fertility compromised',
      'Acne, oily skin, hair-loss acceleration in genetically prone users',
    ],
    studies: [],
  },
  'Testosterone Propionate': {
    mechanism: 'Short 3-carbon propionate ester cleaved rapidly (~2-day half-life). Testosterone peaks quickly and falls fast. Same downstream androgen-receptor binding as longer esters — different pharmacokinetics.',
    benefits: [
      'Less water retention than long esters (shallower peaks)',
      'Easier to dial in and back out of',
    ],
    sideEffects: [
      'Injection-site pain and inflammation (common)',
      'Frequent EOD or daily injection required',
      'Same downstream side effects as other test esters',
      'Higher peak-to-trough swings than long esters',
    ],
    studies: [],
  },
  'Testosterone Undecanoate': {
    mechanism: '11-carbon undecanoate ester provides slow, steady release over weeks. Castor oil vehicle requires deep IM injection. Same downstream androgen-receptor binding as other esters.',
    benefits: [
      'Very infrequent injections (every 10-14 weeks)',
      'Stable blood levels once loaded',
      'Approved clinical TRT option',
    ],
    sideEffects: [
      'Risk of pulmonary oil microembolism from deep IM injection',
      'Long washout — adverse effects take weeks to resolve',
      'Long-acting: levels take months to change',
      'Cost — expensive for clinical formulation',
    ],
    studies: [],
  },
  'Testosterone Suspension': {
    mechanism: 'Unesterified testosterone in aqueous suspension. No ester cleavage step means immediate absorption and rapid clearance — full effect within hours.',
    benefits: [
      'Immediate effect — peaks within hours of injection',
      'Useful for acute pre-event strength boost',
      'No ester weight — every mg is pure testosterone',
    ],
    sideEffects: [
      'Daily injection required',
      'Aqueous suspension is painful at injection site',
      'Rapid peaks and troughs',
      'Fast-acting: blood levels rise and fall within hours',
    ],
    studies: [],
  },
  'Sustanon 250': {
    mechanism: 'Four-ester testosterone blend (propionate, phenylpropionate, isocaproate, decanoate) with staggered release: propionate peaks first (~1 day), decanoate sustains for ~3 weeks. Same downstream AR binding.',
    benefits: [
      'Continuous release across multiple ester half-lives',
      'Single weekly injection covers a wide PK window',
      "Available in many regions where single esters aren't",
    ],
    sideEffects: [
      'Same side-effect profile as testosterone esters generally',
      'Marketing claim of monthly dosing rarely works in practice',
      'Propionate fraction causes injection pain in some users',
      'Hard to dial in fine adjustments due to mixed esters',
    ],
    studies: [],
  },
  'Trenbolone Enanthate': {
    mechanism: 'Same 19-nor mechanism as Tren Ace: high AR binding affinity, no aromatization, cortisol antagonism, mild progestogenic activity. Enanthate ester extends release window from days to a week-plus.',
    benefits: [
      'Smoother blood levels than acetate over the dosing interval',
      'Strong recomposition effect',
      'Less frequent injections than acetate',
    ],
    sideEffects: [
      'Night sweats, insomnia, anxiety (signature tren sides)',
      'Significant cardiovascular strain',
      'Aggressive lipid disruption',
      'Long washout — adverse effects persist weeks after stopping',
    ],
    studies: [],
  },
  'Nandrolone Decanoate (Deca)': {
    mechanism: '19-nortestosterone with mild aromatization but significant progesterone receptor binding. Provides joint relief through collagen synthesis effects on connective tissue.',
    benefits: [
      'Classic mass-builder with joint-relief effect',
      'Lean tissue gains over longer use',
      'Improved collagen synthesis in joints',
      'Erythropoietic effect',
    ],
    sideEffects: [
      "'Deca dick' — progestogenic libido suppression",
      'Slow tissue clearance — detectable for months',
      'Possible prolactin elevation',
      'HPTA suppression with very slow recovery',
    ],
    studies: [],
  },
  'Nandrolone Phenylpropionate (NPP)': {
    mechanism: "Same 19-nor mechanism as Deca: AR binding with progestogenic activity and joint-supportive collagen effects. The phenylpropionate ester clears in ~3 days versus decanoate's ~14.",
    benefits: [
      'Same anabolic profile as Deca with faster clearance',
      'Easier to back out of if side effects appear',
      'Joint-relief benefit',
    ],
    sideEffects: [
      'Same progestogenic libido issues as Deca',
      'EOD injection schedule required',
      'Same long-term HPTA suppression risk',
      'Prolactin elevation possible',
    ],
    studies: [],
  },
  'Masteron (Drostanolone)': {
    mechanism: "DHT derivative with a 2-methyl group that prevents reduction by 3α-HSD. Acts as a weak aromatase inhibitor and binds estrogen receptors competitively — doesn't aromatize itself.",
    benefits: [
      "Aesthetic 'hardening' effect — dry, vascular look",
      'Anti-estrogenic at the receptor level',
      'Mild AR agonism without harsh side effects',
    ],
    sideEffects: [
      'Hair-loss acceleration in genetically prone users (DHT-class)',
      'Possible mood effects (DHT-driven)',
      'Lipid effects mild but real',
      'Not effective in lean phases alone — needs low body fat to see the look',
    ],
    studies: [],
  },
  'Primobolan (Methenolone)': {
    mechanism: 'DHT derivative with a 1-methyl substitution preventing aromatization. Mild AR binding affinity but strong tissue selectivity for skeletal muscle.',
    benefits: [
      'Clean side-effect profile',
      'No aromatization, no water retention',
      'Olympic-era reputation for athletic doping',
    ],
    sideEffects: [
      'Slow to show effects — patience required',
      "Frequently counterfeited — 'fake Primo' is common",
      'Expensive even when authentic',
      'Mild HPTA suppression but real',
    ],
    studies: [],
  },
  'Equipoise (Boldenone)': {
    mechanism: "Boldenone is testosterone with an additional double bond, reducing aromatization to ~50% of test's. Strong erythropoietic effect via direct stimulation of red blood cell production.",
    benefits: [
      'Slow, lean gains over long use',
      'Significant appetite increase',
      'Erythropoietic boost improves cardio capacity',
      'Less estrogen burden than testosterone alone',
    ],
    sideEffects: [
      'Hematocrit can elevate dangerously (thicker blood)',
      'Long detection time',
      'Modest estrogenic side effects from partial aromatization',
      'Cardiac strain from high hematocrit',
    ],
    studies: [],
  },
  'Winstrol (Stanozolol)': {
    mechanism: 'DHT-derivative with a pyrazole ring replacing the A-ring 3-keto group. Strongly binds SHBG (raises free testosterone fraction) and depletes joint synovial fluid via incompletely understood mechanisms.',
    benefits: [
      'Dry, hard look — popular for contest prep',
      'Strength gains without water weight',
      'Raises free testosterone via SHBG binding',
      "Doesn't aromatize",
    ],
    sideEffects: [
      'Joint dryness — iconic side effect',
      'Hepatotoxic (both oral and injectable)',
      'Aggressive lipid changes',
      'Possible tendon injuries from dry connective tissue',
    ],
    studies: [],
  },
  Turinabol: {
    mechanism: 'Dianabol structure with an added chlorine at C4 that blocks aromatization. Maintains strong AR agonism but eliminates water retention.',
    benefits: [
      'Dry strength gains without water weight',
      'Less acute side effects than Dianabol',
      'Famous from East German Olympic doping era',
    ],
    sideEffects: [
      '17aa hepatotoxicity (moderate but real)',
      'Suppresses natural testosterone',
      'Lipid disruption',
      'Long detection window in drug testing',
    ],
    studies: [],
  },
  'Halotestin (Fluoxymesterone)': {
    mechanism: '17aa testosterone derivative with fluorine and hydroxyl substitutions. Very high AR affinity but minimal muscle bulk — pure strength and neural drive. The 9α-fluorine drives extreme liver burden.',
    benefits: [
      'Extreme acute strength gains',
      'Aggression/intensity boost for competition',
      'Used by world-record holders pre-meet',
    ],
    sideEffects: [
      'Among the most hepatotoxic oral steroids ever made',
      'Aggressive mood/anger effects',
      'Severe lipid disruption in short time',
      'Long use risks acute liver injury',
    ],
    studies: [],
  },
  Superdrol: {
    mechanism: 'DHT-derivative with double 2α,17α-methylation. Dual methylation prevents reduction AND provides oral bioavailability — stacking two liver-stressing modifications.',
    benefits: [
      'Large strength gains reported over short use',
      'Significant lean tissue gains',
      'Aggressive recomposition',
    ],
    sideEffects: [
      'Severe hepatotoxicity even over short use',
      'Aggressive BP and lipid effects',
      'Strong HPTA suppression',
      'Cardiac strain from rapid BP changes',
    ],
    studies: [],
  },
  'Proviron (Mesterolone)': {
    mechanism: '1α-methyl-DHT with strong SHBG binding affinity. Displaces free testosterone from binding-protein pools, raising bioavailable testosterone. Mild AR agonism in target tissues; no aromatization.',
    benefits: [
      'Lowers SHBG, raising free testosterone',
      'Mild hardening effect',
      'No significant HPTA suppression',
    ],
    sideEffects: [
      'Mild liver burden over very long use',
      'DHT-class hair-loss risk',
      'Modest lipid effects',
      'Not effective as a sole compound',
    ],
    studies: [],
  },
  'DHB (1-Test Cyp)': {
    mechanism: "Boldenone minus the C1-C2 double bond — essentially the DHT version of EQ. Strong AR binding affinity without aromatization. Injection pain is a property of the molecule's oil solubility, not the drug action.",
    benefits: [
      'Strong recomposition without water retention',
      'No aromatization — no estrogen management needed',
      'DHT-strong AR binding',
    ],
    sideEffects: [
      'Notoriously painful injections (often last days)',
      'Possible injection-site nodules',
      'DHT-class hair-loss acceleration',
      'Aggressive mood effects in some users',
    ],
    studies: [],
  },
  Liraglutide: {
    mechanism: 'GLP-1 receptor agonist with an albumin-binding fatty-acid side chain that extends half-life to ~13 hours. Same downstream effects as semaglutide — insulin secretion, slowed gastric emptying, central appetite suppression — just smaller and shorter.',
    benefits: [
      'Short-acting: shorter time in the body',
      'Daily injection avoids cumulative trough nausea',
      'Long clinical safety record',
    ],
    sideEffects: [
      'Daily injection schedule',
      'Less weight loss than weekly options',
      'Nausea, vomiting, diarrhea common',
      'Same GLP-1 class risks: pancreatitis, gallbladder issues',
    ],
    studies: [],
  },
  Dulaglutide: {
    mechanism: 'GLP-1 receptor agonist fused to an IgG4 Fc fragment for half-life extension to ~5 days. Same incretin mechanism as semaglutide with a flatter PK curve.',
    benefits: [
      'Smoother PK than semaglutide — less peak nausea',
      'Often better tolerated by first-time GLP-1 users',
      'Single pen design simplifies administration',
    ],
    sideEffects: [
      'Slightly less weight loss than semaglutide at equivalent doses',
      'Same class-wide GI side effects',
      'Pancreatitis and gallbladder risk',
      'Cost when not insurance-covered',
    ],
    studies: [],
  },
  Exemestane: {
    mechanism: 'Substrate analogue of androstenedione — binds aromatase covalently and inactivates it permanently. Recovery requires new enzyme synthesis (~3-5 days). Mildly androgenic itself.',
    benefits: [
      'Irreversible enzyme inactivation — predictable effect',
      'Mild androgenic activity (could preserve free test)',
      'Fewer mood effects than reversible aromatase inhibitors in some users',
    ],
    sideEffects: [
      'E2 takes days to recover after stopping (slower than reversibles)',
      'Joint pain at higher doses (E2 too low)',
      'Lipid effects from sustained E2 suppression',
      'Cost — generally more expensive than anastrozole',
    ],
    studies: [],
  },
  Letrozole: {
    mechanism: 'Competitive aromatase inhibitor with the highest in-vivo potency in its class. Can suppress estradiol >95% — easy to overshoot.',
    benefits: [
      'Strongest estradiol suppression among aromatase inhibitors',
      'Inexpensive generic',
    ],
    sideEffects: [
      'Easy to crash E2 — joint pain, low libido, depression',
      'Aggressive lipid effects when E2 is too low',
      'Rebound estrogen on cessation',
      'Vision changes at very high doses',
    ],
    studies: [],
  },
  Tamoxifen: {
    mechanism: 'Selective estrogen receptor modulator — antagonist at breast tissue (treats gyno) and pituitary (drives LH/FSH up for PCT), agonist at bone and lipid receptors.',
    benefits: [
      "Raises the body's own testosterone production in men (LH and FSH)",
      'Used off-label for gynecomastia',
      'Improves lipid profile (agonist at hepatic ER)',
      'Decades of clinical safety data',
    ],
    sideEffects: [
      'Vision changes (rare but possible)',
      'Mood effects in some users',
      'Slight DVT/PE risk (estrogen-receptor agonism in clotting cascade)',
      'Crashes E2 receptor signalling in target tissues',
    ],
    studies: [],
  },
  Clomiphene: {
    mechanism: 'Mix of estrogen receptor antagonist (enclomiphene) and agonist (zuclomiphene) isomers. Antagonism at the pituitary raises LH/FSH; the zuclomiphene fraction causes mood and vision side effects.',
    benefits: [
      "Raises the body's own testosterone production (LH and FSH)",
      'Inexpensive generic',
      'Long clinical history in fertility treatment',
    ],
    sideEffects: [
      'Mood swings, irritability, depression in some users',
      'Vision changes (floaters, dim spots) — uncommon but real',
      'Hot flashes',
    ],
    studies: [],
  },
  Raloxifene: {
    mechanism: 'Estrogen receptor antagonist at breast and uterine tissue, agonist at bone. Strong breast-tissue antagonism makes it the go-to SERM for established gyno where Nolva has failed.',
    benefits: [
      'Bone-protective',
      "Doesn't affect HPTA significantly",
      'Cleaner mood profile than tamoxifen for some',
    ],
    sideEffects: [
      'Significant DVT/PE risk (FDA boxed warning); lower than tamoxifen but still contraindicated with any clotting history',
      'Hot flashes',
      'Leg cramps in some users',
      'Minimal effect on natural testosterone production',
    ],
    studies: [],
  },
  Bromocriptine: {
    mechanism: 'D2 receptor agonist similar to cabergoline but less selective and shorter-acting. Weak D1 antagonism contributes to nausea and dizziness.',
    benefits: ['Lowers prolactin (works)', 'Faster onset than caber (~1 hour)', 'Cheap generic'],
    sideEffects: [
      'Significantly more nausea than cabergoline',
      'Orthostatic hypotension in the first weeks and after dose increases',
      'Multiple daily doses required',
      'Vivid dreams or nightmares',
    ],
    studies: [],
  },
  Vosoritide: {
    mechanism: 'Analogue of C-type natriuretic peptide (CNP). Binds NPR-B at the growth plate, antagonizing the FGFR3-mediated bone-growth inhibition characteristic of achondroplasia.',
    benefits: [
      'First disease-modifying treatment for achondroplasia',
      'Increased annualized growth velocity (~1.5 cm/year over baseline)',
      'Generally well tolerated in pediatric trials',
    ],
    sideEffects: [
      'Injection-site reactions',
      'Transient hypotension',
      'Pain/headaches early in treatment',
      'Effects stop once growth plates close',
    ],
    studies: [],
  },
  Infigratinib: {
    mechanism: 'Reversible ATP-competitive inhibitor of FGFR1-4 kinases. In achondroplasia models it blocks over-active FGFR3 signalling; in cancer it blocks FGFR-driven tumor growth.',
    benefits: ['Targets the FGFR3 mutation directly', 'FDA-approved (oncology use)', 'Oral administration'],
    sideEffects: [
      'Significant hyperphosphatemia',
      'Retinal toxicity',
      'Hand-foot syndrome and nail changes',
      'Hepatotoxicity in extended use',
    ],
    studies: [],
  },
  Erdafitinib: {
    mechanism: "ATP-competitive inhibitor of FGFR1-4 kinases. Used in cancers with FGFR mutations; retinal and nail toxicities stem from FGFR2's role in those tissues.",
    benefits: [
      'Approved oncology treatment for FGFR-mutant cancers',
      'Oral administration',
      'Selective for FGFR alterations',
    ],
    sideEffects: [
      'Significant hyperphosphatemia (universal)',
      'Central serous retinopathy',
      'Hand-foot syndrome, nail changes, dry mouth',
      'Liver enzyme elevation',
    ],
    studies: [],
  },
  Pemigatinib: {
    mechanism: 'Selective ATP-competitive inhibitor of FGFR1, 2, and 3, sparing FGFR4. The FGFR4 sparing reduces hepatic side effects while maintaining anti-tumor action.',
    benefits: [
      'FGFR4 sparing reduces hepatic toxicity vs pan-FGFR inhibitors',
      'Approved oncology indication',
      'Oral administration',
    ],
    sideEffects: [
      'Hyperphosphatemia (universal class effect)',
      'Retinal pigment epithelial detachment',
      'Alopecia',
      'Dysgeusia (taste changes)',
    ],
    studies: [],
  },
  Futibatinib: {
    mechanism: 'Covalent inhibitor that binds a cysteine residue in the FGFR kinase domain. Irreversible binding provides prolonged inhibition versus reversible drugs.',
    benefits: [
      'Irreversible inhibition — no breakthrough signalling',
      'Taken daily without breaks',
      'Approved oncology indication',
    ],
    sideEffects: [
      'Hyperphosphatemia (class universal)',
      'Retinal toxicity',
      'Hepatic enzyme elevation',
      'Same class-wide nail, skin, and GI effects',
    ],
    studies: [],
  },
  Derazantinib: {
    mechanism: 'Reversible inhibitor of FGFR1-3 with FGFR4 sparing. Long plasma half-life simplifies dosing. Phase 2 data shows tumor response in FGFR2-fusion patients.',
    benefits: [
      'Long half-life simplifies dosing schedule',
      'FGFR4 sparing reduces hepatic toxicity',
      'Phase 2 efficacy in FGFR2-fusion cancers',
    ],
    sideEffects: [
      'Hyperphosphatemia (class universal)',
      'Limited long-term data outside trials',
      'Same retinal/nail/skin class effects expected',
      'Not commercially available yet',
    ],
    studies: [],
  },
  'Liothyronine (T3)': {
    mechanism: 'Binds thyroid hormone receptors (TR-α, TR-β) in the cell nucleus, directly upregulating basal metabolic rate, mitochondrial activity, and protein turnover. Faster onset than T4 since no conversion step needed.',
    benefits: [
      'Increased basal metabolic rate',
      'Strong fat-loss support during cuts',
      'Useful when T4 conversion is impaired',
    ],
    sideEffects: [
      'Tachycardia and palpitations',
      'Muscle loss in caloric deficit',
      'Anxiety, insomnia at higher doses',
      'Long-term suppression of natural thyroid axis',
    ],
    studies: [],
  },
  'Levothyroxine (T4)': {
    mechanism: 'Prohormone with minimal direct receptor activity. Peripheral deiodinase enzymes (mainly type 2) convert T4 to active T3 as needed — the natural conversion rate makes it safer than direct T3 for replacement.',
    benefits: [
      'Standard thyroid replacement with decades of safety data',
      'Natural conversion rate prevents over-shoot',
      'Inexpensive generic',
      'Once-daily dosing',
    ],
    sideEffects: [
      'Symptoms of over-replacement (palpitations, weight loss, anxiety)',
      'Under-replacement if conversion impaired',
      'Many drug and food interactions affect absorption',
      'Weeks of bloodwork-guided adjustment to find the right dose',
    ],
    studies: [],
  },
  'Insulin (Humalog)': {
    mechanism: 'Amino-acid swap (lysine-proline) prevents hexamer formation so it absorbs from the injection site fast — onset within 15 minutes. Binds insulin receptors and drives glucose uptake, glycogen synthesis, and protein synthesis in muscle.',
    benefits: [
      'Rapid post-meal glucose control in diabetics',
      'Anabolic potential in carb-loaded windows',
      'Predictable rapid PK profile',
    ],
    sideEffects: [
      'Severe hypoglycemia risk — death possible',
      "Fat gain easy if calories aren't tightly controlled",
      'Long-term receptor desensitization',
      'Heightens cardiovascular risk in bodybuilding contexts',
    ],
    studies: [],
  },
  'Insulin (Humulin R)': {
    mechanism: 'Unmodified human insulin in solution. Forms hexamers that must dissociate before absorption — slower onset (~30 minutes) and longer duration than rapid analogues.',
    benefits: [
      'Less expensive than rapid analogues',
      'Longer duration of action than lispro',
    ],
    sideEffects: [
      'Same severe hypoglycemia risk as rapid analogues',
      'Longer danger window since action lasts longer',
      'Fat gain risk',
      'Receptor desensitization with chronic use',
    ],
    studies: [],
  },
  Estradiol: {
    mechanism: 'Binds estrogen receptors α and β. ERα mediates breast and uterine effects (and feminizing changes), ERβ mediates many cardiovascular and CNS effects. Transdermal bypasses first-pass liver metabolism, reducing clotting risk.',
    benefits: [
      'Standard HRT for postmenopausal women',
      'Cornerstone of feminizing gender-affirming care',
      'Bone protection',
      'Lipid improvements (oral)',
    ],
    sideEffects: [
      'Clotting risk (oral > transdermal)',
      'Breast tenderness',
      'Mood changes',
      'Possible nausea on oral routes',
    ],
    studies: [],
  },
  Progesterone: {
    mechanism: 'Binds progesterone receptors A and B for genomic effects (uterine support, breast tissue maturation). Its 5α-reduced metabolite allopregnanolone is a positive allosteric modulator of GABA-A — drives the sedative/sleep effect.',
    benefits: [
      'Endometrial protection when paired with estrogen',
      'Sleep depth improvement',
      'Anxiolytic via allopregnanolone metabolite',
      'Mood effects in luteal-phase support',
    ],
    sideEffects: [
      'Sedation (sometimes desired, sometimes not)',
      'Mood swings or depression in sensitive users',
      'Breast tenderness',
      'Possible weight gain',
    ],
    studies: [],
  },
  DHEA: {
    mechanism: 'Precursor in the steroid synthesis pathway — converts to androstenedione, then testosterone or estradiol depending on tissue enzyme expression. Direct receptor effects are limited.',
    benefits: [
      'Modest testosterone support in 40+ users',
      'Bone density benefits in older adults',
      'Mood improvement in some users',
      'Inexpensive OTC supplement (US)',
    ],
    sideEffects: [
      'Acne and oily skin',
      'Hair loss acceleration in genetically prone',
      'Estrogenic effects in some men (conversion route)',
      'Banned in many countries as a steroid precursor',
    ],
    studies: [],
  },
  Pregnenolone: {
    mechanism: 'Synthesized from cholesterol; precursor to progesterone, DHEA, and all downstream steroid hormones. Direct modulator at NMDA and GABA-A receptors — cognitive and mood effects come from this neurosteroid action.',
    benefits: [
      'Cognitive enhancement in some users',
      'Mood support',
      'Direct neurosteroid effects at NMDA/GABA receptors',
      'Upstream of all sex hormones',
    ],
    sideEffects: [
      'Unpredictable downstream hormone effects (could increase E2 or T)',
      'Sleep disruption if dosed late',
      'Limited long-term safety data',
      'Effects vary widely between users',
    ],
    studies: [],
  },
  Melatonin: {
    mechanism: "Binds MT1 and MT2 receptors in the suprachiasmatic nucleus, signalling circadian darkness to the body's master clock. Lower doses (0.3-1mg) better mimic the natural pulse than high consumer doses.",
    benefits: [
      'Sleep latency reduction at appropriate doses',
      'Circadian rhythm support for jet lag/shift work',
      'Antioxidant effects',
      'Inexpensive',
    ],
    sideEffects: [
      'Morning grogginess at high doses',
      'Vivid dreams or nightmares',
      'Possible HPTA effects in young men with chronic use',
      'Dependency in users who stop unaided sleep',
    ],
    studies: [],
  },
  HCG: {
    mechanism: 'Structurally similar to LH — binds the same LH/CG receptor on testicular Leydig cells, driving testosterone production and maintaining testicular volume. Sustained HCG eventually desensitizes Leydig cells.',
    benefits: [
      'Maintains testicular volume during TRT',
      'Preserves sperm production alongside testosterone therapy',
      'Mood/libido support for some users',
    ],
    sideEffects: [
      'Estrogen elevation via intratesticular T conversion',
      'Possible Leydig cell desensitization with sustained use',
      'Acne and oily skin',
      'Cost — among the more expensive supportive compounds',
    ],
    studies: [],
  },
  Dutasteride: {
    mechanism: "Inhibits 5α-reductase types 1 AND 2, lowering total DHT by ~90% versus finasteride's ~60%. Type-1 inhibition reduces DHT in skin and brain, improving hair outcomes but possibly explaining slightly higher sexual side-effect rates.",
    benefits: [
      'More effective hair retention than finasteride',
      'Treats BPH (FDA-approved)',
      'Better scalp DHT reduction',
      'Once-daily dosing',
    ],
    sideEffects: [
      'Long washout — adverse effects persist after stopping',
      'Sexual side effects slightly more common than fin',
      'Possible mood effects (CNS DHT reduction)',
      'Persistent post-dutasteride syndrome reported (controversial)',
    ],
    studies: [],
  },
  Sildenafil: {
    mechanism: 'Same mechanism as tadalafil — PDE5 inhibition raises vascular cGMP and produces vasodilation. Less selective than tadalafil, which is why facial flushing and blue-tinged vision (PDE6 cross-reactivity) are more common.',
    benefits: [
      'Effective for erectile dysfunction',
      'Established cardiovascular safety profile',
      'Inexpensive generic',
      'Predictable short PK',
    ],
    sideEffects: [
      'ABSOLUTE CONTRAINDICATION: do not combine with any nitrate or nitrite — nitroglycerin, isosorbide mono-/dinitrate, OR recreational poppers/amyl nitrite. The combination can cause life-threatening hypotension (FDA absolute contraindication). Wait ≥24 hours after sildenafil before any nitrate exposure.',
      'Facial flushing',
      'Blue-tinged or hazy vision (PDE6 cross-reactivity)',
      'Headache from vasodilation',
    ],
    studies: [],
  },
  Minoxidil: {
    mechanism: 'Potassium channel opener — relaxes vascular smooth muscle. Hair-loss benefit comes from increased follicle perfusion AND direct prolongation of the anagen growth phase. SULT1A1 enzyme converts to active sulfate form.',
    benefits: [
      'Effective for androgenetic alopecia',
      'Easier compliance than topical for many',
      'Works in both men and women',
      'OTC available (topical)',
    ],
    sideEffects: [
      'Initial shed (hair-cycle reset) at start',
      'Scalp irritation with topical',
      'Edema and tachycardia with oral',
      'Hair shedding on discontinuation',
    ],
    studies: [],
  },
  Acarbose: {
    mechanism: 'Inhibits α-glucosidase enzymes in the small intestine that break down complex carbohydrates into absorbable monosaccharides. Undigested carbs reach the colon (causing GI side effects), and the post-meal glucose curve flattens substantially.',
    benefits: [
      'Flattens post-meal glucose excursions',
      'Modest A1C reduction in T2D',
      'Weight-neutral to slightly weight-loss favorable',
      'Longevity research interest',
    ],
    sideEffects: [
      'Flatulence and bloating (universal initially)',
      'Diarrhea in some users',
      'Liver enzyme elevation in rare cases',
      'Reduced efficacy if low-carb diet',
    ],
    studies: [],
  },
  Desmopressin: {
    mechanism: 'Selective V2 vasopressin receptor agonist with minimal V1 (vasoconstriction) activity. Increases kidney water reabsorption via aquaporin channel insertion into collecting duct cells.',
    benefits: [
      'Reduces overnight urination',
      'Treats central diabetes insipidus',
      'Useful in von Willebrand disease',
      "Water retention drives muscle 'fullness' look",
    ],
    sideEffects: [
      "Hyponatremia (low sodium) — can cause seizures if fluid intake isn't managed",
      'Headache',
      'Possible BP elevation',
      'Cost when dosed off-label long-term',
    ],
    studies: [],
  },
  Telmisartan: {
    mechanism: 'Blocks the AT1 receptor for angiotensin II — vasodilation and reduced aldosterone secretion. Distinguishing feature is PPARγ partial agonism, which adds metabolic benefits (insulin sensitivity, lipid improvements).',
    benefits: [
      'Effective BP control without ACE cough',
      'Metabolic benefits via PPARγ',
      'Once-daily dosing',
      'Renal protective',
    ],
    sideEffects: [
      'Hyperkalemia (high potassium) — rare',
      'Hypotension on first doses',
      'Possible dizziness',
      'Generally well tolerated',
    ],
    studies: [],
  },
  Lisinopril: {
    mechanism: "Inhibits angiotensin-converting enzyme so angiotensin I isn't converted to angiotensin II — less vasoconstriction, less aldosterone. ACE also breaks down bradykinin; accumulated bradykinin causes the characteristic dry cough.",
    benefits: [
      'First-line BP medication worldwide',
      'Renal protective (especially in diabetic kidney disease)',
      'Cardioprotective post-MI',
      'Inexpensive generic',
    ],
    sideEffects: [
      'Dry persistent cough (10-20% of users)',
      'Hyperkalemia',
      'First-dose hypotension',
      'Angioedema (rare but serious)',
    ],
    studies: [],
  },
  'Vitamin K2 (MK-7)': {
    mechanism: 'Activates Matrix Gla Protein (MGP) which prevents arterial calcification, AND osteocalcin which directs calcium into bone matrix. Essential alongside high-dose D3 to direct supplemented calcium to the right tissues.',
    benefits: [
      'Prevents arterial calcification from D3 supplementation',
      'Directs calcium to bone',
      'Long half-life (~3 days)',
      'Possible cardiovascular benefits',
    ],
    sideEffects: [
      'Interferes with warfarin (vitamin K antagonist)',
      'Generally well tolerated even at high doses',
      'No upper toxicity limit established',
      'Rare reports of GI upset',
    ],
    studies: [],
  },
  'Vitamin C': {
    mechanism: 'Cofactor for prolyl and lysyl hydroxylases (collagen cross-linking) and several biosynthetic enzymes. Acts as an electron donor for ROS neutralization. Bowel tolerance limits practical high oral dosing.',
    benefits: [
      'Collagen synthesis support',
      'Antioxidant activity',
      'Iron absorption enhancement',
      'Immune function support',
    ],
    sideEffects: [
      'GI distress (osmotic diarrhea) at high doses',
      'Possible kidney stone risk in susceptible users',
      'Interferes with some lab tests',
      'Rebound scurvy reported when very high doses stop abruptly',
    ],
    studies: [],
  },
  'Vitamin B12': {
    mechanism: 'Cofactor for methionine synthase (homocysteine-to-methionine remethylation) and methylmalonyl-CoA mutase (fat metabolism). Deficiency causes megaloblastic anemia and irreversible nerve damage if prolonged.',
    benefits: [
      'Critical for nerve function and red cell production',
      'Supports methylation cycles',
      'Energy levels in deficient users',
      'Methylcobalamin form supports MTHFR variants',
    ],
    sideEffects: [
      'Generally very safe — excess excreted in urine',
      'Rare acne breakouts at very high doses',
      'Possible interference with folate testing',
      'Cyanocobalamin (cheap form) less absorbed than methylcobalamin',
    ],
    studies: [],
  },
  'Vitamin B6': {
    mechanism: 'Cofactor for over 100 enzymes — including those that synthesize serotonin, dopamine, and GABA. Long-term doses above 100mg/day can paradoxically cause peripheral neuropathy.',
    benefits: [
      'Supports neurotransmitter synthesis',
      'Reduces homocysteine',
      'PMS symptom relief in women',
      'Carpal tunnel research interest',
    ],
    sideEffects: [
      'Peripheral neuropathy at chronic doses >100mg/day',
      'Photosensitivity at high doses',
      'Possible nausea on empty stomach',
      'Sensory neuron damage potentially permanent',
    ],
    studies: [],
  },
  'Folate (Methylated)': {
    mechanism: "Donates methyl groups in the homocysteine-to-methionine remethylation cycle. The methylated form bypasses MTHFR variants and is needed by the ~40% of people who don't efficiently convert synthetic folic acid.",
    benefits: [
      'Methylation cycle support',
      'Bypasses MTHFR enzyme variants',
      'Critical for pregnancy (neural tube defect prevention)',
      'Mood support in MTHFR-variant users',
    ],
    sideEffects: [
      'Possible mood swings or anxiety in over-methylators',
      'Can mask B12 deficiency',
      'Some users react to methylated forms with anxiety',
      'Quality varies — choose Quatrefolic or Metafolin forms',
    ],
    studies: [],
  },
  'Magnesium Glycinate': {
    mechanism: 'Magnesium is a cofactor for ~600 enzymes — most critically those involving ATP. Glycinate chelation allows transcellular absorption with minimal osmotic load. Calming effect comes from NMDA receptor modulation and HPA axis attenuation.',
    benefits: [
      'Calming effect — improves sleep depth',
      'Supports muscle relaxation',
      'Cofactor for ATP-dependent enzymes',
      'Well tolerated — minimal GI issues vs oxide',
    ],
    sideEffects: [
      'Mild laxative effect at very high doses',
      'Possible kidney issues in renal-impaired users',
      'Drug interactions (bisphosphonates, fluoroquinolones)',
      'Drowsiness if dosed daytime',
    ],
    studies: [],
  },
  'Zinc Picolinate': {
    mechanism: 'Cofactor for ~300 enzymes including 5α-reductase and aromatase modulators. Critical for testosterone synthesis in Leydig cells and for immune-cell function. Picolinate chelation improves absorption.',
    benefits: [
      'Supports testosterone synthesis',
      'Immune function (especially during illness)',
      'Wound healing',
      'Antioxidant cofactor',
    ],
    sideEffects: [
      'Copper deficiency with chronic high doses',
      'Nausea on empty stomach',
      'Possible iron absorption interference',
      'Mineral imbalance with long-term high doses',
    ],
    studies: [],
  },
  Boron: {
    mechanism: 'Mechanism incompletely understood. Best evidence: lowers SHBG, raising the free testosterone fraction. Likely also affects vitamin D metabolism and bone matrix integrity through subtle enzymatic effects.',
    benefits: [
      'Lowers SHBG → raises free testosterone',
      'Bone density support',
      'Joint health',
      'Inexpensive',
    ],
    sideEffects: [
      'Generally very safe at recommended doses',
      'Possible GI upset on empty stomach',
      'Very high doses (>30mg) can cause toxicity',
      'Limited long-term hormonal-effect data',
    ],
    studies: [],
  },
  NAC: {
    mechanism: "Donates cysteine for glutathione synthesis, replenishing the cell's main antioxidant. The free thiol group directly breaks disulfide bonds in mucus (mucolytic action). CNS effects come from glutamate modulation.",
    benefits: [
      'Glutathione precursor — supports liver detox',
      'Mucolytic for respiratory issues',
      'Mental health research (OCD, depression)',
      'Acetaminophen overdose antidote (clinical use)',
    ],
    sideEffects: [
      'Sulfur taste/smell on burping',
      'GI upset in some users',
      'Possible interference with insulin signalling at very high doses',
      'Theoretical concern about antioxidant overshoot blunting exercise adaptation',
    ],
    studies: [],
  },
  TUDCA: {
    mechanism: 'Reduces endoplasmic reticulum stress and prevents apoptosis in hepatocytes. Displaces toxic hydrophobic bile acids in the bile pool with this hydrophilic alternative — especially useful during oral steroid cycles.',
    benefits: [
      'Hepatoprotective — reduces liver enzyme elevation on orals',
      'Bile flow improvement (cholestatic conditions)',
      'ER stress reduction',
      'Generally well tolerated',
    ],
    sideEffects: [
      'GI upset possible',
      'Cost — among the more expensive supplements',
      'Effects modest if hepatic damage is severe',
      'Limited large clinical trial data',
    ],
    studies: [],
  },
  'CoQ10 (Ubiquinol)': {
    mechanism: 'Electron carrier in the mitochondrial electron transport chain (between complex I and III). Also acts as a lipophilic antioxidant protecting membranes from peroxidation. Statin-induced muscle pain is partially mediated by reduced CoQ10.',
    benefits: [
      'Mitochondrial energy production',
      'Particularly relevant for statin users (depletes endogenous CoQ10)',
      'Heart failure research support',
      'Antioxidant in lipid membranes',
    ],
    sideEffects: [
      'Generally very safe',
      'Mild GI upset at very high doses',
      'Possible blood thinning interaction (warfarin)',
      'Cost — ubiquinol form is expensive but more bioavailable',
    ],
    studies: [],
  },
  'NR (Nicotinamide Riboside)': {
    mechanism: 'Phosphorylated to NMN, then converted to NAD+. Has one extra step versus NMN supplementation but avoids the flushing reaction of high-dose niacin.',
    benefits: [
      'No flushing reaction (unlike niacin)',
      'Tissue NAD+ uplift in trials',
      'Same downstream effects as NMN',
      'Tru Niagen is the validated branded product',
    ],
    sideEffects: [
      'Cost relative to niacin',
      'Effects modest and slow',
      'Long-term cancer concerns being studied',
      'Limited definitive longevity data in humans',
    ],
    studies: [],
  },
  Cistanche: {
    mechanism: 'Echinacosides and acteoside have mixed effects: weak phytoestrogen activity, anti-inflammatory action, and neuroprotection. Effects on libido and energy are multifactorial rather than from a single clean receptor mechanism.',
    benefits: [
      'Libido and energy support',
      "Traditional Chinese Medicine 'kidney tonification'",
      'Neuroprotective in some research',
      'Anti-inflammatory',
    ],
    sideEffects: [
      'Limited Western clinical safety data',
      'Variable extract quality',
      'Possible mild laxative effect',
      'Phytoestrogen activity may affect hormonal balance',
    ],
    studies: [],
  },
  'Alpha GPC': {
    mechanism: 'Crosses the blood-brain barrier and donates choline for acetylcholine synthesis. Also a phospholipid precursor supporting cell-membrane integrity. Acute focus benefit is dose-dependent.',
    benefits: [
      'Pre-workout cognitive boost',
      'Acetylcholine support for memory',
      'Researched for age-related cognitive decline',
      'Highly bioavailable choline source',
    ],
    sideEffects: [
      'Possible headaches at high doses',
      'Some research suggesting cardiovascular concerns at chronic high doses',
      'Fishy smell in urine for some users',
      'Stimulant-like effects can disrupt sleep if dosed late',
    ],
    studies: [],
  },
  Apigenin: {
    mechanism: 'Binds GABA-A receptors as a positive allosteric modulator (similar to benzodiazepines but much weaker). Also weakly inhibits aromatase. Antioxidant and anti-inflammatory at higher doses.',
    benefits: [
      'Mild sleep and anxiolytic effects',
      'Mild aromatase inhibition',
      'Anti-inflammatory at higher doses',
      'Found naturally in chamomile and parsley',
    ],
    sideEffects: [
      'Generally very safe',
      'Mild morning grogginess at higher doses',
      'Possible mild blood thinning',
      'Effects modest compared to pharmaceuticals',
    ],
    studies: [],
  },
  'Inositol (Myo)': {
    mechanism: 'Component of phosphatidylinositol — the precursor for inositol triphosphate (IP3), a second messenger in insulin and FSH signalling. Restoring cellular inositol normalizes ovarian function in PCOS.',
    benefits: [
      'Effective for PCOS — restores ovulation in many women',
      'Insulin sensitivity improvement',
      'Mood/anxiety support in some users',
      'Well tolerated',
    ],
    sideEffects: [
      'Mild GI upset at high doses',
      'Generally very safe',
      'Effects slow — full PCOS benefit takes 3-6 months',
      'Quality varies by source',
    ],
    studies: [],
  },
  'L-Carnitine': {
    mechanism: 'Shuttles long-chain fatty acids across the inner mitochondrial membrane as carnitine-acylcarnitine for β-oxidation. ALCAR crosses the blood-brain barrier and provides cognitive effects via acetyl-CoA donation.',
    benefits: [
      'Fatty acid oxidation support',
      'ALCAR for cognitive enhancement',
      'May reduce muscle damage post-exercise',
      'Modest fat-loss support',
    ],
    sideEffects: [
      'Fishy body odor in slow metabolizers (genetic variant)',
      'GI upset on empty stomach',
      'Some research on TMAO elevation and cardiovascular risk',
      'Effects modest compared to pharmaceuticals',
    ],
    studies: [],
  },
  Taurine: {
    mechanism: 'Bile-acid conjugation, membrane stabilization, calcium homeostasis modulation, and osmotic regulation. The cramping-relief effect on AAS cycles is via correction of the taurine depletion that some compounds (notably trenbolone) induce.',
    benefits: [
      'Cardioprotective',
      'Recent longevity research interest',
      'Inexpensive and very safe',
    ],
    sideEffects: [
      'Very mild — among the safest amino acids',
      'Possible mild GI upset at very high doses',
      'Sedating effect in some users at high doses',
      'Rare reports of hypotension',
    ],
    studies: [],
  },
  Glycine: {
    mechanism: 'Binds inhibitory glycine receptors (separate from GABA) and acts as a co-agonist at NMDA receptors. Pre-bed dosing drops core body temperature by promoting peripheral vasodilation — improves sleep onset and depth.',
    benefits: [
      'Improved sleep depth and onset',
      'Lowers core body temperature for better sleep',
      'Methylation buffer (offsets methyl-group depletion)',
      'Inexpensive and very safe',
    ],
    sideEffects: [
      'Sweet taste pleasant for most',
      'Mild morning grogginess at high doses',
      'Rare GI upset',
      'Drug interactions minimal',
    ],
    studies: [],
  },
  Spermidine: {
    mechanism: 'Induces autophagy through inhibition of acetyltransferase EP300 — autophagy is the cellular cleanup process that maintains protein quality across the lifespan. Animal studies show robust lifespan extension.',
    benefits: [
      'Autophagy induction',
      'Animal lifespan extension data',
      'Cognitive support in some research',
      'Hair growth research interest',
    ],
    sideEffects: [
      'Generally very safe at supplemental doses',
      'Gluten content in wheat-germ extracts (celiac concern)',
      'Effects subtle and slow',
      'Limited definitive human longevity data',
    ],
    studies: [],
  },
};

// Returns the deep detail for a compound, or undefined to fall back to the
// basic LIBRARY record.
export function getCompoundDetail(name: string): CompoundDetail | undefined {
  return COMPOUND_DETAILS[name];
}
