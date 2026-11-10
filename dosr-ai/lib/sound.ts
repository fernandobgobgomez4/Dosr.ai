// Soft UI sounds: the panda's reactions and the "logged" tick. Made in code
// (assets/sounds, short synth tones), played with expo-audio. They follow the
// phone's silent switch, mix with whatever music is playing instead of
// stopping it, and respect the Sounds toggle in Settings (default on).
// Two sounds never stack: a second one within 350 ms is skipped unless it
// matters more (a PR beats the log tick).
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

const FILES = {
  logged: require('../assets/sounds/logged.wav'),
  pop: require('../assets/sounds/pop.wav'),
  sip: require('../assets/sounds/sip.wav'),
  chime: require('../assets/sounds/chime.wav'),
  pr: require('../assets/sounds/pr.wav'),
  patter: require('../assets/sounds/patter.wav'),
  munch: require('../assets/sounds/munch.wav'),
  shrug: require('../assets/sounds/shrug.wav'),
} as const;
export type SoundName = keyof typeof FILES;

const RANK: Record<SoundName, number> = { logged: 0, pop: 1, sip: 1, munch: 1, shrug: 1, patter: 2, chime: 2, pr: 3 };

let enabled = true;
let ready = false;
const players: Partial<Record<SoundName, AudioPlayer>> = {};
let lastAt = 0;
let lastRank = -1;

export function setSoundsEnabled(on: boolean) {
  enabled = on;
}

function init() {
  if (ready) return;
  ready = true;
  setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
}

/** Put the sound session back after something else took it over (voice dictation switches the phone to
 *  record mode; without this the panda would ignore the silent switch afterwards). */
export function restoreSoundMode() {
  setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
}

export function playSound(name: SoundName) {
  if (!enabled) return;
  const now = Date.now();
  if (now - lastAt < 350 && RANK[name] <= lastRank) return;
  lastAt = now;
  lastRank = RANK[name];
  try {
    init();
    const p = (players[name] ??= createAudioPlayer(FILES[name]));
    p.volume = 0.7;
    p.seekTo(0).catch(() => {});
    p.play();
  } catch {
    // No audio on this device or build: stay silent.
  }
}
