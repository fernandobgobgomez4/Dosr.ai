// App-wide persisted data store — the React Native replacement for the state
// the web build's <App> component held (App.jsx.txt:18470+). Each screen reads
// what it needs via useAppData(); AsyncStorage persistence is handled by
// usePersistentState. New fields are added here as screens are ported.
import React, { createContext, useCallback, useContext, useMemo } from 'react';
import { usePersistentState } from './storage';
import type { Dose } from './streak';

export type ProtocolItem = {
  compound: string;
  dose: string;
  freq: string | { type: string; [k: string]: any };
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

type AppDataValue = {
  doses: Dose[];
  addDose: (d: Omit<Dose, 'id'> & { id?: number }) => void;
  removeDose: (id: number) => void;
  editDose: (id: number, patch: Partial<Dose>) => void;

  protocols: Protocol[];
  addProtocol: (p: Omit<Protocol, 'id'> & { id?: number }) => void;
  removeProtocol: (id: number) => void;
  updateProtocol: (id: number, patch: Partial<Protocol>) => void;
  renameProtocol: (id: number, name: string) => void;
  duplicateProtocol: (id: number) => void;
  reorderProtocol: (id: number, direction: -1 | 1) => void;

  customCompounds: CustomCompound[];
  addCustomCompound: (c: Omit<CustomCompound, 'id'> & { id?: number }) => void;

  userName: string;
  setUserName: (n: string) => void;

  homeSections: HomeSection[];
  setHomeSections: (s: HomeSection[]) => void;

  hydrated: boolean;
};

const AppDataContext = createContext<AppDataValue | null>(null);

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [doses, setDoses, dosesHydrated] = usePersistentState<Dose[]>('doses', []);
  const [protocols, setProtocols, protocolsHydrated] = usePersistentState<Protocol[]>(
    'protocols',
    [],
  );
  const [customCompounds, setCustomCompounds] = usePersistentState<CustomCompound[]>(
    'customCompounds',
    [],
  );
  const [userName, setUserName] = usePersistentState<string>('userName', '');
  const [homeSections, setHomeSections] = usePersistentState<HomeSection[]>(
    'homeSections',
    HOME_SECTIONS_DEFAULT,
  );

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
      setProtocols((prev) => [...prev, { ...p, id: p.id ?? Date.now() }]);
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
      setCustomCompounds((prev) => [...prev, { ...c, id: c.id ?? Date.now(), custom: true }]);
    },
    [setCustomCompounds],
  );

  const value = useMemo<AppDataValue>(
    () => ({
      doses,
      addDose,
      removeDose,
      editDose,
      protocols,
      addProtocol,
      removeProtocol,
      updateProtocol,
      renameProtocol,
      duplicateProtocol,
      reorderProtocol,
      customCompounds,
      addCustomCompound,
      userName,
      setUserName,
      homeSections,
      setHomeSections,
      hydrated: dosesHydrated && protocolsHydrated,
    }),
    [
      doses,
      addDose,
      removeDose,
      editDose,
      protocols,
      addProtocol,
      removeProtocol,
      updateProtocol,
      renameProtocol,
      duplicateProtocol,
      reorderProtocol,
      customCompounds,
      addCustomCompound,
      userName,
      setUserName,
      homeSections,
      setHomeSections,
      dosesHydrated,
      protocolsHydrated,
    ],
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used within <AppDataProvider>');
  return ctx;
}
