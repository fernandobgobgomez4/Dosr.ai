// What a compound's name stands for, shown as one line under the title on its Library page
// (tunneling lab P1QA1Rh4tMyHhc3vUCNgwd, part A). Only names whose letters are a well-known
// abbreviation; a brand, a drug name or a lab code (PT-141, RAD-140, GW-501516) gets nothing.
// Keyed by the catalogue name in lib/compounds.ts. Pure data, no React.
// Source: each is the compound's own name spelled out (its INN / chemical name, as in PubChem and
// the papers that named it), not a claim about what it does. Two left out on purpose (12-08): TB-500
// and AOD-9604, whose letters are explained more than one way.

const STANDS_FOR: Record<string, string> = {
  'BPC-157': 'Body Protection Compound',
  'CJC-1295 no DAC': 'No DAC = no Drug Affinity Complex',
  'CJC-1295 DAC': 'DAC = Drug Affinity Complex',
  'GHRP-2': 'Growth Hormone Releasing Peptide-2',
  'GHRP-6': 'Growth Hormone Releasing Peptide-6',
  'HGH (Somatropin)': 'Human Growth Hormone',
  'IGF-1 LR3': 'Insulin-like Growth Factor-1, Long R3',
  'LL-37': 'Starts with two leucines (LL), 37 amino acids long',
  DSIP: 'Delta Sleep-Inducing Peptide',
  '5-Amino-1MQ': '5-amino-1-methylquinolinium',
  'GHK-Cu': 'Glycyl-L-histidyl-L-lysine copper',
  KPV: 'Lysine, proline, valine',
  'MOTS-c': 'Mitochondrial open reading frame of the 12S rRNA-c',
  'SS-31': 'Szeto-Schiller peptide 31',
  'DHB (1-Test Cyp)': 'Dihydroboldenone',
  HCG: 'Human Chorionic Gonadotropin',
  DHEA: 'Dehydroepiandrosterone',
  'Liothyronine (T3)': 'T3 = triiodothyronine',
  'Levothyroxine (T4)': 'T4 = thyroxine (tetraiodothyronine)',
  'Vitamin K2 (MK-7)': 'MK-7 = menaquinone-7',
  'Omega-3 (EPA/DHA)': 'Eicosapentaenoic acid / docosahexaenoic acid',
  NAC: 'N-acetyl cysteine',
  TUDCA: 'Tauroursodeoxycholic acid',
  'CoQ10 (Ubiquinol)': 'Coenzyme Q10',
  NMN: 'Nicotinamide mononucleotide',
  'Alpha GPC': 'Alpha-glycerylphosphorylcholine',
};

/** The name spelled out, or undefined when there's nothing well-known to say. */
export function nameStandsFor(name: string): string | undefined {
  return STANDS_FOR[name];
}
