// npx sucrase-node lib/kumaChat.check.ts: Kuma's consent, daily limit and account switch. No network: replies are stubs.
import { createKumaChat, type KumaMessage, type KumaSend, type KumaTurn } from './kumaChat';

let failed = 0;
const is = (name: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) return;
  failed++;
  console.log(`FAIL ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
};
const tick = () => new Promise((r) => setTimeout(r, 0));
const seed: KumaMessage = { id: 'seed', role: 'assistant', text: 'Hey', ts: 0 };

/** One phone: its storage, its date, every question that reached the coach. */
const phone = (disk: Record<string, unknown> = {}) => {
  const saved = new Map(Object.entries(disk).map(([k, v]) => [k, JSON.stringify(v)]));
  const p = { day: '2026-12-26', asked: [] as { text: string; history: KumaTurn[] }[], paywalls: 0, sent: 0, answer: null as null | (() => void), slow: false };
  const chat = createKumaChat({ getItem: async (k) => saved.get(k) ?? null, setItem: async (k, v) => void saved.set(k, v) }, () => p.day);
  const how = (owner: string, over: Partial<KumaSend> = {}): KumaSend => ({
    owner, isPro: false, entitlementsKnown: true, seed,
    reply: (text, history) => {
      p.asked.push({ text, history });
      const r = { text: `re ${text}`, basis: 'b' };
      return p.slow ? new Promise((done) => { p.answer = () => done(r); }) : Promise.resolve(r);
    },
    onSent: () => void p.sent++,
    onLimit: () => void p.paywalls++,
    ...over,
  });
  const disk1 = (k: string) => JSON.parse(saved.get(k) ?? 'null');
  const texts = (uid: string) => chat.state(uid).messages.map((m) => m.text);
  return { p, chat, how, disk: disk1, texts, saved };
};

const main = async () => {
  // ── Consent ──
  {
    const { p, chat, how, texts, saved } = phone();
    chat.subscribe('A', () => {});
    is('no consent: the message waits', await chat.send('A', ' hi ', false, how('page')), 'consent');
    await tick();
    is('no consent: nothing reaches the coach', [p.asked.length, texts('A').length, saved.size], [0, 0, 0]);
    is('only the screen that asked shows the question', Object.keys(chat.state('A').waiting), ['page']);
    chat.dismiss('A', 'page');
    is('Not now, then a stray I Agree: nothing is sent', [await chat.accept('A', how('page')), p.asked.length], ['ignored', 0]);
    await chat.send('A', 'one', false, how('card'));
    is('I Agree sends the message that waited', [await chat.accept('A', how('card')), p.asked.map((a) => a.text)], ['sent', ['one']]);
    await tick();
    is('it shows once, answered', texts('A'), ['Hey', 'one', 're one']);
    is('nothing waits any more', chat.state('A').waiting, {});
    // Two screens open, both asked: agreeing on one settles it for both.
    await chat.send('A', 'old', false, how('card'));
    await chat.send('A', 'two', false, how('page'));
    is('agreed on the page: the card stops asking, its message isn\'t sent', [await chat.accept('A', how('page')), chat.state('A').waiting, p.asked.map((a) => a.text)], ['sent', {}, ['one', 'two']]);
    await tick();
    await chat.send('A', 'held', false, how('card'));
    is('a send with consent closes that screen\'s old question', [await chat.send('A', 'three', true, how('card')), chat.state('A').waiting], ['sent', {}]);
    await tick();
    // I Agree while another screen's reply is on its way: it goes right after, never lost.
    await chat.send('A', 'waited', false, how('card'));
    p.slow = true;
    await chat.send('A', 'busy', true, how('page', { isPro: true }));
    const agreed = chat.accept('A', how('card', { isPro: true }));
    await tick();
    is('it waits for the reply', p.asked[p.asked.length - 1].text, 'busy');
    p.slow = false; p.answer?.();
    is('then it is sent', [await agreed, p.asked[p.asked.length - 1].text, chat.state('A').waiting], ['sent', 'waited', {}]);
    await tick();
    is('all of it in order', texts('A').slice(-4), ['busy', 're busy', 'waited', 're waited']);
    is('empty text', await chat.send('A', '  ', true, how('page')), 'ignored');
  }
  // ── The daily limit ──
  {
    const { p, chat, how, disk, texts } = phone({ 'aiCoachCount:A': { date: '2026-12-26', count: 1 } });
    // Sent before the count was read from the phone: it still counts from 1.
    await chat.send('A', '2', true, how('page')); await tick();
    await chat.send('A', '3', true, how('card')); await tick();
    is('one count for both screens, saved', [chat.state('A').count.count, disk('aiCoachCount:A')], [3, { date: '2026-12-26', count: 3 }]);
    is('the 4th opens the paywall and sends nothing', [await chat.send('A', '4', true, how('page')), p.paywalls, p.asked.length, texts('A').includes('4')], ['limit', 1, 2, false]);
    is('I Agree can\'t pass the limit either', [await chat.send('A', '4', false, how('page')), await chat.accept('A', how('page')), p.asked.length], ['consent', 'limit', 2]);
    is('Pro has no limit and isn\'t counted', [await chat.send('A', '5', true, how('page', { isPro: true })), chat.state('A').count.count], ['sent', 3]); await tick();
    p.day = '2026-12-27';
    is('a new day starts at 1', [await chat.send('A', '6', true, how('page')), chat.state('A').count], ['sent', { date: '2026-12-27', count: 1 }]); await tick();
    await chat.send('A', '7', true, how('page', { entitlementsKnown: false })); await tick();
    is('not counted while Pro is still unknown', [chat.state('A').count.count, disk('aiCoachCount:A').count], [1, 1]);
  }
  {
    const { chat, how } = phone({ 'aiCoachCount:A': { date: '2026-12-25', count: 3 } });
    is('yesterday\'s count doesn\'t block today', await chat.send('A', 'x', true, how('page')), 'sent');
  }
  // ── One history for both screens ──
  {
    const old = Array.from({ length: 100 }, (_, i): KumaMessage => ({ id: `m${i}`, role: i % 2 ? 'assistant' : 'user', text: `t${i}`, ts: i }));
    const { p, chat, how, disk, texts } = phone({ 'aiCoach:A': old });
    let page = 0, card = 0;
    chat.subscribe('A', () => void page++);
    chat.subscribe('A', () => void card++);
    p.slow = true;
    const first = chat.send('A', 'q', true, how('card')); // before the history was read
    is('a second send while one is on its way', await chat.send('A', 'q2', true, how('page')), 'ignored');
    is('sent', await first, 'sent');
    is('both screens hear it', [page > 0, page === card, chat.state('A').thinking], [true, true, true]);
    is('the last 20 turns go along, without this one', [p.asked[0].history.length, p.asked[0].history[19].content], [20, 't99']);
    const both: unknown[] = [];
    chat.subscribe('A', () => void both.push([texts('A').length, chat.state('A').thinking]));
    p.answer?.(); await tick();
    is('the reply and the end of "thinking" arrive together', both, [[102, false]]);
    is('answered on top of the old history', [texts('A').length, texts('A').slice(-2), chat.state('A').thinking], [102, ['q', 're q'], false]);
    is('the last 100 are saved', [disk('aiCoach:A').length, disk('aiCoach:A')[99].text], [100, 're q']);
    chat.remove('A', chat.state('A').messages[101].id);
    is('a hidden reply is gone, saved too', [texts('A').length, disk('aiCoach:A')[99].text], [101, 'q']);
  }
  {
    const { p, chat, how } = phone();
    await chat.send('A', 'q', true, how('page')); await tick();
    await chat.send('A', 'r', true, how('page')); await tick();
    is('the greeting is never sent as history', p.asked[1].history.map((t) => t.content), ['q', 're q']);
  }
  // ── Account switch ──
  {
    const { p, chat, how, disk, texts } = phone({ 'aiCoach:B': [{ id: 'b1', role: 'user', text: 'B only', ts: 1 }] });
    p.slow = true;
    const offA = chat.subscribe('A', () => {});
    await chat.send('A', 'from A', true, how('page'));
    offA(); // A signs out while the reply is on its way
    chat.subscribe('B', () => {}); await tick();
    is('B sees only B', [texts('B'), chat.state('B').thinking, chat.state('B').count.count], [['B only'], false, 0]);
    p.answer?.(); await tick();
    is('A\'s reply lands in A, never in B', [texts('A').slice(1), texts('B'), disk('aiCoach:B').length, disk('aiCoach:A').length], [['from A', 're from A'], ['B only'], 1, 3]);
    await chat.send('A', 'waits', false, how('page'));
    is('a message waiting in A can\'t be agreed to from B', [await chat.accept('B', how('page')), p.asked.length], ['ignored', 1]);
  }
  // ── Signed out, and a deleted account ──
  {
    const { chat, how, saved, texts } = phone();
    const off = chat.subscribe('', () => {});
    await chat.send('', 'hi', true, how('page')); await tick();
    is('signed out: it works, nothing saved', [texts('').length, saved.size], [3, 0]);
    off();
    is('signed out: gone with its screen', texts(''), []);
  }
  {
    const { p, chat, how, saved, texts } = phone();
    p.slow = true;
    chat.subscribe('A', () => {});
    await chat.send('A', 'q', true, how('page'));
    saved.clear(); chat.wipe();
    p.answer?.(); await tick();
    is('account deleted: a late reply saves nothing back', [texts('A'), saved.size], [[], 0]);
  }
  // Agreed while a reply was on its way, then the account was deleted, or left.
  for (const end of ['wipe', 'switch'] as const) {
    const { p, chat, how, saved } = phone();
    const off = chat.subscribe('A', () => {});
    await chat.send('A', 'held', false, how('card'));
    p.slow = true;
    await chat.send('A', 'q', true, how('page'));
    const agreed = chat.accept('A', how('card'));
    if (end === 'wipe') { saved.clear(); chat.wipe(); } else off();
    p.answer?.();
    is(`${end}: the held message never goes out`, [await agreed, p.asked.map((a) => a.text)], ['ignored', ['q']]);
    await tick();
    if (end === 'wipe') is('wipe: nothing is written back', saved.size, 0);
  }
  if (failed) throw new Error(`${failed} failed`);
};
main();
