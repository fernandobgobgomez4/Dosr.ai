// Adds the Google Sign-In config plugin on top of app.json (11-10).
//
// Why a JS config at all: the plugin needs iosUrlScheme, the iOS OAuth client
// ID reversed, and client IDs live in EXPO_PUBLIC_ env vars (.env locally, EAS
// env vars for builds) rather than in committed files.
//
// FINGERPRINT WARNING: this config is a fingerprint input. The value of
// EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID must be IDENTICAL in .env (where
// `eas update` and `fingerprint:generate` run) and in EAS env (where the build
// runs), or an OTA lands on a runtime no phone has.
//
// Missing on an EAS build: fail the build loudly instead of shipping a binary
// whose Google button crashes. Missing locally (web checks, Alex's machine):
// warn and leave the plugin out so the project still starts.
const IOS_CLIENT_SUFFIX = '.apps.googleusercontent.com';

module.exports = ({ config }) => {
  const iosClientId = (process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '').trim();
  if (!iosClientId) {
    if (process.env.EAS_BUILD) {
      throw new Error('EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID is not set in EAS env; Google sign-in needs it.');
    }
    console.warn('[app.config] EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID not set: Google sign-in plugin left out.');
    return config;
  }
  // 1234-abc.apps.googleusercontent.com  →  com.googleusercontent.apps.1234-abc
  const iosUrlScheme = `com.googleusercontent.apps.${iosClientId.replace(IOS_CLIENT_SUFFIX, '')}`;
  return {
    ...config,
    plugins: [...(config.plugins || []), ['@react-native-google-signin/google-signin', { iosUrlScheme }]],
  };
};
