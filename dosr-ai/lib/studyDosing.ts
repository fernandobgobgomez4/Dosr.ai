// "What studies used" (D20, C53 = A). The compound page's dosing section is a sourced
// record of what published studies, approved labels and the NIH gave, and to whom.
// It is never a dose to take. DOSR-AI is a logger, not advice.
//
// Rules for every row (Alex's rule: PubMed is the source of truth):
// - The figure is confirmed against the paper's own abstract or methods (or the label /
//   NIH page itself), never against a summary of it. If it can't be confirmed, the row
//   is left out.
// - Plain factual wording: what was given, to whom, for how long, what was measured.
//   No imperative or protocol words (cycle, stack, run, blast, titrate up to…).
//   scripts/check-study-dosing.mjs enforces both.
// - A compound with no confirmed human study gets humanStudy: false. Its page says
//   "No published human dosing study", plus any confirmed animal or lab row, marked so.

export type StudySource =
  | { kind: 'pubmed'; pmid: string; year: number; cite: string }  // cite: "Bhasin · Am J Physiol Endocrinol Metab"
  | { kind: 'label'; name: string; year: number; url: string }    // FDA label on DailyMed
  | { kind: 'nih'; name: string; url: string }                    // NIH Office of Dietary Supplements
  | { kind: 'cfr'; name: string; url: string };                   // US federal regulation (veterinary approvals)

export type StudyRow = {
  dose: string;      // "3 mg"
  per?: string;      // "daily"
  who: string;       // "120 men over 60 and postmenopausal women"
  length?: string;   // "12 weeks"
  result?: string;   // "lean mass +1.3 kg vs placebo"
  model?: 'animal' | 'lab';  // set when the row is not a human study
  source: StudySource;
};

export type StudyDosing = {
  humanStudy: boolean;  // false: "No published human dosing study"
  rows: StudyRow[];     // 0-3, human rows first
};

export const STUDY_DOSING: Record<string, StudyDosing> = {
  'Bromocriptine': {
    humanStudy: true,
    rows: [
      {
        dose: '26 mg',
        per: 'daily (average dose reached)',
        who: 'People with Parkinson\'s disease',
        length: '12 weeks',
        source: { kind: 'pubmed', pmid: '772175', year: 1976, cite: 'Parkes · J Neurol Neurosurg Psychiatry' },
      },
    ],
  },
  'Cabergoline': {
    humanStudy: true,
    rows: [
      {
        dose: '1 mg',
        per: 'single dose',
        who: 'Pregnant people at 16–20 weeks, after pregnancy loss or abortion',
        result: 'breast symptoms compared with placebo',
        source: { kind: 'pubmed', pmid: '41538804', year: 2026, cite: 'Henkel · Obstet Gynecol' },
      },
      {
        dose: '0.5–1 mg',
        per: 'single dose',
        who: '80 women, to stop lactation',
        result: 'lactation stopped in 65% at 0.5 mg',
        source: { kind: 'pubmed', pmid: '15087045', year: 2004, cite: 'Bravo-Topete · Cir Cir' },
      },
    ],
  },
  'Anadrol (Oxymetholone)': {
    humanStudy: true,
    rows: [
      {
        dose: '100–150 mg',
        per: 'daily',
        who: '89 adults with HIV wasting',
        length: '16 weeks',
        result: '100 mg/day as effective as 150 mg/day, with less liver toxicity',
        source: { kind: 'pubmed', pmid: '12815555', year: 2003, cite: 'Hengge · HIV Clin Trials' },
      },
      {
        dose: '50 mg',
        per: 'twice daily, by mouth',
        who: '44 hemodialysis patients',
        length: '24 weeks',
        source: { kind: 'pubmed', pmid: '19356374', year: 2009, cite: 'Aramwit · Clin Nephrol' },
      },
    ],
  },
  'Anavar (Oxandrolone)': {
    humanStudy: true,
    rows: [
      {
        dose: '5–15 mg',
        per: 'daily',
        who: '63 men with HIV and over 10% weight loss',
        length: '16 weeks',
        result: 'weight gain at 15 mg/day',
        source: { kind: 'pubmed', pmid: '8970686', year: 1996, cite: 'Berger · AIDS' },
      },
      {
        dose: '0.1 mg/kg',
        per: 'twice daily',
        who: 'Severely burned children',
        length: '12 months',
        result: 'more lean body mass than placebo',
        source: { kind: 'pubmed', pmid: '15300183', year: 2004, cite: 'Murphy · Surgery' },
      },
    ],
  },
  'DHB (1-Test Cyp)': {
    humanStudy: false,
    rows: [
    ],
  },
  'Dianabol (Methandrostenolone)': {
    humanStudy: true,
    rows: [
      {
        dose: '100 mg',
        per: 'daily',
        who: 'Men in athletic training (crossover vs placebo)',
        length: '6 weeks',
        result: 'weight +2.3 kg',
        source: { kind: 'pubmed', pmid: '7018798', year: 1981, cite: 'Hervey · Clin Sci (Lond)' },
      },
    ],
  },
  'Equipoise (Boldenone)': {
    humanStudy: true,
    rows: [
      {
        dose: '30 mg',
        per: 'single oral dose',
        who: '6 volunteers (3 men, 3 women)',
        result: 'urine metabolism study',
        source: { kind: 'pubmed', pmid: '26319750', year: 2015, cite: 'Wu · J Pharm Biomed Anal' },
      },
    ],
  },
  'Halotestin (Fluoxymesterone)': {
    humanStudy: true,
    rows: [
      {
        dose: '10 mg',
        per: 'twice daily, with tamoxifen',
        who: 'Postmenopausal women with metastatic breast cancer',
        result: 'median time to progression 350 vs 199 days',
        source: { kind: 'pubmed', pmid: '3284975', year: 1988, cite: 'Ingle · J Clin Oncol' },
      },
    ],
  },
  'Masteron (Drostanolone)': {
    humanStudy: true,
    rows: [
    ],
  },
  'Nandrolone Decanoate (Deca)': {
    humanStudy: true,
    rows: [
      {
        dose: '100 mg',
        per: 'weekly, into the muscle',
        who: '29 patients on dialysis',
        length: '6 months',
        source: { kind: 'pubmed', pmid: '10208142', year: 1999, cite: 'Johansen · JAMA' },
      },
      {
        dose: '150 mg',
        per: 'every 2 weeks',
        who: 'Men with HIV and 5–15% weight loss',
        length: '12 weeks',
        source: { kind: 'pubmed', pmid: '15914526', year: 2005, cite: 'Storer · J Clin Endocrinol Metab' },
      },
    ],
  },
  'Nandrolone Phenylpropionate (NPP)': {
    humanStudy: true,
    rows: [
    ],
  },
  'Primobolan (Methenolone)': {
    humanStudy: true,
    rows: [
    ],
  },
  'Proviron (Mesterolone)': {
    humanStudy: true,
    rows: [
      {
        dose: '75–150 mg',
        per: 'daily',
        who: 'Men with unexplained infertility (WHO trial)',
        length: '6 months',
        result: 'pregnancy rate 16% at 150 mg vs 9% on placebo',
        source: { kind: 'pubmed', pmid: '2680994', year: 1989, cite: 'Int J Androl' },
      },
      {
        dose: '150 mg',
        per: 'daily',
        who: '52 men with unexplained infertility',
        length: '12 months',
        source: { kind: 'pubmed', pmid: '1900485', year: 1991, cite: 'Gerris · Fertil Steril' },
      },
    ],
  },
  'Superdrol': {
    humanStudy: false,
    rows: [
    ],
  },
  'Sustanon 250': {
    humanStudy: false,
    rows: [
      {
        dose: '12.5–50 mg/kg',
        per: 'per injection',
        who: 'Adult hens (muscle fiber study)',
        result: 'muscle fiber growth at every dose',
        model: 'animal',
        source: { kind: 'pubmed', pmid: '28101875', year: 2017, cite: 'Allouh · Histol Histopathol' },
      },
    ],
  },
  'Testosterone Cypionate': {
    humanStudy: true,
    rows: [
      {
        dose: '100–500 mg',
        per: 'weekly',
        who: '31 healthy men',
        length: '14 weeks',
        result: 'more suppression of natural testosterone and sperm production at 250 and 500 mg',
        source: { kind: 'pubmed', pmid: '29436172', year: 2018, cite: 'Bi · CPT Pharmacometrics Syst Pharmacol' },
      },
      {
        dose: '200 mg',
        per: 'every 2 weeks, into the muscle',
        who: '81 men with low testosterone',
        length: '4 months',
        result: 'hematocrit change compared with a nasal gel',
        source: { kind: 'pubmed', pmid: '37126399', year: 2023, cite: 'Rivero · J Urol' },
      },
    ],
  },
  'Testosterone Enanthate': {
    humanStudy: true,
    rows: [
      {
        dose: '25–600 mg',
        per: 'weekly',
        who: '61 healthy men 18–35, own testosterone switched off',
        length: '20 weeks',
        result: 'fat-free mass +3.4 kg at 125 mg, +5.2 kg at 300 mg, +7.9 kg at 600 mg',
        source: { kind: 'pubmed', pmid: '11701431', year: 2001, cite: 'Bhasin · Am J Physiol Endocrinol Metab' },
      },
      {
        dose: '200 mg',
        per: 'weekly',
        who: 'Non-obese men during a severe energy deficit (24 on testosterone, 26 placebo)',
        length: '28 days',
        source: { kind: 'pubmed', pmid: '36450940', year: 2022, cite: 'Stein · Metabolomics' },
      },
    ],
  },
  'Testosterone Propionate': {
    humanStudy: true,
    rows: [
      {
        dose: '25 mg',
        per: 'single dose, into the muscle',
        who: 'Healthy men (blood-level study)',
        source: { kind: 'pubmed', pmid: '3782423', year: 1986, cite: 'Fujioka · J Clin Endocrinol Metab' },
      },
    ],
  },
  'Testosterone Suspension': {
    humanStudy: false,
    rows: [
    ],
  },
  'Testosterone Undecanoate': {
    humanStudy: true,
    rows: [
      {
        dose: '225 mg',
        per: 'twice daily, by mouth',
        who: '315 men with low testosterone (oral vs gel)',
        result: 'improved libido and sexual frequency',
        source: { kind: 'pubmed', pmid: '39252657', year: 2025, cite: 'Miner · Andrology' },
      },
      {
        dose: '1000 mg',
        per: 'every 6 weeks, into the muscle',
        who: '14 healthy men (contraception trial)',
        length: '24 weeks',
        result: 'no sperm in 7 of 14',
        source: { kind: 'pubmed', pmid: '11232016', year: 2001, cite: 'Kamischke · J Clin Endocrinol Metab' },
      },
    ],
  },
  'Trenbolone Acetate': {
    humanStudy: false,
    rows: [
      {
        dose: '140–200 mg',
        per: 'per ear implant',
        who: 'Feedlot steers and heifers',
        model: 'animal',
        source: { kind: 'cfr', name: '21 CFR 522.2476 · FDA', url: 'https://www.ecfr.gov/current/title-21/section-522.2476' },
      },
    ],
  },
  'Trenbolone Enanthate': {
    humanStudy: false,
    rows: [
    ],
  },
  'Turinabol': {
    humanStudy: false,
    rows: [
    ],
  },
  'Winstrol (Stanozolol)': {
    humanStudy: true,
    rows: [
      {
        dose: '2 mg',
        per: 'twice daily',
        who: '44 patients with venous leg ulcers and lipodermatosclerosis',
        result: 'liver enzymes and lipids tracked against placebo',
        source: { kind: 'pubmed', pmid: '25652757', year: 2015, cite: 'Carson · Int J Low Extrem Wounds' },
      },
    ],
  },
  'DHEA': {
    humanStudy: true,
    rows: [
      {
        dose: '50 mg',
        per: 'daily at bedtime',
        who: '24 older men, average age 65.4',
        length: '2 months',
        result: 'platelet cGMP and DHEA-S rose vs baseline',
        source: { kind: 'pubmed', pmid: '16487434', year: 2006, cite: 'Martina · Clin Endocrinol (Oxf)' },
      },
    ],
  },
  'Estradiol': {
    humanStudy: true,
    rows: [
      {
        dose: '1 mg',
        per: 'per day, by mouth',
        who: '643 healthy postmenopausal women (ELITE)',
        result: 'carotid wall thickness measured every 6 months',
        source: { kind: 'pubmed', pmid: '27028912', year: 2016, cite: 'Hodis · N Engl J Med' },
      },
      {
        dose: '0.5 mg',
        per: 'with dydrogesterone',
        who: 'Postmenopausal women with hot flushes',
        length: '12 weeks',
        result: '1.5 fewer hot flushes a day than placebo',
        source: { kind: 'pubmed', pmid: '39317030', year: 2024, cite: 'Stevenson · Maturitas' },
      },
    ],
  },
  'HCG': {
    humanStudy: true,
    rows: [
      {
        dose: '5000 IU',
        per: 'twice weekly, under the skin',
        who: '40 men over 60 with low testosterone',
        length: '3 months',
        source: { kind: 'pubmed', pmid: '12107212', year: 2002, cite: 'Liu · J Clin Endocrinol Metab' },
      },
      {
        dose: '1500 IU',
        per: 'every 6 days',
        who: '10 teenagers with hypogonadotropic hypogonadism and thalassemia',
        source: { kind: 'pubmed', pmid: '2108196', year: 1990, cite: 'Balducci · J Endocrinol Invest' },
      },
    ],
  },
  'Insulin (Humalog)': {
    humanStudy: true,
    rows: [
      {
        dose: '0.1 units/kg',
        per: 'before a standard meal',
        who: 'Adults with type 2 diabetes and kidney disease (crossover vs regular insulin)',
        result: 'lower after-meal blood sugar than regular insulin',
        source: { kind: 'pubmed', pmid: '12547889', year: 2003, cite: 'Ruggenenti · Diabetes Care' },
      },
    ],
  },
  'Insulin (Humulin R)': {
    humanStudy: true,
    rows: [
      {
        dose: '0.36 U/kg',
        per: 'into a vein over 6 hours',
        who: '58 healthy men (clamp study)',
        source: { kind: 'pubmed', pmid: '34378307', year: 2021, cite: 'Hompesch · Diabetes Obes Metab' },
      },
    ],
  },
  'Levothyroxine (T4)': {
    humanStudy: true,
    rows: [
      {
        dose: '1.6 µg/kg',
        per: 'daily (average)',
        who: '25 children with Hashimoto thyroiditis and normal thyroid levels',
        source: { kind: 'pubmed', pmid: '26279111', year: 2015, cite: 'Dörr · Horm Res Paediatr' },
      },
    ],
  },
  'Liothyronine (T3)': {
    humanStudy: true,
    rows: [
      {
        dose: '5 mcg',
        per: 'twice daily, with levothyroxine',
        who: 'People with hypothyroidism after thyroid surgery',
        length: '24 weeks',
        source: { kind: 'pubmed', pmid: '40130156', year: 2025, cite: 'Phan · Front Endocrinol (Lausanne)' },
      },
    ],
  },
  'Melatonin': {
    humanStudy: true,
    rows: [
      {
        dose: '3 mg',
        per: 'single dose, before daytime sleep',
        who: 'Healthy adults (placebo-controlled)',
        result: 'sleep and body-temperature effects measured',
        source: { kind: 'pubmed', pmid: '8878099', year: 1996, cite: 'Nave · Neurosci Lett' },
      },
      {
        dose: '10 mg',
        per: 'nightly, by mouth',
        who: 'ICU patients',
        length: 'up to 7 nights',
        result: 'sleep quality compared with placebo',
        source: { kind: 'pubmed', pmid: '33048904', year: 2020, cite: 'Gandolfi · Crit Care Med' },
      },
    ],
  },
  'Pregnenolone': {
    humanStudy: true,
    rows: [
      {
        dose: 'up to 500 mg',
        per: 'a day',
        who: '80 adults with bipolar depression',
        length: '12 weeks',
        result: 'depression scores improved vs placebo on one scale',
        source: { kind: 'pubmed', pmid: '24917198', year: 2014, cite: 'Brown · Neuropsychopharmacology' },
      },
      {
        dose: '300–500 mg',
        per: 'a day',
        who: '30 adults with cocaine use disorder',
        length: '8 weeks',
        result: 'less stress- and cue-driven craving',
        source: { kind: 'pubmed', pmid: '36358943', year: 2022, cite: 'Milivojevic · Biomolecules' },
      },
    ],
  },
  'Progesterone': {
    humanStudy: true,
    rows: [
      {
        dose: '300 mg',
        per: 'daily at bedtime, by mouth',
        who: '133 healthy postmenopausal women with hot flushes',
        source: { kind: 'pubmed', pmid: '22453200', year: 2012, cite: 'Hitchcock · Menopause' },
      },
      {
        dose: '300 mg',
        per: 'at bedtime, by mouth',
        who: '189 perimenopausal women with night sweats and hot flushes',
        length: '3 months',
        source: { kind: 'pubmed', pmid: '37277418', year: 2023, cite: 'Prior · Sci Rep' },
      },
    ],
  },
  'Alpha GPC': {
    humanStudy: true,
    rows: [
      {
        dose: '315–630 mg',
        per: 'single dose',
        who: '20 resistance-trained men (crossover vs placebo)',
        result: 'better scores on cognitive tests',
        source: { kind: 'pubmed', pmid: '39683633', year: 2024, cite: 'Kerksick · Nutrients' },
      },
    ],
  },
  'Apigenin': {
    humanStudy: true,
    rows: [
      {
        dose: '84 mg',
        per: 'a day, from 5 g dried parsley',
        who: '18 healthy volunteers',
        length: '7 days',
        result: 'blood clotting measures checked',
        source: { kind: 'pubmed', pmid: '9459373', year: 1998, cite: 'Janssen · Am J Clin Nutr' },
      },
    ],
  },
  'Ashwagandha': {
    humanStudy: true,
    rows: [
      {
        dose: '300 mg',
        per: 'root extract, twice daily',
        who: '57 young men new to resistance training',
        length: '8 weeks',
        source: { kind: 'pubmed', pmid: '26609282', year: 2015, cite: 'Wankhede · J Int Soc Sports Nutr' },
      },
      {
        dose: '240 mg',
        per: 'extract, once daily',
        who: '60 stressed, healthy adults',
        length: '60 days',
        source: { kind: 'pubmed', pmid: '31517876', year: 2019, cite: 'Lopresti · Medicine (Baltimore)' },
      },
    ],
  },
  'Berberine': {
    humanStudy: true,
    rows: [
      {
        dose: '0.5 g',
        per: '3 times a day',
        who: '36 adults newly diagnosed with type 2 diabetes (vs metformin)',
        length: '3 months',
        result: 'lower fasting and after-meal blood glucose',
        source: { kind: 'pubmed', pmid: '18442638', year: 2008, cite: 'Yin · Metabolism' },
      },
      {
        dose: '1 g',
        per: 'a day',
        who: 'Adults with obesity and fatty liver, no diabetes',
        length: '6 months',
        result: 'no drop in visceral fat or liver fat; safe',
        source: { kind: 'pubmed', pmid: '41543854', year: 2026, cite: 'Lei · JAMA Netw Open' },
      },
    ],
  },
  'Cistanche': {
    humanStudy: true,
    rows: [
      {
        dose: '5 g',
        per: 'extract, twice daily',
        who: 'Men with different training backgrounds',
        length: '8 weeks',
        result: 'more muscle strength and endurance than placebo',
        source: { kind: 'pubmed', pmid: '41010491', year: 2025, cite: 'Tao · Nutrients' },
      },
    ],
  },
  'CoQ10 (Ubiquinol)': {
    humanStudy: true,
    rows: [
      {
        dose: '200 mg',
        per: 'twice a day',
        who: '38 patients with severe sepsis',
        length: 'up to 7 days',
        source: { kind: 'pubmed', pmid: '26130237', year: 2015, cite: 'Donnino · Crit Care' },
      },
      {
        dose: '2 × 50 mg',
        per: 'a day',
        who: 'Children with autism',
        length: '3 months',
        source: { kind: 'pubmed', pmid: '24707344', year: 2014, cite: 'Gvozdjáková · Oxid Med Cell Longev' },
      },
    ],
  },
  'Creatine Monohydrate': {
    humanStudy: true,
    rows: [
      {
        dose: '5 g',
        per: 'a day',
        who: '45 young adult vegetarians (crossover vs placebo)',
        length: '6 weeks',
        result: 'intelligence and working-memory tests',
        source: { kind: 'pubmed', pmid: '14561278', year: 2003, cite: 'Rae · Proc Biol Sci' },
      },
      {
        dose: '20 g',
        per: 'a day (4 × 5 g)',
        who: '39 active women',
        result: 'exercise recovery measured',
        source: { kind: 'pubmed', pmid: '37630756', year: 2023, cite: 'Gordon · Nutrients' },
      },
    ],
  },
  'Fadogia Agrestis': {
    humanStudy: false,
    rows: [
      {
        dose: '18–100 mg/kg',
        per: 'stem extract',
        who: 'Rats with drug-induced erectile dysfunction',
        model: 'animal',
        source: { kind: 'pubmed', pmid: '35969364', year: 2023, cite: 'Ogunro · Reprod Sci' },
      },
    ],
  },
  'Glycine': {
    humanStudy: true,
    rows: [
      {
        dose: '3 g',
        per: 'twice a day',
        who: '20 urology outpatients with overactive bladder',
        length: '4 weeks',
        result: 'urine storage symptoms improved',
        source: { kind: 'pubmed', pmid: '33793143', year: 2021, cite: 'Sugaya · J Complement Integr Med' },
      },
    ],
  },
  'Inositol (Myo)': {
    humanStudy: true,
    rows: [
      {
        dose: '2 g',
        per: 'twice daily, with folic acid',
        who: '464 pregnant people with PCOS',
        length: 'until delivery',
        result: 'gestational diabetes, preeclampsia or preterm birth compared',
        source: { kind: 'pubmed', pmid: '40920401', year: 2025, cite: 'van der Wel · JAMA' },
      },
      {
        dose: '4 g',
        per: 'a day',
        who: '50 women with PCOS (vs metformin)',
        length: '6 months',
        source: { kind: 'pubmed', pmid: '27808588', year: 2017, cite: 'Fruzzetti · Gynecol Endocrinol' },
      },
    ],
  },
  'L-Carnitine': {
    humanStudy: true,
    rows: [
      {
        dose: '3 g',
        per: 'a day (acetyl-L-carnitine)',
        who: 'Adults with ALS, added to riluzole',
        length: '48 weeks',
        result: 'function score 33.6 vs 27.6 on placebo',
        source: { kind: 'pubmed', pmid: '23421600', year: 2013, cite: 'Beghi · Amyotroph Lateral Scler Frontotemporal Degener' },
      },
    ],
  },
  'NAC': {
    humanStudy: true,
    rows: [
      {
        dose: '600 mg',
        per: 'twice daily, by mouth',
        who: '968 adults with mild-to-moderate COPD',
        length: '2 years',
        source: { kind: 'pubmed', pmid: '39349461', year: 2024, cite: 'Zhou · Nat Commun' },
      },
      {
        dose: '600 mg',
        per: 'twice daily',
        who: 'Adults with moderate-to-severe COPD (PANTHEON)',
        length: '1 year',
        result: 'fewer flare-ups than placebo',
        source: { kind: 'pubmed', pmid: '24621680', year: 2014, cite: 'Zheng · Lancet Respir Med' },
      },
    ],
  },
  'NMN': {
    humanStudy: true,
    rows: [
      {
        dose: '300–900 mg',
        per: 'once daily',
        who: '80 healthy middle-aged adults',
        length: '60 days',
        result: 'blood NAD highest at 600 and 900 mg',
        source: { kind: 'pubmed', pmid: '36482258', year: 2023, cite: 'Yi · Geroscience' },
      },
      {
        dose: '125 mg',
        per: 'twice a day',
        who: '36 healthy middle-aged adults',
        length: '12 weeks',
        source: { kind: 'pubmed', pmid: '36797393', year: 2023, cite: 'Katayoshi · Sci Rep' },
      },
    ],
  },
  'NR (Nicotinamide Riboside)': {
    humanStudy: true,
    rows: [
      {
        dose: '100–1000 mg',
        per: 'a day',
        who: 'Overweight, otherwise healthy adults',
        length: '8 weeks',
        result: 'blood NAD+ +22%, +51%, +142% at 100, 300, 1000 mg',
        source: { kind: 'pubmed', pmid: '31278280', year: 2019, cite: 'Conze · Sci Rep' },
      },
      {
        dose: '1000 mg',
        per: 'a day',
        who: '30 people newly diagnosed with Parkinson\'s disease',
        length: '30 days',
        source: { kind: 'pubmed', pmid: '35235774', year: 2022, cite: 'Brakedal · Cell Metab' },
      },
    ],
  },
  'Omega-3 (EPA/DHA)': {
    humanStudy: true,
    rows: [
      {
        dose: '4 g',
        per: 'a day (fish oil n-3 fatty acids)',
        who: '1228 adults on maintenance hemodialysis',
        result: 'cardiovascular events compared with placebo',
        source: { kind: 'pubmed', pmid: '41201837', year: 2026, cite: 'Lok · N Engl J Med' },
      },
    ],
  },
  'Spermidine': {
    humanStudy: true,
    rows: [
      {
        dose: '0.9 mg',
        per: 'a day, from wheat germ',
        who: '100 older adults with subjective memory decline',
        length: '12 months',
        result: 'memory performance compared with placebo',
        source: { kind: 'pubmed', pmid: '35616942', year: 2022, cite: 'Schwarz · JAMA Netw Open' },
      },
      {
        dose: '6 mg',
        per: 'a day',
        who: '40 adults over 65 after a vaccine dose',
        length: '13 weeks',
        result: 'well tolerated',
        source: { kind: 'pubmed', pmid: '42169618', year: 2026, cite: 'Alsaleh · Aging Cell' },
      },
    ],
  },
  'TUDCA': {
    humanStudy: true,
    rows: [
      {
        dose: '500–1500 mg',
        per: 'a day',
        who: 'Patients with primary biliary cirrhosis',
        length: '6 months',
        source: { kind: 'pubmed', pmid: '8675100', year: 1996, cite: 'Setchell · Gut' },
      },
      {
        dose: '1500 mg',
        per: 'single dose, by mouth',
        who: 'Adults given an oral glucose load',
        result: 'prevented blood-vessel dysfunction from high blood sugar',
        source: { kind: 'pubmed', pmid: '27503949', year: 2016, cite: 'Walsh · Clin Sci (Lond)' },
      },
    ],
  },
  'Taurine': {
    humanStudy: true,
    rows: [
      {
        dose: '30 mg/kg',
        per: 'a day',
        who: '22 children with cystic fibrosis (crossover vs placebo)',
        length: '6 months',
        result: 'fat loss in stool down 17.6%',
        source: { kind: 'pubmed', pmid: '4011338', year: 1985, cite: 'Darling · Pediatr Res' },
      },
      {
        dose: '1500 mg',
        per: 'with 200 mg caffeine',
        who: '81 professional male football players',
        length: '10 days',
        source: { kind: 'pubmed', pmid: '42280328', year: 2026, cite: 'Mizera · Nutrients' },
      },
    ],
  },
  'Tongkat Ali': {
    humanStudy: true,
    rows: [
      {
        dose: '600 mg',
        per: 'a day',
        who: '32 young men',
        length: '2 weeks',
        result: 'reproductive hormones measured vs placebo',
        source: { kind: 'pubmed', pmid: '33559971', year: 2021, cite: 'Chan · Andrologia' },
      },
      {
        dose: '200 mg',
        per: 'a day, with exercise training',
        who: '45 men with age-related androgen decline',
        length: '6 months',
        result: 'improved erectile function',
        source: { kind: 'pubmed', pmid: '33541567', year: 2021, cite: 'Leitão · Maturitas' },
      },
    ],
  },
  'Turkesterone': {
    humanStudy: false,
    rows: [
    ],
  },
  'Dulaglutide': {
    humanStudy: true,
    rows: [
      {
        dose: '1.5 mg',
        per: 'weekly, under the skin',
        who: '9901 adults 50+ with type 2 diabetes (REWIND)',
        result: 'cardiovascular outcomes compared with placebo',
        source: { kind: 'pubmed', pmid: '31189511', year: 2019, cite: 'Gerstein · Lancet' },
      },
      {
        dose: '0.75–1.5 mg',
        per: 'once a week',
        who: 'Adults with type 2 diabetes (SUSTAIN 7, vs semaglutide)',
        result: 'HbA1c −1.1 points at 0.75 mg',
        source: { kind: 'pubmed', pmid: '29397376', year: 2018, cite: 'Pratley · Lancet Diabetes Endocrinol' },
      },
    ],
  },
  'Liraglutide': {
    humanStudy: true,
    rows: [
      {
        dose: '3.0 mg',
        per: 'once daily, under the skin',
        who: '3731 adults with obesity, no diabetes',
        length: '56 weeks',
        source: { kind: 'pubmed', pmid: '26132939', year: 2015, cite: 'Pi-Sunyer · N Engl J Med' },
      },
      {
        dose: '3.0 mg',
        per: 'with behavioral therapy',
        who: 'Adults with obesity in primary care',
        length: '56 weeks',
        result: 'weight −7.5% vs −4.0% on placebo',
        source: { kind: 'pubmed', pmid: '32090517', year: 2020, cite: 'Wadden · Obesity (Silver Spring)' },
      },
    ],
  },
  'Retatrutide': {
    humanStudy: true,
    rows: [
      {
        dose: '1–12 mg',
        per: 'once weekly, under the skin',
        who: '338 adults with obesity or overweight (phase 2)',
        length: '48 weeks',
        result: 'weight −24.2% at 12 mg vs −2.1% on placebo',
        source: { kind: 'pubmed', pmid: '37366315', year: 2023, cite: 'Jastreboff · N Engl J Med' },
      },
      {
        dose: '1–12 mg',
        per: 'once weekly',
        who: '98 adults with fatty liver disease',
        length: '48 weeks',
        result: 'liver fat −82.4% at 12 mg by week 24',
        source: { kind: 'pubmed', pmid: '38858523', year: 2024, cite: 'Sanyal · Nat Med' },
      },
    ],
  },
  'Semaglutide': {
    humanStudy: true,
    rows: [
      {
        dose: '2.4 mg',
        per: 'once weekly, under the skin',
        who: '1961 adults with obesity or overweight, no diabetes (STEP 1)',
        length: '68 weeks',
        result: 'weight −14.9% vs −2.4% on placebo',
        source: { kind: 'pubmed', pmid: '33567185', year: 2021, cite: 'Wilding · N Engl J Med' },
      },
      {
        dose: '2.4 mg',
        per: 'once weekly',
        who: '17,604 adults with obesity and heart disease (SELECT)',
        source: { kind: 'pubmed', pmid: '39181597', year: 2024, cite: 'Deanfield · Lancet' },
      },
    ],
  },
  'Tirzepatide': {
    humanStudy: true,
    rows: [
      {
        dose: '5–15 mg',
        per: 'once weekly',
        who: '2539 adults with obesity or overweight (SURMOUNT-1)',
        length: '72 weeks',
        result: 'weight −15.0%, −19.5%, −20.9% at 5, 10, 15 mg vs −3.1% on placebo',
        source: { kind: 'pubmed', pmid: '35658024', year: 2022, cite: 'Jastreboff · N Engl J Med' },
      },
    ],
  },
  'Acarbose': {
    humanStudy: true,
    rows: [
      {
        dose: '50 mg',
        per: 'three times daily',
        who: 'Chinese adults with impaired glucose tolerance',
        length: '16 weeks',
        source: { kind: 'pubmed', pmid: '12965108', year: 2003, cite: 'Pan · Diabetes Res Clin Pract' },
      },
    ],
  },
  'Desmopressin': {
    humanStudy: true,
    rows: [
      {
        dose: '20 mcg',
        per: 'nasal spray',
        who: 'Patients with nightly bedwetting (crossover vs placebo)',
        length: '12 weeks',
        source: { kind: 'pubmed', pmid: '2005708', year: 1991, cite: 'Terho · J Urol' },
      },
    ],
  },
  'Dutasteride': {
    humanStudy: true,
    rows: [
      {
        dose: '0.02–0.5 mg',
        per: 'a day',
        who: '917 men 20–50 with male-pattern hair loss',
        length: '24 weeks',
        result: '0.5 mg grew more hair than finasteride 1 mg and placebo',
        source: { kind: 'pubmed', pmid: '24411083', year: 2014, cite: 'Gubelin Harcha · J Am Acad Dermatol' },
      },
      {
        dose: '0.5 mg',
        per: 'daily',
        who: '4844 men 50+ with an enlarged prostate (CombAT)',
        length: '4 years',
        source: { kind: 'pubmed', pmid: '19825505', year: 2010, cite: 'Roehrborn · Eur Urol' },
      },
    ],
  },
  'Finasteride': {
    humanStudy: true,
    rows: [
      {
        dose: '1 mg',
        per: 'a day, by mouth',
        who: '1553 men 18–41 with male-pattern hair loss',
        length: '1 year (1215 continued a 2nd)',
        result: 'slowed hair loss and increased hair growth over 2 years',
        source: { kind: 'pubmed', pmid: '9777765', year: 1998, cite: 'Kaufman · J Am Acad Dermatol' },
      },
    ],
  },
  'Lisinopril': {
    humanStudy: true,
    rows: [
      {
        dose: '20 mg',
        per: 'once daily',
        who: '394 adults with high blood pressure (vs HCTZ and the combination)',
        length: '12 weeks',
        source: { kind: 'pubmed', pmid: '1665176', year: 1991, cite: 'Miller · J Hum Hypertens' },
      },
    ],
  },
  'Metformin': {
    humanStudy: true,
    rows: [
      {
        dose: '850 mg',
        per: 'twice daily',
        who: '3234 adults with raised blood sugar, no diabetes (DPP)',
        result: 'diabetes onset compared with placebo and lifestyle change',
        source: { kind: 'pubmed', pmid: '11832527', year: 2002, cite: 'Knowler · N Engl J Med' },
      },
    ],
  },
  'Minoxidil': {
    humanStudy: true,
    rows: [
      {
        dose: '5 mg',
        per: 'daily, by mouth (vs 5% solution on the scalp)',
        who: '68 men with male-pattern hair loss',
        length: '24 weeks',
        source: { kind: 'pubmed', pmid: '38598226', year: 2024, cite: 'Penha · JAMA Dermatol' },
      },
      {
        dose: '5% solution',
        per: 'twice daily, on the scalp',
        who: '393 men 18–49 with male-pattern hair loss',
        length: '48 weeks',
        result: 'more hair than the 2% solution and placebo',
        source: { kind: 'pubmed', pmid: '12196747', year: 2002, cite: 'Olsen · J Am Acad Dermatol' },
      },
    ],
  },
  'Modafinil': {
    humanStudy: true,
    rows: [
      {
        dose: '100–400 mg',
        per: 'a day',
        who: 'Adults with narcolepsy (33 on modafinil)',
        length: '8 weeks',
        source: { kind: 'pubmed', pmid: '24107292', year: 2013, cite: 'Dauvilliers · Lancet Neurol' },
      },
    ],
  },
  'Rapamycin': {
    humanStudy: true,
    rows: [
      {
        dose: '5–10 mg',
        per: 'weekly',
        who: 'Healthy older adults (PEARL)',
        length: '48 weeks',
        result: 'lean mass and pain improved in women at 10 mg',
        source: { kind: 'pubmed', pmid: '40188830', year: 2025, cite: 'Moel · Aging (Albany NY)' },
      },
      {
        dose: '6 mg',
        per: 'once weekly, with home exercise',
        who: '40 sedentary adults 65–85',
        length: '13 weeks',
        result: 'did not add to exercise gains',
        source: { kind: 'pubmed', pmid: '41985884', year: 2026, cite: 'Stanfield · J Cachexia Sarcopenia Muscle' },
      },
    ],
  },
  'Sildenafil': {
    humanStudy: true,
    rows: [
      {
        dose: '25–100 mg',
        per: 'as needed, by mouth',
        who: '532 men with erectile dysfunction',
        length: '24 weeks',
        result: 'erectile function improved as the dose rose',
        source: { kind: 'pubmed', pmid: '9580646', year: 1998, cite: 'Goldstein · N Engl J Med' },
      },
    ],
  },
  'Tadalafil': {
    humanStudy: true,
    rows: [
      {
        dose: '5 mg',
        per: 'once daily',
        who: '180 men with erectile dysfunction',
        source: { kind: 'pubmed', pmid: '24387078', year: 2015, cite: 'Cui · Andrologia' },
      },
      {
        dose: '40 mg',
        per: '(highest of the doses tested)',
        who: '405 patients with pulmonary arterial hypertension',
        length: '16 weeks',
        result: 'only 40 mg significantly raised 6-minute walk distance',
        source: { kind: 'pubmed', pmid: '19470885', year: 2009, cite: 'Galiè · Circulation' },
      },
    ],
  },
  'Telmisartan': {
    humanStudy: true,
    rows: [
      {
        dose: '40 mg',
        per: 'a day',
        who: '108 adults with high blood pressure not controlled on 20 mg',
        length: '8 weeks',
        source: { kind: 'pubmed', pmid: '42199811', year: 2026, cite: 'Youn · Drug Des Devel Ther' },
      },
    ],
  },
  'Anastrozole': {
    humanStudy: true,
    rows: [
      {
        dose: '1 mg',
        per: 'per day, by mouth',
        who: '3864 postmenopausal women at high breast-cancer risk (IBIS-II)',
        length: '5 years',
        result: '49% fewer breast cancers than placebo',
        source: { kind: 'pubmed', pmid: '31839281', year: 2020, cite: 'Cuzick · Lancet' },
      },
      {
        dose: '1 mg',
        per: 'once daily',
        who: '12 postmenopausal women with breast cancer',
        length: '6 weeks',
        result: '97.3% aromatase inhibition',
        source: { kind: 'pubmed', pmid: '11821457', year: 2002, cite: 'Geisler · J Clin Oncol' },
      },
    ],
  },
  'Clomiphene': {
    humanStudy: true,
    rows: [
      {
        dose: '50 mg',
        per: '(vs placebo)',
        who: 'Men with obesity-related low testosterone',
        length: '12 weeks',
        source: { kind: 'pubmed', pmid: '29777228', year: 2018, cite: 'Soares · Int J Obes (Lond)' },
      },
      {
        dose: '25 mg',
        per: 'daily',
        who: '30 men with low sperm count and motility',
        length: '6 months',
        source: { kind: 'pubmed', pmid: '26235968', year: 2015, cite: 'ElSheikh · Andrology' },
      },
    ],
  },
  'Enclomiphene': {
    humanStudy: true,
    rows: [
    ],
  },
  'Exemestane': {
    humanStudy: true,
    rows: [
      {
        dose: '25 mg',
        per: 'a day',
        who: 'Postmenopausal women with advanced breast cancer (BOLERO-2)',
        result: 'overall survival 31.0 months with everolimus vs 26.6 without',
        source: { kind: 'pubmed', pmid: '25231953', year: 2014, cite: 'Piccart · Ann Oncol' },
      },
      {
        dose: '0.5–800 mg',
        per: 'single doses, by mouth',
        who: 'Healthy postmenopausal volunteers (phase 1)',
        result: 'lowest dose that lowered estrogens: 5 mg',
        source: { kind: 'pubmed', pmid: '1525055', year: 1992, cite: 'di Salle · J Steroid Biochem Mol Biol' },
      },
    ],
  },
  'Letrozole': {
    humanStudy: true,
    rows: [
      {
        dose: '2.5 mg',
        per: 'a day, continuous',
        who: '668 postmenopausal women with advanced breast cancer (MONALEESA-2)',
        source: { kind: 'pubmed', pmid: '29404806', year: 2018, cite: 'Janni · Breast Cancer Res Treat' },
      },
    ],
  },
  'Raloxifene': {
    humanStudy: true,
    rows: [
      {
        dose: '60 mg',
        per: 'a day',
        who: '22 postmenopausal women',
        length: '6 months',
        result: 'favourable metabolic changes; no change in heart function',
        source: { kind: 'pubmed', pmid: '18467115', year: 2008, cite: 'Oktem · Pharmacol Res' },
      },
    ],
  },
  'Tamoxifen': {
    humanStudy: true,
    rows: [
      {
        dose: '10–20 mg',
        per: 'a day',
        who: 'Women with benign breast fibroadenomas (vs placebo)',
        source: { kind: 'pubmed', pmid: '12846865', year: 2003, cite: 'Bernardes · Breast J' },
      },
    ],
  },
  'Boron': {
    humanStudy: true,
    rows: [
      {
        dose: '10 mg',
        per: 'a day, from 2 days before to day 3 of a period',
        who: '113 women with period pain (58 on boron)',
        result: 'pain severity and duration compared',
        source: { kind: 'pubmed', pmid: '25906949', year: 2015, cite: 'Nikkhah · Complement Ther Clin Pract' },
      },
      {
        dose: '11.6 mg',
        per: 'single dose, with a fat-rich meal',
        who: 'Healthy men (crossover vs placebo)',
        result: 'plasma boron rose',
        source: { kind: 'pubmed', pmid: '12428176', year: 2002, cite: 'Wallace · Eur J Clin Nutr' },
      },
    ],
  },
  'Folate (Methylated)': {
    humanStudy: true,
    rows: [
      {
        dose: '7.5–15 mg',
        per: 'a day (L-methylfolate, added to an SSRI)',
        who: '148 adults with depression not helped by an SSRI',
        length: '60 days',
        source: { kind: 'pubmed', pmid: '23212058', year: 2012, cite: 'Papakostas · Am J Psychiatry' },
      },
      {
        dose: '15 mg',
        per: 'a day',
        who: '55 outpatients with schizophrenia',
        length: '12 weeks',
        source: { kind: 'pubmed', pmid: '28289280', year: 2018, cite: 'Roffman · Mol Psychiatry' },
      },
    ],
  },
  'Magnesium Glycinate': {
    humanStudy: true,
    rows: [
      {
        dose: '440 mg',
        per: 'daily, by mouth',
        who: '224 adults with asthma or COPD and low magnesium',
        length: '12 months',
        source: { kind: 'pubmed', pmid: '42633850', year: 2026, cite: 'Maddirevula · Pulm Pharmacol Ther' },
      },
    ],
  },
  'Vitamin B12': {
    humanStudy: true,
    rows: [
      {
        dose: '50 mg',
        per: 'twice weekly, into the muscle (methylcobalamin)',
        who: 'Adults with early-stage ALS',
        length: '16 weeks',
        source: { kind: 'pubmed', pmid: '35532908', year: 2022, cite: 'Oki · JAMA Neurol' },
      },
    ],
  },
  'Vitamin B6': {
    humanStudy: true,
    rows: [
      {
        dose: '30 mg',
        per: 'a day, with 300 mg magnesium',
        who: 'Stressed, otherwise healthy adults with low magnesium',
        length: '8 weeks',
        result: 'anxiety and depression scores improved',
        source: { kind: 'pubmed', pmid: '33864354', year: 2021, cite: 'Noah · Stress Health' },
      },
    ],
  },
  'Vitamin C': {
    humanStudy: true,
    rows: [
      {
        dose: '1000 mg',
        per: 'a day, with 800 IU vitamin E',
        who: '60 women with endometriosis',
        length: '8 weeks',
        result: 'pelvic pain lower than placebo',
        source: { kind: 'pubmed', pmid: '34122682', year: 2021, cite: 'Amini · Pain Res Manag' },
      },
      {
        dose: '1000 mg',
        per: 'daily, by mouth',
        who: 'Adults with stress-raised cortisol',
        result: 'cortisol fell from 780 to 446 nmol/L in one group',
        source: { kind: 'pubmed', pmid: '38010274', year: 2024, cite: 'Beglaryan · Stress Health' },
      },
    ],
  },
  'Vitamin D3': {
    humanStudy: true,
    rows: [
      {
        dose: '2000 IU',
        per: 'a day',
        who: '1493 adults, average age 75 (DO-HEALTH)',
        result: 'small gain in hip bone density',
        source: { kind: 'pubmed', pmid: '38613445', year: 2024, cite: 'Kistler-Fischbacher · J Bone Miner Res' },
      },
      {
        dose: '600 IU',
        per: '15 mcg a day',
        who: 'Adults 19–70 (800 IU over 70)',
        result: 'The daily intake that covers almost everyone',
        source: { kind: 'nih', name: 'NIH Office of Dietary Supplements', url: 'https://ods.od.nih.gov/factsheets/VitaminD-HealthProfessional/' },
      },
    ],
  },
  'Vitamin K2 (MK-7)': {
    humanStudy: true,
    rows: [
      {
        dose: '180 µg',
        per: 'a day',
        who: '244 healthy postmenopausal women',
        length: '3 years',
        result: 'arterial stiffness improved',
        source: { kind: 'pubmed', pmid: '25694037', year: 2015, cite: 'Knapen · Thromb Haemost' },
      },
      {
        dose: '360 µg',
        per: 'daily',
        who: '180 patients (coronary calcification trial)',
        length: '2 years',
        source: { kind: 'pubmed', pmid: '42268593', year: 2026, cite: 'Vossen · JAMA Cardiol' },
      },
    ],
  },
  'Zinc Picolinate': {
    humanStudy: true,
    rows: [
      {
        dose: '29 mg',
        per: '3 times a day',
        who: '73 patients with a zinc-deficiency taste disorder (37 on zinc)',
        length: '3 months',
        source: { kind: 'pubmed', pmid: '12132610', year: 2002, cite: 'Sakai · Acta Otolaryngol Suppl' },
      },
      {
        dose: '22 mg',
        per: 'daily',
        who: '30 patients with COPD',
        length: '8 weeks',
        result: 'antioxidant markers measured',
        source: { kind: 'pubmed', pmid: '18295467', year: 2008, cite: 'Kirkil · Respir Med' },
      },
    ],
  },
  'ACP-105': {
    humanStudy: true,
    rows: [
      {
        dose: '100 µg',
        per: 'single dose',
        who: 'Anti-doping urine study after one dose',
        result: 'metabolites identified',
        source: { kind: 'pubmed', pmid: '37972465', year: 2023, cite: 'Broberg · J Chromatogr B Analyt Technol Biomed Life Sci' },
      },
    ],
  },
  'Andarine (S4)': {
    humanStudy: false,
    rows: [
    ],
  },
  'Cardarine (GW-501516)': {
    humanStudy: true,
    rows: [
      {
        dose: '2.5–10 mg',
        per: '(vs placebo)',
        who: '268 adults with low HDL cholesterol',
        length: '12 weeks',
        result: 'HDL up to +16.9% at 10 mg',
        source: { kind: 'pubmed', pmid: '22814748', year: 2012, cite: 'Olson · Arterioscler Thromb Vasc Biol' },
      },
    ],
  },
  'Ligandrol (LGD-4033)': {
    humanStudy: true,
    rows: [
      {
        dose: '0.1–1.0 mg',
        per: 'daily',
        who: '76 healthy men 21–50',
        length: '21 days',
        source: { kind: 'pubmed', pmid: '22459616', year: 2013, cite: 'Basaria · J Gerontol A Biol Sci Med Sci' },
      },
    ],
  },
  'MK-677 (Ibutamoren)': {
    humanStudy: true,
    rows: [
      {
        dose: '25 mg',
        per: 'once daily',
        who: '8 healthy volunteers on a calorie-restricted diet',
        length: '7 days',
        result: 'reversed diet-induced protein breakdown',
        source: { kind: 'pubmed', pmid: '9467534', year: 1998, cite: 'Murphy · J Clin Endocrinol Metab' },
      },
      {
        dose: '0.2–0.8 mg/kg',
        per: 'per day',
        who: 'Children with growth hormone deficiency',
        length: '7 days',
        source: { kind: 'pubmed', pmid: '11452249', year: 2001, cite: 'Codner · Clin Pharmacol Ther' },
      },
    ],
  },
  'Ostarine (MK-2866)': {
    humanStudy: true,
    rows: [
      {
        dose: '1–3 mg',
        per: 'once daily',
        who: 'Adults with cancer and weight loss (phase 2)',
        length: 'up to 113 days',
        source: { kind: 'pubmed', pmid: '23499390', year: 2013, cite: 'Dobs · Lancet Oncol' },
      },
      {
        dose: '9–18 mg',
        per: 'daily',
        who: '136 women with AR+/ER+ metastatic breast cancer',
        length: '24 weeks (main endpoint)',
        source: { kind: 'pubmed', pmid: '38342115', year: 2024, cite: 'Palmieri · Lancet Oncol' },
      },
    ],
  },
  'RAD-140 (Testolone)': {
    humanStudy: true,
    rows: [
      {
        dose: '50–150 mg',
        per: 'once daily',
        who: '22 women with ER+ metastatic breast cancer (phase 1)',
        result: 'highest tolerated dose 100 mg/day; side effects in 77%',
        source: { kind: 'pubmed', pmid: '34565686', year: 2022, cite: 'LoRusso · Clin Breast Cancer' },
      },
    ],
  },
  'S23': {
    humanStudy: true,
    rows: [
      {
        dose: 'about 8 mg',
        per: 'single dose, by mouth',
        who: 'One volunteer (anti-doping urine study)',
        result: 'still detectable in urine after 28 days',
        source: { kind: 'pubmed', pmid: '35182830', year: 2022, cite: 'Ameline · J Pharm Biomed Anal' },
      },
    ],
  },
  'SR9009 (Stenabolic)': {
    humanStudy: false,
    rows: [
    ],
  },
  'YK-11': {
    humanStudy: false,
    rows: [
      {
        dose: '0.35 g/kg',
        per: '(with or without swimming)',
        who: 'Male rats',
        length: '5 weeks',
        result: 'oxidative stress in the hippocampus',
        model: 'animal',
        source: { kind: 'pubmed', pmid: '37468001', year: 2023, cite: 'Dahleh · J Steroid Biochem Mol Biol' },
      },
    ],
  },
  '5-Amino-1MQ': {
    humanStudy: false,
    rows: [
    ],
  },
  'AOD-9604': {
    humanStudy: false,
    rows: [
    ],
  },
  'Adipotide': {
    humanStudy: false,
    rows: [
    ],
  },
  'BPC-157': {
    humanStudy: true,
    rows: [
      {
        dose: '10 mg',
        per: 'total, injected into the bladder wall once',
        who: '12 women with interstitial cystitis (uncontrolled pilot)',
        result: 'symptoms gone in 10 of 12',
        source: { kind: 'pubmed', pmid: '39325560', year: 2024, cite: 'Lee · Altern Ther Health Med' },
      },
      {
        dose: '10 µg/kg',
        per: 'once daily, into the abdomen',
        who: 'Rats with a cut Achilles tendon',
        length: 'up to 14 days',
        result: 'faster, stronger tendon healing than saline',
        model: 'animal',
        source: { kind: 'pubmed', pmid: '14554208', year: 2003, cite: 'Staresinic · J Orthop Res' },
      },
    ],
  },
  'CJC-1295 DAC': {
    humanStudy: true,
    rows: [
    ],
  },
  'CJC-1295 no DAC': {
    humanStudy: false,
    rows: [
    ],
  },
  'Cagrilintide': {
    humanStudy: true,
    rows: [
      {
        dose: '2.4 mg',
        per: 'once weekly (alone or with semaglutide)',
        who: 'Adults with obesity or overweight, no diabetes (REDEFINE 1)',
        length: '68 weeks',
        source: { kind: 'pubmed', pmid: '40544433', year: 2025, cite: 'Garvey · N Engl J Med' },
      },
      {
        dose: '2.4 mg',
        per: 'once weekly, under the skin',
        who: '92 adults with type 2 diabetes (30 on cagrilintide alone)',
        length: '32 weeks',
        source: { kind: 'pubmed', pmid: '37364590', year: 2023, cite: 'Frias · Lancet' },
      },
    ],
  },
  'DSIP': {
    humanStudy: true,
    rows: [
      {
        dose: '3–4 mg',
        per: 'total, IV infusion',
        who: 'Healthy young men',
        result: 'no effect on CRH- or meal-driven ACTH and cortisol',
        source: { kind: 'pubmed', pmid: '7777652', year: 1995, cite: 'Späth-Schwalbe · Psychoneuroendocrinology' },
      },
      {
        dose: '25 µg/kg',
        per: 'IV over 30 minutes',
        who: '5 healthy women',
        result: 'no effect on growth hormone or prolactin',
        source: { kind: 'pubmed', pmid: '8475226', year: 1993, cite: 'Giusti · Psychoneuroendocrinology' },
      },
    ],
  },
  'Epithalon': {
    humanStudy: false,
    rows: [
    ],
  },
  'GHK-Cu': {
    humanStudy: false,
    rows: [
    ],
  },
  'GHRP-2': {
    humanStudy: true,
    rows: [
      {
        dose: '1 µg/kg',
        per: 'per hour, IV infusion',
        who: 'Men with prolonged critical illness',
        length: '5 days',
        source: { kind: 'pubmed', pmid: '12030918', year: 2002, cite: 'Van den Berghe · Clin Endocrinol (Oxf)' },
      },
      {
        dose: '1 µg/kg',
        per: 'IV bolus, with exercise',
        who: '18 adults (9 men, 9 women)',
        result: 'growth hormone rose, more with arginine',
        source: { kind: 'pubmed', pmid: '11004017', year: 2000, cite: 'Wideman · Am J Physiol Regul Integr Comp Physiol' },
      },
    ],
  },
  'GHRP-6': {
    humanStudy: true,
    rows: [
      {
        dose: '100–400 µg/kg',
        per: 'single IV dose',
        who: '9 healthy men (phase 1)',
        source: { kind: 'pubmed', pmid: '23099431', year: 2013, cite: 'Cabrales · Eur J Pharm Sci' },
      },
    ],
  },
  'HGH (Somatropin)': {
    humanStudy: true,
    rows: [
      {
        dose: '0.8 IU',
        per: 'starting dose, under the skin; later doses adjusted to IGF-I in the study',
        who: '50 adults with pituitary failure',
        length: '12 weeks',
        source: { kind: 'pubmed', pmid: '9814468', year: 1998, cite: 'Drake · J Clin Endocrinol Metab' },
      },
    ],
  },
  'Hexarelin': {
    humanStudy: true,
    rows: [
      {
        dose: '1.5 µg/kg',
        per: 'twice daily, under the skin',
        who: 'Healthy adults',
        length: '16 weeks',
        result: 'IGF-I did not change',
        source: { kind: 'pubmed', pmid: '9589671', year: 1998, cite: 'Rahim · J Clin Endocrinol Metab' },
      },
    ],
  },
  'IGF-1 LR3': {
    humanStudy: false,
    rows: [
    ],
  },
  'Ipamorelin': {
    humanStudy: true,
    rows: [
      {
        dose: '0.03 mg/kg',
        per: 'IV, twice daily',
        who: '114 patients after bowel surgery',
        length: 'up to 7 days',
        result: 'well tolerated',
        source: { kind: 'pubmed', pmid: '25331030', year: 2014, cite: 'Beck · Int J Colorectal Dis' },
      },
      {
        dose: '4.21–140.45 nmol/kg',
        per: 'IV over 15 minutes',
        who: 'Healthy men (8 per dose level)',
        result: 'growth hormone rose at every dose',
        source: { kind: 'pubmed', pmid: '10496658', year: 1999, cite: 'Gobburu · Pharm Res' },
      },
    ],
  },
  'KPV': {
    humanStudy: false,
    rows: [
    ],
  },
  'LL-37': {
    humanStudy: true,
    rows: [
      {
        dose: '0.5–1.6 mg/mL',
        per: 'twice weekly, on the wound',
        who: '34 adults with venous leg ulcers',
        length: '4 weeks',
        result: 'healing rate about 6× placebo at 0.5 mg/mL',
        source: { kind: 'pubmed', pmid: '25041740', year: 2014, cite: 'Grönberg · Wound Repair Regen' },
      },
    ],
  },
  'MOTS-c': {
    humanStudy: false,
    rows: [
    ],
  },
  'Melanotan I': {
    humanStudy: true,
    rows: [
      {
        dose: '16 mg',
        per: 'implant under the skin every 60 days',
        who: '168 adults with erythropoietic protoporphyria',
        result: 'sun exposure without pain compared with placebo',
        source: { kind: 'pubmed', pmid: '26132941', year: 2015, cite: 'Langendonk · N Engl J Med' },
      },
      {
        dose: '16 mg',
        per: 'monthly implant, with UV-B light',
        who: '55 adults with vitiligo (28 on afamelanotide)',
        length: '4 months',
        source: { kind: 'pubmed', pmid: '25230094', year: 2015, cite: 'Lim · JAMA Dermatol' },
      },
    ],
  },
  'Melanotan II': {
    humanStudy: true,
    rows: [
      {
        dose: '0.025 mg/kg',
        per: '(vs placebo, crossover)',
        who: '20 men with erectile dysfunction',
        result: 'erection in 17 of 20; severe nausea in 12.9%',
        source: { kind: 'pubmed', pmid: '11035391', year: 2000, cite: 'Wessells · Int J Impot Res' },
      },
      {
        dose: '0.01–0.03 mg/kg',
        per: 'under the skin, alternate days',
        who: '3 healthy men (phase 1 pilot)',
        result: 'sleepiness and fatigue at 0.03 mg/kg',
        source: { kind: 'pubmed', pmid: '8637402', year: 1996, cite: 'Dorr · Life Sci' },
      },
    ],
  },
  'PT-141': {
    humanStudy: true,
    rows: [
      {
        dose: '1.75 mg',
        per: 'under the skin, as needed',
        who: '1267 premenopausal women with low sexual desire (RECONNECT)',
        length: '24 weeks',
        source: { kind: 'pubmed', pmid: '31599840', year: 2019, cite: 'Kingsberg · Obstet Gynecol' },
      },
    ],
  },
  'SS-31': {
    humanStudy: true,
    rows: [
      {
        dose: '40 mg',
        per: 'a day, under the skin',
        who: '218 adults with primary mitochondrial myopathy',
        length: '24 weeks',
        source: { kind: 'pubmed', pmid: '37268435', year: 2023, cite: 'Karaa · Neurology' },
      },
    ],
  },
  'Selank': {
    humanStudy: true,
    rows: [
    ],
  },
  'Semax': {
    humanStudy: true,
    rows: [
      {
        dose: '6000 mcg',
        per: 'a day, two 10-day courses 20 days apart',
        who: '110 patients recovering from ischemic stroke',
        source: { kind: 'pubmed', pmid: '29798983', year: 2018, cite: 'Gusev · Zh Nevrol Psikhiatr Im S S Korsakova' },
      },
      {
        dose: '12–18 mg',
        per: 'a day',
        who: '30 patients in the first days after a stroke',
        length: '5–10 days',
        source: { kind: 'pubmed', pmid: '11517472', year: 1997, cite: 'Gusev · Zh Nevrol Psikhiatr Im S S Korsakova' },
      },
    ],
  },
  'Sermorelin': {
    humanStudy: true,
    rows: [
      {
        dose: '0.3 µg/kg',
        per: 'per hour, IV for 10 hours (as GRF 1-29)',
        who: 'Healthy men',
        result: 'growth hormone release pattern measured',
        source: { kind: 'pubmed', pmid: '1934527', year: 1991, cite: 'Lima · Clin Endocrinol (Oxf)' },
      },
    ],
  },
  'TB-500': {
    humanStudy: true,
    rows: [
    ],
  },
  'Tesamorelin': {
    humanStudy: true,
    rows: [
      {
        dose: '2 mg',
        per: 'daily, under the skin',
        who: '410 adults with HIV and excess belly fat (273 on tesamorelin)',
        length: '26 weeks',
        source: { kind: 'pubmed', pmid: '21516030', year: 2011, cite: 'Stanley · AIDS' },
      },
    ],
  },
  'Thymosin Alpha-1': {
    humanStudy: true,
    rows: [
      {
        dose: '1.6 mg',
        per: 'under the skin, 5 times weekly',
        who: '25 adults with liver cancer, with chemoembolization (14 on thymalfasin)',
        length: '24 weeks',
        source: { kind: 'pubmed', pmid: '19669251', year: 2009, cite: 'Gish · Hepatol Int' },
      },
    ],
  },
  'Derazantinib': {
    humanStudy: true,
    rows: [
      {
        dose: '300 mg',
        per: 'once daily (or 200 mg twice daily)',
        who: 'Adults with metastatic bladder cancer with FGFR changes',
        source: { kind: 'pubmed', pmid: '38627238', year: 2024, cite: 'Necchi · JNCI Cancer Spectr' },
      },
    ],
  },
  'Erdafitinib': {
    humanStudy: true,
    rows: [
      {
        dose: '8 mg',
        per: 'a day (9 mg in some)',
        who: '217 adults with advanced FGFR-altered tumors',
        result: 'tumors shrank in 30%',
        source: { kind: 'pubmed', pmid: '37541273', year: 2023, cite: 'Pant · Lancet Oncol' },
      },
    ],
  },
  'Futibatinib': {
    humanStudy: true,
    rows: [
      {
        dose: '20 mg',
        per: 'once daily',
        who: '103 adults with FGFR2 bile-duct cancer',
        result: 'tumors shrank in 42%',
        source: { kind: 'pubmed', pmid: '36652354', year: 2023, cite: 'Goyal · N Engl J Med' },
      },
    ],
  },
  'Infigratinib': {
    humanStudy: true,
    rows: [
      {
        dose: '0.25 mg/kg',
        per: 'once daily',
        who: '114 children 3–17 with achondroplasia (75 on infigratinib)',
        length: '52 weeks',
        result: 'growth rate compared with placebo',
        source: { kind: 'pubmed', pmid: '42370681', year: 2026, cite: 'Savarirayan · N Engl J Med' },
      },
      {
        dose: '125 mg',
        per: 'once daily, 3 weeks of every 4',
        who: '108 adults with FGFR2 bile-duct cancer',
        source: { kind: 'pubmed', pmid: '34358484', year: 2021, cite: 'Javle · Lancet Gastroenterol Hepatol' },
      },
    ],
  },
  'Pemigatinib': {
    humanStudy: true,
    rows: [
      {
        dose: '13.5 mg',
        per: 'once daily, 2 weeks on and 1 week off',
        who: '146 adults with advanced bile-duct cancer',
        result: 'tumors shrank in 35.5% with FGFR2 fusions',
        source: { kind: 'pubmed', pmid: '32203698', year: 2020, cite: 'Abou-Alfa · Lancet Oncol' },
      },
    ],
  },
  'Vosoritide': {
    humanStudy: true,
    rows: [
      {
        dose: '15 µg/kg',
        per: 'daily, under the skin',
        who: 'Children with achondroplasia (phase 3, vs placebo)',
        length: '52 weeks',
        source: { kind: 'pubmed', pmid: '32891212', year: 2020, cite: 'Savarirayan · Lancet' },
      },
    ],
  },
};

export function getStudyDosing(name: string): StudyDosing | undefined {
  return STUDY_DOSING[name];
}

export function sourceLabel(s: StudySource): string {
  switch (s.kind) {
    case 'pubmed': return `${s.cite} · ${s.year} · PMID ${s.pmid}`;
    case 'label': return `${s.name} · ${s.year}`;
    default: return s.name;
  }
}

export function sourceUrl(s: StudySource): string {
  return s.kind === 'pubmed' ? `https://pubmed.ncbi.nlm.nih.gov/${s.pmid}/` : s.url;
}
