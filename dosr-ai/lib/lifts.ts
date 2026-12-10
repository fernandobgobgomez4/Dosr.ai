// Lift catalogue + 1RM math — ported verbatim from the web build's
// LIFT_EXERCISES / LIFT_EQUIP_LABEL and the estimate1RM / sessionVolume /
// sessionBest1RM helpers (App.jsx.txt:16506-16732). Pure data + functions,
// no React, safe to import anywhere.

import type { Cardio } from './cardio';

export type LiftExercise = {
  id: string;
  l: string;
  cat: string;
  muscle: string;
  equip: string;
  custom?: boolean;
};

// A user-defined exercise, persisted under the `customExercises` key and
// merged into the LogLift picker. Same shape as a built-in entry.
export type CustomExercise = LiftExercise;

// `assist` is set only on assisted-machine sets (kg of counterweight). `weight`
// is then the effective load, body weight minus assist, so every chart, 1RM
// estimate and PR check reads "up = stronger" without a special case.
export type LiftSet = { weight: number; reps: number; assist?: number };

/** One set as a chip reads it: "80×8", "bw×12", or an assisted set by its counterweight, "−60×8"
 *  (the number you set on the machine). `show` turns stored kg into the display number. Shared by
 *  the Log a lift sheet, lift detail and Progress so the three agree (C2 #31). */
export const fmtLiftSet = (x: LiftSet, show: (kg: number) => number | string) =>
  x.assist != null ? `−${show(x.assist)}×${x.reps}` : x.weight > 0 ? `${show(x.weight)}×${x.reps}` : `bw×${x.reps}`;

export type LiftSession = {
  id: string;
  date: string;
  exerciseId: string;
  sets: LiftSet[];
  notes?: string;
  /** A cardio entry (D19): no sets, minutes and the optional extras. lib/cardio.ts */
  cardio?: Cardio;
};

// Body-weight log entry (Progress screen). Keyed by date — one entry per day. `source` (E24) marks a
// weigh-in imported from Apple Health / Health Connect; their own entries have none, and win.
export type WeightEntry = { date: string; kg: number; source?: string };

// Progress photo (Progress screen). `dataUrl` holds a local file:// URI (and,
// once cloud sync lands, a Storage path); `weightKg` is a snapshot of the latest
// body weight at capture time. `id` is a locally generated `p_<ts>` string.
/** `date` = the day IN the photo (EXIF or picked), what the timeline and comparisons use. `addedAt` = the
 *  local day it was added (E30, C25): what keeps the flame and rests the photo prompt. Photos added
 *  before E30 have none and count on `date`. */
export type ProgressPhoto = { id: string; dataUrl: string; date: string; weightKg: number | null; addedAt?: string };
/** The day a photo counts for the flame (the day it was added). */
export const photoAddedDay = (p: ProgressPhoto) => (p.addedAt || p.date || '').slice(0, 10);

export const LIFT_EXERCISES: LiftExercise[] = [
  // ── Push: Chest ──────────────────────────────────────────────────────────
  { id: 'bench', l: 'Bench Press', cat: 'push', muscle: 'Chest', equip: 'barbell' },
  { id: 'incb', l: 'Incline Bench', cat: 'push', muscle: 'Chest', equip: 'barbell' },
  { id: 'declb', l: 'Decline Bench', cat: 'push', muscle: 'Chest', equip: 'barbell' },
  { id: 'dbpress', l: 'DB Bench Press', cat: 'push', muscle: 'Chest', equip: 'dumbbell' },
  { id: 'incdbpress', l: 'DB Incline Press', cat: 'push', muscle: 'Chest', equip: 'dumbbell' },
  { id: 'machchest', l: 'Machine Chest Press', cat: 'push', muscle: 'Chest', equip: 'machine' },
  { id: 'pec', l: 'Pec Deck / Cable Fly', cat: 'push', muscle: 'Chest', equip: 'cable' },
  { id: 'dbfly', l: 'DB Fly', cat: 'push', muscle: 'Chest', equip: 'dumbbell' },
  { id: 'pushup', l: 'Push-up', cat: 'push', muscle: 'Chest', equip: 'bw' },
  { id: 'dip', l: 'Dip', cat: 'push', muscle: 'Chest', equip: 'bw' },

  // ── Push: Shoulders ──────────────────────────────────────────────────────
  { id: 'ohp', l: 'Overhead Press', cat: 'push', muscle: 'Shoulders', equip: 'barbell' },
  { id: 'dbohp', l: 'DB Shoulder Press', cat: 'push', muscle: 'Shoulders', equip: 'dumbbell' },
  { id: 'machohp', l: 'Machine Shoulder Press', cat: 'push', muscle: 'Shoulders', equip: 'machine' },
  { id: 'lat', l: 'Lateral Raise', cat: 'push', muscle: 'Shoulders', equip: 'dumbbell' },
  { id: 'cabllat', l: 'Cable Lateral Raise', cat: 'push', muscle: 'Shoulders', equip: 'cable' },
  { id: 'front', l: 'Front Raise', cat: 'push', muscle: 'Shoulders', equip: 'dumbbell' },
  { id: 'reardelt', l: 'Rear Delt Fly', cat: 'pull', muscle: 'Shoulders', equip: 'dumbbell' },
  { id: 'facepull', l: 'Face Pull', cat: 'pull', muscle: 'Shoulders', equip: 'cable' },

  // ── Push: Triceps ────────────────────────────────────────────────────────
  { id: 'tricep', l: 'Tricep Pushdown', cat: 'push', muscle: 'Triceps', equip: 'cable' },
  { id: 'oheext', l: 'Overhead Tricep Ext.', cat: 'push', muscle: 'Triceps', equip: 'cable' },
  { id: 'skullcr', l: 'Skullcrusher', cat: 'push', muscle: 'Triceps', equip: 'barbell' },
  { id: 'closeb', l: 'Close-Grip Bench', cat: 'push', muscle: 'Triceps', equip: 'barbell' },
  { id: 'diamondp', l: 'Diamond Push-up', cat: 'push', muscle: 'Triceps', equip: 'bw' },

  // ── Pull: Back ───────────────────────────────────────────────────────────
  { id: 'dead', l: 'Deadlift', cat: 'pull', muscle: 'Back', equip: 'barbell' },
  { id: 'sumo', l: 'Sumo Deadlift', cat: 'pull', muscle: 'Back', equip: 'barbell' },
  { id: 'row', l: 'Barbell Row', cat: 'pull', muscle: 'Back', equip: 'barbell' },
  { id: 'pendlay', l: 'Pendlay Row', cat: 'pull', muscle: 'Back', equip: 'barbell' },
  { id: 'dbrow', l: 'DB Row', cat: 'pull', muscle: 'Back', equip: 'dumbbell' },
  { id: 'tbar', l: 'T-Bar Row', cat: 'pull', muscle: 'Back', equip: 'machine' },
  { id: 'cabrow', l: 'Seated Cable Row', cat: 'pull', muscle: 'Back', equip: 'cable' },
  { id: 'machrow', l: 'Machine Row', cat: 'pull', muscle: 'Back', equip: 'machine' },
  { id: 'latpull', l: 'Lat Pulldown', cat: 'pull', muscle: 'Back', equip: 'cable' },
  { id: 'pullup', l: 'Pull-up', cat: 'pull', muscle: 'Back', equip: 'bw' },
  { id: 'chinup', l: 'Chin-up', cat: 'pull', muscle: 'Back', equip: 'bw' },
  { id: 'shrug', l: 'Shrug', cat: 'pull', muscle: 'Back', equip: 'dumbbell' },

  // ── Pull: Biceps ─────────────────────────────────────────────────────────
  { id: 'curl', l: 'Barbell Curl', cat: 'pull', muscle: 'Biceps', equip: 'barbell' },
  { id: 'dbcurl', l: 'DB Curl', cat: 'pull', muscle: 'Biceps', equip: 'dumbbell' },
  { id: 'hammer', l: 'Hammer Curl', cat: 'pull', muscle: 'Biceps', equip: 'dumbbell' },
  { id: 'preach', l: 'Preacher Curl', cat: 'pull', muscle: 'Biceps', equip: 'machine' },
  { id: 'cabcurl', l: 'Cable Curl', cat: 'pull', muscle: 'Biceps', equip: 'cable' },

  // ── Legs ─────────────────────────────────────────────────────────────────
  { id: 'squat', l: 'Back Squat', cat: 'legs', muscle: 'Quads', equip: 'barbell' },
  { id: 'frontsq', l: 'Front Squat', cat: 'legs', muscle: 'Quads', equip: 'barbell' },
  { id: 'hacksq', l: 'Hack Squat', cat: 'legs', muscle: 'Quads', equip: 'machine' },
  { id: 'legpress', l: 'Leg Press', cat: 'legs', muscle: 'Quads', equip: 'machine' },
  { id: 'lunge', l: 'Walking Lunge', cat: 'legs', muscle: 'Quads', equip: 'dumbbell' },
  { id: 'bulgsq', l: 'Bulgarian Split Squat', cat: 'legs', muscle: 'Quads', equip: 'dumbbell' },
  { id: 'legext', l: 'Leg Extension', cat: 'legs', muscle: 'Quads', equip: 'machine' },
  { id: 'airsq', l: 'Air Squat', cat: 'legs', muscle: 'Quads', equip: 'bw' },
  { id: 'rdl', l: 'Romanian Deadlift', cat: 'legs', muscle: 'Hamstrings', equip: 'barbell' },
  { id: 'goodm', l: 'Good Morning', cat: 'legs', muscle: 'Hamstrings', equip: 'barbell' },
  { id: 'legcurl', l: 'Leg Curl', cat: 'legs', muscle: 'Hamstrings', equip: 'machine' },
  { id: 'hipth', l: 'Hip Thrust', cat: 'legs', muscle: 'Glutes', equip: 'barbell' },
  { id: 'gbridge', l: 'Glute Bridge', cat: 'legs', muscle: 'Glutes', equip: 'bw' },
  { id: 'calfst', l: 'Standing Calf Raise', cat: 'legs', muscle: 'Calves', equip: 'machine' },
  { id: 'calfse', l: 'Seated Calf Raise', cat: 'legs', muscle: 'Calves', equip: 'machine' },

  // ── Push: Chest (extras) ─────────────────────────────────────────────────
  { id: 'dbdeclb', l: 'DB Decline Press', cat: 'push', muscle: 'Chest', equip: 'dumbbell' },
  { id: 'cablecross', l: 'Cable Crossover', cat: 'push', muscle: 'Chest', equip: 'cable' },
  { id: 'lowcablefly', l: 'Low Cable Fly', cat: 'push', muscle: 'Chest', equip: 'cable' },
  { id: 'highcablefly', l: 'High Cable Fly', cat: 'push', muscle: 'Chest', equip: 'cable' },
  { id: 'smithbench', l: 'Smith Bench Press', cat: 'push', muscle: 'Chest', equip: 'machine' },
  { id: 'weighteddip', l: 'Weighted Dip', cat: 'push', muscle: 'Chest', equip: 'bw' },
  { id: 'incpushup', l: 'Incline Push-up', cat: 'push', muscle: 'Chest', equip: 'bw' },
  { id: 'declpushup', l: 'Decline Push-up', cat: 'push', muscle: 'Chest', equip: 'bw' },
  { id: 'plyopush', l: 'Plyometric Push-up', cat: 'push', muscle: 'Chest', equip: 'bw' },
  { id: 'inccabfly', l: 'Incline Cable Fly', cat: 'push', muscle: 'Chest', equip: 'cable' },
  { id: 'incdbfly', l: 'Incline DB Fly', cat: 'push', muscle: 'Chest', equip: 'dumbbell' },
  { id: 'floorpress', l: 'Floor Press', cat: 'push', muscle: 'Chest', equip: 'barbell' },
  { id: 'landmpress', l: 'Landmine Press', cat: 'push', muscle: 'Chest', equip: 'barbell' },
  { id: 'machincline', l: 'Machine Incline Press', cat: 'push', muscle: 'Chest', equip: 'machine' },
  { id: 'smithincline', l: 'Smith Incline Press', cat: 'push', muscle: 'Chest', equip: 'machine' },
  { id: 'machfly', l: 'Machine Fly', cat: 'push', muscle: 'Chest', equip: 'machine' },
  { id: 'assistdip', l: 'Assisted Dip', cat: 'push', muscle: 'Chest', equip: 'machine' },

  // ── Push: Shoulders (extras) ─────────────────────────────────────────────
  { id: 'arnold', l: 'Arnold Press', cat: 'push', muscle: 'Shoulders', equip: 'dumbbell' },
  { id: 'smithohp', l: 'Smith Overhead Press', cat: 'push', muscle: 'Shoulders', equip: 'machine' },
  { id: 'pikepush', l: 'Pike Push-up', cat: 'push', muscle: 'Shoulders', equip: 'bw' },
  { id: 'hsp', l: 'Handstand Push-up', cat: 'push', muscle: 'Shoulders', equip: 'bw' },
  { id: 'machlat', l: 'Machine Lateral Raise', cat: 'push', muscle: 'Shoulders', equip: 'machine' },
  { id: 'cabfront', l: 'Cable Front Raise', cat: 'push', muscle: 'Shoulders', equip: 'cable' },
  { id: 'plateraise', l: 'Plate Front Raise', cat: 'push', muscle: 'Shoulders', equip: 'barbell' },
  { id: 'machreardelt', l: 'Machine Rear Delt Fly', cat: 'pull', muscle: 'Shoulders', equip: 'machine' },
  { id: 'cabreardelt', l: 'Cable Rear Delt Fly', cat: 'pull', muscle: 'Shoulders', equip: 'cable' },
  { id: 'urow', l: 'Upright Row', cat: 'push', muscle: 'Shoulders', equip: 'barbell' },
  { id: 'cabupright', l: 'Cable Upright Row', cat: 'push', muscle: 'Shoulders', equip: 'cable' },
  { id: 'landmohp', l: 'Landmine Shoulder Press', cat: 'push', muscle: 'Shoulders', equip: 'barbell' },
  { id: 'yraise', l: 'Y-Raise', cat: 'push', muscle: 'Shoulders', equip: 'dumbbell' },
  { id: 'extrot', l: 'Cable External Rotation', cat: 'push', muscle: 'Shoulders', equip: 'cable' },
  { id: 'bnpress', l: 'Behind-the-Neck Press', cat: 'push', muscle: 'Shoulders', equip: 'barbell' },
  { id: 'cubanpress', l: 'Cuban Press', cat: 'push', muscle: 'Shoulders', equip: 'dumbbell' },
  { id: 'dbupright', l: 'DB Upright Row', cat: 'push', muscle: 'Shoulders', equip: 'dumbbell' },

  // ── Push: Triceps (extras) ───────────────────────────────────────────────
  { id: 'ropepush', l: 'Rope Pushdown', cat: 'push', muscle: 'Triceps', equip: 'cable' },
  { id: 'dbkick', l: 'DB Tricep Kickback', cat: 'push', muscle: 'Triceps', equip: 'dumbbell' },
  { id: 'machtri', l: 'Machine Tricep Press', cat: 'push', muscle: 'Triceps', equip: 'machine' },
  { id: 'jmpress', l: 'JM Press', cat: 'push', muscle: 'Triceps', equip: 'barbell' },
  { id: 'dbskull', l: 'DB Skullcrusher', cat: 'push', muscle: 'Triceps', equip: 'dumbbell' },
  { id: 'benchdip', l: 'Bench Dip', cat: 'push', muscle: 'Triceps', equip: 'bw' },
  { id: 'singleohe', l: 'Single-arm Overhead Ext', cat: 'push', muscle: 'Triceps', equip: 'dumbbell' },
  { id: 'revpushdown', l: 'Reverse-Grip Pushdown', cat: 'push', muscle: 'Triceps', equip: 'cable' },
  { id: 'tatepress', l: 'Tate Press', cat: 'push', muscle: 'Triceps', equip: 'dumbbell' },
  { id: 'dbohext', l: 'Overhead DB Extension', cat: 'push', muscle: 'Triceps', equip: 'dumbbell' },
  { id: 'frenchpress', l: 'French Press', cat: 'push', muscle: 'Triceps', equip: 'barbell' },

  // ── Pull: Back (extras) ──────────────────────────────────────────────────
  { id: 'rackpull', l: 'Rack Pull', cat: 'pull', muscle: 'Back', equip: 'barbell' },
  { id: 'defdead', l: 'Deficit Deadlift', cat: 'pull', muscle: 'Back', equip: 'barbell' },
  { id: 'snatchdead', l: 'Snatch-Grip Deadlift', cat: 'pull', muscle: 'Back', equip: 'barbell' },
  { id: 'trapbar', l: 'Trap Bar Deadlift', cat: 'pull', muscle: 'Back', equip: 'barbell' },
  { id: 'meadows', l: 'Meadows Row', cat: 'pull', muscle: 'Back', equip: 'barbell' },
  { id: 'krocrow', l: 'Kroc Row', cat: 'pull', muscle: 'Back', equip: 'dumbbell' },
  { id: 'chestrow', l: 'Chest-supported Row', cat: 'pull', muscle: 'Back', equip: 'machine' },
  { id: 'singarmcabrow', l: 'Single-arm Cable Row', cat: 'pull', muscle: 'Back', equip: 'cable' },
  { id: 'vbarpull', l: 'V-bar Pulldown', cat: 'pull', muscle: 'Back', equip: 'cable' },
  { id: 'neutralpull', l: 'Neutral-grip Pulldown', cat: 'pull', muscle: 'Back', equip: 'cable' },
  { id: 'weightedpull', l: 'Weighted Pull-up', cat: 'pull', muscle: 'Back', equip: 'bw' },
  { id: 'weightedchin', l: 'Weighted Chin-up', cat: 'pull', muscle: 'Back', equip: 'bw' },
  { id: 'invrow', l: 'Inverted Row', cat: 'pull', muscle: 'Back', equip: 'bw' },
  { id: 'barshrug', l: 'Barbell Shrug', cat: 'pull', muscle: 'Back', equip: 'barbell' },
  { id: 'trapbarsh', l: 'Trap Bar Shrug', cat: 'pull', muscle: 'Back', equip: 'barbell' },
  { id: 'backext', l: 'Back Extension', cat: 'pull', muscle: 'Back', equip: 'bw' },
  { id: 'hyperext', l: 'Weighted Hyperextension', cat: 'pull', muscle: 'Back', equip: 'bw' },
  { id: 'straightarm', l: 'Straight-Arm Pulldown', cat: 'pull', muscle: 'Back', equip: 'cable' },
  { id: 'sealrow', l: 'Seal Row', cat: 'pull', muscle: 'Back', equip: 'barbell' },
  { id: 'landmrow', l: 'Landmine Row', cat: 'pull', muscle: 'Back', equip: 'barbell' },
  { id: 'widepulldown', l: 'Wide-Grip Pulldown', cat: 'pull', muscle: 'Back', equip: 'cable' },
  { id: 'machpullover', l: 'Machine Pullover', cat: 'pull', muscle: 'Back', equip: 'machine' },
  { id: 'dbpullover', l: 'DB Pullover', cat: 'pull', muscle: 'Back', equip: 'dumbbell' },
  { id: 'cabpullover', l: 'Cable Pullover', cat: 'pull', muscle: 'Back', equip: 'cable' },
  { id: 'assistpullup', l: 'Assisted Pull-up', cat: 'pull', muscle: 'Back', equip: 'machine' },

  // ── Pull: Biceps (extras) ────────────────────────────────────────────────
  { id: 'incdbcurl', l: 'Incline DB Curl', cat: 'pull', muscle: 'Biceps', equip: 'dumbbell' },
  { id: 'spider', l: 'Spider Curl', cat: 'pull', muscle: 'Biceps', equip: 'dumbbell' },
  { id: 'concur', l: 'Concentration Curl', cat: 'pull', muscle: 'Biceps', equip: 'dumbbell' },
  { id: 'ezcurl', l: 'EZ-bar Curl', cat: 'pull', muscle: 'Biceps', equip: 'barbell' },
  { id: 'dragcurl', l: 'Drag Curl', cat: 'pull', muscle: 'Biceps', equip: 'barbell' },
  { id: '21s', l: '21s', cat: 'pull', muscle: 'Biceps', equip: 'barbell' },
  { id: 'cabhammer', l: 'Cable Hammer Curl', cat: 'pull', muscle: 'Biceps', equip: 'cable' },
  { id: 'machcurl', l: 'Machine Curl', cat: 'pull', muscle: 'Biceps', equip: 'machine' },
  { id: 'reversecurl', l: 'Reverse Curl', cat: 'pull', muscle: 'Biceps', equip: 'barbell' },
  { id: 'zottman', l: 'Zottman Curl', cat: 'pull', muscle: 'Biceps', equip: 'dumbbell' },
  { id: 'bayesian', l: 'Bayesian Cable Curl', cat: 'pull', muscle: 'Biceps', equip: 'cable' },
  { id: 'crossbody', l: 'Cross-body Hammer Curl', cat: 'pull', muscle: 'Biceps', equip: 'dumbbell' },
  { id: 'bbpreacher', l: 'Barbell Preacher Curl', cat: 'pull', muscle: 'Biceps', equip: 'barbell' },

  // ── Legs (extras) ────────────────────────────────────────────────────────
  { id: 'sumosq', l: 'Sumo Squat', cat: 'legs', muscle: 'Quads', equip: 'dumbbell' },
  { id: 'pausesq', l: 'Pause Squat', cat: 'legs', muscle: 'Quads', equip: 'barbell' },
  { id: 'boxsq', l: 'Box Squat', cat: 'legs', muscle: 'Quads', equip: 'barbell' },
  { id: 'smithsq', l: 'Smith Machine Squat', cat: 'legs', muscle: 'Quads', equip: 'machine' },
  { id: 'gobletsq', l: 'Goblet Squat', cat: 'legs', muscle: 'Quads', equip: 'dumbbell' },
  { id: 'sissysq', l: 'Sissy Squat', cat: 'legs', muscle: 'Quads', equip: 'bw' },
  { id: 'reverselunge', l: 'Reverse Lunge', cat: 'legs', muscle: 'Quads', equip: 'dumbbell' },
  { id: 'steplunge', l: 'Step-up', cat: 'legs', muscle: 'Quads', equip: 'dumbbell' },
  { id: 'narrowlegpr', l: 'Narrow-stance Leg Press', cat: 'legs', muscle: 'Quads', equip: 'machine' },
  { id: 'slrdl', l: 'Single-leg RDL', cat: 'legs', muscle: 'Hamstrings', equip: 'dumbbell' },
  { id: 'slcurl', l: 'Single-leg Curl', cat: 'legs', muscle: 'Hamstrings', equip: 'machine' },
  { id: 'nordic', l: 'Nordic Hamstring Curl', cat: 'legs', muscle: 'Hamstrings', equip: 'bw' },
  { id: 'ghr', l: 'Glute-Ham Raise', cat: 'legs', muscle: 'Hamstrings', equip: 'machine' },
  { id: 'slhipth', l: 'Single-leg Hip Thrust', cat: 'legs', muscle: 'Glutes', equip: 'bw' },
  { id: 'machhipth', l: 'Machine Hip Thrust', cat: 'legs', muscle: 'Glutes', equip: 'machine' },
  { id: 'cabkick', l: 'Cable Kickback', cat: 'legs', muscle: 'Glutes', equip: 'cable' },
  { id: 'abductor', l: 'Hip Abductor', cat: 'legs', muscle: 'Glutes', equip: 'machine' },
  { id: 'adductor', l: 'Hip Adductor', cat: 'legs', muscle: 'Glutes', equip: 'machine' },
  { id: 'calfpress', l: 'Leg Press Calf Raise', cat: 'legs', muscle: 'Calves', equip: 'machine' },
  { id: 'donkeycalf', l: 'Donkey Calf Raise', cat: 'legs', muscle: 'Calves', equip: 'machine' },
  { id: 'sliedcalf', l: 'Single-leg Calf Raise', cat: 'legs', muscle: 'Calves', equip: 'bw' },
  { id: 'barlunge', l: 'Barbell Lunge', cat: 'legs', muscle: 'Quads', equip: 'barbell' },
  { id: 'beltsquat', l: 'Belt Squat', cat: 'legs', muscle: 'Quads', equip: 'machine' },
  { id: 'zercher', l: 'Zercher Squat', cat: 'legs', muscle: 'Quads', equip: 'barbell' },
  { id: 'pendulum', l: 'Pendulum Squat', cat: 'legs', muscle: 'Quads', equip: 'machine' },
  { id: 'wallsit', l: 'Wall Sit', cat: 'legs', muscle: 'Quads', equip: 'bw' },
  { id: 'seatedcurl', l: 'Seated Leg Curl', cat: 'legs', muscle: 'Hamstrings', equip: 'machine' },
  { id: 'stiffleg', l: 'Stiff-Leg Deadlift', cat: 'legs', muscle: 'Hamstrings', equip: 'barbell' },
  { id: 'pullthrough', l: 'Cable Pull-Through', cat: 'legs', muscle: 'Hamstrings', equip: 'cable' },
  { id: 'dbrdl', l: 'DB Romanian Deadlift', cat: 'legs', muscle: 'Hamstrings', equip: 'dumbbell' },
  { id: 'revhyper', l: 'Reverse Hyperextension', cat: 'legs', muscle: 'Hamstrings', equip: 'machine' },
  { id: 'bbglutebridge', l: 'Barbell Glute Bridge', cat: 'legs', muscle: 'Glutes', equip: 'barbell' },
  { id: 'curtsy', l: 'Curtsy Lunge', cat: 'legs', muscle: 'Glutes', equip: 'dumbbell' },
  { id: 'frogpump', l: 'Frog Pump', cat: 'legs', muscle: 'Glutes', equip: 'barbell' },
  { id: 'cabadduct', l: 'Cable Hip Abduction', cat: 'legs', muscle: 'Glutes', equip: 'cable' },
  { id: 'smithhipthrust', l: 'Smith Hip Thrust', cat: 'legs', muscle: 'Glutes', equip: 'machine' },
  { id: 'smithcalf', l: 'Smith Calf Raise', cat: 'legs', muscle: 'Calves', equip: 'machine' },
  { id: 'tibraise', l: 'Tibialis Raise', cat: 'legs', muscle: 'Calves', equip: 'bw' },
  { id: 'dbcalf', l: 'Seated DB Calf Raise', cat: 'legs', muscle: 'Calves', equip: 'dumbbell' },
  { id: 'hackcalf', l: 'Hack Squat Calf Raise', cat: 'legs', muscle: 'Calves', equip: 'machine' },

  // ── Olympic / Power ──────────────────────────────────────────────────────
  { id: 'powerclean', l: 'Power Clean', cat: 'pull', muscle: 'Back', equip: 'barbell' },
  { id: 'hangclean', l: 'Hang Clean', cat: 'pull', muscle: 'Back', equip: 'barbell' },
  { id: 'powersnatch', l: 'Power Snatch', cat: 'pull', muscle: 'Back', equip: 'barbell' },
  { id: 'pushpress', l: 'Push Press', cat: 'push', muscle: 'Shoulders', equip: 'barbell' },
  { id: 'pushjerk', l: 'Push Jerk', cat: 'push', muscle: 'Shoulders', equip: 'barbell' },
  { id: 'cleanjerk', l: 'Clean & Jerk', cat: 'push', muscle: 'Shoulders', equip: 'barbell' },
  { id: 'kbswing', l: 'Kettlebell Swing', cat: 'pull', muscle: 'Glutes', equip: 'dumbbell' },
  { id: 'kbsnatch', l: 'Kettlebell Snatch', cat: 'pull', muscle: 'Back', equip: 'dumbbell' },
  { id: 'turkish', l: 'Turkish Get-up', cat: 'core', muscle: 'Core', equip: 'dumbbell' },

  // ── Forearms / Grip ──────────────────────────────────────────────────────
  { id: 'wristcurl', l: 'Wrist Curl', cat: 'pull', muscle: 'Forearms', equip: 'dumbbell' },
  { id: 'revwrist', l: 'Reverse Wrist Curl', cat: 'pull', muscle: 'Forearms', equip: 'dumbbell' },
  { id: 'farmcarry', l: "Farmer's Carry", cat: 'pull', muscle: 'Forearms', equip: 'dumbbell' },
  { id: 'deadhang', l: 'Dead Hang', cat: 'pull', muscle: 'Forearms', equip: 'bw' },
  { id: 'platepinch', l: 'Plate Pinch', cat: 'pull', muscle: 'Forearms', equip: 'dumbbell' },
  { id: 'wristroller', l: 'Wrist Roller', cat: 'pull', muscle: 'Forearms', equip: 'machine' },
  { id: 'behindback', l: 'Behind-the-Back Wrist Curl', cat: 'pull', muscle: 'Forearms', equip: 'barbell' },
  { id: 'suitcase', l: 'Suitcase Carry', cat: 'pull', muscle: 'Forearms', equip: 'dumbbell' },
  { id: 'gripper', l: 'Hand Gripper', cat: 'pull', muscle: 'Forearms', equip: 'dumbbell' },

  // ── Core ─────────────────────────────────────────────────────────────────
  { id: 'plank', l: 'Plank', cat: 'core', muscle: 'Core', equip: 'bw' },
  { id: 'sideplank', l: 'Side Plank', cat: 'core', muscle: 'Core', equip: 'bw' },
  { id: 'hangleg', l: 'Hanging Leg Raise', cat: 'core', muscle: 'Core', equip: 'bw' },
  { id: 'cabcrunch', l: 'Cable Crunch', cat: 'core', muscle: 'Core', equip: 'cable' },
  { id: 'abwheel', l: 'Ab Wheel Rollout', cat: 'core', muscle: 'Core', equip: 'bw' },
  { id: 'russian', l: 'Russian Twist', cat: 'core', muscle: 'Core', equip: 'bw' },
  { id: 'crunch', l: 'Crunch', cat: 'core', muscle: 'Core', equip: 'bw' },
  { id: 'situp', l: 'Sit-up', cat: 'core', muscle: 'Core', equip: 'bw' },
  { id: 'vsit', l: 'V-up', cat: 'core', muscle: 'Core', equip: 'bw' },
  { id: 'bicycle', l: 'Bicycle Crunch', cat: 'core', muscle: 'Core', equip: 'bw' },
  { id: 'deadbug', l: 'Dead Bug', cat: 'core', muscle: 'Core', equip: 'bw' },
  { id: 'hollowhold', l: 'Hollow Body Hold', cat: 'core', muscle: 'Core', equip: 'bw' },
  { id: 'woodchop', l: 'Cable Woodchop', cat: 'core', muscle: 'Core', equip: 'cable' },
  { id: 'pallof', l: 'Pallof Press', cat: 'core', muscle: 'Core', equip: 'cable' },
  { id: 'toes2bar', l: 'Toes to Bar', cat: 'core', muscle: 'Core', equip: 'bw' },
  { id: 'mtnclimber', l: 'Mountain Climber', cat: 'core', muscle: 'Core', equip: 'bw' },
  { id: 'declsitup', l: 'Decline Sit-up', cat: 'core', muscle: 'Core', equip: 'bw' },
  { id: 'revcrunch', l: 'Reverse Crunch', cat: 'core', muscle: 'Core', equip: 'bw' },
  { id: 'dragonflag', l: 'Dragon Flag', cat: 'core', muscle: 'Core', equip: 'bw' },
  { id: 'lsit', l: 'L-Sit', cat: 'core', muscle: 'Core', equip: 'bw' },
  { id: 'landmtwist', l: 'Landmine Twist', cat: 'core', muscle: 'Core', equip: 'barbell' },
  { id: 'sidebend', l: 'DB Side Bend', cat: 'core', muscle: 'Core', equip: 'dumbbell' },
  { id: 'hangknee', l: 'Hanging Knee Raise', cat: 'core', muscle: 'Core', equip: 'bw' },

  // ── Conditioning (logged as duration in 'reps' field, no weight needed) ──
  { id: 'run', l: 'Running', cat: 'core', muscle: 'Cardio', equip: 'bw' },
  { id: 'walking', l: 'Walking', cat: 'core', muscle: 'Cardio', equip: 'bw' },
  { id: 'inclinewalk', l: 'Incline Walk (Treadmill)', cat: 'core', muscle: 'Cardio', equip: 'machine' },
  { id: 'cycling', l: 'Cycling', cat: 'core', muscle: 'Cardio', equip: 'machine' },
  { id: 'rowing', l: 'Rowing (Erg)', cat: 'core', muscle: 'Cardio', equip: 'machine' },
  { id: 'elliptical', l: 'Elliptical', cat: 'core', muscle: 'Cardio', equip: 'machine' },
  { id: 'stairmaster', l: 'StairMaster', cat: 'core', muscle: 'Cardio', equip: 'machine' },
  { id: 'jumprope', l: 'Jump Rope', cat: 'core', muscle: 'Cardio', equip: 'bw' },
  { id: 'swim', l: 'Swimming', cat: 'core', muscle: 'Cardio', equip: 'bw' },
  { id: 'burpee', l: 'Burpee', cat: 'core', muscle: 'Cardio', equip: 'bw' },
  { id: 'sprints', l: 'Sprints', cat: 'core', muscle: 'Cardio', equip: 'bw' },
  { id: 'sledpush', l: 'Sled Push', cat: 'core', muscle: 'Cardio', equip: 'machine' },
  { id: 'battlerope', l: 'Battle Ropes', cat: 'core', muscle: 'Cardio', equip: 'machine' },
  { id: 'assaultbike', l: 'Assault Bike', cat: 'core', muscle: 'Cardio', equip: 'machine' },
  { id: 'skierg', l: 'Ski Erg', cat: 'core', muscle: 'Cardio', equip: 'machine' },
  { id: 'hiking', l: 'Hiking', cat: 'core', muscle: 'Cardio', equip: 'bw' },
  { id: 'cardio_other', l: 'Other cardio', cat: 'core', muscle: 'Cardio', equip: 'bw' },
];

export const LIFT_EQUIP_LABEL: Record<string, string> = {
  bw: 'Bodyweight',
  barbell: 'Barbell',
  dumbbell: 'Dumbbell',
  machine: 'Machine',
  cable: 'Cable',
  kb: 'Kettlebell',
};

// Epley 1RM estimate: weight × (1 + reps/30). Most accurate at 2-10 rep range.
export const estimate1RM = (weight: number, reps: number): number => {
  if (!weight || !reps || reps < 1) return 0;
  if (reps === 1) return weight;
  return Math.round(weight * (1 + reps / 30));
};

// Volume = sum(weight × reps) across all sets in a session for a given exercise.
export const sessionVolume = (sets: LiftSet[]): number =>
  sets.reduce((sum, s) => sum + (s.weight || 0) * (s.reps || 0), 0);

// Best 1RM estimate from a set list.
export const sessionBest1RM = (sets: LiftSet[]): number =>
  Math.max(0, ...sets.map((s) => estimate1RM(s.weight, s.reps)));

// The one PR rule (12-06), used by every lift logger, Gym Mode, the panda and the milestone moments.
// The bar is the best est. 1RM of every OTHER session of the same lift: the session being logged
// (saved set by set) or edited is left out, so its own sets never become the bar to beat.
//   · per set (the "PR" tag, "PR pace"): beatsPR, which needs a real prior best to beat.
//   · per session, at Done/save (the toast, the celebration, the lift page's "New PR"): sessionIsPR,
//     which also counts the lift's FIRST session ever (Fernando 12-06: "it's a celebratory moment").
export const priorBest1RM = (sessions: LiftSession[], exerciseId: string, ownIds: (string | undefined)[] = []): number =>
  sessionBest1RM(sessions.filter((x) => x.exerciseId === exerciseId && !ownIds.includes(x.id)).flatMap((x) => x.sets));
export const beatsPR = (prior: number, e1rm: number): boolean => prior > 0 && e1rm > prior;
export const sessionIsPR = (sessions: LiftSession[], exerciseId: string, sets: LiftSet[], ownIds: (string | undefined)[] = []): boolean => {
  if (!sets.length) return false;
  const first = !sessions.some((x) => x.exerciseId === exerciseId && !ownIds.includes(x.id) && x.sets.length > 0);
  return first || beatsPR(priorBest1RM(sessions, exerciseId, ownIds), sessionBest1RM(sets));
};

// The heaviest weight moved in a set list (kg): what a lift's history charts and
// what a PR has to beat. 0 for a bodyweight-only session.
export const sessionTopWeight = (sets: LiftSet[]): number => Math.max(0, ...sets.map((s) => s.weight || 0));

// The session's top set: its heaviest, and the most reps at that weight.
export const topSetOf = (sets: LiftSet[]): LiftSet | undefined =>
  sets.reduce<LiftSet | undefined>(
    (best, x) => (!best || x.weight > best.weight || (x.weight === best.weight && x.reps > best.reps) ? x : best),
    undefined,
  );
