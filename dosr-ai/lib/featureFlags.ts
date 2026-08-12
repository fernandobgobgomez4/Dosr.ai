// Feature flags — compile-time constants that gate incomplete or v1.1 features.
// Flip a flag to `true` to re-enable the feature in a later version.
//
// NOTE: SOCIAL_SHARE_ENABLED (app/more/progress.tsx) is a SEPARATE flag that
// only guards the share-to-social button on the Progress screen. This flag
// gates the entire Social tab, DM threads, and the Social bottom-nav button.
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
