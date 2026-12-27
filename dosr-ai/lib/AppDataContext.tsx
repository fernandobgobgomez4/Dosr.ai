// App-wide persisted data store — the React Native replacement for the state
// the web build's <App> component held (App.jsx.txt:18470+). Each screen reads
// what it needs via useAppData(); AsyncStorage persistence is handled by
// usePersistentState. New fields are added here as screens are ported.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { usePersistentState } from './storage';
import { SOCIAL_ENABLED } from './featureFlags';
import { useLocalUserId, scopedKey } from './localUserId';
import { localDateStr } from './dates';
import type { Dose } from './streak';
import type { SymptomEntry, CustomSymptom } from './symptoms';
import type { WeightEntry, LiftSession, CustomExercise, ProgressPhoto } from './lifts';
import type { MachineSetups } from './liftLoaders';
import { defaultPlan, withStarter, type GymPlan } from './gymPlan';
import { useProfile } from './profile';
import type { BloodworkDraw } from '../components/BloodworkUploadSheet';
import type { SiteLog } from './sites';
import { GOALS_DEFAULT, type FoodLog, type Goals, type Food } from './foods';
import type { Demographics } from './demographics';

// B2 #5: Social ships switched off, so its 4 lists stay in memory only — no
// AsyncStorage read + JSON.parse at launch. The data on disk is left alone.
const SOCIAL_STORAGE = { enabled: SOCIAL_ENABLED };

export type ProtocolItem = {
  compound: string;
  dose: string;
  freq: string | { type: string; [k: string]: any };
  startDate?: string | null;
  endDate?: string | null;
  titration?: string | null;
};

export type Protocol = {
  id: number;
  name: string;
  items: ProtocolItem[];
  startDate?: string;
  weeks?: number;
  goal?: string;
  [k: string]: any;
};

export type CustomCompound = {
  id: number;
  name: string;
  cat: string;
  cls: string;
  unit: string;
  route: string;
  custom: true;
  [k: string]: any;
};

// ── Social ──────────────────────────────────────────────────────────────────
export type SocialPost = {
  id: string;
  authorId: string; // "self" — the only author until a friend backend exists
  body?: string;
  image?: string; // legacy — kept for back-compat with rows written pre-0015
  images?: string[]; // multi-image posts (up to 5). Prefer this over `image`.
  attached?: string | null; // attached stack id (stringified Protocol.id) — pre-polish posts may still reference COMMUNITY_TEMPLATES ids and silently won't resolve
  likes: number;
  comments: number;
  time?: string;
  ts: number;
};

export type CommentReply = {
  id: string;
  body: string;
  time?: string;
  ts: number;
  likes: number;
  liked: boolean;
};

export type PostComment = {
  id: string;
  body: string;
  time?: string;
  ts: number;
  likes: number;
  liked: boolean;
  replies: CommentReply[];
};

// A direct-message in a friend thread (Social screen).
export type ChatMessage = {
  id: string;
  ts: number;
  fromSelf: boolean;
  body?: string;
  image?: string;
  reactions: string[];
  replyTo?: { id: string; body: string; fromSelf: boolean };
};

export type HomeSection = {
  id: string;
  l: string;
  sub: string;
  required: boolean;
  visible: boolean;
};

// The reorderable Home layout — matches the web build's HOME_SECTIONS_DEFAULT
// (App.jsx:16350). `required` sections always stay visible.
export const HOME_SECTIONS_DEFAULT: HomeSection[] = [
  { id: 'greeting',  l: 'Greeting & streak', sub: 'Time-of-day greeting and your streak count', required: true,  visible: true },
  { id: 'today',     l: "Today's doses",     sub: 'Pending and completed scheduled doses',      required: false, visible: true },
  { id: 'logbutton', l: 'Log dose button',   sub: 'Main action — opens the dose log sheet',     required: true,  visible: true },
  { id: 'glance',    l: 'At a glance',       sub: 'Pending doses tile',                         required: false, visible: true },
];

type AppDataAll = {
  doses: Dose[];
  setDoses: React.Dispatch<React.SetStateAction<Dose[]>>; // whole-array replace or a merge against the latest, for cloud hydration
  addDose: (d: Omit<Dose, 'id'> & { id?: number }) => void;
  removeDose: (id: number) => void;
  editDose: (id: number, patch: Partial<Dose>) => void;

  protocols: Protocol[];
  setProtocols: React.Dispatch<React.SetStateAction<Protocol[]>>; // whole-array replace or a merge against the latest, for cloud hydration
  addProtocol: (p: Omit<Protocol, 'id'> & { id?: number }) => void;
  removeProtocol: (id: number) => void;
  updateProtocol: (id: number, patch: Partial<Protocol>) => void;
  renameProtocol: (id: number, name: string) => void;
  duplicateProtocol: (id: number) => void;
  reorderProtocol: (id: number, direction: -1 | 1) => void;

  customCompounds: CustomCompound[];
  setCustomCompounds: React.Dispatch<React.SetStateAction<CustomCompound[]>>; // same
  addCustomCompound: (c: Omit<CustomCompound, 'id'> & { id?: number }) => void;
  removeCustomCompound: (id: number) => void;

  posts: SocialPost[];
  setPosts: (p: SocialPost[]) => void; // whole-array replace, for cloud hydration
  addPost: (p: Omit<SocialPost, 'ts'> & { ts?: number }) => void;
  removePost: (id: string) => void;
  postComments: Record<string, PostComment[]>;
  setPostComments: (c: Record<string, PostComment[]>) => void; // whole-record replace, for cloud hydration
  addComment: (postId: string, body: string) => void;
  toggleCommentLike: (postId: string, commentId: string) => void;
  addCommentReply: (postId: string, commentId: string, body: string) => void;
  toggleReplyLike: (postId: string, commentId: string, replyId: string) => void;

  symptomEntries: SymptomEntry[];
  setSymptomEntries: React.Dispatch<React.SetStateAction<SymptomEntry[]>>; // whole-array replace (cloud hydration) or a functional update
  addSymptomEntry: (e: SymptomEntry) => void;
  clearSymptomEntries: () => void;
  customSymptoms: CustomSymptom[];
  setCustomSymptoms: React.Dispatch<React.SetStateAction<CustomSymptom[]>>; // same
  addCustomSymptom: (c: CustomSymptom) => void;

  userName: string;
  setUserName: (n: string) => void;

  // Profile fields (web App.jsx held these as top-level state).
  username: string;
  setUsername: (v: string) => void;
  usernameLastChanged: number;
  setUsernameLastChanged: (v: number) => void;
  nickname: string;
  setNickname: (v: string) => void;
  bio: string;
  setBio: (v: string) => void;
  profilePic: string;
  setProfilePic: (v: string) => void;
  followersCount: number;
  setFollowersCount: (v: number) => void;
  followingCount: number;
  setFollowingCount: (v: number) => void;

  homeSections: HomeSection[];
  setHomeSections: (s: HomeSection[]) => void;

  // Gym Mode plan (lib/gymPlan.ts): split, weekdays, lifts per day. Synced to user_settings.gym_plan.
  gymPlan: GymPlan;
  setGymPlan: (v: GymPlan | ((prev: GymPlan) => GymPlan)) => void;

  // Progress (lifted from the Progress screen so cloud sync can observe them).
  weights: WeightEntry[];
  setWeights: React.Dispatch<React.SetStateAction<WeightEntry[]>>;
  // The lift log lives in its own slice (useLiftSessions, D24); the setter stays here (stable).
  setLiftSessions: React.Dispatch<React.SetStateAction<LiftSession[]>>;
  customExercises: CustomExercise[];
  setCustomExercises: React.Dispatch<React.SetStateAction<CustomExercise[]>>;
  // Per-machine memory for the Log a lift loaders: named settings (seat, feet…),
  // the user's loader override, stack step and Smith bar. Device-local for v1.
  machineSetups: MachineSetups;
  setMachineSetups: React.Dispatch<React.SetStateAction<MachineSetups>>;
  progressPhotos: ProgressPhoto[];
  setProgressPhotos: React.Dispatch<React.SetStateAction<ProgressPhoto[]>>;

  // Labs / bloodwork (lifted from the Labs screen for cloud sync).
  bloodworkDraws: BloodworkDraw[];
  setBloodworkDraws: React.Dispatch<React.SetStateAction<BloodworkDraw[]>>;

  // Injection sites (lifted from the Sites screen for cloud sync).
  siteLogs: SiteLog[];
  setSiteLogs: React.Dispatch<React.SetStateAction<SiteLog[]>>;
  restPeriods: Record<string, number>;
  setRestPeriods: React.Dispatch<React.SetStateAction<Record<string, number>>>;

  // Nutrition (lifted from the Food screen for cloud sync).
  // The food log lives in its own slice (useFoodLogs, D24); the setter stays here (stable).
  setNutritionLogs: React.Dispatch<React.SetStateAction<FoodLog[]>>;
  nutritionCustomFoods: Food[];
  setNutritionCustomFoods: React.Dispatch<React.SetStateAction<Food[]>>;
  nutritionGoals: Goals;
  setNutritionGoals: React.Dispatch<React.SetStateAction<Goals>>;
  // The water COUNT lives in its own slice (useWaterCount, D24): a glass of water used to re-render every
  // useAppData() reader. The setters stay here: they never change, so they cost no re-render.
  setWater: React.Dispatch<React.SetStateAction<number>>;
  setWaterDate: React.Dispatch<React.SetStateAction<string>>;
  foodFavorites: string[];
  setFoodFavorites: React.Dispatch<React.SetStateAction<string[]>>;

  // Demographics (body stats; shared across screens — lifted for cloud sync).
  demographics: Demographics | null;
  setDemographics: React.Dispatch<React.SetStateAction<Demographics | null>>;

  // App settings (units + mascot toggle; lifted for cloud sync). theme/accent
  // live in ThemeContext; homeSections is above.
  unitSystem: string;
  setUnitSystem: React.Dispatch<React.SetStateAction<string>>;
  mascotChatter: boolean;
  setMascotChatter: React.Dispatch<React.SetStateAction<boolean>>;

  // Social friends + DM threads (lifted for cloud sync).
  socialFriends: Set<string>;
  setSocialFriends: React.Dispatch<React.SetStateAction<Set<string>>>;
  socialThreads: Record<string, ChatMessage[]>;
  setSocialThreads: React.Dispatch<React.SetStateAction<Record<string, ChatMessage[]>>>;

  hydrated: boolean;
};

const AppDataContext = createContext<AppDataValue | null>(null);

// ── Slices (D24, B2 #1) ─────────────────────────────────────────────────────
// A slice is state that still lives (and hydrates, and syncs) in AppDataProvider, but reaches screens
// through its own small context, so a change to it wakes only the components that read it, not the
// ~95 that call useAppData(). One slice per branch, hottest first.
export type WaterCountValue = {
  water: number; // cups today (mirrors lib/water.ts's day for sync + streaks)
  waterDate: string; // local day-key the `water` count belongs to ('' = never set)
  setWater: React.Dispatch<React.SetStateAction<number>>;
  setWaterDate: React.Dispatch<React.SetStateAction<string>>;
};
const WaterCountContext = createContext<WaterCountValue | null>(null);
export type LiftSessionsValue = {
  liftSessions: LiftSession[];
  setLiftSessions: React.Dispatch<React.SetStateAction<LiftSession[]>>;
};
const LiftSessionsContext = createContext<LiftSessionsValue | null>(null);
export type FoodLogsValue = {
  nutritionLogs: FoodLog[];
  setNutritionLogs: React.Dispatch<React.SetStateAction<FoodLog[]>>;
};
const FoodLogsContext = createContext<FoodLogsValue | null>(null);
/** D33: what useNutrition needs besides the log: goals, custom foods, favourites, body stats. */
export type FoodSetupValue = Pick<
  AppDataAll,
  'nutritionGoals' | 'setNutritionGoals' | 'nutritionCustomFoods' | 'setNutritionCustomFoods' | 'foodFavorites' | 'setFoodFavorites' | 'demographics'
>;
const FoodSetupContext = createContext<FoodSetupValue | null>(null);
// D35: the dose, stack and body-log VALUES live only in their slices (useDoses, useStack, useBodyLogs), so
// a logged dose or weight no longer re-renders every useAppData() reader. Their setters stay here too.
type SlicedOut = 'doses' | 'siteLogs' | 'restPeriods' | 'protocols' | 'customCompounds' | 'bloodworkDraws' | 'weights' | 'symptomEntries' | 'progressPhotos';
type AppDataValue = Omit<AppDataAll, SlicedOut>;
// D34: the slices Home's cards read, so a dose only re-renders what shows doses, and so on.
export type DosesValue = Pick<
  AppDataAll,
  'doses' | 'setDoses' | 'addDose' | 'removeDose' | 'editDose' | 'siteLogs' | 'setSiteLogs' | 'restPeriods' | 'setRestPeriods'
>;
const DosesContext = createContext<DosesValue | null>(null);
export type StackValue = Pick<
  AppDataAll,
  'protocols' | 'setProtocols' | 'addProtocol' | 'removeProtocol' | 'updateProtocol' | 'customCompounds' | 'setCustomCompounds' | 'addCustomCompound' | 'bloodworkDraws' | 'setBloodworkDraws'
>;
const StackContext = createContext<StackValue | null>(null);
export type BodyLogsValue = Pick<
  AppDataAll,
  'weights' | 'setWeights' | 'symptomEntries' | 'setSymptomEntries' | 'addSymptomEntry' | 'progressPhotos' | 'setProgressPhotos'
>;
const BodyLogsContext = createContext<BodyLogsValue | null>(null);
export type GymSetupValue = Pick<
  AppDataAll,
  'gymPlan' | 'setGymPlan' | 'customExercises' | 'setCustomExercises' | 'machineSetups' | 'setMachineSetups'
>;
const GymSetupContext = createContext<GymSetupValue | null>(null);
export type PrefsValue = Pick<
  AppDataAll,
  'unitSystem' | 'setUnitSystem' | 'hydrated'
> & { dataOwner: string }; // the account whose lists these are ('' = the signed-out bucket), in step with `hydrated`
const PrefsContext = createContext<PrefsValue | null>(null);

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  // Every field below is namespaced per account — see lib/localUserId.ts and
  // lib/dataMigration.ts for why, and how pre-namespacing local data is
  // claimed for the right user on first launch after this shipped. `userId`
  // starts '' (not yet hydrated) so early renders key against the shared
  // `:_none` bucket; usePersistentState's dynamic-key support (see its own
  // hydratedKeyRef comment) re-hydrates cleanly once the real id resolves.
  const { userId, hydrated: userIdHydrated } = useLocalUserId();
  const k = useCallback((base: string) => scopedKey(base, userId), [userId]);

  const [doses, setDoses, dosesHydrated] = usePersistentState<Dose[]>(k('doses'), []);
  const [protocols, setProtocols, protocolsHydrated] = usePersistentState<Protocol[]>(
    k('protocols'),
    [],
  );
  const [customCompounds, setCustomCompounds, customCompoundsHydrated] = usePersistentState<
    CustomCompound[]
  >(k('customCompounds'), []);
  const [posts, setPosts, postsHydrated] = usePersistentState<SocialPost[]>(
    k('posts_v2'),
    [],
    SOCIAL_STORAGE,
  );
  const [postComments, setPostComments, postCommentsHydrated] = usePersistentState<
    Record<string, PostComment[]>
  >(k('comments_v2'), {}, SOCIAL_STORAGE);
  const [socialFriends, setSocialFriends, socialFriendsHydrated] = usePersistentState<Set<string>>(
    k('socialFriends'),
    new Set(),
    SOCIAL_STORAGE,
  );
  const [socialThreads, setSocialThreads, socialThreadsHydrated] = usePersistentState<
    Record<string, ChatMessage[]>
  >(k('socialThreads'), {}, SOCIAL_STORAGE);
  const [symptomEntries, setSymptomEntries, symptomEntriesHydrated] = usePersistentState<
    SymptomEntry[]
  >(k('symptomEntries'), []);
  const [customSymptoms, setCustomSymptoms, customSymptomsHydrated] = usePersistentState<
    CustomSymptom[]
  >(k('customSymptoms'), []);
  const [userName, setUserName, userNameHydrated] = usePersistentState<string>(k('userName'), '');
  const [username, setUsername, usernameHydrated] = usePersistentState<string>(k('username'), '');
  const [usernameLastChanged, setUsernameLastChanged, usernameLastChangedHydrated] = usePersistentState<number>(
    k('usernameLastChanged'),
    0,
  );
  const [nickname, setNickname, nicknameHydrated] = usePersistentState<string>(k('nickname'), '');
  const [bio, setBio, bioHydrated] = usePersistentState<string>(k('bio'), '');
  const [profilePic, setProfilePic, profilePicHydrated] = usePersistentState<string>(k('profilePic'), '');
  const [followersCount, setFollowersCount] = usePersistentState<number>(k('followersCount'), 0);
  const [followingCount, setFollowingCount] = usePersistentState<number>(k('followingCount'), 0);
  const [homeSections, setHomeSections, homeSectionsHydrated] = usePersistentState<HomeSection[]>(
    k('homeSections'),
    HOME_SECTIONS_DEFAULT,
  );
  // No split picked = the starter day (12-26). One place serves it, so every screen shows the same lifts; the
  // first edit or workout saves it, still marked as the starter.
  const [savedPlan, savePlan, gymPlanHydrated] = usePersistentState<GymPlan>(k('gymPlan'), defaultPlan());
  const [{ trainsAt, homeGear, level: levels }] = useProfile();
  const serve = useCallback((p: GymPlan) => withStarter(p, { trainsAt, gear: homeGear, level: levels?.lift }), [trainsAt, homeGear, levels?.lift]);
  const gymPlan = useMemo(() => serve(savedPlan), [serve, savedPlan]);
  const setGymPlan = useCallback(
    (v: GymPlan | ((prev: GymPlan) => GymPlan)) => savePlan((prev) => (typeof v === 'function' ? v(serve(prev)) : v)),
    [savePlan, serve],
  );
  const [weights, setWeights, weightsHydrated] = usePersistentState<WeightEntry[]>(k('weights_v2'), []);
  const [liftSessions, setLiftSessions, liftSessionsHydrated] = usePersistentState<LiftSession[]>(
    k('liftSessions_v2'),
    [],
  );
  const [customExercises, setCustomExercises, customExercisesHydrated] = usePersistentState<
    CustomExercise[]
  >(k('customExercises'), []);
  const [machineSetups, setMachineSetups, machineSetupsHydrated] = usePersistentState<MachineSetups>(
    k('machineSetups'),
    {},
  );
  const [progressPhotos, setProgressPhotos, progressPhotosHydrated] = usePersistentState<
    ProgressPhoto[]
  >(k('progressPhotos'), []);
  const [bloodworkDraws, setBloodworkDraws, bloodworkDrawsHydrated] = usePersistentState<
    BloodworkDraw[]
  >(k('bloodworkDraws'), []);
  const [siteLogs, setSiteLogs, siteLogsHydrated] = usePersistentState<SiteLog[]>(k('siteLogs'), []);
  const [restPeriods, setRestPeriods, restPeriodsHydrated] = usePersistentState<
    Record<string, number>
  >(k('siteRestPeriods'), {});
  const [nutritionLogs, setNutritionLogs, nutritionLogsHydrated] = usePersistentState<FoodLog[]>(
    k('nutritionLogs'),
    [],
  );
  const [nutritionCustomFoods, setNutritionCustomFoods, nutritionCustomFoodsHydrated] =
    usePersistentState<Food[]>(k('nutritionCustomFoods'), []);
  const [nutritionGoals, setNutritionGoals, nutritionGoalsHydrated] = usePersistentState<Goals>(
    k('nutritionGoals'),
    GOALS_DEFAULT,
  );
  // ── Water: a single daily counter that resets at LOCAL midnight ─────────────
  // Deliberately NOT per-day history (no water log per date) — this is the
  // minimum needed to stop the counter accumulating forever. `waterDate` is the
  // local day-key the stored count belongs to; any read or write on a different
  // day starts over at 0.
  const [waterRaw, setWaterRaw, waterHydrated] = usePersistentState<number>(k('water'), 0);
  const [waterDate, setWaterDate, waterDateHydrated] = usePersistentState<string>(k('waterDate'), '');

  // Read side: a count from an earlier day reads as 0 immediately, without
  // waiting for the normalizing effect below to commit.
  const water = waterDate === localDateStr() ? waterRaw : 0;

  // Keep the day-key readable from inside the setState updater without making
  // setWater's identity depend on it (it would re-create on every day change).
  const waterDateRef = useRef(waterDate);
  useEffect(() => {
    waterDateRef.current = waterDate;
  }, [waterDate]);

  // Normalize storage once hydrated so the stale count doesn't linger on disk
  // (and so the cloud push mirrors the reset rather than yesterday's number).
  useEffect(() => {
    if (!waterHydrated || !waterDateHydrated) return;
    const today = localDateStr();
    if (waterDate === today) return;
    waterDateRef.current = today;
    setWaterDate(today);
    if (waterRaw !== 0) setWaterRaw(0);
  }, [waterHydrated, waterDateHydrated, waterDate, waterRaw, setWaterDate, setWaterRaw]);

  const setWater = useCallback<React.Dispatch<React.SetStateAction<number>>>(
    (action) => {
      const today = localDateStr();
      // Rolled over since the stored count was written (incl. the first-ever
      // write, where waterDate is ''): the increment applies to a fresh 0.
      const rolled = waterDateRef.current !== today;
      if (rolled) {
        waterDateRef.current = today;
        setWaterDate(today);
      }
      setWaterRaw((prev) => {
        const base = rolled ? 0 : prev;
        return typeof action === 'function' ? (action as (p: number) => number)(base) : action;
      });
    },
    [setWaterRaw, setWaterDate],
  );
  const [foodFavorites, setFoodFavorites, foodFavoritesHydrated] = usePersistentState<string[]>(
    k('foodFavorites'),
    [],
  );
  const [demographics, setDemographics, demographicsHydrated] = usePersistentState<
    Demographics | null
  >(k('demographics'), null);
  const [unitSystem, setUnitSystem, unitSystemHydrated] = usePersistentState<string>(
    k('unitSystem'),
    'imperial',
  );
  const [mascotChatter, setMascotChatter, mascotChatterHydrated] = usePersistentState<boolean>(
    k('mascotChatter'),
    true,
  );

  // The name, photo and Home layout too: sync compares them with what's saved (lib/syncMarks.ts), and a
  // value still loading would read as one they just changed.
  const profileHydrated =
    userNameHydrated && usernameHydrated && usernameLastChangedHydrated && nicknameHydrated && bioHydrated && profilePicHydrated && homeSectionsHydrated;

  // ── Dose actions ───────────────────────────────────────────────────────────
  // TODO: the web addDose also fired streak-milestone celebrations + mascot
  // reactions (App.jsx.txt:18559). Keep this pure; trigger celebrations from
  // the calling screen via useCelebrate() / useMascot().
  const addDose = useCallback(
    (d: Omit<Dose, 'id'> & { id?: number }) => {
      setDoses((prev) => [...prev, { ...d, id: d.id ?? Date.now() }]);
    },
    [setDoses],
  );
  const removeDose = useCallback(
    (id: number) => setDoses((prev) => prev.filter((x) => x.id !== id)),
    [setDoses],
  );
  const editDose = useCallback(
    (id: number, patch: Partial<Dose>) =>
      setDoses((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x))),
    [setDoses],
  );

  // ── Protocol actions ───────────────────────────────────────────────────────
  const addProtocol = useCallback(
    (p: Omit<Protocol, 'id'> & { id?: number }) => {
      // `p` is a full Protocol minus id; the index signature on Protocol makes
      // Omit drop the required props from inference, so assert the known shape.
      setProtocols((prev) => [...prev, { ...p, id: p.id ?? Date.now() } as Protocol]);
    },
    [setProtocols],
  );
  const removeProtocol = useCallback(
    (id: number) => setProtocols((prev) => prev.filter((x) => x.id !== id)),
    [setProtocols],
  );
  const updateProtocol = useCallback(
    (id: number, patch: Partial<Protocol>) =>
      setProtocols((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x))),
    [setProtocols],
  );
  const renameProtocol = useCallback(
    (id: number, name: string) =>
      setProtocols((prev) => prev.map((x) => (x.id === id ? { ...x, name } : x))),
    [setProtocols],
  );
  const duplicateProtocol = useCallback(
    (id: number) => {
      setProtocols((prev) => {
        const src = prev.find((x) => x.id === id);
        if (!src) return prev;
        return [...prev, { ...src, id: Date.now(), name: `${src.name} copy` }];
      });
    },
    [setProtocols],
  );
  const reorderProtocol = useCallback(
    (id: number, direction: -1 | 1) => {
      setProtocols((prev) => {
        const idx = prev.findIndex((x) => x.id === id);
        const next = idx + direction;
        if (idx < 0 || next < 0 || next >= prev.length) return prev;
        const copy = [...prev];
        [copy[idx], copy[next]] = [copy[next], copy[idx]];
        return copy;
      });
    },
    [setProtocols],
  );

  const addCustomCompound = useCallback(
    (c: Omit<CustomCompound, 'id'> & { id?: number }) => {
      // Same index-signature caveat as addProtocol — assert the resolved shape.
      setCustomCompounds((prev) => [
        ...prev,
        { ...c, id: c.id ?? Date.now(), custom: true } as CustomCompound,
      ]);
    },
    [setCustomCompounds],
  );
  const removeCustomCompound = useCallback(
    (id: number) => setCustomCompounds((prev) => prev.filter((x) => x.id !== id)),
    [setCustomCompounds],
  );

  // ── Social actions ─────────────────────────────────────────────────────────
  const rid = (prefix: string) =>
    `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const addPost = useCallback(
    (p: Omit<SocialPost, 'ts'> & { ts?: number }) => {
      setPosts((prev) => [{ ...p, ts: p.ts ?? Date.now() }, ...prev]);
    },
    [setPosts],
  );
  const removePost = useCallback(
    (id: string) => {
      setPosts((prev) => prev.filter((x) => x.id !== id));
      setPostComments((prev) => {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
    },
    [setPosts, setPostComments],
  );
  const addComment = useCallback(
    (postId: string, body: string) => {
      setPostComments((prev) => ({
        ...prev,
        [postId]: [
          ...(prev[postId] || []),
          { id: rid('cm'), body, time: 'now', ts: Date.now(), likes: 0, liked: false, replies: [] },
        ],
      }));
    },
    [setPostComments],
  );
  const toggleCommentLike = useCallback(
    (postId: string, commentId: string) => {
      setPostComments((prev) => ({
        ...prev,
        [postId]: (prev[postId] || []).map((c) =>
          c.id === commentId
            ? { ...c, liked: !c.liked, likes: c.likes + (c.liked ? -1 : 1) }
            : c,
        ),
      }));
    },
    [setPostComments],
  );
  const addCommentReply = useCallback(
    (postId: string, commentId: string, body: string) => {
      setPostComments((prev) => ({
        ...prev,
        [postId]: (prev[postId] || []).map((c) =>
          c.id === commentId
            ? {
                ...c,
                replies: [
                  ...(c.replies || []),
                  { id: rid('rp'), body, time: 'now', ts: Date.now(), likes: 0, liked: false },
                ],
              }
            : c,
        ),
      }));
    },
    [setPostComments],
  );
  const toggleReplyLike = useCallback(
    (postId: string, commentId: string, replyId: string) => {
      setPostComments((prev) => ({
        ...prev,
        [postId]: (prev[postId] || []).map((c) =>
          c.id === commentId
            ? {
                ...c,
                replies: (c.replies || []).map((r) =>
                  r.id === replyId
                    ? { ...r, liked: !r.liked, likes: r.likes + (r.liked ? -1 : 1) }
                    : r,
                ),
              }
            : c,
        ),
      }));
    },
    [setPostComments],
  );

  const addSymptomEntry = useCallback(
    (e: SymptomEntry) => setSymptomEntries((prev) => [...prev, e]),
    [setSymptomEntries],
  );
  const clearSymptomEntries = useCallback(() => setSymptomEntries([]), [setSymptomEntries]);
  const addCustomSymptom = useCallback(
    (c: CustomSymptom) => setCustomSymptoms((prev) => [...prev, c]),
    [setCustomSymptoms],
  );

  const value = useMemo<AppDataValue>(
    () => ({
      setDoses,
      addDose,
      removeDose,
      editDose,
      setProtocols,
      addProtocol,
      removeProtocol,
      updateProtocol,
      renameProtocol,
      duplicateProtocol,
      reorderProtocol,
      setCustomCompounds,
      addCustomCompound,
      removeCustomCompound,
      posts,
      setPosts,
      addPost,
      removePost,
      postComments,
      setPostComments,
      addComment,
      toggleCommentLike,
      addCommentReply,
      toggleReplyLike,
      setSymptomEntries,
      addSymptomEntry,
      clearSymptomEntries,
      customSymptoms,
      setCustomSymptoms,
      addCustomSymptom,
      userName,
      setUserName,
      username,
      setUsername,
      usernameLastChanged,
      setUsernameLastChanged,
      nickname,
      setNickname,
      bio,
      setBio,
      profilePic,
      setProfilePic,
      followersCount,
      setFollowersCount,
      followingCount,
      setFollowingCount,
      homeSections,
      setHomeSections,
      gymPlan,
      setGymPlan,
      setWeights,
      setLiftSessions,
      customExercises,
      setCustomExercises,
      machineSetups,
      setMachineSetups,
      setProgressPhotos,
      setBloodworkDraws,
      setSiteLogs,
      setRestPeriods,
      setNutritionLogs,
      nutritionCustomFoods,
      setNutritionCustomFoods,
      nutritionGoals,
      setNutritionGoals,
      setWater,
      setWaterDate,
      foodFavorites,
      setFoodFavorites,
      demographics,
      setDemographics,
      unitSystem,
      setUnitSystem,
      mascotChatter,
      setMascotChatter,
      socialFriends,
      setSocialFriends,
      socialThreads,
      setSocialThreads,
      hydrated:
        userIdHydrated &&
        dosesHydrated &&
        protocolsHydrated &&
        customCompoundsHydrated &&
        symptomEntriesHydrated &&
        customSymptomsHydrated &&
        postsHydrated &&
        postCommentsHydrated &&
        weightsHydrated &&
        liftSessionsHydrated &&
        customExercisesHydrated &&
        machineSetupsHydrated &&
        progressPhotosHydrated &&
        bloodworkDrawsHydrated &&
        siteLogsHydrated &&
        restPeriodsHydrated &&
        nutritionLogsHydrated &&
        nutritionCustomFoodsHydrated &&
        nutritionGoalsHydrated &&
        waterHydrated &&
        waterDateHydrated &&
        foodFavoritesHydrated &&
        demographicsHydrated &&
        unitSystemHydrated &&
        mascotChatterHydrated &&
        socialFriendsHydrated &&
        socialThreadsHydrated &&
        gymPlanHydrated &&
        profileHydrated,
    }),
    [
      userIdHydrated,
      setDoses,
      addDose,
      removeDose,
      editDose,
      setProtocols,
      addProtocol,
      removeProtocol,
      updateProtocol,
      renameProtocol,
      duplicateProtocol,
      reorderProtocol,
      setCustomCompounds,
      addCustomCompound,
      removeCustomCompound,
      posts,
      setPosts,
      addPost,
      removePost,
      postComments,
      setPostComments,
      addComment,
      toggleCommentLike,
      addCommentReply,
      toggleReplyLike,
      setSymptomEntries,
      addSymptomEntry,
      clearSymptomEntries,
      customSymptoms,
      setCustomSymptoms,
      addCustomSymptom,
      userName,
      setUserName,
      username,
      setUsername,
      usernameLastChanged,
      setUsernameLastChanged,
      nickname,
      setNickname,
      bio,
      setBio,
      profilePic,
      setProfilePic,
      followersCount,
      setFollowersCount,
      followingCount,
      setFollowingCount,
      homeSections,
      setHomeSections,
      gymPlan,
      setGymPlan,
      setWeights,
      setLiftSessions,
      customExercises,
      setCustomExercises,
      machineSetups,
      setMachineSetups,
      setProgressPhotos,
      setBloodworkDraws,
      setSiteLogs,
      setRestPeriods,
      setNutritionLogs,
      nutritionCustomFoods,
      setNutritionCustomFoods,
      nutritionGoals,
      setNutritionGoals,
      setWater,
      setWaterDate,
      foodFavorites,
      setFoodFavorites,
      demographics,
      setDemographics,
      unitSystem,
      setUnitSystem,
      mascotChatter,
      setMascotChatter,
      socialFriends,
      setSocialFriends,
      socialThreads,
      setSocialThreads,
      dosesHydrated,
      protocolsHydrated,
      customCompoundsHydrated,
      symptomEntriesHydrated,
      customSymptomsHydrated,
      postsHydrated,
      postCommentsHydrated,
      weightsHydrated,
      liftSessionsHydrated,
      customExercisesHydrated,
      machineSetupsHydrated,
      progressPhotosHydrated,
      bloodworkDrawsHydrated,
      siteLogsHydrated,
      restPeriodsHydrated,
      nutritionLogsHydrated,
      nutritionCustomFoodsHydrated,
      nutritionGoalsHydrated,
      waterHydrated,
      waterDateHydrated,
      foodFavoritesHydrated,
      demographicsHydrated,
      unitSystemHydrated,
      mascotChatterHydrated,
      socialFriendsHydrated,
      socialThreadsHydrated,
      gymPlanHydrated,
      profileHydrated,
    ],
  );

  const waterValue = useMemo<WaterCountValue>(() => ({ water, waterDate, setWater, setWaterDate }), [water, waterDate, setWater, setWaterDate]);
  const liftsValue = useMemo<LiftSessionsValue>(() => ({ liftSessions, setLiftSessions }), [liftSessions, setLiftSessions]);
  const foodValue = useMemo<FoodLogsValue>(() => ({ nutritionLogs, setNutritionLogs }), [nutritionLogs, setNutritionLogs]);
  const foodSetupValue = useMemo<FoodSetupValue>(
    () => ({ nutritionGoals, setNutritionGoals, nutritionCustomFoods, setNutritionCustomFoods, foodFavorites, setFoodFavorites, demographics }),
    [nutritionGoals, setNutritionGoals, nutritionCustomFoods, setNutritionCustomFoods, foodFavorites, setFoodFavorites, demographics],
  );

  const dosesValue = useMemo<DosesValue>(() => ({ doses, setDoses, addDose, removeDose, editDose, siteLogs, setSiteLogs, restPeriods, setRestPeriods }), [doses, setDoses, addDose, removeDose, editDose, siteLogs, setSiteLogs, restPeriods, setRestPeriods]);
  const stackValue = useMemo<StackValue>(() => ({ protocols, setProtocols, addProtocol, removeProtocol, updateProtocol, customCompounds, setCustomCompounds, addCustomCompound, bloodworkDraws, setBloodworkDraws }), [protocols, setProtocols, addProtocol, removeProtocol, updateProtocol, customCompounds, setCustomCompounds, addCustomCompound, bloodworkDraws, setBloodworkDraws]);
  const bodyLogsValue = useMemo<BodyLogsValue>(() => ({ weights, setWeights, symptomEntries, setSymptomEntries, addSymptomEntry, progressPhotos, setProgressPhotos }), [weights, setWeights, symptomEntries, setSymptomEntries, addSymptomEntry, progressPhotos, setProgressPhotos]);
  const gymSetupValue = useMemo<GymSetupValue>(() => ({ gymPlan, setGymPlan, customExercises, setCustomExercises, machineSetups, setMachineSetups }), [gymPlan, setGymPlan, customExercises, setCustomExercises, machineSetups, setMachineSetups]);
  const dataReady = value.hydrated;
  const prefsValue = useMemo<PrefsValue>(() => ({ unitSystem, setUnitSystem, hydrated: dataReady, dataOwner: userId }), [unitSystem, setUnitSystem, dataReady, userId]);

  return (
    <AppDataContext.Provider value={value}>
      <WaterCountContext.Provider value={waterValue}>
        <LiftSessionsContext.Provider value={liftsValue}>
          <FoodLogsContext.Provider value={foodValue}>
            <FoodSetupContext.Provider value={foodSetupValue}>
              <DosesContext.Provider value={dosesValue}>
                <StackContext.Provider value={stackValue}>
                  <BodyLogsContext.Provider value={bodyLogsValue}>
                    <GymSetupContext.Provider value={gymSetupValue}>
                      <PrefsContext.Provider value={prefsValue}>
                {children}
                      </PrefsContext.Provider>
                    </GymSetupContext.Provider>
                  </BodyLogsContext.Provider>
                </StackContext.Provider>
              </DosesContext.Provider>
            </FoodSetupContext.Provider>
          </FoodLogsContext.Provider>
        </LiftSessionsContext.Provider>
      </WaterCountContext.Provider>
    </AppDataContext.Provider>
  );
}

/** The water slice: today's cup count and its day-key. Only its readers re-render on a glass. */
export function useWaterCount() {
  const ctx = useContext(WaterCountContext);
  if (!ctx) throw new Error('useWaterCount must be used within <AppDataProvider>');
  return ctx;
}

/** The lift slice: every logged lift session. Only its readers re-render when a set is logged. */
export function useLiftSessions() {
  const ctx = useContext(LiftSessionsContext);
  if (!ctx) throw new Error('useLiftSessions must be used within <AppDataProvider>');
  return ctx;
}

/** The food slice: every logged meal. Only its readers re-render when food is logged. */
export function useFoodLogs() {
  const ctx = useContext(FoodLogsContext);
  if (!ctx) throw new Error('useFoodLogs must be used within <AppDataProvider>');
  return ctx;
}

/**
 * The food-setup slice (D33): goals, custom foods, favourites and body stats, for useNutrition and the
 * food sheets, useKitchen and useWater. The same fields stay on useAppData. With those hooks on slices,
 * the Food screen re-renders only for food logs, this setup, lift sessions and the water count, not for
 * a dose, a weight or a settings change. Screens that still call useAppData themselves (Home) don't gain.
 */
export function useFoodSetup() {
  const ctx = useContext(FoodSetupContext);
  if (!ctx) throw new Error('useFoodSetup must be used within <AppDataProvider>');
  return ctx;
}

/** The dose slice (D34): logged doses, injection sites and site rest. Only its readers re-render when a dose is logged. */
export function useDoses() {
  const ctx = useContext(DosesContext);
  if (!ctx) throw new Error('useDoses must be used within <AppDataProvider>');
  return ctx;
}

/** The stack slice (D34): protocols, custom compounds and blood work. */
export function useStack() {
  const ctx = useContext(StackContext);
  if (!ctx) throw new Error('useStack must be used within <AppDataProvider>');
  return ctx;
}

/** The body slice (D34): weigh-ins, symptom check-ins and progress photos. */
export function useBodyLogs() {
  const ctx = useContext(BodyLogsContext);
  if (!ctx) throw new Error('useBodyLogs must be used within <AppDataProvider>');
  return ctx;
}

/** The gym-setup slice (D34): the Gym Mode plan, custom lifts and machine settings. */
export function useGymSetup() {
  const ctx = useContext(GymSetupContext);
  if (!ctx) throw new Error('useGymSetup must be used within <AppDataProvider>');
  return ctx;
}

/** The prefs slice (D34): units and the data-ready flag. Changes almost never. */
export function usePrefs() {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error('usePrefs must be used within <AppDataProvider>');
  return ctx;
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used within <AppDataProvider>');
  return ctx;
}
