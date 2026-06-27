// Feature flags — compile-time constants that gate incomplete or v1.1 features.
// Flip a flag to `true` to re-enable the feature in a later version.
//
// NOTE: SOCIAL_SHARE_ENABLED (app/more/progress.tsx) is a SEPARATE flag that
// only guards the share-to-social button on the Progress screen. This flag
// gates the entire Social tab, DM threads, and the Social bottom-nav button.
export const SOCIAL_ENABLED = false;
