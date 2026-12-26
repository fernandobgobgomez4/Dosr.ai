// npx sucrase-node lib/foodAi.check.ts: no food AI request, lab scan or message to Kuma leaves the phone before its own yes, or once turned off (D7, D9). No network:
// supabase, storage and the session are stubs, the code under test is the real lib/nutritionAi.ts, lib/scanBloodwork.ts and lib/coachCloud.ts.
import Module from 'module';

const saved = new Map<string, unknown>();
const sent: string[] = [];
const stubs: Record<string, unknown> = {
  './supabase': { supabase: { functions: { invoke: async (fn: string, o: { body: { task?: string } }) => { sent.push(o.body.task ?? fn); return { data: { items: [], ingredients: [], steps: [], meals: [], days: [] }, error: null }; } } } },
  './storage': { readPersistentValue: async (k: string, initial: unknown) => (saved.has(k) ? saved.get(k) : initial), usePersistentState: () => [] },
  './haptics': {},
  './SessionContext': {},
  './dialogs': {},
  'react-native': {},
  './localUserId': { scopedKey: (b: string, u: string) => `${b}:${u || '_none'}` },
  './nutritionPlan': { MACROS: [{ k: 'p' }, { k: 'c' }, { k: 'f' }], ZERO: { cal: 0, p: 0, c: 0, f: 0 } },
  './kitchen': { SHELVES: [], starterFoods: () => [], recipeTotals: () => ({}) },
  './quickParse': { parseQuickLog: () => [] },
  './bloodworkPanels': { ALL_MARKERS: [] },
  './numericField': {},
  './analytics': { track: () => {} },
  './dates': { localDateStr: () => '', deviceTimeZone: () => '' },
  './foods': { portionMult: () => 1 },
};
type Load = (request: string, ...rest: unknown[]) => unknown;
const M = Module as unknown as { _load: Load };
const load = M._load;
M._load = (request, ...rest) => (request in stubs ? stubs[request] : load(request, ...rest));

let failed = 0;
const is = (name: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) return;
  failed++;
  console.log(`FAIL ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
};

const main = async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- after the stubs are in place
  const ai = require('./nutritionAi') as typeof import('./nutritionAi');
  const t = { cal: 600, p: 40, c: 60, f: 20 };
  const meal = { id: 'm', label: 'Lunch', time: '12:00', kind: 'regular', status: 'later', target: t, eaten: { cal: 0, p: 0, c: 0, f: 0 }, items: [] } as unknown as Parameters<typeof ai.fillToday>[1][number];
  const ctx = { recent: [], favorites: [], kitchen: { pantry: [], recipes: [] }, find: () => undefined };
  const all = (uid: string) => [
    ai.photoToText(uid, 'x'),
    ai.recipeFrom(uid, { url: 'https://a.b' }),
    ai.recipeFrom(uid, { text: 'x' }),
    ai.recipeFrom(uid, { image: 'x' }),
    ai.fillToday(uid, [meal], ctx),
    ai.planDays(uid, [{ date: '2026-12-26', meals: [] }], 'quick', '', ctx),
  ];
  const reasons = async (uid: string) => (await Promise.all<{ ok: boolean; reason?: string }>(all(uid))).map((r) => r.reason ?? 'sent');
  const six = (v: string) => Array(6).fill(v);

  is('no answer yet: refused', await reasons('A'), six('no_consent'));
  is('no answer yet: nothing sent', sent, []);
  saved.set('aiCoachConsent:A', true);
  saved.set('bloodworkScanConsent:A', true);
  is("a yes to Kuma or lab scans isn't a yes here", [await reasons('A'), sent], [six('no_consent'), []]);
  saved.set('foodAiConsent:A', true);
  is('one yes opens all of them', [await reasons('A'), sent.sort()], [six('sent'), ['fill', 'photo', 'recipe', 'recipe', 'recipe', 'week']]);
  sent.length = 0;
  is("another account's yes isn't yours, nor is a signed-out phone", [await reasons('B'), await reasons(''), sent], [six('no_consent'), six('no_consent'), []]);
  saved.set('foodAiConsent:_none', true);
  is("a yes left behind signed out opens nothing", [await reasons(''), sent], [six('no_consent'), []]);
  saved.set('foodAiConsent:A', false);
  is('turned off: nothing sent again', [await reasons('A'), sent], [six('no_consent'), []]);
  for (const odd of ['true', 1, {}, null]) {
    saved.set('foodAiConsent:A', odd);
    is(`a damaged answer (${JSON.stringify(odd)}) isn't a yes`, [await reasons('A'), sent], [six('no_consent'), []]);
  }
  // Lab photo scans: the same lock, on their own answer.
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- after the stubs are in place
  const { scanBloodworkPhoto: scan } = require('./scanBloodwork') as typeof import('./scanBloodwork');
  saved.clear();
  saved.set('foodAiConsent:A', true).set('aiCoachConsent:A', true).set('bloodworkScanConsent:_none', true).set('bloodworkScanConsent:A', false);
  await scan('A', 'x'); await scan('B', 'x'); await scan('', 'x');
  is("lab scan: off, another account or signed out sends nothing, and the other two's yes don't count", sent, []);
  saved.set('bloodworkScanConsent:A', true);
  await scan('A', 'x');
  is('lab scan: its own yes sends it', sent, ['scan-bloodwork']);
  // Kuma's chat: the same.
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- after the stubs are in place
  const { getCloudCoachReply } = require('./coachCloud') as typeof import('./coachCloud');
  const kuma = (uid: string) => getCloudCoachReply(uid, 'hi', {} as Parameters<typeof getCloudCoachReply>[2], []);
  sent.length = 0;
  saved.set('aiCoachConsent:_none', true).set('aiCoachConsent:A', false);
  await kuma('A'); await kuma('B'); await kuma('');
  is("Kuma: off, another account or signed out sends nothing, and the other two's yes don't count", sent, []);
  saved.set('aiCoachConsent:A', true);
  await kuma('A');
  is('Kuma: his own yes sends it', sent, ['coach-reply']);
  process.exit(failed ? 1 : 0);
};
void main();
