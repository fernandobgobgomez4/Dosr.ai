// Which loader the Log a lift sheet opens for an exercise, which machine drawing
// heads it, and which named settings that machine remembers. Pure data, no
// React. Mirrors the "Machine map" board of the 2026-09-24 design canvas.
//
// "Machine" in the catalogue is five different kinds of equipment, so machine
// exercises are routed one by one; everything else routes by its equipment.

import type { LiftExercise } from './lifts';
import { barsFor, type PlateUnit } from './plates';

export type LoaderKind =
  | 'barbell' // plates on a drawn bar (also Smith, with its own bar weight)
  | 'dumbbell' // the rack strip
  | 'stack' // drag the pin (cables and selectorised machines)
  | 'plates' // plate-loaded machine: drawing + horn strip
  | 'assisted' // counterweight; stored as body weight minus assist
  | 'manual'; // today's typed weight × reps (bodyweight, cardio, no-load)

// One drawing per machine family (17 in the design). Smith lifts use the bar.
export type MachineFamily =
  | 'legPress'
  | 'hackSquat'
  | 'beltSquat'
  | 'chestRow'
  | 'plateLoadedPress'
  | 'hipThrust'
  | 'seatedCalf'
  | 'seatedPress'
  | 'seatedRow'
  | 'legExtension'
  | 'legCurl'
  | 'pecDeck'
  | 'hipAbAd'
  | 'armCurl'
  | 'lateralRaise'
  | 'standingCalf'
  | 'assisted';

type Route = { loader: LoaderKind; family?: MachineFamily };

// Every equip:'machine' entry in lib/lifts.ts. A machine missing from here (a
// catalogue addition, or a custom machine exercise) falls back to the pin stack,
// and the type switch on the sheet lets the user correct it once.
const MACHINE_ROUTES: Record<string, Route> = {
  // Plate-loaded
  legpress: { loader: 'plates', family: 'legPress' },
  narrowlegpr: { loader: 'plates', family: 'legPress' },
  calfpress: { loader: 'plates', family: 'legPress' },
  hacksq: { loader: 'plates', family: 'hackSquat' },
  pendulum: { loader: 'plates', family: 'hackSquat' },
  hackcalf: { loader: 'plates', family: 'hackSquat' },
  beltsquat: { loader: 'plates', family: 'beltSquat' },
  tbar: { loader: 'plates', family: 'chestRow' },
  chestrow: { loader: 'plates', family: 'chestRow' },
  machincline: { loader: 'plates', family: 'plateLoadedPress' },
  machhipth: { loader: 'plates', family: 'hipThrust' },
  calfse: { loader: 'plates', family: 'seatedCalf' },
  // Pin stack
  machchest: { loader: 'stack', family: 'seatedPress' },
  machohp: { loader: 'stack', family: 'seatedPress' },
  machtri: { loader: 'stack', family: 'seatedPress' },
  machrow: { loader: 'stack', family: 'seatedRow' },
  machpullover: { loader: 'stack', family: 'seatedRow' },
  legext: { loader: 'stack', family: 'legExtension' },
  legcurl: { loader: 'stack', family: 'legCurl' },
  seatedcurl: { loader: 'stack', family: 'legCurl' },
  slcurl: { loader: 'stack', family: 'legCurl' },
  machfly: { loader: 'stack', family: 'pecDeck' },
  machreardelt: { loader: 'stack', family: 'pecDeck' },
  abductor: { loader: 'stack', family: 'hipAbAd' },
  adductor: { loader: 'stack', family: 'hipAbAd' },
  machcurl: { loader: 'stack', family: 'armCurl' },
  preach: { loader: 'stack', family: 'armCurl' },
  machlat: { loader: 'stack', family: 'lateralRaise' },
  calfst: { loader: 'stack', family: 'standingCalf' },
  // Smith machine: the barbell loader with the machine's bar weight
  smithbench: { loader: 'barbell' },
  smithincline: { loader: 'barbell' },
  smithohp: { loader: 'barbell' },
  smithsq: { loader: 'barbell' },
  smithhipthrust: { loader: 'barbell' },
  smithcalf: { loader: 'barbell' },
  // Assisted: the stack is a counterweight
  assistpullup: { loader: 'assisted', family: 'assisted' },
  assistdip: { loader: 'assisted', family: 'assisted' },
  // No load, or not weight × reps: keep the typed entry
  ghr: { loader: 'manual' },
  revhyper: { loader: 'manual' },
  donkeycalf: { loader: 'manual' },
  wristroller: { loader: 'manual' },
  inclinewalk: { loader: 'manual' },
  cycling: { loader: 'manual' },
  rowing: { loader: 'manual' },
  elliptical: { loader: 'manual' },
  stairmaster: { loader: 'manual' },
  sledpush: { loader: 'manual' },
  battlerope: { loader: 'manual' },
  assaultbike: { loader: 'manual' },
  skierg: { loader: 'manual' },
};

const BY_EQUIP: Record<string, LoaderKind> = {
  barbell: 'barbell',
  dumbbell: 'dumbbell',
  kb: 'dumbbell', // no catalogue lift uses it; custom kettlebell lifts get the rack
  cable: 'stack',
  bw: 'manual',
};

/**
 * The loader and drawing for an exercise. `override` is the user's own choice
 * from the type switch (saved in machineSetups), which always wins.
 */
export function routeFor(ex: Pick<LiftExercise, 'id' | 'equip'> | undefined, override?: LoaderKind): Route {
  if (!ex) return { loader: 'manual' };
  const known = MACHINE_ROUTES[ex.id];
  if (override) return { loader: override, family: known?.family };
  if (known) return known;
  if (ex.equip === 'machine') return { loader: 'stack' };
  return { loader: BY_EQUIP[ex.equip] ?? 'manual' };
}

/** True when an exercise is a Smith lift (barbell loader, machine bar weight). */
export const isSmith = (exerciseId: string): boolean => exerciseId.startsWith('smith');

// ── Named machine settings ───────────────────────────────────────────────────
// Each machine family names what it remembers between sessions. A family with
// no entry gets DEFAULT_SETUP until it earns its own.

export type SetupField =
  | { key: string; label: string; kind: 'number'; min: number; max: number }
  | { key: string; label: string; kind: 'choice'; options: string[] };

const DEFAULT_SETUP: SetupField[] = [
  { key: 'seat', label: 'Seat', kind: 'number', min: 1, max: 12 },
  { key: 'backPad', label: 'Back pad', kind: 'number', min: 1, max: 8 },
];

const SETUP_FIELDS: Partial<Record<MachineFamily, SetupField[]>> = {
  legPress: [
    { key: 'seatBack', label: 'Seat back', kind: 'number', min: 1, max: 8 },
    { key: 'safeties', label: 'Safeties', kind: 'number', min: 1, max: 6 },
    { key: 'feet', label: 'Feet', kind: 'choice', options: ['Low', 'Mid', 'High', 'Wide'] },
  ],
  assisted: [
    { key: 'grip', label: 'Grip', kind: 'choice', options: ['Wide', 'Neutral', 'Close'] },
    { key: 'pad', label: 'Pad', kind: 'choice', options: ['Knees', 'Feet'] },
  ],
};

export const setupFieldsFor = (family: MachineFamily | undefined): SetupField[] =>
  (family && SETUP_FIELDS[family]) || DEFAULT_SETUP;

/**
 * What a machine remembers, per exercise id. `loader` is set only when the
 * user overrode the routing with the type switch; `settings` holds the named
 * values; `stackStep` is the pin-stack plate size for this machine (display
 * unit), `bar` the last bar used for this lift (a chip or a Custom weight) in
 * `barUnit`. Stored per account, device-local for v1.
 */
export type MachineSetup = {
  loader?: LoaderKind;
  settings: Record<string, number | string>;
  stackStep?: number;
  bar?: number;
  barUnit?: PlateUnit; // set since 2026-09-28; older saves were always a chip
  updatedAt: string;
};

export type MachineSetups = Record<string, MachineSetup>;

/**
 * The bar to preselect for a barbell lift: the last one used for it, custom
 * included, when it was saved in this unit; otherwise the standard bar.
 */
export function rememberedBar(exerciseId: string, unit: PlateUnit, setup?: MachineSetup): number {
  const options = barsFor(exerciseId, unit);
  const saved = setup?.bar;
  if (saved == null || !(saved >= 0)) return options[0];
  const sameUnit = setup?.barUnit ? setup.barUnit === unit : options.includes(saved);
  return sameUnit ? saved : options[0];
}
