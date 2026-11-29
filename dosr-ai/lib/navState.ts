// Pure reads of the navigation state for lib/navigation.ts (no imports, so lib/navigation.check.ts
// can run it in plain node with mocked states).
//
// expo-router 6.0.24 wraps the whole app in one container route named '__root'
// (build/ExpoRoot.js Content(), constants.INTERNAL_SLOT_NAME; routeInfo.js steps past it the
// same way). So getRootState() is { routes: [{ name: '__root', state: <the app's root Stack> }] }:
// step past it before reading the Stack's top route.
type NavState = { index?: number; routes: { name: string; state?: NavState }[] } | undefined | null;

/** The app's root Stack state (the one under '__root'), or the state itself if there is no wrapper. */
export function appRootState(container: NavState): NavState {
  const r = container?.routes[container.index ?? 0];
  return r?.name === '__root' ? r.state : container;
}

/** True when the root Stack's top route is the tab navigator: a tab is showing, nothing above it. */
export function topIsTabs(container: NavState): boolean {
  const s = appRootState(container);
  if (!s) return true; // not mounted yet: the tabs are what's coming
  return s.routes[s.index ?? s.routes.length - 1]?.name === '(tabs)';
}

/** How goTab reaches a tab: a plain navigate inside the tabs, dismissTo from above them. */
export const tabMove = (container: NavState): 'navigate' | 'dismissTo' => (topIsTabs(container) ? 'navigate' : 'dismissTo');
