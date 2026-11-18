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
// tree. So: confirm()/notice() are for screens, not for inside an open sheet. Close the sheet
// first (undo does), or keep the system Alert there (account deletion, edit profile).
import { useSyncExternalStore } from 'react';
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
export function closeDialog() {
  if (!dialog) return;
  dialog = null;
  emit();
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
