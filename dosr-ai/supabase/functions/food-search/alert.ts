// Food search v2: a Sentry note when USDA's key is in trouble (no user data, at most once an hour
// per kind, per warm instance). Sentry's envelope endpoint over plain fetch: no SDK in Deno.
// The DSN is the app's own (public by design: it ships in every app bundle, app/_layout.tsx);
// set SENTRY_DSN as a function secret to send these somewhere else.
const DSN = Deno.env.get('SENTRY_DSN') || 'https://473d3ee2cddc826f3471d4f6a7f9700c@o4511504708468736.ingest.us.sentry.io/4511504711483392';
const last = new Map<string, number>();

export type AlertKind = 'usda_blocked' | 'usda_low';

export function alertOncePerHour(kind: AlertKind, message: string, extra: Record<string, unknown> = {}) {
  const now = Date.now();
  if (now - (last.get(kind) ?? 0) < 3_600_000) return;
  last.set(kind, now);
  console.warn(`food-search alert: ${kind}: ${message}`);
  void send(kind, message, extra).catch((e) => console.error('food-search: sentry send failed', String(e)));
}

async function send(kind: AlertKind, message: string, extra: Record<string, unknown>) {
  const m = DSN.match(/^https:\/\/([^@]+)@([^/]+)\/(\d+)$/);
  if (!m) return;
  const [, key, host, project] = m;
  const eventId = crypto.randomUUID().replace(/-/g, '');
  const event = {
    event_id: eventId,
    timestamp: Date.now() / 1000,
    platform: 'javascript',
    level: kind === 'usda_blocked' ? 'error' : 'warning',
    logger: 'edge.food-search',
    environment: 'edge',
    message: { formatted: message },
    tags: { function: 'food-search', kind },
    fingerprint: ['food-search', kind],
    extra,
  };
  const body = [JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString() }), JSON.stringify({ type: 'event' }), JSON.stringify(event)].join('\n');
  await fetch(`https://${host}/api/${project}/envelope/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-sentry-envelope',
      'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${key}, sentry_client=dosr-food-search/2.0`,
    },
    body,
    signal: AbortSignal.timeout(4_000),
  });
}
