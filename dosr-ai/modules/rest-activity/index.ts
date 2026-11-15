// JS side of the lock-screen rest pill (Live Activity, iOS 16.2+). The native half is
// ios/RestActivityModule.swift; the view is targets/rest-pill/RestPill.swift.
//
// Optional on purpose: on Android, web, and any build made before 1.0.6 the native module is
// missing, `native` is null and every call does nothing. A throw here must never reach the
// rest timer, so each call is wrapped too.
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

type RestActivityNative = {
  isSupported(): boolean;
  start(liftName: string, accent: string, endsAt: number, total: number, nextSet: number): void;
  end(): void;
};

const native = Platform.OS === 'ios' ? requireOptionalNativeModule<RestActivityNative>('RestActivity') : null;

/** endsAtMs is epoch milliseconds; total is seconds. */
export function startRestActivity(liftName: string, accent: string, endsAtMs: number, total: number, nextSet: number) {
  try {
    native?.start(liftName, accent, endsAtMs / 1000, total, nextSet);
  } catch {
    // Lock-screen pill is a bonus: the in-app pill and the notification still run.
  }
}

export function endRestActivity() {
  try {
    native?.end();
  } catch {
    // see above
  }
}
