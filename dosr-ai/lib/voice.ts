// Voice for Quick log (11-10, build 28): tap the mic, say what you ate, and the words land in the
// same text box you'd type into. The phone does the listening (iOS Speech / Android's recognizer)
// and lib/quickParse does the matching, exactly as if it were typed, so nothing new goes to the AI
// and the user sees and fixes every row before logging.
//
// The native module (expo-speech-recognition) only ships with a store build. It's resolved at
// runtime, and a build without it reports voice as unavailable, so the mic simply isn't shown.
// One recognizer per phone: the screen that started it owns the events, so a second mounted
// Quick log never writes into the wrong box.
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { restoreSoundMode } from './sound';

type Sub = { remove: () => void };
type ResultEvent = { isFinal: boolean; results: { transcript: string }[] };
type ErrorEvent = { error: string; message: string };
type SpeechModule = {
  start: (o: Record<string, unknown>) => void;
  stop: () => void;
  abort: () => void;
  isRecognitionAvailable: () => boolean;
  requestPermissionsAsync: () => Promise<{ granted: boolean; canAskAgain: boolean }>;
  addListener: ((e: 'start' | 'end', l: () => void) => Sub) &
    ((e: 'result', l: (ev: ResultEvent) => void) => Sub) &
    ((e: 'error', l: (ev: ErrorEvent) => void) => Sub);
};

let cached: SpeechModule | null | undefined;
function speech(): SpeechModule | null {
  if (cached !== undefined) return cached;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-speech-recognition') as { ExpoSpeechRecognitionModule?: SpeechModule };
    cached = mod.ExpoSpeechRecognitionModule && typeof mod.ExpoSpeechRecognitionModule.start === 'function' ? mod.ExpoSpeechRecognitionModule : null;
  } catch {
    cached = null; // the native module isn't in this build
  }
  return cached;
}

/** Whether this build and phone can do voice. False on builds before 28 and phones with no recognizer. */
export function voiceAvailable(): boolean {
  const m = speech();
  if (!m) return false;
  try {
    return m.isRecognitionAvailable();
  } catch {
    return false;
  }
}

// Words the recognizer should expect (iOS contextualStrings): food-log words it tends to mishear.
const HINTS = ['whey', 'scoop', 'scoops', 'grams', 'ounces', 'oz', 'Greek yogurt', 'oatmeal', 'chicken breast', 'protein shake', 'egg whites', 'cottage cheese'];

const ERROR_TEXT: Record<string, string | null> = {
  aborted: null,
  interrupted: null,
  'no-speech': "Didn't catch that. Tap the mic and try again.",
  'speech-timeout': "Didn't catch that. Tap the mic and try again.",
  // Android has no separate Speech Recognition permission: only the microphone (D27).
  'not-allowed':
    Platform.OS === 'android'
      ? 'Voice needs the microphone. Turn it on for DOSR-AI in Settings › Apps › DOSR-AI › Permissions.'
      : 'Voice needs Microphone and Speech Recognition. Turn them on for DOSR-AI in Settings.',
  network: 'Voice needs a connection on this phone. You can type it instead.',
  'language-not-supported': "Voice isn't available on this phone. You can type it instead.",
  'service-not-allowed': "Voice isn't available on this phone. You can type it instead.",
  busy: 'The mic is busy. Try again in a moment.',
};
const errorText = (code: string) => (code in ERROR_TEXT ? ERROR_TEXT[code] : 'Voice stopped. Tap the mic to try again.');

/** "two eggs" + "and toast" → "two eggs, and toast"; an empty box takes the words as they are. */
const join = (base: string, said: string) => {
  const b = base.trimEnd();
  const s = said.trim();
  if (!s) return base;
  return b ? `${b}${/[,.;]$/.test(b) ? ' ' : ', '}${s}` : s;
};

let owner = 0;
let nextId = 1;

/**
 * Dictation into a text box. `start(current)` keeps what's already typed and adds what's said after
 * it, live, as the words come in. `onChange` gets the whole new box text.
 */
export function useDictation(onChange: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useRef(0);
  const base = useRef('');
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const m = speech();
    if (!m) return;
    if (!id.current) id.current = nextId++;
    const mine = () => owner === id.current;
    const subs = [
      m.addListener('start', () => {
        if (mine()) setListening(true);
      }),
      m.addListener('end', () => {
        if (!mine()) return;
        setListening(false);
        restoreSoundMode();
      }),
      m.addListener('result', (ev) => {
        if (!mine()) return;
        const said = ev.results?.[0]?.transcript ?? '';
        onChangeRef.current(join(base.current, said));
      }),
      m.addListener('error', (ev) => {
        if (!mine()) return;
        setListening(false);
        setError(errorText(ev.error));
      }),
    ];
    return () => {
      subs.forEach((s) => s.remove());
      if (owner === id.current) {
        owner = 0;
        try {
          m.abort();
        } catch {
          // already stopped
        }
      }
    };
  }, []);

  const start = async (current: string) => {
    const m = speech();
    if (!m || listening) return;
    setError(null);
    try {
      const perm = await m.requestPermissionsAsync();
      if (!perm.granted) {
        // Android lets a first "Deny" ask again: only send them to Settings once it can't (D27).
        setError(perm.canAskAgain && Platform.OS === 'android' ? 'Voice needs the microphone. Tap the mic and allow it.' : ERROR_TEXT['not-allowed']);
        return;
      }
      Keyboard.dismiss();
      base.current = current;
      owner = id.current;
      setListening(true);
      m.start({ lang: 'en-US', interimResults: true, continuous: false, addsPunctuation: true, contextualStrings: HINTS });
    } catch {
      setListening(false);
      setError(errorText('unknown'));
    }
  };

  const stop = () => {
    const m = speech();
    if (!m) return;
    try {
      m.stop();
    } catch {
      setListening(false);
    }
  };

  return { available: voiceAvailable(), listening, error, start, stop };
}
