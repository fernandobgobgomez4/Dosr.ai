// Log Dose modal — bottom sheet for recording an administration. Ported from
// the web build (App.jsx.txt:4888), reworked 10/10 to the Log Dose v2 mockup:
// recent compounds up top, the dose as last time, and the injection site built
// in — a small body map beside a short ranked list, already on the next site in
// the rotation. A normal log is open, glance, save.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Keyboard,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Pressable } from './Pressable';
import { SheetGrip, SheetRoot, SheetScroll, useSheetDrag } from './SheetDrag';
import { KeyboardRoom, SheetKeyboard } from './SheetKeyboard';
import { PartScope, useNeutralTheme, useTheme } from '../lib/ThemeContext';
import { haptic } from '../lib/haptics';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../lib/theme';
import { LIBRARY, CATEGORIES, ROUTES, type Compound } from '../lib/compounds';
import { useRouter } from 'expo-router';
import { goTab } from '../lib/navigation';
import { useVials } from '../lib/useVials';
import { flushPersistentWrites, usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { amountRatio, doseKey, dosesUsed, left, nextVial, sameCompound, shelfCompounds } from '../lib/vials';
import { VialGlyph } from './VialGlyph';
import { vialDrawText } from './SyringeBody';
import { searchCompounds } from '../lib/compoundSearch';
import { type CustomCompound, type Protocol, useDoses, useFoodSetup } from '../lib/AppDataContext';
import { daysBetween, localDateStr, parseLocalDate } from '../lib/dates';
import { useStreak } from '../lib/useStreak';
import {
  INJECTION_SITES,
  DEFAULT_REST,
  SITE_STATE_COLOR,
  SITE_STATE_LABEL,
  allSiteStatuses,
  nextSite,
  rankSites,
  type InjectionSite,
  type SiteStatus,
} from '../lib/sites';
import { Icon } from './Icon';
import { Sparkles } from './Sparkles';
import { DatePickerField } from './DatePickerField';
import { FamilyLessonRow } from './learn/FamilyLessonRow';
import { MomentCard } from './learn/MomentCard';
import { doseMoments, useMoments, type Moment } from '../lib/learn/moments';
import { useLessons } from '../lib/learn/content';
import { useLearnProgress } from '../lib/learn/progress';
import { useGymBusy } from '../lib/gymSession';
import { TimePickerField, nowHHMM } from './TimePickerField';
import { BodyMap, useSitePositions } from './BodyMap';
import { rotationPlan, rotationSites, useSiteRotation } from '../lib/siteRotation';
import { commaToDot, parseNum } from '../lib/numericField';

import { AppTextInput, FocusBox } from './Input';
import { Btn, inkOn, useOnAccent } from './nutrition/kit';
import { useSheetView } from '../lib/analytics';
const UNITS = ['mcg', 'mg', 'g', 'IU', 'mL'];
// iOS won't present a Modal while another is still dismissing (Home uses the same beat).
const MODAL_HANDOFF_MS = 450;
// How long the save screen stays when it offers a lesson (D6): long enough to read one line and tap.
const MOMENT_MS = 5000;
const SITE_ROUTES = ['SubQ', 'IM'];

/** The calculator's saved presets (app/more/calc.tsx Preset); only ones with a compound show here. */
type CalcPreset = { name: string; compound?: string; dose: string; doseUnit: string };

export type LogModalPrefill = { compound?: string; dose?: string; siteId?: string } | null;

type LogForm = {
  peptide: string;
  amount: string;
  unit: string;
  date: string;
  time: string;
  route: string;
  siteId?: string; // chosen injection site (SubQ/IM only) — also logs to Sites
  notes: string;
};

// "Lower Left Abdomen" stays; "Left Thigh (SubQ)" drops the route the sheet
// already shows.
const shortName = (s: InjectionSite) => s.name.replace(/\s*\((SubQ|IM)\)$/, '');

const ago = (days: number) => (days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days}d ago`);

function siteLine(stat: SiteStatus): string {
  if (stat.state === 'fresh') return 'never used';
  if (stat.state === 'today') return 'used today';
  return `rested ${stat.daysAgo}d`;
}

const parseDose = (dose: string) => dose.match(/(\d+(?:\.\d+)?)\s*(mcg|mg|g|IU|mL)/i);

// Front / Back switch: full size above the big map, small under the mini one.
function Seg({
  value,
  onChange,
  small,
}: {
  value: 'front' | 'back';
  onChange: (v: 'front' | 'back') => void;
  small?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={[small ? styles.flip : styles.seg, { backgroundColor: small ? colors.surface : colors.bg, borderColor: colors.border }]}>
      {(['front', 'back'] as const).map((v) => {
        const on = value === v;
        return (
          <Pressable
            key={v}
            onPress={() => onChange(v)}
            hitSlop={small ? 6 : 0}
            style={[
              small ? styles.flipItem : styles.segItem,
              on && { backgroundColor: colors.cardHi },
              on && !small && { borderWidth: 1, borderColor: colors.borderHi },
            ]}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[small ? styles.flipText : styles.segText, { color: on ? colors.white : colors.mutedHi }]}>
              {v === 'front' ? 'Front' : 'Back'}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function LogModalInner({
  onClose,
  onSave,
  customCompounds = [],
  protocols = [],
  prefill = null,
  above,
  inFlow = false,
}: {
  onClose: () => void;
  onSave: (dose: LogForm & { id: number }) => void;
  /** Opened inside a flow that must not be left (onboarding's first log, E3): no links to other screens. */
  inFlow?: boolean;
  customCompounds?: CustomCompound[];
  protocols?: Protocol[];
  prefill?: LogModalPrefill;
  /** Drawn over the shade, under the sheet: Home's played Ace, lifted at its spot in the hand. */
  above?: React.ReactNode;
}) {
  useSheetView('log_dose');
  const neutral = useNeutralTheme(); // a unit pick is chrome: the user's accent, not the dose colour (E20)
  const { colors } = useTheme();
  const onAccent = useOnAccent();
  const router = useRouter();
  const { doses, siteLogs, restPeriods } = useDoses();
  const { demographics } = useFoodSetup();
  const { vials, takeLive } = useVials();
  const today = localDateStr();
  const gender: 'male' | 'female' = demographics?.gender === 'female' ? 'female' : 'male';
  const { sites: positionedSites } = useSitePositions(gender);

  const allCompounds: (Compound | CustomCompound)[] = useMemo(
    () => [...LIBRARY, ...customCompounds],
    [customCompounds],
  );
  const routeOf = (name: string) => (allCompounds.find((x) => x.name === name) as any)?.route as string | undefined;

  const prefillSite = prefill?.siteId ? INJECTION_SITES.find((s) => s.id === prefill.siteId) : undefined;
  const parsedPrefill = useMemo(() => {
    if (!prefill) return {};
    const m = prefill.dose ? parseDose(prefill.dose) : null;
    // A vial of this compound wins over the stack's dose: it's what's in the syringe.
    const v = prefill.compound ? nextVial(vials, prefill.compound) : undefined;
    // No vial and no stack dose: the unit follows this compound's last dose, else its
    // library unit, as pickCompound does. Otherwise a first TB-500 or tirzepatide dose
    // opened from onboarding/Home stays on mcg and "2.5" saves as 2.5 mcg.
    let fallbackUnit: string | undefined;
    if (prefill.compound && !v && !m) {
      const last = [...(doses || [])]
        .filter((d) => d.peptide === prefill.compound && d.unit)
        .sort((a, b) => `${b.date}T${b.time || '00:00'}`.localeCompare(`${a.date}T${a.time || '00:00'}`) || b.id - a.id)[0];
      fallbackUnit = last?.unit || ((allCompounds.find((x) => x.name === prefill.compound) as any)?.unit as string | undefined);
    }
    return {
      ...(v ? { amount: v.dose, unit: v.doseUnit } : {}),
      ...(prefill.compound ? { peptide: prefill.compound } : {}),
      ...(m && !v ? { amount: m[1], unit: m[2] } : {}),
      ...(fallbackUnit ? { unit: fallbackUnit } : {}),
      // A site picked on the Sites page sets the route; otherwise the route the
      // compound is defined with (library/custom), not always SubQ.
      route: prefillSite?.route || (prefill.compound && routeOf(prefill.compound)) || 'SubQ',
      siteId: prefillSite?.id,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  const [f, setF] = useState<LogForm>({
    peptide: '',
    amount: '',
    unit: 'mcg',
    date: today,
    time: nowHHMM(),
    route: 'SubQ',
    notes: '',
    ...parsedPrefill,
  });
  // Until the user picks a site (or "No site this time"), the sheet sits on
  // the next site in the rotation; that suggestion follows compound and route.
  const [siteTouched, setSiteTouched] = useState(!!prefillSite);
  const [doseHint, setDoseHint] = useState('');
  const [done, setDone] = useState(false);
  // D6 Moment card: the lesson this dose earned (a shot, a GLP-1, an anabolic), offered on the save
  // screen. One a day, once per lesson (lib/learn/moments.ts). Never in onboarding's first log or
  // mid-workout. With one showing, the sheet stays a little longer (MOMENT_MS) so it can be tapped,
  // then closes itself as before; Done closes it sooner. The save itself still runs on close, so
  // Home's follow-ups (toast, first-dose Pro sheet, GLP-1 check-in) come after the sheet is gone.
  const lessons = useLessons();
  const { progress: learnProgress, hydrated: learnHydrated } = useLearnProgress();
  const moments = useMoments();
  const gymBusy = useGymBusy();
  const [moment, setMoment] = useState<Moment | null>(null);
  // "streak extended" only when this dose really moves the streak (E14): a back-dated dose, or a second log today, doesn't.
  const { streak, streakWith } = useStreak();
  const [extended, setExtended] = useState(false);
  const [screen, setScreen] = useState<'form' | 'compounds' | 'map'>('form');
  const formShown = screen === 'form';
  // The form's last height on screen, so it keeps the same scroll frame while hidden.
  const [formH, setFormH] = useState<number | undefined>(undefined);
  const [search, setSearch] = useState('');
  const [routeOpen, setRouteOpen] = useState(false);
  const [whenOpen, setWhenOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [miniView, setMiniView] = useState<'front' | 'back'>(prefillSite?.view ?? 'front');
  const [fullView, setFullView] = useState<'front' | 'back'>('front');
  const [mapPick, setMapPick] = useState<string | null>(null);

  const set = (k: keyof LogForm) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  // Audit C8 #18: the date and time are read when the sheet opens; opened at 23:58 and saved at
  // 00:01, the dose landed on yesterday. Unless the user set When, Save stamps the moment it runs.
  const [whenTouched, setWhenTouched] = useState(false);
  const setWhen = (k: 'date' | 'time') => (v: string) => {
    setWhenTouched(true);
    set(k)(v);
  };

  // ── Presets: your vials, then calculator presets (vial lab round 8) ─────────
  // Tap one and the form fills: compound, dose, unit, route, next site. A vial
  // with "Lock this dose" on (the default) shows the dose locked; tap it to
  // change it for this log only. Saving takes the dose from that vial.
  const { userId } = useLocalUserId();
  const [calcPresets] = usePersistentState<CalcPreset[]>(scopedKey('reconPresets', userId), []);
  // Opened from a vial (My vials → Log a dose): starts locked when that vial is.
  const [doseLocked, setDoseLocked] = useState(() => !!(prefill?.compound && nextVial(vials, prefill.compound)?.locked));
  const presetTiles = useMemo(() => {
    const out: { key: string; compound: string; dose: string; unit: string; sub: string; locked: boolean }[] = [];
    for (const c of shelfCompounds(vials)) {
      const v = nextVial(vials, c);
      if (!v) continue;
      out.push({ key: `v-${v.id}`, compound: c, dose: v.dose, unit: v.doseUnit, sub: `vial · ${left(v)} left`, locked: v.locked });
    }
    for (const p of calcPresets) {
      if (!p.compound || out.some((o) => sameCompound(o.compound, p.compound!))) continue;
      out.push({ key: `p-${p.name}`, compound: p.compound, dose: p.dose, unit: p.doseUnit, sub: 'preset', locked: false });
    }
    return out.slice(0, 4);
  }, [vials, calcPresets]);

  // ── Sites ──────────────────────────────────────────────────────────────────
  const statuses = useMemo(() => allSiteStatuses(siteLogs, restPeriods), [siteLogs, restPeriods]);
  const takesSite = SITE_ROUTES.includes(f.route);
  const routeSites = useMemo(
    () => positionedSites.filter((s) => s.route === f.route),
    [positionedSites, f.route],
  );
  const ranked = useMemo(() => rankSites(routeSites, statuses, f.peptide), [routeSites, statuses, f.peptide]);
  // A saved rotation (set up from the Pro welcome) wins over the ranked pick,
  // when its next site takes this route and isn't the one used today.
  const { rotation } = useSiteRotation();
  // Audit C8 #15: the rotation's next site is skipped while it's still resting (the next ready
  // one in turn is used), and when every site is resting the longest-rested is preselected and
  // says so, instead of saving the dose with no site and no word.
  const { next, allResting } = useMemo(() => {
    const usable = (id: string) => statuses[id] && statuses[id].state !== 'today' && statuses[id].state !== 'resting';
    if (rotation) {
      const turn = rotationSites(rotation);
      const r = rotationPlan(turn, siteLogs, turn.length).find((x) => x.route === f.route && usable(x.id));
      if (r) return { next: r, allResting: false };
    }
    const n = nextSite(routeSites, statuses, f.peptide);
    if (n) return { next: n, allResting: false };
    const longest = ranked.find((x) => statuses[x.id]?.state === 'resting');
    return { next: longest ?? null, allResting: !!longest };
  }, [rotation, siteLogs, routeSites, statuses, f.peptide, f.route, ranked]);
  const siteId = !takesSite ? undefined : siteTouched ? f.siteId : next?.id;
  const site = siteId ? INJECTION_SITES.find((s) => s.id === siteId) : undefined;
  // Only an injection draws from a vial.
  const fromVial = takesSite && f.peptide ? nextVial(vials, f.peptide) : undefined;
  // How many of the vial's doses this amount is (C8 #12): 500 mcg from a 250 mcg vial takes 2.
  const drawCount = fromVial ? dosesUsed(fromVial, f.amount, f.unit) : 1;
  // Frozen at save, so the done screen shows the count before → after.
  const [vialCount, setVialCount] = useState<number | null>(null);
  // The short list: the top four, always including the chosen site.
  const shortList = useMemo(() => {
    const top = ranked.slice(0, 4);
    const chosen = siteId ? ranked.find((s) => s.id === siteId) : undefined;
    return chosen && !top.includes(chosen) ? [chosen, ...top.slice(0, 3)] : top;
  }, [ranked, siteId]);

  const chooseSite = (id: string | undefined) => {
    haptic('light');
    setSiteTouched(true);
    setF((p) => ({ ...p, siteId: id }));
    const s = id ? INJECTION_SITES.find((x) => x.id === id) : undefined;
    if (s) setMiniView(s.view);
  };

  // The form stays mounted while hidden, so a focused dose or note field would keep the keyboard
  // (and the typing) on the invisible form: leaving the form always drops focus first.
  const openFullMap = () => {
    Keyboard.dismiss();
    haptic('light');
    setMapPick(siteId ?? null);
    setFullView(site?.view ?? 'front');
    setScreen('map');
  };

  // ── Compounds ──────────────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    return searchCompounds(allCompounds as (Compound & { cls?: string })[], search);
  }, [search, allCompounds]);

  // Compounds from the user's saved stacks (each carries the dose they set when
  // adding it). Picking one auto-fills the dose + the compound's route.
  const stackPicks = useMemo(
    () =>
      (protocols || []).flatMap((pr) =>
        (pr.items || [])
          .filter((it) => it && it.compound)
          .map((it) => ({ compound: it.compound, dose: it.dose || '', stackName: pr.name })),
      ),
    [protocols],
  );

  // The last dose of each compound, newest first.
  const lastDoses = useMemo(() => {
    const sorted = [...(doses || [])].sort(
      (a, b) =>
        `${b.date}T${b.time || '00:00'}`.localeCompare(`${a.date}T${a.time || '00:00'}`) || b.id - a.id,
    );
    const seen = new Map<string, (typeof sorted)[number]>();
    sorted.forEach((d) => {
      if (d.peptide && !seen.has(d.peptide)) seen.set(d.peptide, d);
    });
    return seen;
  }, [doses]);

  // Quick picks: the three most recent compounds, then stack items not already
  // there. The current compound always shows, first if it isn't in the list.
  const quickPicks = useMemo(() => {
    const out: { name: string; sub: string }[] = [];
    for (const [name, d] of lastDoses) {
      if (out.length >= 3) break;
      out.push({ name, sub: ago(Math.max(0, daysBetween(parseLocalDate(d.date), new Date()))) });
    }
    for (const it of stackPicks) {
      if (out.length >= 5) break;
      if (!out.some((o) => o.name === it.compound)) out.push({ name: it.compound, sub: 'in your stack' });
    }
    if (f.peptide && !out.some((o) => o.name === f.peptide)) out.unshift({ name: f.peptide, sub: 'picked' });
    return out;
  }, [lastDoses, stackPicks, f.peptide]);

  /** Pick a compound: the dose as last time, else as set in a stack. */
  const pickCompound = (name: string) => {
    haptic('light');
    const last = lastDoses.get(name);
    const stack = stackPicks.find((s) => s.compound === name);
    const m = stack?.dose ? parseDose(stack.dose) : null;
    const c = allCompounds.find((x) => x.name === name) as any;
    const route = last?.route || c?.route;
    // Never carry the previous compound's amount over (audit C8 #2): last dose, else the
    // stack's dose, else blank. The unit follows the same order, then the library unit.
    setF((p) => ({
      ...p,
      peptide: name,
      amount: last?.amount ?? m?.[1] ?? '',
      unit: last?.unit ?? m?.[2] ?? (c?.unit || p.unit),
      route: route || p.route,
    }));
    setDoseHint(last?.amount ? 'same as last time' : m ? 'from your stack' : '');
    const v = nextVial(vials, name);
    if (v) {
      setF((p) => ({ ...p, amount: v.dose, unit: v.doseUnit }));
      setDoseHint('from your vial');
    }
    setDoseLocked(!!v?.locked);
    // A new route means the chosen site no longer fits: back to the suggestion.
    if (route && route !== f.route) setSiteTouched(false);
    setScreen('form');
    setSearch('');
  };

  const fillPreset = (t: { compound: string; dose: string; unit: string; locked: boolean; sub: string }) => {
    haptic('light');
    const route = routeOf(t.compound) || 'SubQ';
    setF((p) => ({ ...p, peptide: t.compound, amount: t.dose, unit: t.unit, route }));
    setSiteTouched(false);
    setDoseLocked(t.locked);
    setDoseHint(t.sub === 'preset' ? 'from your preset' : 'from your vial');
  };

  const pickRoute = (r: string) => {
    haptic('light');
    setF((p) => ({ ...p, route: r, siteId: undefined }));
    setSiteTouched(false);
    setRouteOpen(false);
    // Only an injection draws from a vial: off one, the vial's lock no longer applies, so the dose
    // and unit can be typed again (it stayed locked "from your vial" with nothing taken from it).
    if (!SITE_ROUTES.includes(r)) {
      setDoseLocked(false);
      setDoseHint('');
    }
  };

  // The dose is recorded when the celebration ends (2 s) — or the moment the sheet closes before
  // that (a swipe, the backdrop, leaving the screen), so it's never lost or logged twice while
  // Home still shows it pending (audit 11-18 #8).
  const pendingSave = useRef<null | (() => void)>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushSave = () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    const run = pendingSave.current;
    pendingSave.current = null;
    run?.();
  };
  useEffect(() => () => flushSave(), []);
  // Leaving the app inside the 2 s celebration saves now: a swipe-away kill passes through
  // 'inactive'/'background' first, so the dose is never lost to it. Only the save runs: the
  // close timer stays (pulling Control Center is 'inactive' too, and the sheet still closes),
  // and the disk writes go now rather than after the store's 400 ms batching.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') return;
      const run = pendingSave.current;
      pendingSave.current = null;
      run?.();
      flushPersistentWrites();
    });
    return () => sub.remove();
  }, []);
  const closeNow = () => {
    flushSave();
    onClose();
  };

  // Nothing matched: close, then open the Library's add-your-own sheet with the typed name. The
  // timer outlives this sheet on purpose (it only navigates); the ref stops a double tap queuing two.
  const toCustom = useRef(false);
  const addAsOwn = () => {
    const name = search.trim();
    if (!name || toCustom.current) return;
    toCustom.current = true;
    haptic('light');
    closeNow();
    setTimeout(() => goTab('/library', { addCompound: name }), MODAL_HANDOFF_MS);
  };

  const save = () => {
    if (!canSave || pendingSave.current) return;
    haptic('double');
    setDone(true);
    const dose = { id: Date.now(), ...f, ...(whenTouched ? {} : { date: localDateStr(), time: nowHHMM() }), siteId };
    const m = learnHydrated && !inFlow && !gymBusy ? moments.pick(doseMoments(lessons, f, customCompounds, learnProgress.read)) : null;
    if (m) {
      setMoment(m);
      moments.markShown(m.lesson.id);
    }
    setExtended(streakWith(dose as Parameters<typeof streakWith>[0]) > streak);
    if (fromVial) setVialCount(left(fromVial));
    // The vial gives its dose in the same step the dose is saved (audit 11-18): before, it was
    // taken at once and the dose saved 2 s later, so a kill in between emptied the vial for a
    // dose that was never logged. Keyed by the dose's id (lib/vials.ts doseKey).
    const fromV = fromVial;
    const n = drawCount;
    pendingSave.current = () => {
      if (fromV) takeLive(f.peptide, doseKey(dose), n);
      onSave(dose);
    };
    // Let the celebration land — confetti runs 1.8s; close just after it
    // settles instead of cutting it off mid-air.
    saveTimer.current = setTimeout(() => {
      flushSave();
      onClose();
    }, m ? MOMENT_MS : 2000);
  };

  // A real amount only (C8 #52): "0", "." and "00" used to save.
  const amountOk = parseNum(f.amount) > 0;
  const canSave = !!f.peptide && amountOk;

  // Closing just closes: a dose log is a few taps, so no "Discard?" prompt
  // (11-08, his call). A sub-screen (site picker) steps back to the form first.
  // Swiping the sheet down closes it outright, from any screen (Alex 1.0.5).
  const drag = useSheetDrag(closeNow);
  const requestClose = () => {
    if (screen !== 'form') {
      setScreen('form');
      return;
    }
    closeNow();
  };

  const whenDay = parseLocalDate(f.date);
  const whenLabel =
    f.date === today ? 'Now' : whenDay.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const subtitle = `${f.date === today ? 'Now' : 'Back-dated'} · ${whenDay.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })}`;
  const time12 = (() => {
    const [h, m] = f.time.split(':').map(Number);
    if (isNaN(h) || isNaN(m)) return f.time;
    return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  })();

  const pick = mapPick ? INJECTION_SITES.find((s) => s.id === mapPick) : undefined;
  const pickStat = pick ? statuses[pick.id] : undefined;

  return (
    <Modal visible transparent animationType={above ? 'fade' : 'slide'} statusBarTranslucent={!!above} onRequestClose={requestClose}>
      <SheetRoot>
      {/* The keyboard lifts the sheet on iOS and Android, and the form may grow to full height (SheetKeyboard, 12-08). */}
      <SheetKeyboard>
        <Pressable style={[styles.backdrop, { backgroundColor: colors.scrim }]} onPress={requestClose}>
          {above}
          <KeyboardRoom closedMax={screen !== 'form' ? '100%' : '86%'} style={[screen !== 'form' ? styles.sheetTall : null, drag.style]}>
          <Pressable
            style={[
              styles.sheet,
              screen === 'form' && styles.sheetShrink,
              screen !== 'form' && { flex: 1, paddingBottom: SPACE.lg },
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <SheetGrip drag={drag} color={colors.border} style={{ marginHorizontal: -16, marginTop: -12, marginBottom: SPACE.sm }} />

            {screen === 'compounds' && (
              <View style={{ flex: 1 }}>
                <View style={styles.pickerHeader}>
                  <Pressable
                    onPress={() => setScreen('form')}
                    hitSlop={8}
                    style={[styles.pickerBack, { backgroundColor: colors.sub, borderColor: colors.border }]}
                  >
                    <Icon name="chevL" size={18} color={colors.mutedHi} />
                  </Pressable>
                  <FocusBox
                    style={[styles.searchBox, { backgroundColor: colors.bg, borderColor: colors.border }]}
                  >
                    <Icon name="search" size={16} color={colors.mutedHi} />
                    <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP}
                      maxLength={80}
                      autoFocus
                      value={search}
                      onChangeText={setSearch}
                      placeholder="Search compounds…"
                      placeholderTextColor={colors.muted}
                      style={[styles.searchInput, { color: colors.white }]}
                    />
                    {!!search && (
                      <Pressable onPress={() => setSearch('')} hitSlop={8}>
                        <Icon name="x" size={14} color={colors.muted} />
                      </Pressable>
                    )}
                  </FocusBox>
                </View>
                <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: SPACE.md }}>
                {!search && stackPicks.length > 0 && (
                  <>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.sectionLabel, { color: colors.mutedHi }]}>From your stacks</Text>
                    {stackPicks.map((it, i) => (
                      <Pressable
                        key={`${it.stackName}-${it.compound}-${i}`}
                        onPress={() => pickCompound(it.compound)}
                        style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]}
                      >
                        <View style={[styles.dot, { backgroundColor: colors.em }]} />
                        <View style={{ flex: 1 }}>
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.rowName, { color: colors.white }]}>{it.compound}</Text>
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.rowMeta, { color: colors.mutedHi }]}>{it.stackName}</Text>
                        </View>
                        {!!it.dose && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.rowDose, { color: colors.em }]}>{it.dose}</Text>}
                      </Pressable>
                    ))}
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.sectionLabel, { color: colors.mutedHi }]}>Full library</Text>
                  </>
                )}
                {filtered.map((c: any) => {
                  const meta = CATEGORIES.find((cat) => cat.id === c.cat);
                  const dot = c.custom ? colors.violet : meta?.c || colors.muted;
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => pickCompound(c.name)}
                      style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]}
                    >
                      <View style={[styles.dot, { backgroundColor: dot }]} />
                      <View style={{ flex: 1 }}>
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.rowName, { color: colors.white }]}>{c.name}</Text>
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.rowMeta, { color: colors.mutedHi }]}>
                          {/* Empty parts are dropped, so a custom compound never shows "Other ·  · mg" (E14). */}
                          {[meta?.l || c.cat, c.cls, c.unit].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
                {filtered.length === 0 && (
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.empty, { color: colors.muted }]}>
                    No compounds match &quot;{search}&quot;
                  </Text>
                )}
                {filtered.length === 0 && !!search.trim() && !inFlow && (
                  <Pressable
                    onPress={addAsOwn}
                    accessibilityRole="button"
                    accessibilityLabel={`Add ${search.trim()} as your own compound`}
                    style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]}
                  >
                    <Icon name="plus" size={16} color={colors.violet} strokeWidth={2.6} />
                    <View style={{ flex: 1 }}>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.rowName, { color: colors.white }]}>Add as your own compound</Text>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={[styles.rowMeta, { color: colors.mutedHi }]}>{search.trim()}</Text>
                    </View>
                    <Icon name="chevR" size={14} color={colors.mutedHi} />
                  </Pressable>
                )}
                {!search.trim() && filtered.length < allCompounds.length ? (
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.empty, { color: colors.muted }]}>
                    Search to see all {allCompounds.length} compounds
                  </Text>
                ) : null}
              </ScrollView>
            </View>
          )}
          {screen === 'map' && (
            // ── Full body map: tap a dot, see its last use, use it ──────────────
            <View style={{ flex: 1 }}>
              <View style={styles.pickerHeader}>
                <Pressable
                  onPress={() => setScreen('form')}
                  hitSlop={8}
                  style={[styles.pickerBack, { backgroundColor: colors.sub, borderColor: colors.border }]}
                >
                  <Icon name="chevL" size={18} color={colors.mutedHi} />
                </Pressable>
                <View style={{ flex: 1 }}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.title, { color: colors.white }]}>Pick a site</Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.subtitle, { color: colors.mutedHi }]}>
                    {f.route}
                    {f.peptide ? ` · ${f.peptide}` : ''}
                  </Text>
                </View>
              </View>
              <Seg value={fullView} onChange={setFullView} />
              <View style={[styles.bigMap, { backgroundColor: colors.bg, borderColor: colors.border }]}>
                <BodyMap
                  view={fullView}
                  gender={gender}
                  sites={routeSites}
                  statuses={statuses}
                  selectedId={mapPick}
                  onSelectSite={(id) => {
                    haptic('light');
                    setMapPick(id);
                  }}
                  height={300}
                />
              </View>
              {pick && pickStat ? (
                <View style={[styles.pickCard, { backgroundColor: colors.card, borderColor: colors.white }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.rowTitle, { color: colors.white, flexShrink: 1, fontSize: SIZE.md, fontFamily: fonts.regular }]} numberOfLines={1}>
                      {pick.name}
                    </Text>
                    <View style={[styles.pill, { backgroundColor: SITE_STATE_COLOR[pickStat.state] }]}>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={styles.pillText}>{SITE_STATE_LABEL[pickStat.state]}</Text>
                    </View>
                  </View>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.caption, { color: colors.mutedHi, marginTop: SPACE.xs }]}>
                    {pickStat.last
                      ? `Last used ${ago(pickStat.daysAgo ?? 0)} with ${pickStat.last.compound}`
                      : 'Never used'}
                  </Text>
                  <View style={styles.facts}>
                    {[
                      { v: `${pickStat.count30}×`, l: '30 days' },
                      { v: pickStat.daysAgo === null ? '—' : `${pickStat.daysAgo}d`, l: 'rested' },
                      { v: `${restPeriods[pick.id] ?? DEFAULT_REST[pick.route]}d`, l: 'rest rule' },
                    ].map((x) => (
                      <View key={x.l} style={[styles.fact, { backgroundColor: colors.bg, borderColor: colors.border }]}>
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.factValue, { color: colors.white }]}>{x.v}</Text>
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.mutedHi, fontSize: 9.5, fontFamily: fonts.regular }]}>{x.l}</Text>{/* own geometry: label in a 3-up fact tile */}
                      </View>
                    ))}
                  </View>
                </View>
              ) : (
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.caption, styles.mapHint, { color: colors.mutedHi }]}>
                  Tap a dot to see when you last used it.
                </Text>
              )}
              <View style={{ flex: 1 }} />
              <Pressable
                onPress={() => {
                  if (!mapPick) return;
                  chooseSite(mapPick);
                  setScreen('form');
                }}
                disabled={!mapPick}
                style={[styles.saveBtn, { backgroundColor: mapPick ? colors.em : colors.sub }]}
              >
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.saveText, { color: mapPick ? onAccent : colors.muted }]}>
                  {mapPick ? 'Use this site' : 'Pick a spot on the map'}
                </Text>
              </Pressable>
            </View>
          )}
          {done ? (
            <View style={styles.doneWrap}>
              <View style={styles.confetti} pointerEvents="none">
                <Sparkles count={20} duration={1800} colors={[colors.em, colors.emHi, '#fbbf24', colors.cyan]} />
              </View>
              <View style={[styles.checkCircle, { backgroundColor: colors.em }]}>
                <Icon name="check" size={28} color={onAccent} strokeWidth={3} />
              </View>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.doneTitle, { color: colors.white }]}>Nice work!</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.doneSub, { color: colors.em }]}>
                +1 dose{site ? ` · ${shortName(site)}` : ''}{extended ? ' · streak extended' : ''}
              </Text>
              {vialCount !== null && (
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.doneSub, { color: colors.mutedHi, marginTop: SPACE.xs }]}>
                  {f.peptide} vial · {vialCount} → {Math.max(0, vialCount - drawCount)}
                  {vialCount - drawCount <= 0 ? ' · moved to Used' : ''}
                </Text>
              )}
              {moment ? (
                <View style={styles.momentWrap}>
                  <MomentCard
                    lesson={moment.lesson}
                    why={moment.why}
                    cover={56}
                    onPress={() => {
                      haptic('light');
                      const id = moment.lesson.id;
                      closeNow();
                      setTimeout(() => router.push({ pathname: '/learn/[id]', params: { id } }), MODAL_HANDOFF_MS);
                    }}
                  />
                  <Btn kind="secondary" size="lg" lines={1} onPress={closeNow} label="Done" />
                </View>
              ) : null}
            </View>
          ) : (
            // The form stays mounted while the compound search or the full body map shows (remount
            // audit #2): unmounting it dropped its scroll, so after "Full body map" → "Use this site"
            // the form came back at the top with the picked site out of view. Hidden, it keeps its last
            // laid-out size (not display: 'none', which zeroes the scroll's size and clamps its offset).
            <View
              onLayout={formShown ? (e) => setFormH(e.nativeEvent.layout.height) : undefined}
              pointerEvents={formShown ? 'auto' : 'none'}
              accessibilityElementsHidden={!formShown}
              importantForAccessibility={formShown ? 'auto' : 'no-hide-descendants'}
              style={formShown ? styles.formShown : [styles.formHidden, { height: formH }]}
            >
            <SheetScroll drag={drag} keyboardShouldPersistTaps="handled" style={{ maxHeight: 620 }}>
              <View style={styles.header}>
                <View>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.title, { color: colors.white }]}>Log Dose</Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.subtitle, { color: colors.mutedHi }]}>{subtitle}</Text>
                </View>
                <Pressable
                  onPress={requestClose}
                  hitSlop={6}
                  style={[styles.closeX, { backgroundColor: colors.sub, borderColor: colors.border }]}
                >
                  <Icon name="x" size={14} color={colors.muted} />
                </Pressable>
              </View>

              {presetTiles.length > 0 && (
                <View style={styles.presetGrid}>
                  {presetTiles.map((t) => {
                    const on = sameCompound(f.peptide, t.compound) && f.amount === t.dose && f.unit === t.unit;
                    return (
                      <Pressable
                        key={t.key}
                        onPress={() => fillPreset(t)}
                        accessibilityLabel={`Fill ${t.compound} ${t.dose} ${t.unit}`}
                        style={[styles.presetTile, { backgroundColor: on ? colors.emDim : colors.card, borderColor: on ? colors.em : colors.border }]}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs }}>
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.chipName, { color: colors.white, flex: 1 }]} numberOfLines={1}>
                            {t.compound}
                          </Text>
                          {t.locked && <Icon name="lock" size={11} color={colors.mutedHi} />}
                        </View>
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.presetDose, { color: colors.white }]}>
                          {t.dose}
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 12, color: colors.mutedHi, fontFamily: fonts.regular }}> {t.unit}</Text>{/* own geometry: unit in a 2-up preset tile, never shrinks */}
                        </Text>
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.chipSub, { color: colors.mutedHi }]}>{t.sub}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}

              {/* Compound — recent and stack picks, Search for the rest.
                  Wraps, never scrolls sideways ("annoying and buggy", 11-03). */}
              <View style={[styles.chips, styles.chipsWrap]}>
                {quickPicks.map((q) => {
                  const on = f.peptide === q.name;
                  return (
                    <Pressable
                      key={q.name}
                      onPress={() => pickCompound(q.name)}
                      style={[
                        styles.chip,
                        styles.chipFill,
                        { backgroundColor: on ? colors.emDim : colors.card, borderColor: on ? colors.em : colors.border },
                      ]}
                    >
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.chipName, { color: on ? colors.white : colors.text }]} numberOfLines={1}>
                        {q.name}
                      </Text>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.chipSub, { color: colors.mutedHi }]}>{q.sub}</Text>
                    </Pressable>
                  );
                })}
                <Pressable
                  onPress={() => {
                    Keyboard.dismiss();
                    setScreen('compounds');
                  }}
                  style={[styles.chip, styles.chipSearch, styles.chipFill, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <Icon name="search" size={13} color={colors.mutedHi} />
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.chipName, { color: colors.text }]}>
                    {quickPicks.length ? 'Search' : 'Pick a compound'}
                  </Text>
                </Pressable>
              </View>

              {/* Dose amount + unit */}
              <View style={styles.doseRow}>
                <View style={[styles.doseField, { backgroundColor: colors.bg, borderColor: doseLocked ? colors.emLine : colors.border }]}>
                  {doseLocked && (
                    <Pressable
                      onPress={() => {
                        haptic('light');
                        setDoseLocked(false);
                        setDoseHint('change it once');
                      }}
                      accessibilityLabel="Dose locked from your vial. Tap to change it once."
                      style={styles.lockOverlay}
                      feel="none"
                    >
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.doseInput, { color: colors.white }]}>{f.amount}</Text>
                      <Icon name="lock" size={14} color={colors.em} />
                    </Pressable>
                  )}
                  <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    editable={!doseLocked}
                    maxLength={8}
                    value={f.amount}
                    onChangeText={(v) => {
                      setDoseHint('');
                      // A typed comma is the decimal point ("0,25" = 0.25), saved as a dot.
                      set('amount')(commaToDot(v));
                    }}
                    placeholder="0"
                    placeholderTextColor={colors.muted}
                    keyboardType="decimal-pad"
                    style={[styles.doseInput, { color: colors.white }]}
                  />
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.doseHint, { color: colors.mutedHi }]}>
                    {doseLocked ? 'Dose · from your vial · tap to change once' : `Dose${doseHint ? ` · ${doseHint}` : ''}`}
                  </Text>
                </View>
                <View style={[styles.unitGroup, { backgroundColor: colors.bg, borderColor: colors.border }]}>
                  {UNITS.map((u) => {
                    const active = f.unit === u;
                    return (
                      <Pressable
                        key={u}
                        onPress={() => !doseLocked && setF((p) => ({ ...p, unit: u }))}
                        hitSlop={4}
                        style={[styles.unitPill, active && { backgroundColor: neutral.colors.em }]}
                      >
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.unitText, { color: active ? inkOn(neutral.colors.em) : colors.mutedHi }]}>{u}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* The calculator's other door (the first is the More wheel):
                  the moment you need it is mid-log, wondering what to draw.
                  Injections only, since only they draw from a vial. */}
              {takesSite && !inFlow && (
                <Pressable
                  onPress={() => {
                    haptic('light');
                    closeNow();
                    router.push((fromVial ? '/more/calc?tab=vials' : '/more/calc') as never);
                  }}
                  hitSlop={8}
                  style={styles.calcLink}
                  accessibilityLabel={fromVial ? 'Open your vials' : 'Open vial math'}
                >
                  <Icon name="calc" size={12} color={colors.em} />
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.link, { color: colors.em, flexShrink: 1 }]}>
                    {fromVial ? `Units on the syringe? Open your ${f.peptide} vial` : 'Units on the syringe? Open vial math'}
                  </Text>
                </Pressable>
              )}

              {/* The vial this dose comes from */}
              {fromVial && (
                <View style={[styles.fromVial, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <VialGlyph vial={fromVial} height={44} />
                  <View style={{ flex: 1 }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.chipName, { color: colors.white }]}>Takes {drawCount === 1 ? '1 dose' : `${drawCount} doses`} from your {f.peptide} vial</Text>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.chipSub, { color: colors.mutedHi }]}>
                      draw to {vialDrawText(fromVial.ml * amountRatio(fromVial, f.amount, f.unit), fromVial.syringeId)} ·{' '}
                      {fromVial.opened ? 'in use' : 'opens a sealed spare'}
                    </Text>
                  </View>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.vialCount, { color: colors.white }]}>
                    {left(fromVial)} <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.mutedHi }}>→</Text> {Math.max(0, left(fromVial) - drawCount)}
                  </Text>
                </View>
              )}

              {/* Where — the route on one line, the site built in */}
              <View style={styles.kRow}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.mutedHi, flexShrink: 1 }]}>
                  {takesSite ? 'Where' : 'Route'} · {f.route}
                </Text>
                <Pressable onPress={() => setRouteOpen((o) => !o)} hitSlop={10}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.link, { color: colors.em }]}>{routeOpen ? 'Done' : 'Change route'}</Text>
                </Pressable>
              </View>
              {routeOpen && (
                <View style={styles.routeGrid}>
                  {ROUTES.slice(0, 8).map((r) => {
                    const active = f.route === r;
                    return (
                      <Pressable
                        key={r}
                        onPress={() => pickRoute(r)}
                        hitSlop={4}
                        style={[
                          styles.routePill,
                          { backgroundColor: active ? colors.emDim : colors.bg, borderColor: active ? colors.em : colors.border },
                        ]}
                      >
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.routeText, { color: active ? colors.white : colors.mutedHi }]}>{r}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}

              {takesSite && (
                <>
                  <View style={[styles.where, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Pressable
                      onPress={openFullMap}
                      accessibilityLabel="Open the full body map"
                      style={[styles.mapBox, { backgroundColor: colors.bg, borderColor: colors.border }]}
                    >
                      <BodyMap
                        view={miniView}
                        gender={gender}
                        sites={routeSites}
                        statuses={statuses}
                        selectedId={siteId ?? null}
                        height={150}
                      />
                      <Seg value={miniView} onChange={setMiniView} small />
                      <View style={[styles.expand, { backgroundColor: colors.sub, borderColor: colors.border }]}>
                        <Icon name="search" size={11} color={colors.mutedHi} />
                      </View>
                    </Pressable>
                    <View style={styles.siteList}>
                      {shortList.map((s) => {
                        const on = s.id === siteId;
                        const stat = statuses[s.id];
                        return (
                          <Pressable
                            key={s.id}
                            onPress={() => chooseSite(on ? undefined : s.id)}
                            style={[styles.siteRow, { backgroundColor: colors.bg, borderColor: on ? colors.white : colors.border }]}
                          >
                            <View style={[styles.siteDot, { backgroundColor: SITE_STATE_COLOR[stat.state] }]} />
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={[TYPE.rowTitle, { color: on ? colors.white : colors.text }]}>
                                {shortName(s)}
                              </Text>
                              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={[TYPE.rowSub, { color: colors.mutedHi, marginTop: 1 }]}>
                                {s.id === next?.id && (
                                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.nextTag, { color: allResting ? colors.amber : colors.em }]}>
                                    {allResting ? 'ALL RESTING · LONGEST RESTED · ' : 'NEXT · '}
                                  </Text>
                                )}
                                {siteLine(stat)}
                              </Text>
                            </View>
                          </Pressable>
                        );
                      })}
                      <Pressable onPress={openFullMap} style={[styles.fullRow, { borderColor: colors.border }]}>
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.fullText, { color: colors.text }]}>
                          Full body map <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.em }}>›</Text>
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                  <View style={styles.legend}>
                    {(['ready', 'resting', 'today', 'fresh', 'overused'] as const).map((st) => (
                      <View key={st} style={styles.legendItem}>
                        <View style={[styles.legendDot, { backgroundColor: SITE_STATE_COLOR[st] }]} />
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.legendText, { color: colors.mutedHi }]}>{SITE_STATE_LABEL[st].replace(' (30d)', '')}</Text>
                      </View>
                    ))}
                  </View>
                </>
              )}

              {/* When + note — folded until tapped */}
              <View style={styles.whenRow}>
                <Pressable
                  onPress={() => setWhenOpen((o) => !o)}
                  style={[styles.whenBtn, { backgroundColor: colors.card, borderColor: whenOpen ? colors.em : colors.border }]}
                >
                  <Icon name="clock" size={14} color={colors.em} />
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.whenText, { color: colors.text }]}>
                    {whenLabel} · <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.white }}>{time12}</Text>
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setNoteOpen((o) => !o)}
                  style={[styles.whenBtn, { backgroundColor: colors.card, borderColor: noteOpen ? colors.em : colors.border }]}
                >
                  <Icon name={f.notes.trim() ? 'edit' : 'plus'} size={14} color={colors.em} />
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.whenText, { color: colors.text }]}>
                    {f.notes.trim() ? 'Note added' : 'Add a note'}
                  </Text>
                </Pressable>
              </View>
              {whenOpen && (
                <View style={styles.dtRow}>
                  <View style={{ flex: 1 }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.label, { color: colors.mutedHi }]}>DATE</Text>
                    <DatePickerField value={f.date} onChange={setWhen('date')} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.label, { color: colors.mutedHi }]}>TIME</Text>
                    <TimePickerField value={f.time} onChange={setWhen('time')} />
                  </View>
                </View>
              )}
              {noteOpen && (
                <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  maxLength={1000}
                  value={f.notes}
                  onChangeText={set('notes')}
                  autoFocus
                  placeholder="Pre-workout, post-injury, batch ref…"
                  placeholderTextColor={colors.muted}
                  multiline
                  style={[
                    styles.notes,
                    { backgroundColor: colors.bg, borderColor: colors.border, color: colors.white },
                  ]}
                />
              )}

              {takesSite && site && (
                <Pressable onPress={() => chooseSite(undefined)} hitSlop={8} style={styles.skip}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.skipText, { color: colors.mutedHi }]}>No site this time</Text>
                </Pressable>
              )}

              {/* The Dose home's next lesson, last and quiet (Learn families B, 12-05) */}
              <FamilyLessonRow family="dose" onLeave={closeNow} style={{ marginTop: SPACE.md }} />
            </SheetScroll>
            {/* Save pinned under the scroll, like the lite loggers' footer (C1 #6): always in
                reach, and above the keyboard (the sheet shrinks, the scroll gives way). */}
            <View style={styles.footer}>
              <Btn
                kind="primary"
                size="xl"
                lines={1}
                onPress={save}
                disabled={!canSave}
                left={canSave ? <Icon name="check" size={15} color={onAccent} strokeWidth={3} /> : undefined}
                label={!f.peptide ? 'Pick a compound first' : !amountOk ? 'Enter a dose' : site ? `Save dose · ${shortName(site)}` : 'Save dose'}
              />
            </View>
            </View>
          )}
          </Pressable>
          </KeyboardRoom>
        </Pressable>
      </SheetKeyboard>
      </SheetRoot>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' }, // + colors.scrim where it renders (E9)
  sheet: { borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, borderWidth: 1, paddingHorizontal: SPACE.lg, paddingTop: SPACE.md, paddingBottom: 28 /* own geometry: scroll-end clearance */ },
  // Picker and map: a tall sheet so search stays pinned at the top and a long
  // list of compounds is visible above the keyboard (SheetKeyboard lifts it
  // clear).
  sheetTall: { height: '88%' },
  // The form: capped like LiteSheet (86%) and allowed to shrink, so with the keyboard up the
  // scroll gives way and the pinned Save stays on screen above it.
  sheetShrink: { flexShrink: 1 },
  formShown: { flexShrink: 1 },
  // Hidden form: out of the flow, same width as the sheet's content (inside its padding), invisible.
  formHidden: { position: 'absolute', top: 0, left: SPACE.lg, right: SPACE.lg, opacity: 0 },
  footer: { paddingTop: SPACE.sm },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACE.md },
  title: { ...TYPE.sheetTitle },
  subtitle: { fontSize: SIZE.sm, marginTop: 1, fontFamily: fonts.regular },
  closeX: { width: 40, height: 40, borderRadius: RADIUS.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pickerHeader: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, marginBottom: SPACE.lg },
  pickerBack: { width: 40, height: 44, borderRadius: RADIUS.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  searchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, minHeight: 44 },
  searchInput: { flex: 1, paddingVertical: SPACE.md, fontSize: SIZE.md, fontFamily: fonts.regular },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, paddingVertical: SPACE.md, marginBottom: SPACE.sm },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  rowName: { fontSize: SIZE.md, fontWeight: '700', fontFamily: fonts.bold },
  rowMeta: { fontSize: SIZE.xs, marginTop: 2, fontFamily: fonts.regular },
  rowDose: { fontSize: SIZE.sm, fontFamily: fonts.mono, fontWeight: '700' }, // a dose never shrinks: 11.5 goes up to 13
  sectionLabel: { ...TYPE.kicker, marginTop: SPACE.sm, marginBottom: SPACE.sm },
  empty: { padding: SPACE.xl, textAlign: 'center', fontSize: SIZE.sm, fontFamily: fonts.regular },
  chips: { gap: SPACE.sm, paddingRight: SPACE.xs },
  chip: { borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, minHeight: 44, justifyContent: 'center', maxWidth: 170 },
  chipSearch: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.sm },
  chipName: { fontSize: 12.5 /* own geometry: names in 3-up chips and 2-up preset tiles */, fontWeight: '700', fontFamily: fonts.bold },
  chipSub: { fontSize: 10, marginTop: 1, fontFamily: fonts.regular }, // own geometry: small label in 3-up chips and 2-up preset tiles
  doseRow: { flexDirection: 'row', gap: SPACE.sm, marginTop: SPACE.md },
  doseField: { flex: 1, borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm },
  doseInput: { fontSize: SIZE.xl, fontWeight: '700', paddingVertical: 2, fontFamily: fonts.mono, letterSpacing: -0.5 },
  doseHint: { fontSize: 10 /* own geometry: one line inside the dose field */, fontFamily: fonts.regular },
  unitGroup: { flexDirection: 'row', gap: 2, borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.xs },
  unitPill: { borderRadius: RADIUS.sm, paddingHorizontal: 8, justifyContent: 'center', minWidth: 30, alignItems: 'center' },
  unitText: { fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.bold },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: SPACE.md },
  // flexGrow: a lone tile (or the odd last one) fills the row, no dead half.
  presetTile: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, gap: 2 },
  presetDose: { fontSize: 20, fontWeight: '800', fontFamily: fonts.mono, letterSpacing: -0.5 }, // own geometry: dose in a 2-up tile, never shrinks
  // A View, not the old sideways ScrollView: it needs the row itself, or the
  // picks stack down the left edge (11-09). Tiles grow to fill each row.
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  chipFill: { flexGrow: 1, flexBasis: '30%', maxWidth: undefined },
  lockOverlay: { ...StyleSheet.absoluteFillObject, zIndex: 2, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingHorizontal: 14 /* own geometry: 14 lines the locked number up with the input's */ },
  fromVial: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, marginTop: SPACE.md },
  vialCount: { fontSize: SIZE.md, fontWeight: '700', fontFamily: fonts.mono },
  calcLink: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, alignSelf: 'flex-start', marginTop: SPACE.md },
  kRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: SPACE.lg, marginBottom: SPACE.sm },
  link: { fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.bold },
  routeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 /* own geometry: four 23.5% pills */, marginBottom: SPACE.sm },
  routePill: { width: '23.5%', borderWidth: 1, borderRadius: RADIUS.sm, paddingVertical: SPACE.md, alignItems: 'center' },
  routeText: { fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.bold },
  where: { flexDirection: 'row', gap: SPACE.md, borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.md },
  mapBox: { width: 108, borderWidth: 1, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', paddingTop: SPACE.sm, paddingBottom: SPACE.sm, gap: 4 },
  expand: { position: 'absolute', right: 5, top: 5, width: 22, height: 22, borderRadius: RADIUS.sm, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  flip: { flexDirection: 'row', gap: 2, borderWidth: 1, borderRadius: RADIUS.sm, padding: 2 },
  flipItem: { borderRadius: RADIUS.sm, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm },
  flipText: { fontSize: 10, fontWeight: '700', fontFamily: fonts.bold }, // own geometry: Front/Back switch inside the 108-wide mini map
  seg: { flexDirection: 'row', gap: SPACE.xs, borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.xs },
  segItem: { flex: 1, borderRadius: RADIUS.sm, paddingVertical: SPACE.md, alignItems: 'center', minHeight: 40, justifyContent: 'center' },
  segText: { fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold },
  siteList: { flex: 1, minWidth: 0, gap: SPACE.xs },
  siteRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.sm, minHeight: 44 },
  siteDot: { width: 9, height: 9, borderRadius: 4.5 },
  nextTag: { fontSize: 10, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 1 }, // own geometry: inline tag in the site list, the tightest row in the app
  fullRow: { borderWidth: 1, borderStyle: 'dashed', borderRadius: RADIUS.md, paddingVertical: SPACE.sm, alignItems: 'center', minHeight: 40, justifyContent: 'center' },
  fullText: { fontSize: 12, fontWeight: '700', fontFamily: fonts.bold }, // own geometry: last row of the site list, which keeps its sizes
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACE.md, rowGap: 4, marginTop: SPACE.sm },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  legendDot: { width: 7, height: 7, borderRadius: 3.5 },
  legendText: { fontSize: SIZE.xs, fontFamily: fonts.regular },
  bigMap: { borderWidth: 1, borderRadius: RADIUS.lg, marginTop: SPACE.md, paddingVertical: SPACE.sm, alignItems: 'center' },
  mapHint: { textAlign: 'center', marginTop: SPACE.md },
  pickCard: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.md, marginTop: SPACE.md },
  pill: { borderRadius: RADIUS.sm, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm },
  pillText: { fontSize: 10, fontWeight: '700', fontFamily: fonts.bold, color: '#000' }, // own geometry: status pill
  facts: { flexDirection: 'row', gap: SPACE.sm, marginTop: SPACE.md },
  fact: { flex: 1, borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.sm },
  factValue: { fontSize: SIZE.md, fontWeight: '700', fontFamily: fonts.mono },
  whenRow: { flexDirection: 'row', gap: SPACE.sm, marginTop: SPACE.lg },
  whenBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.sm, borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md, minHeight: 46 },
  whenText: { fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold },
  label: { ...TYPE.kicker, marginBottom: SPACE.sm, marginTop: SPACE.md },
  dtRow: { flexDirection: 'row', gap: SPACE.sm },
  notes: { borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.md, fontSize: SIZE.sm, minHeight: 56, textAlignVertical: 'top', fontFamily: fonts.regular, marginTop: SPACE.sm },
  saveBtn: { alignItems: 'center', justifyContent: 'center', borderRadius: RADIUS.lg, paddingVertical: SPACE.md, minHeight: 54, marginTop: SPACE.lg },
  saveText: { fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: -0.2 },
  skip: { alignItems: 'center', paddingTop: SPACE.md, paddingBottom: 2 },
  skipText: { fontSize: SIZE.sm, fontFamily: fonts.regular },
  doneWrap: { alignItems: 'center', paddingVertical: 32 /* own geometry: above the scale */, gap: SPACE.lg },
  confetti: { position: 'absolute', top: 60, left: '50%', width: 0, height: 0 },
  checkCircle: { width: 64, height: 64, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { fontSize: SIZE.lg, fontWeight: '800', letterSpacing: -0.4, fontFamily: fonts.extrabold },
  momentWrap: { alignSelf: 'stretch', gap: SPACE.md, marginTop: SPACE.sm },
  doneSub: { fontSize: SIZE.sm, fontWeight: '600', fontFamily: fonts.semibold },
});

/** Log Dose wears the dose colour (E20: the domain owns its colour), wherever it opens from. */
export function LogModal(props: React.ComponentProps<typeof LogModalInner>) {
  return (
    <PartScope part="dose">
      <LogModalInner {...props} />
    </PartScope>
  );
}
