// The app's own confirm, notice and undo (Fernando 11-18, lab 5sCBcEiDetDAX9v27fmFYW: "1-B").
// Replaces the grey iOS Alert.alert. Call from anywhere, no provider:
//
//   undoable({ label: 'Session deleted', restore, commit })   things you can get back: act now,
//        a toast with Undo stays 5 s. `restore` puts it back; `commit` runs when the window
//        closes (or the next undo replaces it): do the irreversible part (a file delete) there.
//   confirm({ title, object, keep, lose, action, onConfirm })  permanent things only.
//   notice({ title, body, action })                            something needs them; the main
//        button fixes it (Open Settings, Try again).
//
// Hosts: components/AppDialogs.tsx (DialogHost + UndoHost), rendered once in app/_layout.tsx.
// Same store pattern as lib/gymSession.ts.
//
// iOS can't present a second Modal on top of one that's already open from another part of the
// tree. So a sheet that is itself a Modal renders its own <DialogHost inline /> inside it (lab
// TFTeMJiRds2yS4eDcwo3Lk, pick 4-B: Edit profile, Delete account). While one is mounted, dialogs
// draw there, inside the open sheet, and the root host stays out of the way.
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { IconName } from '../components/Icon';

export type ConfirmOpts = {
  title: string;
  icon?: IconName;
  /** The exact thing, shown as a row so they see it's the right one. */
  object?: { title: string; meta?: string };
  /** What stays (green ticks) and what goes (red crosses). */
  keep?: string[];
  lose?: string[];
  action: string;
  onConfirm: () => void;
};
export type NoticeOpts = {
  title: string;
  body: string;
  icon?: IconName;
  warn?: boolean;
  action?: { label: string; onPress: () => void };
  dismiss?: string;
};
export type UndoOpts = { label: string; restore: () => void; commit?: () => void };

type Dialog = { kind: 'confirm'; opts: ConfirmOpts; id: number } | { kind: 'notice'; opts: NoticeOpts; id: number } | null;
type Undo = (UndoOpts & { id: number }) | null;

export const UNDO_MS = 5000;
let dialog: Dialog = null;
let undo: Undo = null;
let seq = 0;
let undoTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export function confirm(opts: ConfirmOpts) {
  dialog = { kind: 'confirm', opts, id: ++seq };
  emit();
}
export function notice(opts: NoticeOpts) {
  dialog = { kind: 'notice', opts, id: ++seq };
  emit();
}
/** Closes the open dialog (only if it's still `id`, when given). true = one was open. */
export function closeDialog(id?: number): boolean {
  if (!dialog || (id !== undefined && dialog.id !== id)) return false;
  dialog = null;
  emit();
  return true;
}

// Inline hosts, innermost last: the dialog draws in the newest one, else at the root.
let hosts: number[] = [];
let hostSeq = 0;
const topHost = () => hosts[hosts.length - 1] ?? 0;
/** 0 = the root host draws; otherwise only the inline host with this id does. */
export const useTopHost = () => useSyncExternalStore(subscribe, topHost);
/** An inline host registers itself while mounted; returns its id. */
export function useInlineHostId(): number {
  const [id] = useState(() => ++hostSeq);
  useEffect(() => {
    hosts = [...hosts, id];
    emit();
    return () => {
      // A dialog drawn inside this sheet goes with it: it must never jump to the root host as a
      // second Modal while the sheet's own Modal is still closing.
      if (dialog && topHost() === id) dialog = null;
      hosts = hosts.filter((h) => h !== id);
      emit();
    };
  }, [id]);
  return id;
}

export function undoable(opts: UndoOpts) {
  // A new one settles the old one: its delete becomes final now.
  if (undo) finishUndo(false);
  undo = { ...opts, id: ++seq };
  emit();
  undoTimer = setTimeout(() => finishUndo(false), UNDO_MS);
}
/** true = put it back, false = make it final. Safe to call twice. */
export function finishUndo(restore: boolean) {
  const u = undo;
  if (!u) return;
  undo = null;
  if (undoTimer) clearTimeout(undoTimer);
  undoTimer = null;
  emit();
  try {
    if (restore) u.restore();
    else u.commit?.();
  } catch {
    // a failed commit (say, a file already gone) must not take the toast host down with it
  }
}

export const useDialog = () => useSyncExternalStore(subscribe, () => dialog);
export const useUndo = () => useSyncExternalStore(subscribe, () => undo);
/** An Undo toast is up right now (read once, outside render). */
export const undoLive = () => undo !== null;
