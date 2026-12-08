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

// Android push (1.0.9, 12-08): expo-notifications needs Firebase Cloud Messaging on Android, and
// FCM needs google-services.json (Firebase console > Project settings > Android app
// com.dosrai.app). It is COMMITTED next to this file, not an EAS file secret: it is the app's
// public Firebase id (no secret in it), and with the fingerprint runtime policy the config must be
// byte-identical where `eas update` runs and where the build runs, which a per-machine secret path
// would break. Missing on an EAS Android build: fail loudly, so a store build never ships without
// push by accident. Missing locally: leave it out (iOS, web and local checks don't need it).
const fs = require('fs');
const path = require('path');
const GOOGLE_SERVICES = './google-services.json';
const withAndroidPush = (config) => {
  // Looked up next to this file, not in whatever folder the command ran from: the fingerprint hashes
  // the file, so a miss on `eas update` alone would ship an OTA no Android binary can take.
  // eslint-disable-next-line no-undef
  if (fs.existsSync(path.join(__dirname, GOOGLE_SERVICES))) {
    return { ...config, android: { ...(config.android || {}), googleServicesFile: GOOGLE_SERVICES } };
  }
  if (process.env.EAS_BUILD && process.env.EAS_BUILD_PLATFORM === 'android') {
    throw new Error('google-services.json is missing: Android push (FCM) needs it. See the queue step for Firebase setup.');
  }
  return config;
};

module.exports = ({ config: base }) => {
  const config = withAndroidPush(base);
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
