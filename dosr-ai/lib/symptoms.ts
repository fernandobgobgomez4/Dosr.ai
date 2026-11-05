// Symptom catalogue + types — ported verbatim from the web build's SYMPTOMS,
// SYMPTOM_SYSTEMS and symIcon (App.jsx.txt:7811-7863). Pure data, no React.

export type Symptom = {
  id: string;
  name: string;
  system: string;
  ic: string;
  related: string[];
  custom?: boolean;
};

export type CustomSymptom = Symptom & { custom: true };

export type SymptomEntry = {
  id: string;
  date: string;
  time: string;
  symptomId: string;
  severity: number;
  notes: string;
  linkedDoseId: number | null;
};

export type SymptomSystem = { id: string; l: string; c: string; ic: string };

export const SYMPTOMS: Symptom[] = [
  // Mood & cognition
  { id: 'mood', name: 'Mood', system: 'mood', ic: 'face', related: ['TRT', 'SSRI', 'Selank', 'Semax'] },
  { id: 'anxiety', name: 'Anxiety', system: 'mood', ic: 'bell', related: ['Trenbolone', 'Selank', 'Apigenin'] },
  { id: 'irritability', name: 'Irritability', system: 'mood', ic: 'flame', related: ['Trenbolone', 'TRT'] },
  { id: 'focus', name: 'Focus / Cognition', system: 'mood', ic: 'spark', related: ['Modafinil', 'Alpha GPC', 'Semax'] },
  // Sleep & energy
  { id: 'sleep', name: 'Sleep Quality', system: 'sleep', ic: 'clock', related: ['DSIP', 'Apigenin', 'Glycine', 'Trenbolone'] },
  { id: 'energy', name: 'Energy', system: 'sleep', ic: 'activity', related: ['TRT', 'T3', 'B12'] },
  { id: 'fatigue', name: 'Fatigue', system: 'sleep', ic: 'eye', related: ['TRT', 'Anastrozole', 'T3'] },
  // Body / physical
  { id: 'joint_pain', name: 'Joint Pain', system: 'body', ic: 'body', related: ['Anastrozole', 'Letrozole', 'Winstrol'] },
  { id: 'headache', name: 'Headache', system: 'body', ic: 'warn', related: ['Anastrozole', 'PT-141', 'Cabergoline'] },
  { id: 'nausea', name: 'Nausea', system: 'body', ic: 'droplet', related: ['Semaglutide', 'Tirzepatide', 'Melanotan II', 'Cabergoline'] },
  { id: 'water_ret', name: 'Water Retention', system: 'body', ic: 'droplet', related: ['Dianabol', 'Anadrol', 'Test', 'HGH', 'MK-677'] },
  { id: 'acne', name: 'Acne', system: 'skin', ic: 'dna', related: ['TRT', 'DHT', 'Trenbolone'] },
  { id: 'hair_shed', name: 'Hair Shedding', system: 'skin', ic: 'dna', related: ['DHT', 'TRT', 'Finasteride'] },
  // Hormonal / sexual
  { id: 'libido', name: 'Libido', system: 'sex', ic: 'heart', related: ['TRT', 'E2', 'Cabergoline', 'PT-141'] },
  { id: 'erectile', name: 'Erectile Function', system: 'sex', ic: 'activity', related: ['TRT', 'E2', 'Tadalafil', 'Trenbolone'] },
  { id: 'gyno_sens', name: 'Gyno Sensitivity', system: 'sex', ic: 'shield', related: ['Estradiol', 'Anastrozole', 'Raloxifene', '19-nor'] },
  // CV / metabolic
  { id: 'bp_high', name: 'Blood Pressure (High)', system: 'cv', ic: 'trend', related: ['Trenbolone', 'Anadrol', 'Tadalafil'] },
  { id: 'cardio_red', name: 'Cardio Capacity', system: 'cv', ic: 'activity', related: ['TRT', 'Trenbolone', 'Anadrol'] },
  { id: 'appetite', name: 'Appetite', system: 'meta', ic: 'flame', related: ['GLP-1', 'MK-677', 'GHRP-6', 'Trenbolone'] },
  // Injection
  { id: 'inj_pain', name: 'Injection Pain', system: 'inj', ic: 'vial', related: ['Test', 'Trenbolone', 'DHB'] },
  { id: 'inj_swell', name: 'Injection Swelling', system: 'inj', ic: 'droplet', related: ['Test', 'Trenbolone', 'BPC-157'] },
  { id: 'hot_flush', name: 'Hot Flush / Sweat', system: 'misc', ic: 'flame', related: ['Trenbolone', 'Clomid', 'Tamoxifen'] },
];

export const SYMPTOM_SYSTEMS: SymptomSystem[] = [
  { id: 'mood', l: 'Mood', c: '#a78bfa', ic: 'face' },
  { id: 'sleep', l: 'Sleep', c: '#22d3ee', ic: 'clock' },
  { id: 'body', l: 'Body', c: '#f59e0b', ic: 'body' },
  { id: 'skin', l: 'Skin', c: '#ef4444', ic: 'dna' },
  { id: 'sex', l: 'Sexual', c: '#ef4444', ic: 'heart' },
  { id: 'cv', l: 'CV', c: '#ef4444', ic: 'activity' },
  { id: 'meta', l: 'Metabolic', c: '#22d3ee', ic: 'flame' },
  { id: 'inj', l: 'Injection', c: '#34d399', ic: 'vial' },
  { id: 'misc', l: 'Other', c: '#71717a', ic: 'spark' },
];

// Resolve an icon name for a symptom — its own `ic`, else its system's icon.
export function symIcon(sym?: Symptom | null): string {
  if (sym?.ic) return sym.ic;
  const sys = SYMPTOM_SYSTEMS.find((s) => s.id === sym?.system);
  return sys?.ic || 'spark';
}
