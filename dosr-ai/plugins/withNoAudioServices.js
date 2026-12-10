// D25 (12-10): no foreground services from expo-audio. Its library manifest declares
// FOREGROUND_SERVICE + FOREGROUND_SERVICE_MEDIA_PLAYBACK and two services (AudioControlsService,
// type mediaPlayback: lock-screen controls; AudioRecordingService, type microphone: background
// recording). Play Console then wants a "media playback" foreground-service declaration with video
// proof. DOSR-AI only plays short panda chirps while the app is open (lib/sound.ts: createAudioPlayer,
// never setActiveForLockScreen, never an AudioRecorder; dictation is expo-speech-recognition), so
// neither service ever starts. The two permissions are blocked in app.json (blockedPermissions);
// this removes the two service entries from the merged manifest (tools:node="remove").
// expo-audio 1.1.1 has no plugin option for this. If lock-screen audio or background recording is
// ever wanted, delete this plugin and the FOREGROUND_SERVICE* blockedPermissions entries together.
// D27 (12-10): RECORD_AUDIO is allowed again (the Quick log / voice-goal mic on Android, through
// expo-speech-recognition, which listens in the foreground only). FOREGROUND_SERVICE_MICROPHONE stays
// blocked and AudioRecordingService stays removed: dictation needs neither.
const { withAndroidManifest } = require('@expo/config-plugins');

const SERVICES = ['expo.modules.audio.service.AudioControlsService', 'expo.modules.audio.service.AudioRecordingService'];

module.exports = function withNoAudioServices(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.$ = { ...manifest.$, 'xmlns:tools': 'http://schemas.android.com/tools' };
    const app = manifest.application?.[0];
    if (!app) return cfg;
    const services = (app.service ?? []).filter((s) => !SERVICES.includes(s.$?.['android:name']));
    for (const name of SERVICES) services.push({ $: { 'android:name': name, 'tools:node': 'remove' } });
    app.service = services;
    return cfg;
  });
};
