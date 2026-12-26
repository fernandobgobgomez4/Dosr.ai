import Constants from 'expo-constants';

// Feature flags — compile-time constants that gate incomplete or v1.1 features.
// Flip a flag to `true` to re-enable the feature in a later version.
//
// This flag gates the entire Social tab, DM threads, and the Social bottom-nav button.
//
// SAFETY INVARIANT: the real feed, composer, and DM threads render ONLY when
// SOCIAL_ENABLED === true. Keep it false until UGC moderation is ready — do NOT
// flip it to make the entry visible. SOCIAL_PLACEHOLDER is the SEPARATE switch
// that only makes the visible "coming soon" nav entry + placeholder screen
// reachable; it must NEVER cause the real feed/DMs to render.
export const SOCIAL_ENABLED = false; // real feed / composer / DM threads
// Off for the v1 App Store submission: a visible "coming soon" tab is
// placeholder content under App Store Review Guideline 2.1 (App Completeness).
// With both flags false the Social tab is removed from the bar entirely and the
// route redirects home.
export const SOCIAL_PLACEHOLDER = false; // visible "coming soon" entry only (no feed)

// Fills the fifth nav slot with the Learn tab — educational guides only (no
// dosing, no protocols, no UGC). Independent of the social flags: the slot
// renders components/LearnGuides.tsx, which imports nothing from the social
// system. Precedence when several are on: SOCIAL_ENABLED > SOCIAL_PLACEHOLDER >
// LEARN_TAB, and the early-returns in app/(tabs)/social.tsx use that same order.
export const LEARN_TAB = true; // Learn tab in the 5th slot (educational content)

// Apple Health (iOS) + Health Connect (Android), E24 (lib/health.ts). The ONE switch is HEALTH in
// app.config.js: it adds or drops the native config (HealthKit entitlement, Health Connect
// permissions) and sets extra.healthSync, which this reads. So the code can never ask for Health in a
// build that doesn't have it, and a build without it carries no unused entitlement.
export const HEALTH_SYNC = Constants.expoConfig?.extra?.healthSync === true;

// Invite friends (C39, 12-15): every entry point hidden (the Settings card, sign-up's "Have an invite code?").
// The referral code, server function and invite/[code] route stay as they are, dormant, for later.
export const INVITES_ENABLED = false;
