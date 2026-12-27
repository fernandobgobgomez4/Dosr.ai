// Weekly check-ins and body measurements (components/ProgressCloudSync.tsx): one saved document per account.
const { phone, is, reset, cloud, done } = require('./lab');
const show = (p) => p.c.checkins.map((c) => `${c.date.slice(-2)}:${c.weightKg ?? '-'}/${c.waistIn ?? '-'}`).join(' ');
const row = () => (cloud().t.progress_checkins || []).find((r) => r.user_id === 'u');
const saved = () => row().checkins.map((c) => `${c.date.slice(-2)}:${c.weightKg ?? '-'}/${c.waistIn ?? '-'}`).join(' ');
const reopen = async (p) => { await p.kill(); await p.start('u'); await p.sync(); };
(async () => {
  reset(true);
  const A = phone(), B = phone();
  await A.start('u');
  A.c.saveCheckIn({ date: '2026-12-01', weightKg: 80, waistIn: 34 });
  A.m.setNeck(15);
  await A.sync();
  await B.start('u');
  await B.sync();
  is('a new phone gets them', [show(B), B.m.measures.neckIn], ['01:80/34', 15]);

  A.c.saveCheckIn({ date: '2026-12-01', waistIn: 33 });
  A.m.setNeck(16);
  await A.sync();
  await reopen(B);
  is('changed on A: B takes it', [show(B), B.m.measures.neckIn], ['01:80/33', 16]);
  await reopen(A);
  is('and A keeps it', [show(A), A.m.measures.neckIn, saved()], ['01:80/33', 16, '01:80/33']);

  A.c.saveCheckIn({ date: '2026-12-01', waistIn: null });
  await A.sync();
  await reopen(B);
  await reopen(A);
  is('a waist cleared on A does not come back', [show(A), show(B)], ['01:80/-', '01:80/-']);

  A.c.saveCheckIn({ date: '2026-12-01', weightKg: 79 });
  await A.sync();
  B.c.saveCheckIn({ date: '2026-12-08', weightKg: 78 });
  await B.sync();
  is('B, open with the old copy, adds a week: A\'s change stands', saved(), '01:79/- 08:78/-');
  is('and B now has it too', show(B), '01:79/- 08:78/-');
  await reopen(A);
  is('A gets the new week', show(A), '01:79/- 08:78/-');

  A.net.mode = 'off';
  A.c.saveCheckIn({ date: '2026-12-01', weightKg: 77 });
  await A.kill();
  A.net.mode = 'ok';
  await A.start('u');
  await A.sync();
  is('changed offline, app closed: survives and is sent', [show(A), saved()], ['01:77/- 08:78/-', '01:77/- 08:78/-']);

  await A.kill();
  A.net.mode = 'off';
  await A.start('u');
  A.c.saveCheckIn({ date: '2026-12-15', weightKg: 76 });
  await A.sync();
  A.net.mode = 'ok';
  await A.fore();
  await A.sync();
  is('opened offline, then back online: sent without a relaunch', saved(), '01:77/- 08:78/- 15:76/-');

  A.c.removeCheckIn('2026-12-15');
  await A.kill();
  await A.start('u');
  await A.sync();
  is('one removed just before closing stays removed', [show(A), saved()], ['01:77/- 08:78/-', '01:77/- 08:78/-']);

  await reopen(B);
  const was = [show(B), saved()];
  B.net.mode = 'anon';
  B.c.saveCheckIn({ date: '2026-12-22', weightKg: 75 });
  await B.sync();
  is('sign-in ran out: nothing here or there is lost', [show(B), saved()], [was[0] + ' 22:75/-', was[1]]);
  B.net.mode = 'ok';
  await B.fore();
  await B.sync();
  is('signed in again: sent', saved(), was[1] + ' 22:75/-');

  A.net.mode = 'lost';
  A.c.saveCheckIn({ date: '2026-12-01', weightKg: 70 });
  await A.sync();
  A.c.saveCheckIn({ date: '2026-12-01', weightKg: 71 });
  A.net.mode = 'ok';
  await A.fore();
  await A.sync();
  is('the answer was lost, then changed again: the newest is saved', saved(), '01:71/- 08:78/- 22:75/-');

  A.c.saveCheckIn({ date: '2026-12-01', weightKg: 72 });
  B.c.saveCheckIn({ date: '2026-12-08', weightKg: 73 });
  await A.sync();
  await B.sync();
  is('both phones save at the same moment: neither is lost', saved(), '01:72/- 08:73/- 22:75/-');

  A.c.saveCheckIn({ date: '2026-12-08', weightKg: 60 });
  await A.sync();
  B.c.saveCheckIn({ date: '2026-12-08', waistIn: 30 });
  await B.sync();
  await reopen(A);
  is('one week, weight on A and waist on B: both stay', [saved(), show(A)], ['01:72/- 08:60/30 22:75/-', '01:72/- 08:60/30 22:75/-']);

  // The save lands, the line drops before the answer and stays down, and the old value is put back.
  for (const closed of [false, true]) {
    A.net.dropAfterWrite = true;
    A.c.saveCheckIn({ date: '2026-12-01', weightKg: 50 });
    await A.sync();
    const landed = saved();
    A.c.saveCheckIn({ date: '2026-12-01', weightKg: 72 });
    await A.sync();
    if (closed) { await A.kill(); A.net.mode = 'ok'; await A.start('u'); }
    A.net.mode = 'ok';
    await A.fore();
    await A.sync();
    await reopen(A);
    is('changed, answer lost, put back' + (closed ? ', closed' : ''), [landed, saved(), show(A)], ['01:50/- 08:60/30 22:75/-', '01:72/- 08:60/30 22:75/-', '01:72/- 08:60/30 22:75/-']);
  }

  const n = cloud().log.filter((l) => l[1] === 'progress_checkins').length;
  await reopen(A);
  await reopen(B);
  is('nothing is sent again when nothing changed', cloud().log.filter((l) => l[1] === 'progress_checkins').length - n, 0);

  await A.auth('');
  await A.auth('u2');
  await A.sync();
  is('another account sees none', [show(A), cloud().t.progress_checkins.filter((r) => r.user_id === 'u2' && r.checkins.length).length], ['', 0]);
  await A.kill();
  await B.kill();
  // A's own save keeps failing while B changes the same week's waist twice. A only ever touched the weight.
  for (const closed of [false, true]) for (const first of [33, null]) {
    reset(true);
    const C = phone(), D = phone();
    await C.start('u');
    C.c.saveCheckIn({ date: '2026-12-01', weightKg: 80, waistIn: 34 });
    C.m.setNeck(15);
    await C.sync();
    await D.start('u');
    await D.sync();
    C.net.failSaves = 'progress_checkins';
    C.c.saveCheckIn({ date: '2026-12-01', weightKg: 70 });
    await C.sync();
    D.c.saveCheckIn({ date: '2026-12-01', waistIn: first });
    D.c.saveCheckIn({ date: '2026-12-08', weightKg: 60 });
    D.m.setNeck(16);
    await D.sync();
    await C.fore();
    await C.sync();
    const seen = show(C);
    if (closed) { await C.kill(); await C.start('u'); C.net.failSaves = 'progress_checkins'; await C.sync(); }
    D.c.saveCheckIn({ date: '2026-12-01', waistIn: 32 });
    D.c.saveCheckIn({ date: '2026-12-08', weightKg: 61 });
    D.m.setNeck(17);
    await D.sync();
    C.net.failSaves = null;
    await C.fore();
    await C.sync();
    await reopen(D);
    is(`A's save fails twice while B goes 34, ${first ?? 'cleared'}, 32${closed ? ' (A closed)' : ''}`,
      [seen, saved(), show(C), show(D), C.m.measures.neckIn, D.m.measures.neckIn],
      [`01:70/${first ?? '-'} 08:60/-`, '01:70/32 08:61/-', '01:70/32 08:61/-', '01:70/32 08:61/-', 17, 17]);
    await C.kill();
    await D.kill();
  }
  // The account has no row yet, and both phones make its first save at the same moment, for the same week.
  reset(true);
  const E = phone(), F = phone();
  await E.start('u');
  await F.start('u');
  E.c.saveCheckIn({ date: '2026-12-01', weightKg: 80 });
  F.c.saveCheckIn({ date: '2026-12-01', waistIn: 34 });
  E.m.setNeck(15);
  F.m.setHips(40);
  await E.sync();
  await F.sync();
  await reopen(E);
  await reopen(F);
  is('the first save ever, from both phones at once', [saved(), show(E), show(F), E.m.measures.neckIn, E.m.measures.hipsIn, F.m.measures.neckIn, F.m.measures.hipsIn],
    ['01:80/34', '01:80/34', '01:80/34', 15, 40, 15, 40]);
  await E.kill();
  await F.kill();
  done();
})();
