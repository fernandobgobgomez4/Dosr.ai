// Crash reports must not carry health data (research 07 S2, 11-06). Washington's
// My Health My Data Act and the FTC Health Breach Notification Rule both treat
// "what compound a person takes" as health data, and Sentry is a third party.
//
// Sentry's defaults attach a trail of breadcrumbs to every crash: console lines,
// every network call's full URL (Supabase filters carry user ids and compound
// names in the query string), and the label text of tapped buttons. Performance
// traces (20% of sessions) carry the same URLs as span names. These hooks strip
// all of it on the phone, before anything is sent. What stays: the error, the
// stack trace, the screen path, device and app version. Enough to fix a crash.
import type { Breadcrumb, ErrorEvent, TransactionEvent } from '@sentry/react-native';

/** "https://x.supabase.co/rest/v1/doses?user_id=eq.123&peptide=eq.BPC" → "https://x.supabase.co/rest/v1/doses" */
const noQuery = (s: string) => s.replace(/[?#][^\s"]*/g, '');

export function scrubBreadcrumb(b: Breadcrumb): Breadcrumb | null {
  // Console lines can print anything, including a dose object. Drop them all.
  if (b.category === 'console') return null;
  if (b.category === 'fetch' || b.category === 'xhr') {
    if (b.data) {
      if (typeof b.data.url === 'string') b.data.url = noQuery(b.data.url);
      delete b.data.request_body;
      delete b.data.response_body;
    }
  }
  // Taps: keep which component was tapped, drop the button's text (it can be a
  // compound name or a dose, e.g. "BPC-157 · 250mcg").
  if (b.category === 'touch' || b.category?.startsWith('ui.')) {
    b.message = undefined;
    if (b.data) {
      delete b.data.label;
      delete b.data.text;
    }
  }
  if (b.category === 'navigation' && b.data) {
    if (typeof b.data.from === 'string') b.data.from = noQuery(b.data.from);
    if (typeof b.data.to === 'string') b.data.to = noQuery(b.data.to);
    delete b.data.params;
  }
  if (typeof b.message === 'string') b.message = noQuery(b.message);
  return b;
}

export function scrubEvent<T extends ErrorEvent | TransactionEvent>(e: T): T {
  if (e.request) {
    delete e.request.data;
    delete e.request.query_string;
    delete e.request.cookies;
    if (e.request.url) e.request.url = noQuery(e.request.url);
  }
  if (e.user) e.user = { id: e.user.id };
  if (e.transaction) e.transaction = noQuery(e.transaction);
  e.spans?.forEach((s) => {
    if (s.description) s.description = noQuery(s.description);
    if (s.data) {
      for (const k of ['url', 'http.url', 'http.query', 'http.fragment']) {
        const v = s.data[k];
        if (typeof v === 'string') s.data[k] = k === 'http.query' || k === 'http.fragment' ? '' : noQuery(v);
      }
    }
  });
  e.breadcrumbs = e.breadcrumbs?.map(scrubBreadcrumb).filter((b): b is Breadcrumb => b !== null);
  return e;
}
