// Log Dose modal — bottom sheet for recording an administration. Ported from
// the web build (App.jsx.txt:4888), reworked 10/10 to the Log Dose v2 mockup:
// recent compounds up top, the dose as last time, and the injection site built
// in — a small body map beside a short ranked list, already on the next site in
// the rotation. A normal log is open, glance, save.
import { QuadCard, QuadStay } from './home/QuadCard';
import Animated, { FadeIn } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { Ask, CompoundAbout, CompoundTile } from './home/DoseQuad';
import { DoseMath } from './home/DoseMath';
import { DoseOwn } from './home/DoseOwn';
import { FREE_CUSTOM_COMPOUND_LIMIT } from '../lib/limits';
import { useRevenueCat } from '../lib/RevenueCatContext';
import { COMMON_COMPOUNDS } from '../lib/compoundPlain';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Pressable } from './Pressable';
import { PartScope, useTheme } from '../lib/ThemeContext';
import { haptic } from '../lib/haptics';
import { MOTION } from '../lib/motion';
import { fonts, mixColor, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../lib/theme';
import { LIBRARY, ROUTES, type Compound } from '../lib/compounds';
import { useRouter } from 'expo-router';
import { goTab } from '../lib/navigation';
import { useVials } from '../lib/useVials';
import { flushPersistentWrites, usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { amountRatio, doseKey, dosesUsed, left, nextVial, sameCompound, shelfCompounds } from '../lib/vials';
import { VialGlyph } from './VialGlyph';
import { vialDrawText } from './SyringeBody';
import { searchCompounds } from '../lib/compoundSearch';
import { type CustomCompound, type Protocol, useDoses, useFoodSetup, useStack } from '../lib/AppDataContext';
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
import { useLogOpened, useSheetView } from '../lib/analytics';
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
  useLogOpened('dose');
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
  const [screen, setScreen] = useState<'form' | 'compounds' | 'map' | 'math'>('form');
  const [own, setOwn] = useState<string | null>(null); // the name they're adding as their own
  const { addCustomCompound } = useStack();
  const { isPro, presentPaywall, paywallVisible, welcomeVisible } = useRevenueCat();
  // In its own window (no Hand behind it) the card steps aside for the paywall: iOS drops a second
  // window opened over the first. It comes back once the paywall is gone, with everything typed.
  const [aside, setAside] = useState(false);
  const covered = paywallVisible || welcomeVisible;
  const toPaywall = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (toPaywall.current) clearTimeout(toPaywall.current); }, []);
  useEffect(() => {
    if (!aside || covered) return;
    const t = setTimeout(() => setAside(false), MODAL_HANDOFF_MS * 2);
    return () => clearTimeout(t);
  }, [aside, covered]);
  const [more, setMore] = useState(false);
  const [mapH, setMapH] = useState(226);
  const [mapOn, setMapOn] = useState(false); // the map is the heavy part: it draws once the card has landed
  useEffect(() => { const t = setTimeout(() => setMapOn(true), 330); return () => clearTimeout(t); }, []);
  const [search, setSearch] = useState('');
  const [routeOpen, setRouteOpen] = useState(false);
  const [whenOpen, setWhenOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  // The date and time open in place, low in the card: it scrolls them up into view.
  const moreScroll = useRef<Animated.ScrollView>(null);
  const moreAt = useRef(0); // where the extras were, for the way back from the body map
  const whenAt = useRef({ row: 0, fields: 0, time: 0 });
  const showWhen = (to: 'row' | 'fields' | 'time') => setTimeout(() => moreScroll.current?.scrollTo({ y: to === 'time' ? whenAt.current.fields + whenAt.current.time : whenAt.current[to], animated: true }), 80);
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
    const out: { key: string; compound: string; dose: string; unit: string; sub: string; locked: boolean; preset: boolean }[] = [];
    for (const c of shelfCompounds(vials)) {
      const v = nextVial(vials, c);
      if (!v) continue;
      out.push({ key: `v-${v.id}`, compound: c, dose: v.dose, unit: v.doseUnit, sub: `${v.blend ? 'whole blend' : 'vial'} · ${left(v)} left`, locked: v.locked, preset: false });
    }
    for (const p of calcPresets) {
      if (!p.compound || out.some((o) => sameCompound(o.compound, p.compound!))) continue;
      out.push({ key: `p-${p.name}`, compound: p.compound, dose: p.dose, unit: p.doseUnit, sub: '', locked: false, preset: true }); // the tile says nothing more (L2 D6)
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
  // Two spots on the small body: the suggested one (a "?") and the last one they used on that side.
  const spots = useMemo(() => {
    const at = (id: string) => statuses[id]?.last?.date ?? '';
    const used = routeSites.filter((x) => at(x.id) && x.id !== next?.id && (!next || x.view === next.view)).sort((x, y) => at(y.id).localeCompare(at(x.id)))[0];
    const ask = next ? routeSites.find((x) => x.id === next.id) : undefined;
    const picked = siteTouched && f.siteId ? routeSites.find((x) => x.id === f.siteId) : undefined;
    // A spot picked on the full map replaces the used one.
    const other = picked && picked.id !== ask?.id ? picked : used;
    return { ask: ask && (!picked || picked.view === ask.view) ? ask : undefined, other };
  }, [routeSites, statuses, next, siteTouched, f.siteId]);
  const [unitOpen, setUnitOpen] = useState(false);
  const [about, setAbout] = useState(false); // "What is it?"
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
    if (f.peptide && !out.some((o) => o.name === f.peptide)) out.unshift({ name: f.peptide, sub: '' }); // the outline already says it's picked (L2 D5)
    return out;
  }, [lastDoses, stackPicks, f.peptide]);

  // On the card: the compound it opened on first, then the rest, in an order that doesn't move under a tap.
  const lead = useRef((parsedPrefill as { peptide?: string }).peptide ?? '');
  const [picksW, setPicksW] = useState(0);
  const shownPicks = useMemo(() => {
    const first = quickPicks.find((q) => q.name === lead.current) ?? quickPicks.find((q) => q.name === f.peptide && !lastDoses.has(q.name) && !stackPicks.some((s) => s.compound === q.name));
    return first ? [first, ...quickPicks.filter((q) => q !== first)] : quickPicks;
  }, [quickPicks, f.peptide, lastDoses, stackPicks]);

  /** Pick a compound: the dose as last time, else as set in a stack. */
  const pickCompound = (name: string, added?: CustomCompound) => {
    haptic('light');
    // One they just added starts from what they just picked, never from an old one of the same name.
    const last = added ? undefined : lastDoses.get(name);
    const stack = added ? undefined : stackPicks.find((s) => s.compound === name);
    const m = stack?.dose ? parseDose(stack.dose) : null;
    const c = (added ?? allCompounds.find((x) => x.name === name)) as any; // one just added isn't in the list yet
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

  const fillPreset = (t: { compound: string; dose: string; unit: string; locked: boolean; preset: boolean }) => {
    haptic('light');
    const route = routeOf(t.compound) || 'SubQ';
    setF((p) => ({ ...p, peptide: t.compound, amount: t.dose, unit: t.unit, route }));
    setSiteTouched(false);
    setDoseLocked(t.locked);
    setDoseHint(t.preset ? 'your preset' : 'from your vial');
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

  // Nothing matched: add it as their own, in the card. Past the free limit it's the paywall, as in the
  // Library; closing it leaves the search as it was.
  const addAsOwn = () => {
    const name = search.trim();
    if (!name) return;
    Keyboard.dismiss();
    if (!isPro && customCompounds.length >= FREE_CUSTOM_COMPOUND_LIMIT) {
      if (above) presentPaywall();
      else {
        setAside(true);
        toPaywall.current = setTimeout(() => presentPaywall(), MODAL_HANDOFF_MS);
      }
      return;
    }
    setOwn(name);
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
  const time12 = (() => {
    const [h, m] = f.time.split(':').map(Number);
    if (isNaN(h) || isNaN(m)) return f.time;
    return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  })();

  const pick = mapPick ? INJECTION_SITES.find((s) => s.id === mapPick) : undefined;
  const pickStat = pick ? statuses[pick.id] : undefined;

  // The full body map: tap a dot, see its last use, use it.
  const mapView = (
            <View style={styles.end}>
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
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.pillText, { color: inkOn(SITE_STATE_COLOR[pickStat.state]) }]}>{SITE_STATE_LABEL[pickStat.state]}</Text>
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
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.mutedHi, fontFamily: fonts.regular }]}>{x.l}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ) : (
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.caption, styles.mapHint, { color: colors.mutedHi }]}>
                  Tap a dot to see when you last used it.
                </Text>
              )}
            </View>
  );
  const doneView = (
            <View style={styles.doneWrap}>
              <View style={styles.confetti} pointerEvents="none">
                <Sparkles count={20} duration={1800} colors={[colors.em, colors.emHi, colors.amber, colors.cyan]} />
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
  );
  // Everything else a dose can carry (route, time, note, vial math), behind the card's title.
  const moreView = (
    <View style={styles.end}>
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
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.mutedHi, fontFamily: fonts.regular }}> {t.unit}</Text>
                        </Text>
                        {!!t.sub && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.chipSub, { color: colors.mutedHi }]}>{t.sub}</Text>}
                      </Pressable>
                    );
                  })}
                </View>
              )}

              {/* The calculator's other door (the first is the More wheel):
                  the moment you need it is mid-log, wondering what to draw.
                  Injections only, since only they draw from a vial. */}
              {takesSite && !inFlow && (
                <Pressable
                  onPress={() => {
                    haptic('light');
                    if (!fromVial) {
                      Keyboard.dismiss();
                      setScreen('math');
                      return;
                    }
                    closeNow();
                    router.push('/more/calc?tab=vials' as never);
                  }}
                  hitSlop={8}
                  style={styles.calcLink}
                  accessibilityRole="button"
                  accessibilityLabel={fromVial ? 'Open your vials' : 'Open vial math'}
                >
                  <Icon name="calc" size={12} color={colors.em} />
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.link, { color: colors.em, flexShrink: 1 }]}>
                    {fromVial ? `Open ${f.peptide} vial` : 'Open vial math'}
                  </Text>
                </Pressable>
              )}

              {/* The vial this dose comes from */}
              {fromVial && (
                <View style={[styles.fromVial, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <VialGlyph vial={fromVial} height={44} />
                  <View style={{ flex: 1 }}>
                    {/* One line (C186): where it comes from and what to draw. "Opens a new vial" only when it's sealed. */}
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={2} style={[styles.chipName, { color: colors.ink }]}>
                      From your vial ·{' '}
                      <Text style={{ color: colors.mutedHi, fontFamily: fonts.regular }}>
                        Draw to {vialDrawText(fromVial.ml * amountRatio(fromVial, f.amount, f.unit), fromVial.syringeId)}
                        {fromVial.opened ? '' : ' · opens a new vial'}
                      </Text>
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
                                    {allResting ? 'Longest rested · ' : 'Next · '}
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
                </>
              )}

              {/* When + note — folded until tapped */}
              <View style={styles.whenRow} onLayout={(e) => { whenAt.current.row = e.nativeEvent.layout.y; }}>
                <Pressable
                  onPress={() => { if (!whenOpen) showWhen('row'); setWhenOpen((o) => !o); }}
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
                <View onLayout={(e) => { whenAt.current.fields = e.nativeEvent.layout.y; }}>
                  <View>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.label, { color: colors.mutedHi }]}>DATE</Text>
                    <DatePickerField value={f.date} onChange={setWhen('date')} inPlace onOpen={() => showWhen('fields')} />
                  </View>
                  <View onLayout={(e) => { whenAt.current.time = e.nativeEvent.layout.y; }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.label, { color: colors.mutedHi }]}>TIME</Text>
                    <TimePickerField value={f.time} onChange={setWhen('time')} inPlace onOpen={() => showWhen('time')} />
                  </View>
                </View>
              )}
              {noteOpen && (
                <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  maxLength={1000}
                  value={f.notes}
                  onChangeText={set('notes')}
                  autoFocus
                  placeholder="Batch, how it felt…"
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
    </View>
  );
  // The body is a close-up on the two spots (both always in the window), not a small whole figure.
  const gapY = spots.ask && spots.other ? Math.abs(spots.ask.y - spots.other.y) : 0;
  const bodyH = Math.max(230, Math.min(440, gapY > 0 ? ((mapH - 80) * 200) / gapY : 440));
  const spotY = ((spots.ask && spots.other ? (spots.ask.y + spots.other.y) / 2 : (spots.ask ?? spots.other)?.y) ?? 80) * (bodyH / 200);
  const bodyTop = bodyH <= mapH ? (mapH - bodyH) / 2 : -Math.max(0, Math.min(bodyH - mapH, spotY - mapH / 2));
  if (aside) return null;
  // One card for every view (QuadStay): a view swaps its inside, never the card, and a double tap that
  // opened a view can't also press what it lands on.
  const inside = () => {
  if (!done && screen !== 'map') {
    const of = (name: string) => allCompounds.find((x) => x.name === name) ?? ({ name, cat: '', cls: '', route: 'SubQ', custom: true } as unknown as Compound);
    if (screen === 'math') {
      return (
        <DoseMath
          compound={f.peptide}
          amount={f.amount}
          unit={f.unit}
          onBack={requestClose}
          onUse={(amount, unit) => {
            setF((p) => ({ ...p, amount: commaToDot(amount), unit }));
            setDoseHint('from vial math');
            setMore(false);
            setScreen('form');
          }}
        />
      );
    }
    if (own !== null) {
      return (
        <DoseOwn
          typed={own}
          units={UNITS}
          mine={customCompounds}
          onBack={(name) => {
            if (name) setSearch(name);
            setOwn(null);
          }}
          onAdd={(c) => {
            addCustomCompound(c);
            setOwn(null);
            pickCompound(c.name, c);
          }}
          onUse={(name) => {
            setOwn(null);
            pickCompound(name);
          }}
        />
      );
    }
    const picking = screen === 'compounds' || (!f.peptide && !quickPicks.length);
    if (picking) {
      // What are you logging? Vials to tap, the search under your thumb, the whole Library behind it.
      const mine = quickPicks.map((q) => q.name);
      // Yours first, all of them (your own compounds too), then the common ones up to eight.
      const yours = [...new Set([...mine, ...customCompounds.map((c) => c.name)])];
      const tiles = [...yours, ...COMMON_COMPOUNDS.filter((n) => !yours.includes(n))].slice(0, Math.max(8, yours.length));
      return (
        <QuadCard card="dose" title="What did you take?" view="compounds" onClose={requestClose}>
          <FocusBox style={[styles.searchBox, { flex: 0, minHeight: 48, borderRadius: RADIUS.lg, backgroundColor: colors.bg, borderColor: colors.border }]}>
            <Icon name="search" size={16} color={colors.mutedHi} />
            <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP} maxLength={80} value={search} onChangeText={setSearch} placeholder={`Search ${allCompounds.length} compounds`} placeholderTextColor={colors.muted} style={[styles.searchInput, { color: colors.ink }]} />
            {search ? <Pressable onPress={() => setSearch('')} accessibilityLabel="Clear search" hitSlop={12}><Icon name="x" size={14} color={colors.mutedHi} /></Pressable> : null}
          </FocusBox>
          {search.trim() ? (
            <View style={{ gap: SPACE.sm }}>
              {filtered.slice(0, 12).map((x) => <View key={x.id} style={{ flexDirection: 'row' }}><CompoundTile c={x as Compound} vial={nextVial(vials, x.name)} onPress={() => pickCompound(x.name)} /></View>)}
              {!filtered.length && !inFlow ? <Btn label={`Add "${search.trim()}"`} size="md" onPress={addAsOwn} left={<Icon name="plus" size={14} color={colors.ink} strokeWidth={2.6} />} /> : null}
            </View>
          ) : (
            tiles.flatMap((_, i) => (i % 2 ? [] : [i])).map((r) => (
              <View key={r} style={{ flexGrow: 1, flexDirection: 'row', gap: SPACE.sm }}>
                {tiles.slice(r, r + 2).map((n) => <CompoundTile key={n} big c={of(n)} vial={nextVial(vials, n)} on={f.peptide === n} onPress={() => pickCompound(n)} />)}
              </View>
            ))
          )}
        </QuadCard>
      );
    }
    if (about && f.peptide) {
      return (
        <QuadCard card="dose" title={f.peptide} view="about" onClose={() => setAbout(false)} footer={<Btn kind="primary" size="xl" label="Back to my dose" onPress={() => setAbout(false)} />}>
          <CompoundAbout c={of(f.peptide)} vial={nextVial(vials, f.peptide)} onMore={inFlow ? undefined : () => { closeNow(); setTimeout(() => goTab('/library', { compound: f.peptide }), MODAL_HANDOFF_MS); }} />
        </QuadCard>
      );
    }
    // What, how much, where. Route, time, note and vial math wait behind the title.
    const face = mixColor(colors.cardHi, colors.em, 0.06);
    return (
      <QuadCard card="dose" title={f.date === today ? 'Dose' : `Dose · ${whenLabel}`} view={more ? 'more' : 'form'} scrollRef={moreScroll} keepScroll={more ? moreAt : undefined} onTitle={() => { moreAt.current = 0; Keyboard.dismiss(); setUnitOpen(false); setMore((m) => !m); }} titleOpen={more} onClose={requestClose} footer={(
        // The button always says the next step.
        <Btn kind="primary" size="xl" lines={1} onPress={save} disabled={!canSave} left={canSave ? <Icon name="check" size={15} color={onAccent} strokeWidth={3} /> : undefined} label={!f.peptide ? 'Pick a compound' : !amountOk ? 'Type how much' : 'Log dose'} />
      )}>
        {more ? moreView : (
          <>
            <Ask q="What" right={f.peptide ? 'What is it?' : undefined} label={`What is ${f.peptide}?`} onRight={() => { haptic('light'); setAbout(true); }} />
            <View style={{ flexDirection: 'row', gap: SPACE.sm, marginTop: -SPACE.xs }}>
{shownPicks.length <= 2 ? shownPicks.map((q) => <CompoundTile key={q.name} c={of(q.name)} vial={nextVial(vials, q.name)} on={f.peptide === q.name} onPress={() => pickCompound(q.name)} />) : (
                // Three or more: they slide, the third one peeking so it's clear there's more.
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ gap: SPACE.sm }} onLayout={(e) => setPicksW(e.nativeEvent.layout.width)}>
                  {picksW > 0 ? shownPicks.map((q) => <View key={q.name} style={{ width: Math.round(picksW * 0.45), flexDirection: 'row' }}><CompoundTile c={of(q.name)} vial={nextVial(vials, q.name)} on={f.peptide === q.name} onPress={() => pickCompound(q.name)} /></View>) : <View style={{ height: 68 }} />}
                </ScrollView>
              )}
              <Pressable onPress={() => { setUnitOpen(false); setScreen('compounds'); }} accessibilityRole="button" accessibilityLabel="Another compound" style={{ width: 48, borderRadius: RADIUS.lg, borderWidth: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderColor: colors.border }}>
                <Icon name="plus" size={18} color={colors.text} strokeWidth={2.6} />
              </Pressable>
            </View>
            <Ask q="How much" right={amountOk ? doseHint || undefined : undefined} />
            <View style={{ zIndex: 5, marginTop: -SPACE.xs }}>
              {unitOpen ? <Pressable feel="none" accessibilityLabel="Close units" onPress={() => setUnitOpen(false)} style={{ position: 'absolute', left: -400, right: -400, top: -900, height: 2400 }}><View /></Pressable> : null}
              <View style={{ flexDirection: 'row', alignItems: 'stretch', height: 60, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, overflow: 'hidden' }}>
                <AppTextInput maxFontSizeMultiplier={TEXT_SCALE_CAP} editable={!doseLocked} maxLength={8} value={f.amount} onFocus={() => setUnitOpen(false)} onChangeText={(v) => { setDoseHint(''); set('amount')(commaToDot(v)); }} placeholder="0" placeholderTextColor={colors.muted} keyboardType="decimal-pad" accessibilityLabel="Dose" style={{ flex: 1, minWidth: 0, fontSize: SIZE.xxl, fontFamily: fonts.mono, color: colors.ink, paddingHorizontal: SPACE.lg, paddingVertical: 0 }} />
                {doseLocked ? <Pressable feel="none" onPress={() => { haptic('light'); setDoseLocked(false); setDoseHint('change it once'); }} accessibilityRole="button" accessibilityLabel={`${f.amount} ${f.unit}, locked from your vial. Tap to change it once`} style={StyleSheet.absoluteFill}><View /></Pressable> : null}
                {/* Tap to open, tap again (or anywhere else) to close with nothing changed. */}
                <Pressable disabled={doseLocked} onPress={() => { haptic('tick'); Keyboard.dismiss(); setUnitOpen((o) => !o); }} accessibilityRole="button" accessibilityLabel={`Unit, ${f.unit}. Change`} accessibilityState={{ expanded: unitOpen }} style={{ minWidth: 104, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.sm, paddingHorizontal: SPACE.md, borderLeftWidth: 1, borderLeftColor: colors.border, backgroundColor: unitOpen ? colors.emDim : 'transparent' }}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xl, fontFamily: fonts.bold, color: colors.em }}>{f.unit}</Text>
                  {doseLocked ? <Icon name="lock" size={14} color={colors.mutedHi} /> : <Svg width={12} height={9} viewBox="0 0 14 10" style={{ transform: [{ rotate: unitOpen ? '180deg' : '0deg' }] }}><Path d="M1.5 1h11a1 1 0 0 1 .8 1.6l-5.5 6.8a1 1 0 0 1-1.6 0L.7 2.6A1 1 0 0 1 1.5 1z" fill={colors.em} /></Svg>}
                </Pressable>
              </View>
              {unitOpen ? (
                // Over the map, so nothing under it moves.
                <Animated.View entering={FadeIn.duration(MOTION.duration.fast)} style={{ position: 'absolute', left: 0, right: 0, top: 64, flexDirection: 'row', gap: SPACE.xs, padding: SPACE.xs, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: colors.emLine, backgroundColor: colors.surface }}>
                  {UNITS.map((u) => {
                    const on = f.unit === u;
                    return (
                      <Pressable key={u} onPress={() => { haptic('tick'); setF((p) => ({ ...p, unit: u })); setUnitOpen(false); }} accessibilityRole="button" accessibilityLabel={u} accessibilityState={{ selected: on }} style={{ flex: 1, height: 44, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.em : 'transparent' }}>
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.bold, color: on ? inkOn(colors.em) : colors.text }}>{u}</Text>
                      </Pressable>
                    );
                  })}
                </Animated.View>
              ) : null}
            </View>
            {takesSite ? (
              <>
                <Ask q="Where" strong right={site ? shortName(site) : 'Pick a spot'} label={`Site: ${site ? shortName(site) : 'none'}. Open the full body map`} onRight={openFullMap} />
                <Pressable onPress={openFullMap} accessibilityLabel="Open the full body map" feel="dim" style={{ flex: 1, minHeight: 112, marginTop: -SPACE.sm, overflow: 'hidden' }} onLayout={(e) => setMapH(e.nativeEvent.layout.height)}>
                  <View style={{ position: 'absolute', alignSelf: 'center', top: bodyTop, height: bodyH, width: bodyH / 2 }}>
                    {mapOn ? (
                      <Animated.View entering={FadeIn.duration(160)} style={StyleSheet.absoluteFill}>
                        <BodyMap view={(spots.ask ?? spots.other ?? site)?.view ?? miniView} gender={gender} sites={[spots.other, spots.ask].filter((x) => !!x)} statuses={statuses} selectedId={siteId ?? null} height={bodyH} />
                        {[spots.other, spots.ask].map((x) => {
                          if (!x) return null;
                          const mate = x === spots.ask ? spots.other : spots.ask;
                          const u = bodyH / 200;
                          const asks = x === spots.ask && !(siteTouched && siteId === x.id);
                          const side = mate && Math.abs(x.x - mate.x) > 6 ? (x.x < mate.x ? -1 : 1) : x.x <= 50 ? -1 : 1;
                          // 48 square, pushed away from the other spot along the wider gap, so the two never share a tap.
                          const dx = mate ? (x.x - mate.x) * u : 99;
                          const dy = mate ? (x.y - mate.y) * u : 99;
                          const near = Math.abs(dx) < 48 && Math.abs(dy) < 48;
                          const push = (d: number) => (d > 0 ? -d / 2 : -48 - d / 2); // the box starts (or ends) half-way between them
                          const byX = Math.abs(dx) > Math.abs(dy);
                          const ox = near && byX ? push(dx) : -24;
                          const oy = near && !byX ? push(dy) : -24;
                          return (
                            <Pressable key={x.id} onPress={() => chooseSite(x.id)} accessibilityRole="button" accessibilityLabel={`${shortName(x)}${asks ? ', suggested' : ''}`} accessibilityState={{ selected: siteId === x.id }} style={{ position: 'absolute', left: x.x * u + ox, top: x.y * u + oy, width: 48, height: 48 }}>
                              {asks ? <Text maxFontSizeMultiplier={1} style={{ position: 'absolute', top: -oy - 15, ...(side < 0 ? { right: 48 + ox + 14 } : { left: -ox + 14 }), fontSize: SIZE.xxl, lineHeight: 30, fontFamily: fonts.extrabold, color: colors.em }}>?</Text> : <View />}
                            </Pressable>
                          );
                        })}
                      </Animated.View>
                    ) : null}
                  </View>
                  {bodyH > mapH ? (
                    <Svg pointerEvents="none" width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 10 100" style={StyleSheet.absoluteFill}>
                      <Defs>
                        <LinearGradient id="bodyT" x1="0" x2="0" y1="0" y2="1"><Stop offset="0" stopColor={face} stopOpacity={1} /><Stop offset="1" stopColor={face} stopOpacity={0} /></LinearGradient>
                        <LinearGradient id="bodyB" x1="0" x2="0" y1="0" y2="1"><Stop offset="0" stopColor={face} stopOpacity={0} /><Stop offset="1" stopColor={face} stopOpacity={1} /></LinearGradient>
                      </Defs>
                      <Rect x={0} y={0} width={10} height={18} fill="url(#bodyT)" />
                      <Rect x={0} y={82} width={10} height={18} fill="url(#bodyB)" />
                    </Svg>
                  ) : null}
                </Pressable>
              </>
            ) : null}
          </>
        )}
      </QuadCard>
    );
  }
  if (done) return <QuadCard card="dose" title="Logged" view="done" onClose={requestClose}><View style={{ flex: 1, justifyContent: 'center' }}>{doneView}</View></QuadCard>;
  return (
    <QuadCard key="map" card="dose" title="Where" view="map" onClose={requestClose} footer={(
      <Btn
        kind="primary"
        size="xl"
        lines={1}
        disabled={!mapPick}
        onPress={() => {
          if (!mapPick) return;
          chooseSite(mapPick);
          setScreen('form');
        }}
        label={mapPick ? 'Use this site' : 'Pick a spot on the map'}
      />
    )}>
      {mapView}
    </QuadCard>
  );
  };
  return <QuadStay card="dose" above={above} onClose={closeNow}>{inside()}</QuadStay>;
}

const styles = StyleSheet.create({
  searchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, minHeight: 44 },
  searchInput: { flex: 1, paddingVertical: SPACE.md, fontSize: SIZE.md, fontFamily: fonts.regular },
  chipName: { fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold },
  chipSub: { fontSize: SIZE.xs, marginTop: 1, fontFamily: fonts.regular },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm, marginBottom: SPACE.md },
  // flexGrow: a lone tile (or the odd last one) fills the row, no dead half.
  presetTile: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, gap: 2 },
  presetDose: { fontSize: SIZE.xl, fontWeight: '800', fontFamily: fonts.mono, letterSpacing: -0.5 }, // a dose never shrinks
  fromVial: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, marginTop: SPACE.md },
  vialCount: { fontSize: SIZE.md, fontWeight: '700', fontFamily: fonts.mono },
  calcLink: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, alignSelf: 'flex-start', minHeight: 44 },
  kRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: SPACE.lg, marginBottom: SPACE.sm },
  link: { fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.bold },
  routeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm, marginBottom: SPACE.sm },
  routePill: { width: '23%', borderWidth: 1, borderRadius: RADIUS.sm, paddingVertical: SPACE.md, alignItems: 'center' },
  routeText: { fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.bold },
  where: { flexDirection: 'row', gap: SPACE.md, borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.md },
  mapBox: { width: 108, borderWidth: 1, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', paddingTop: SPACE.sm, paddingBottom: SPACE.sm, gap: SPACE.xs },
  expand: { position: 'absolute', right: 5, top: 5, width: 22, height: 22, borderRadius: RADIUS.sm, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  flip: { flexDirection: 'row', gap: 2, borderWidth: 1, borderRadius: RADIUS.sm, padding: 2 },
  flipItem: { borderRadius: RADIUS.sm, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm },
  flipText: { fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.bold },
  seg: { flexDirection: 'row', gap: SPACE.xs, borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.xs },
  segItem: { flex: 1, borderRadius: RADIUS.sm, paddingVertical: SPACE.md, alignItems: 'center', minHeight: 40, justifyContent: 'center' },
  segText: { fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold },
  // Room under the last row, so the end of the list is clearly the end.
  end: { paddingBottom: SPACE.xl },
  siteList: { flex: 1, minWidth: 0, gap: SPACE.xs },
  siteRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.sm, minHeight: 44 },
  siteDot: { width: 9, height: 9, borderRadius: 4.5 },
  nextTag: { fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.bold },
  fullRow: { borderWidth: 1, borderStyle: 'dashed', borderRadius: RADIUS.md, paddingVertical: SPACE.sm, alignItems: 'center', minHeight: 40, justifyContent: 'center' },
  fullText: { fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold },
  bigMap: { borderWidth: 1, borderRadius: RADIUS.lg, marginTop: SPACE.md, paddingVertical: SPACE.sm, alignItems: 'center' },
  mapHint: { textAlign: 'center', marginTop: SPACE.md },
  pickCard: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.md, marginTop: SPACE.md },
  pill: { borderRadius: RADIUS.sm, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm },
  pillText: { fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.bold },
  facts: { flexDirection: 'row', gap: SPACE.sm, marginTop: SPACE.md },
  fact: { flex: 1, borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.sm },
  factValue: { fontSize: SIZE.md, fontWeight: '700', fontFamily: fonts.mono },
  whenRow: { flexDirection: 'row', gap: SPACE.sm, marginTop: SPACE.lg },
  whenBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.sm, borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md, minHeight: 46 },
  whenText: { fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold },
  label: { ...TYPE.kicker, marginBottom: SPACE.sm, marginTop: SPACE.md },
  notes: { borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.md, fontSize: SIZE.sm, minHeight: 56, textAlignVertical: 'top', fontFamily: fonts.regular, marginTop: SPACE.sm },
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
