// Two phones on one account doing random things in a random order, from a seed. Each row belongs to one phone
// (only that phone changes or deletes it), so there is one right answer: what its phone last did. Rows marked
// "both" are changed by either phone; there the two phones only have to end up the same as the cloud.
// Same SEED = same steps and the same request times. The cloud here has migration 0044.
const { phone, wait, is, reset, cloud, done, rnd, settled } = require('./lab');
const pick = (a) => a[Math.floor(rnd() * a.length)];
const STEPS = Number(process.env.STEPS || 30);
const day = (n) => `2026-11-${String(n).padStart(2, '0')}`;
const LISTS = {
  dose: { at: (p) => p.d.doses, set: (p, f) => p.d.setDoses(f), id: (x) => String(x.id), make: (id, v) => ({ id: Number(id), peptide: v, dose: 'x', time: '08:00', date: '2026-12-20', site: '' }), val: (x) => x.peptide, cloud: () => (cloud().t.dose_logs || []).map((r) => [String(r.local_id), r.peptide]) },
  stack: { at: (p) => p.d.protocols, set: (p, f) => p.d.setProtocols(f), id: (x) => String(x.id), make: (id, v) => ({ id: Number(id), name: 'S' + id, items: [{ compound: v, dose: 'x', freq: 'Daily' }, { compound: v + '2', dose: 'x', freq: 'Daily' }] }), val: (x) => x.items.map((i) => i.compound).join('+') },
  weight: { at: (p) => p.d.weights, set: (p, f) => p.d.setWeights(f), id: (x) => x.date, make: (id, v) => ({ date: id, kg: Number(v.slice(1)) }), val: (x) => 'v' + x.kg },
  fav: { at: (p) => p.d.foodFavorites, set: (p, f) => p.d.setFoodFavorites(f), id: (x) => x, make: (id) => id, val: () => '' },
  // One field of one week: A changes weights, B waists, often in the same week. No screen deletes one. Read once per launch.
  checkin: {
    keep: true,
    at: (p) => p.c.checkins.flatMap((c) => ['weightKg', 'waistIn'].filter((f) => c[f] != null).map((f) => ({ id: `${c.date} ${f}`, n: c[f] }))),
    set: (p, f) => { const was = LISTS.checkin.at(p); f(was).filter((x) => !was.some((w) => w.id === x.id && w.n === x.n)).forEach((x) => p.c.saveCheckIn({ date: x.id.slice(0, 10), [x.id.slice(11)]: x.n })); },
    id: (x) => x.id, make: (id, v) => ({ id, n: Number(v.slice(1)) }), val: (x) => 'v' + x.n,
  },
};
(async () => {
  reset(true);
  const P = [phone(), phone()];
  for (const p of P) await p.start('u');
  const want = {}; // "dose 12" -> value, or null once deleted
  const log = [];
  let next = 1;
  const nick = ['', ''];
  for (let step = 0; step < STEPS; step++) {
    const who = Math.floor(rnd() * 2), p = P[who], roll = rnd();
    const say = (x) => log.push(`${'AB'[who]} ${x}`);
    if (p.dead) { if (p.net.mode === 'anon') p.net.mode = 'ok'; say('open'); await p.start('u'); continue; }
    if (roll < 0.6) {
      const kind = pick(Object.keys(LISTS)), L = LISTS[kind], v = 'v' + (100 + step);
const has = new Set(L.at(p).map(L.id));
      const mine = Object.keys(want).filter((k) => k.startsWith(kind + ' ') && want[k].v !== null && want[k].who !== 1 - who).map((k) => k.slice(kind.length + 1)).filter((id) => has.has(id));
      const act = mine.length ? pick(L.keep ? ['add', 'edit'] : ['add', 'edit', 'delete', 'delete']) : 'add';
      if (act === 'add') {
        const n = next++, id = L.keep ? `2026-10-0${(n % 4) + 1} ${who ? 'waistIn' : 'weightKg'}` : kind === 'weight' ? day((n % 28) + 1) : kind === 'fav' ? 'f' + n : String(n);
        if (want[`${kind} ${id}`]) continue;
        const both = !L.keep && rnd() < 0.2;
        say(`add ${kind} ${id} ${v}${both ? ' (both)' : ''}`);
        L.set(p, (l) => [...l, L.make(id, v)]);
        want[`${kind} ${id}`] = { who: both ? 2 : who, v: L.val(L.make(id, v)) };
      } else {
        const id = pick(mine), w = want[`${kind} ${id}`];
        say(`${act} ${kind} ${id} ${v}`);
        L.set(p, (l) => (act === 'delete' ? l.filter((x) => L.id(x) !== id) : l.map((x) => (L.id(x) === id ? L.make(id, v) : x))));
        w.v = act === 'delete' ? null : L.val(L.make(id, v));
      }
      if (rnd() < 0.15 && who === 0) { nick[0] = 'n' + step; say('nickname ' + nick[0]); p.d.setNickname(nick[0]); }
    } else if (roll < 0.72) { p.net.mode = pick(['ok', 'ok', 'off', 'lost', 'anon']); say('net ' + p.net.mode); }
    else if (roll < 0.8) { say('close'); await p.kill(); }
    else if (roll < 0.88) { say('back to the app'); await p.fore(); }
    else { const ms = Math.floor(rnd() * 200); say('wait ' + ms); await wait(ms); }
  }
  // Everyone back online. Goals, favourites and the profile are read once per launch, so the phones are reopened.
  for (let round = 0; round < 4; round++) for (const p of P) { if (!p.dead) { p.net.mode = 'ok'; await p.fore(); await p.sync(); await p.kill(); } p.net.mode = 'ok'; await p.start('u'); await p.sync(); }
  await settled();
  const show = (p, kind) => Object.fromEntries(LISTS[kind].at(p).map((x) => [LISTS[kind].id(x), LISTS[kind].val(x)]).sort());
  for (const kind of Object.keys(LISTS)) {
    const [a, b] = P.map((p) => show(p, kind));
    is(`${kind}: both phones the same`, a, b);
    const owned = Object.entries(want).filter(([k, w]) => k.startsWith(kind + ' ') && w.who !== 2);
    const right = Object.fromEntries(owned.filter(([, w]) => w.v !== null).map(([k, w]) => [k.slice(kind.length + 1), w.v]).sort());
    is(`${kind}: what its phone last did`, Object.fromEntries(Object.entries(a).filter(([id]) => want[`${kind} ${id}`]?.who !== 2)), right);
  }
  is('dose: the cloud has the same', Object.fromEntries(LISTS.dose.cloud().sort()), show(P[0], 'dose'));
  // A lost answer can leave an item's row twice in the cloud. The pull keeps the newest, so nobody sees it.
  const fresh = phone();
  await fresh.start('u');
  await fresh.sync();
  for (const kind of Object.keys(LISTS)) is(`${kind}: a new phone gets the same`, show(fresh, kind), show(P[0], kind));
  await fresh.kill();
  is('nickname', [P[0].d.nickname, P[1].d.nickname], [nick[0], nick[0]]);
  if (process.env.V) for (const p of P) console.log(p.disk['dosr_syncEdits:u'], p.d.nickname, cloud().t.profiles);
  for (const p of P) await p.kill();
  done(log);
})();
