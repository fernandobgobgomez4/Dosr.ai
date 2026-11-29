// One way back to the tabs (sweep 11-29 #1, #3).
//
// The root stack is [(tabs), more | learn/[id] | …]. `router.replace('/')` from a More tool or a
// Learn lesson replaces that top route with a NEW `(tabs)` (a new key), so Home, Library and
// Progress rebuild from zero and the old tab navigator stays mounted underneath. `dismissTo` pops
// the root stack back to the `(tabs)` that is already there and then switches tab (expo-router
// 6.0.24: POP_TO in React Navigation's StackRouter; with no `(tabs)` in the stack it falls back to
// a replace). Inside the tabs, dismissTo would send POP_TO to the TabRouter, which has no POP_TO
// case and silently does nothing, so there it's a plain navigate (NAVIGATE/JUMP_TO on the tabs,
// params such as openLog carried).
//
// expo-router 6.0.24's `useNavigationContainerRef` is a plain getter (`return store.navigationRef`,
// build/hooks.js), not a React hook, so it's safe to call from here. Aliased so the hooks lint rule
// doesn't mistake it for one. Re-check it on an expo-router upgrade.
import { router, useNavigationContainerRef as rootNavigationRef, type Href } from 'expo-router';
import { tabMove, topIsTabs } from './navState';

export const TAB_PATHS = ['/', '/social', '/library', '/progress'] as const;
export type TabPath = (typeof TAB_PATHS)[number];

export const isTabPath = (p: string): p is TabPath => (TAB_PATHS as readonly string[]).includes(p);

/** The container state, or undefined before the navigator is ready. */
function containerState() {
  const ref = rootNavigationRef();
  return ref?.isReady() ? ref.getRootState() : undefined;
}

/** Go to a bottom tab from anywhere, reusing the tabs that are already mounted. */
export function goTab(target: TabPath, params?: Record<string, string>): void {
  const href = (params ? { pathname: target, params } : target) as Href;
  if (tabMove(containerState()) === 'navigate') router.navigate(href);
  else router.dismissTo(href);
}

/**
 * Sign-out / account deleted: leave nothing of the old account mounted. Pop the root stack back to
 * its `(tabs)`, then replace that with sign-in, so the root is just [sign-in]. Both actions run in
 * the same routing-queue flush, so the old Home never shows.
 */
export function exitToSignIn(): void {
  if (!topIsTabs(containerState())) router.dismissTo('/' as Href);
  router.replace('/sign-in' as Href);
}

/** Signed in: open the app on a clean root (sign-up / sign-in screens below are dropped). */
export function enterApp(): void {
  if (router.canDismiss()) router.dismissAll();
  router.replace('/' as Href);
}
