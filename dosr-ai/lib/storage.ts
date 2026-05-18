// Persistent state backed by AsyncStorage — the React Native replacement for
// the web build's localStorage-backed usePersistentState hook.
//
// AsyncStorage is async, so the value hydrates on mount: the hook returns
// `initial` first, then re-renders with the stored value once it loads. The
// third tuple element (`hydrated`) is true once hydration has finished — use
// it to gate screens that must not render with placeholder defaults.
import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX = 'dosr_';

// Set instances don't survive JSON — tag them so they can be restored.
function revive(parsed: any) {
  if (parsed && parsed.__set === true && Array.isArray(parsed.values)) {
    return new Set(parsed.values);
  }
  return parsed;
}

function serialize(value: any) {
  return value instanceof Set ? { __set: true, values: [...value] } : value;
}

export function usePersistentState<T>(key: string, initial: T) {
  const storageKey = PREFIX + key;
  const [value, setValue] = useState<T>(initial);
  const [hydrated, setHydrated] = useState(false);
  // Skip the first write so a freshly mounted hook doesn't clobber storage
  // with `initial` before hydration has had a chance to run.
  const hydratedRef = useRef(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(storageKey)
      .then((raw) => {
        if (!active) return;
        if (raw != null) {
          try {
            setValue(revive(JSON.parse(raw)) as T);
          } catch {
            // Corrupt payload — keep the initial value.
          }
        }
      })
      .finally(() => {
        if (!active) return;
        hydratedRef.current = true;
        setHydrated(true);
      });
    return () => {
      active = false;
    };
  }, [storageKey]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    AsyncStorage.setItem(storageKey, JSON.stringify(serialize(value))).catch(() => {
      // Storage write failed — hook still works as plain in-memory state.
    });
  }, [storageKey, value]);

  return [value, setValue, hydrated] as const;
}
