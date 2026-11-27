// Simulation check for the water day push (lib/waterSync.ts, C3 #20): phones, a fake cloud, a
// network whose latency is set per request. Run: node scripts/water-sync-check.mjs (Node 22.6+
// strips the .ts types itself; no install). Exits 1 on any failure.
import { registerHooks } from 'node:module';

// The app imports without extensions ('./merge3'); let node find the .ts file.
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith('.') && !/\.[cm]?[jt]s$/.test(spec)) {
      try {
        return next(`${spec}.ts`, ctx);
      } catch {
        /* fall through */
      }
    }
    return next(spec, ctx);
  },
});
const { createWaterSync, v2DocOf } = await import('../lib/waterSync.ts');

const DEBOUNCE = 20; // the app's 2 s, scaled
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (cond) => {
  while (!cond()) await sleep(1);
};
const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
const PLAN = { meals: [] };
const WPLAN = { goalMode: 'auto', coffee: 'half' };
const D1 = '2026-11-26';
const D2 = '2026-11-27';

// ── Fake cloud: one row per user, the doc read/written when a request ARRIVES ──
function makeCloud() {
  const rows = new Map();
  return {
    rows,
    seed(userId, day, history = {}) {
      rows.set(userId, { plan: clone(PLAN), water: { plan: clone(WPLAN), day: clone(day), history: clone(history) } });
    },
    get: (u) => clone(rows.get(u) ?? { plan: null, water: null }),
    set: (u, doc) => rows.set(u, clone(doc)),
  };
}

// ── A phone: the state SessionContext holds, wired to the lane as SessionContext wires it ──
function makePhone(name, cloud, userId, { today = D1 } = {}) {
  const p = {
    name,
    user: userId,
    token: 1,
    today,
    lat: () => ({ up: 5, down: 5 }), // per-request latency; scenarios override
    failPull: 0,
    hang: { pull: 0, push: 0 },
    pulls: 0,
    pushes: 0,
    notes: [],
    timer: null,
  };
  const launch = () => {
    // What the launch pull leaves behind when cloud and phone agree.
    const c = cloud.get(p.user);
    p.state = { plan: clone(PLAN), waterPlan: clone(WPLAN), day: clone(c.water?.day ?? { date: p.today, entries: [] }), history: clone(c.water?.history ?? {}) };
    p.base = c.water ? c : null;
    p.snapshot = JSON.stringify(v2DocOf(p.state));
    p.ready = true;
  };
  launch();
  // Sign-in as another account, as the launch-pull effect starts it: new token, no base, not ready.
  // The account's own pull (launch) comes later.
  const switchTo = (user) => {
    p.user = user;
    p.token++;
    p.base = null;
    p.ready = false;
    p.snapshot = '';
  };
  const changed = () => {
    // The push effect: every state change restarts the debounce, the timer kicks the lane.
    clearTimeout(p.timer);
    p.pending = true;
    p.timer = setTimeout(() => {
      p.pending = false;
      lane.kick();
    }, DEBOUNCE);
  };
  const deps = () => ({
    session: () => ({ userId: p.user, token: p.token }),
    ready: () => p.ready,
    timeoutMs: 1000, // the app's 25 s, scaled (above every latency used here)
    latest: () => p.state,
    getSnapshot: () => p.snapshot,
    setSnapshot: (s) => (p.snapshot = s),
    getBase: () => p.base,
    setBase: (b) => (p.base = clone(b)),
    pull: async (u) => {
      p.pulls++;
      if (p.hang.pull > 0 && p.hang.pull--) return new Promise(() => {}); // never answers
      const { up, down } = p.lat('pull');
      await sleep(up);
      const fail = p.failPull > 0 && p.failPull--;
      const doc = fail ? null : cloud.get(u);
      await sleep(down);
      return doc;
    },
    push: async (u, doc) => {
      p.pushes++;
      if (p.hang.push > 0 && p.hang.push--) return new Promise(() => {}); // never answers
      const { up, down } = p.lat('push');
      await sleep(up);
      cloud.set(u, doc);
      await sleep(down);
      return true;
    },
    setDay: (fn) => {
      p.state = { ...p.state, day: fn(p.state.day) };
      changed();
    },
    setHistory: (fn) => {
      p.state = { ...p.state, history: fn(p.state.history) };
      changed();
    },
    today: () => p.today,
    dayOz: (day) => day.entries.reduce((s, e) => s + e.oz, 0),
    begin: () => {
      const tok = p.token;
      return (ok) => p.notes.push(tok === p.token ? (ok ? 'ok' : 'fail') : 'dropped');
    },
  });
  const lane = createWaterSync(deps);
  Object.assign(p, {
    launch,
    switchTo,
    log(t, oz = 8) {
      p.state = { ...p.state, day: { date: p.state.day.date, entries: [...p.state.day.entries, { t, oz }].sort((a, b) => a.t - b.t) } };
      changed();
    },
    remove(t) {
      p.state = { ...p.state, day: { ...p.state.day, entries: p.state.day.entries.filter((e) => e.t !== t) } };
      changed();
    },
    kick: () => lane.kick(),
    async idle() {
      // Wait until no timer is pending and the lane is idle, twice in a row.
      for (let quiet = 0; quiet < 2; ) {
        await sleep(DEBOUNCE + 5);
        await lane.settled();
        quiet = p.pending ? 0 : quiet + 1;
      }
    },
    drinks: () => p.state.day.entries.map((e) => e.t).join(',') || '-',
  });
  return p;
}
const cloudDrinks = (cloud, u = 'u1') => cloud.get(u).water?.day.entries.map((e) => e.t).join(',') || '-';

let fail = 0;
const results = [];
function check(scn, what, got, want) {
  const ok = got === want;
  if (!ok) fail++;
  results.push(`${ok ? 'ok  ' : 'FAIL'} ${scn}: ${what} = ${got}${ok ? '' : ` (want ${want})`}`);
}
// No endless re-push: an extra timer on a settled phone makes no request at all.
async function noLoop(scn, p) {
  const before = p.pulls + p.pushes;
  p.kick();
  await p.idle();
  check(scn, `${p.name} quiet after settling (extra requests)`, String(p.pulls + p.pushes - before), '0');
}

// (a) One phone: log, then delete 2 s later while that push is still out.
{
  const cloud = makeCloud();
  cloud.seed('u1', { date: D1, entries: [] });
  const A = makePhone('A', cloud, 'u1');
  A.lat = () => ({ up: 60, down: 60 }); // a push takes far longer than the gap between taps
  A.log(1000);
  await until(() => A.pushes === 1); // run 1 has pulled and its push of [1000] is on the way
  await sleep(10);
  A.remove(1000); // the delete's timer fires while that push is still out
  await A.idle();
  check('a', 'phone drinks', A.drinks(), '-');
  check('a', 'cloud drinks', cloudDrinks(cloud), '-');
  check('a', 'pushes (log, then delete; never overlapping)', String(A.pushes), '2');
  await noLoop('a', A);
}

// (b) Two phones each log a different drink the same day.
{
  const cloud = makeCloud();
  cloud.seed('u1', { date: D1, entries: [] });
  const A = makePhone('A', cloud, 'u1');
  const B = makePhone('B', cloud, 'u1');
  A.log(1000);
  B.log(2000); // both push at about the same moment (not overlapping round trips)
  B.lat = () => ({ up: 40, down: 40 });
  await A.idle();
  await B.idle();
  A.log(3000); // A's next push pulls B's drink in
  await A.idle();
  B.log(4000);
  await B.idle();
  check('b', 'cloud drinks', cloudDrinks(cloud), '1000,2000,3000,4000');
  check('b', 'phone B drinks', B.drinks(), '1000,2000,3000,4000');
  A.log(5000);
  await A.idle();
  check('b', 'phone A drinks', A.drinks(), '1000,2000,3000,4000,5000');
  await noLoop('b', A);
  await noLoop('b', B);
}

// (c) Phone A deletes, phone B (stale, still showing it) pushes.
{
  const cloud = makeCloud();
  cloud.seed('u1', { date: D1, entries: [{ t: 1000, oz: 8 }] });
  const A = makePhone('A', cloud, 'u1');
  const B = makePhone('B', cloud, 'u1');
  A.remove(1000);
  await A.idle();
  B.log(2000); // B still has 1000 locally and in its base
  await B.idle();
  check('c', 'cloud drinks', cloudDrinks(cloud), '2000');
  check('c', 'phone B drinks (1000 gone, not pushed back)', B.drinks(), '2000');
  A.log(3000);
  await A.idle();
  check('c', 'phone A drinks', A.drinks(), '2000,3000');
  await noLoop('c', B);
}

// (d1) Slow network, one phone: the first request crawls, later ones fly, many taps in between.
// Without the serial lane the slow push would land last and overwrite the newer ones.
{
  const cloud = makeCloud();
  cloud.seed('u1', { date: D1, entries: [] });
  const A = makePhone('A', cloud, 'u1');
  let n = 0;
  A.lat = () => (n++ < 2 ? { up: 150, down: 150 } : { up: 2, down: 2 });
  A.log(1000);
  await sleep(DEBOUNCE + 10);
  A.log(2000);
  await sleep(DEBOUNCE + 10);
  A.remove(1000);
  await sleep(DEBOUNCE + 10);
  A.log(3000);
  await A.idle();
  check('d1', 'phone drinks', A.drinks(), '2000,3000');
  check('d1', 'cloud drinks (= phone, latest wins)', cloudDrinks(cloud), '2000,3000');
  await noLoop('d1', A);
}

// (d2) Slow network, two phones: B's whole pull+push lands inside A's slow push. This is the
// read-merge-write window the client alone can't close (no server compare-and-swap).
{
  const cloud = makeCloud();
  cloud.seed('u1', { date: D1, entries: [] });
  const A = makePhone('A', cloud, 'u1');
  const B = makePhone('B', cloud, 'u1');
  A.lat = (k) => (k === 'push' ? { up: 120, down: 5 } : { up: 5, down: 5 });
  A.log(1000);
  await until(() => A.pushes === 1); // A has pulled (empty), its push is on the slow way up
  B.log(2000);
  await B.idle(); // B pulled empty, pushed [2000]; then A's [1000] lands over it
  await A.idle();
  check('d2', 'cloud after the overlap (known window)', cloudDrinks(cloud), '1000');
  B.log(3000);
  await B.idle();
  results.push(`info d2: B after its next push = ${B.drinks()} (2000 read as deleted elsewhere), cloud = ${cloudDrinks(cloud)}`);
}

// (e) Account switch while a push (and, in e2, a pull) is out.
{
  const cloud = makeCloud();
  cloud.seed('u1', { date: D1, entries: [] });
  cloud.seed('u2', { date: D1, entries: [{ t: 7000, oz: 8 }] });
  const P = makePhone('P', cloud, 'u1');
  P.lat = (k) => (k === 'push' ? { up: 80, down: 80 } : { up: 5, down: 5 });
  P.log(1000);
  await until(() => P.pushes === 1); // u1's push is out
  P.switchTo('u2'); // the launch pull effect starts for u2: no base, not ready
  // u2's phone copy has a drink logged offline earlier (7500), and a timer booked under u1 fires
  // before u2's launch pull has answered: it must do nothing at all.
  P.state = { ...P.state, day: { date: D1, entries: [{ t: 7000, oz: 8 }, { t: 7500, oz: 8 }] } };
  const reqs = P.pulls + P.pushes;
  P.kick();
  await sleep(200); // u1's push lands and settles meanwhile
  await P.idle();
  check('e', 'requests from a u1-booked run before u2 is ready', String(P.pulls + P.pushes - reqs), '0');
  check('e', 'u2 cloud before u2 is ready', cloudDrinks(cloud, 'u2'), '7000');
  check('e', 'u2 base still empty (u1 push did not write it)', String(P.base), 'null');
  // u2's launch pull answers: fresh base = u2's cloud, then its effect kicks the push.
  P.base = cloud.get('u2');
  P.ready = true;
  P.kick();
  await P.idle();
  check('e', 'u2 cloud after its launch pull + push (offline drink arrives)', cloudDrinks(cloud, 'u2'), '7000,7500');
  const u2Base = JSON.stringify(P.base);
  const u2Snap = P.snapshot;
  check('e', 'u1 push still reaches u1 (its own row)', cloudDrinks(cloud, 'u1'), '1000');
  check('e', 'u2 base = what u2 pushed', String(JSON.stringify(P.base) === u2Base && P.base.water.day.entries.length === 2), 'true');
  check('e', 'u2 snapshot = what u2 pushed', String(P.snapshot === u2Snap && u2Snap !== ''), 'true');
  check('e', 'u1 result not counted for u2', String(P.notes.includes('dropped')), 'true');
  // e2: switch while the pull is out: nothing applied to u2, nothing pushed anywhere.
  P.lat = (k) => (k === 'pull' ? { up: 60, down: 60 } : { up: 5, down: 5 });
  const pullsBefore = P.pulls;
  P.log(8000);
  await until(() => P.pulls > pullsBefore); // u2's pull is out
  P.switchTo('u3');
  cloud.seed('u3', { date: D1, entries: [] });
  P.launch();
  const pushesBefore = P.pushes;
  await P.idle();
  check('e2', 'pushes after a switch mid-pull', String(P.pushes - pushesBefore), '0');
  check('e2', 'u2 cloud (the 8000 never left)', cloudDrinks(cloud, 'u2'), '7000,7500');
  check('e2', 'u3 phone drinks', P.drinks(), '-');
}

// (f) The cloud is on a later day.
{
  // f1: the other phone passed midnight first (cloud = tomorrow for this phone): never pushed over, no loop.
  const cloud = makeCloud();
  cloud.seed('u1', { date: D2, entries: [{ t: 9000, oz: 8 }] }, { [D1]: 40 });
  const A = makePhone('A', cloud, 'u1', { today: D1 });
  A.state = { ...A.state, day: { date: D1, entries: [{ t: 1000, oz: 8 }] }, history: {} };
  A.base = { plan: PLAN, water: { plan: WPLAN, day: { date: D1, entries: [{ t: 1000, oz: 8 }] }, history: {} } };
  A.log(1100);
  await A.idle();
  check('f1', 'cloud day kept', `${cloud.get('u1').water.day.date} ${cloudDrinks(cloud)}`, `${D2} 9000`);
  check('f1', 'phone keeps its own day', `${A.state.day.date} ${A.drinks()}`, `${D1} 1000,1100`);
  check('f1', 'pushes', String(A.pushes), '0');
  const reqs = A.pulls + A.pushes;
  A.kick(); // a retry tick while held: one pull, no push, and nothing triggers itself after
  await A.idle();
  await sleep(100);
  check('f1', 'requests from one extra kick while held', String(A.pulls + A.pushes - reqs), '1');
  // f2: midnight reaches this phone. Its useWater fold puts D1 in history and starts D2; the push merges.
  A.today = D2;
  A.state = { ...A.state, history: { ...A.state.history, [D1]: 16 }, day: { date: D2, entries: [] } };
  A.log(9500);
  await A.idle();
  check('f2', 'cloud day', `${cloud.get('u1').water.day.date} ${cloudDrinks(cloud)}`, `${D2} 9000,9500`);
  check('f2', 'cloud history D1 (larger total kept)', String(cloud.get('u1').water.history[D1]), '40');
  // f3: this phone's copy is the stale one (still on D1 while its own today is D2): it takes the cloud day.
  const cloud3 = makeCloud();
  cloud3.seed('u1', { date: D2, entries: [{ t: 9000, oz: 8 }] });
  const C = makePhone('C', cloud3, 'u1', { today: D2 });
  C.state = { ...C.state, day: { date: D1, entries: [{ t: 1000, oz: 12 }] } };
  C.base = clone(cloud3.get('u1'));
  C.snapshot = '';
  C.kick();
  await C.idle();
  check('f3', 'phone takes the later cloud day', `${C.state.day.date} ${C.drinks()}`, `${D2} 9000`);
  check('f3', 'its old day total kept in history', String(C.state.history[D1]), '12');
  check('f3', 'cloud day not overwritten', `${cloud3.get('u1').water.day.date} ${cloudDrinks(cloud3)}`, `${D2} 9000`);
  C.remove(9000); // the day just taken is the base: a delete of it sticks
  await C.idle();
  check('f3', 'delete of a taken drink sticks', `${C.drinks()} / cloud ${cloudDrinks(cloud3)}`, '- / cloud -');
  await noLoop('f3', C);
}

// (g) A failed pull never pushes; the retry does.
{
  const cloud = makeCloud();
  cloud.seed('u1', { date: D1, entries: [] });
  const A = makePhone('A', cloud, 'u1');
  A.failPull = 1;
  A.log(1000);
  await A.idle();
  check('g', 'pushes after a failed pull', String(A.pushes), '0');
  check('g', 'reported', A.notes.join(','), 'fail');
  A.kick(); // syncRetry bump re-runs the effect
  await A.idle();
  check('g', 'cloud after the retry', cloudDrinks(cloud), '1000');
}

// (h) A request that never answers: it times out as a failure, the lane frees, a later change syncs.
{
  const cloud = makeCloud();
  cloud.seed('u1', { date: D1, entries: [] });
  const A = makePhone('A', cloud, 'u1');
  A.hang.push = 1;
  A.log(1000);
  await until(() => A.pushes === 1);
  await A.idle();
  check('h', 'hung push reported as failed', A.notes.join(','), 'fail');
  A.log(2000); // a later change, no retry needed
  await A.idle();
  check('h', 'later change syncs after the hung push', cloudDrinks(cloud), '1000,2000');
  A.hang.pull = 1;
  A.log(3000);
  await A.idle();
  check('h', 'hung pull: failed, nothing pushed', `${A.notes.at(-1)} ${cloudDrinks(cloud)}`, 'fail 1000,2000');
  A.log(4000);
  await A.idle();
  check('h', 'later change syncs after the hung pull', cloudDrinks(cloud), '1000,2000,3000,4000');
  await noLoop('h', A);
}

console.log(results.join('\n'));
console.log(fail ? `\n${fail} FAILED` : '\nall passed');
process.exit(fail ? 1 : 0);
