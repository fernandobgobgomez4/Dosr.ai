// Kuma's chat, kept in one place: every screen that shows it (the chat page, Home's Kuma card) reads and
// writes the same history, daily count and in-flight reply, so none of them goes stale or overwrites another.
// Pure (no React, no network): lib/useKumaChat.ts wires it to the app, lib/kumaChat.check.ts tests it.

/** Free messages per local day (locked spec, 11-05). Pro is never counted. The server allows twice this per UTC day. */
export const FREE_DAILY_LIMIT = 3;
const KEEP = 100; // messages saved
const TURNS = 20; // earlier turns sent with a question

export type KumaMessage = { id: string; role: 'user' | 'assistant'; text: string; ts: number; local?: boolean; basis?: string };
/** A prior turn, in the shape the coach-reply Edge Function expects. */
export type KumaTurn = { role: 'user' | 'assistant'; content: string };
export type KumaCount = { date: string; count: number };
/** sent = it's in the chat · consent = waiting for "I Agree" · limit = the paywall opened · ignored = empty, or a reply is on its way */
export type KumaSendResult = 'sent' | 'consent' | 'limit' | 'ignored';
/** `waiting`: a message held for consent, per screen that asked (only that screen shows the question). */
export type KumaState = { messages: KumaMessage[]; thinking: boolean; count: KumaCount; waiting: Record<string, string> };

export type KumaSend = {
  /** The screen sending: its own consent question, its own waiting message. */
  owner: string;
  isPro: boolean;
  entitlementsKnown: boolean;
  /** The greeting on screen, kept as the first message once they start chatting. */
  seed: KumaMessage;
  /** Asks the coach. Only ever called with consent. */
  reply: (text: string, history: KumaTurn[]) => Promise<Pick<KumaMessage, 'text' | 'local' | 'basis'>>;
  onSent: () => void;
  onLimit: () => void;
};

type Store = { getItem: (k: string) => Promise<string | null>; setItem: (k: string, v: string) => Promise<unknown> };
type Chat = { state: KumaState; load: Promise<void> | null; loaded: boolean; /** The message being sent and its reply, start to finish; null = free. */ turn: Promise<void> | null; gone: boolean };

export function createKumaChat(store: Store, today: () => string) {
  // Per account: a reply still on its way when you switch lands in the account that asked, never in the new one.
  const chats = new Map<string, Chat>();
  const listeners = new Map<string, Set<() => void>>();

  const chatOf = (uid: string): Chat => {
    let c = chats.get(uid);
    if (!c) {
      c = { state: { messages: [], thinking: false, count: { date: today(), count: 0 }, waiting: {} }, load: null, loaded: !uid, turn: null, gone: false };
      chats.set(uid, c);
    }
    return c;
  };
  const put = (uid: string, c: Chat, next: Partial<KumaState>) => {
    if (c.gone) return;
    c.state = { ...c.state, ...next };
    listeners.get(uid)?.forEach((l) => l());
  };
  const read = async (key: string): Promise<unknown> => {
    try {
      const raw = await store.getItem(key);
      return raw == null ? null : JSON.parse(raw);
    } catch {
      return null; // unreadable: start from the greeting, and never lock anyone out
    }
  };
  const load = (uid: string, c: Chat) => {
    if (c.loaded) return Promise.resolve();
    c.load ??= Promise.all([read(`aiCoach:${uid}`), read(`aiCoachCount:${uid}`)]).then(([saved, count]) => {
      c.loaded = true;
      const n = count as Partial<KumaCount> | null;
      put(uid, c, {
        ...(Array.isArray(saved) && saved.length ? { messages: saved as KumaMessage[] } : {}),
        // A stored day that isn't today = 0.
        ...(n?.date === today() && typeof n.count === 'number' ? { count: { date: n.date, count: n.count } } : {}),
      });
    });
    return c.load;
  };
  const save = (uid: string, c: Chat) => {
    if (!uid || c.gone) return;
    store.setItem(`aiCoach:${uid}`, JSON.stringify(c.state.messages.slice(-KEEP))).catch(() => {});
  };

  /** ASSUMES consent. Only send() (consent granted) and accept() ("I Agree") call it. */
  const deliver = async (uid: string, text: string, o: KumaSend): Promise<KumaSendResult> => {
    const c = chatOf(uid);
    if (c.turn) return 'ignored';
    let free = () => {};
    c.turn = new Promise<void>((done) => {
      free = () => {
        c.turn = null;
        done();
      };
    });
    // Their history and today's count first, or this message would overwrite one and dodge the other.
    if (!c.loaded) await load(uid, c);
    if (c.gone) {
      free();
      return 'ignored';
    }
    const day = today();
    const used = !o.isPro && c.state.count.date === day ? c.state.count.count : 0;
    if (!o.isPro && used >= FREE_DAILY_LIMIT) {
      free();
      o.onLimit();
      return 'limit';
    }
    const before = c.state.messages;
    const history = before.filter((m) => m.id !== 'seed').slice(-TURNS).map((m): KumaTurn => ({ role: m.role, content: m.text }));
    // Counted only when we know they're on Free: isPro is false while the entitlement is still resolving.
    const counted = o.entitlementsKnown && !o.isPro;
    const count = counted ? { date: day, count: used + 1 } : c.state.count;
    put(uid, c, { messages: [...(before.length ? before : [o.seed]), { id: `u${Date.now()}`, role: 'user', text, ts: Date.now() }], thinking: true, count });
    save(uid, c);
    if (counted && uid) store.setItem(`aiCoachCount:${uid}`, JSON.stringify(count)).catch(() => {});
    o.onSent();
    void o
      .reply(text, history)
      .then((r) => {
        put(uid, c, { messages: [...c.state.messages, { id: `a${Date.now()}`, role: 'assistant', ts: Date.now(), ...r }], thinking: false });
        save(uid, c);
      })
      .catch(() => {}) // reply() answers on-device when the cloud fails, so this is only a guard
      .finally(() => {
        free();
        if (c.state.thinking) put(uid, c, { thinking: false });
      });
    return 'sent';
  };

  const hold = (uid: string, owner: string, text: string | null) => {
    const c = chatOf(uid);
    const { [owner]: had, ...rest } = c.state.waiting;
    if (text === null && had === undefined) return;
    put(uid, c, { waiting: text === null ? rest : { ...rest, [owner]: text } });
  };

  return {
    state: (uid: string) => chatOf(uid).state,
    subscribe: (uid: string, fn: () => void) => {
      const set = listeners.get(uid) ?? new Set();
      listeners.set(uid, set);
      set.add(fn);
      void load(uid, chatOf(uid));
      return () => {
        set.delete(fn);
        if (set.size) return;
        listeners.delete(uid);
        // Signed out: nothing is saved, so the chat goes with its last screen.
        if (!uid) {
          chatOf(uid).gone = true;
          chats.delete(uid);
        }
      };
    },
    /** `consented` = granted AND loaded. Without it the message waits and nothing leaves the phone. */
    send: async (uid: string, raw: string, consented: boolean, o: KumaSend): Promise<KumaSendResult> => {
      const text = raw.trim();
      if (!text || chatOf(uid).turn) return 'ignored';
      if (!consented) {
        hold(uid, o.owner, text);
        return 'consent';
      }
      hold(uid, o.owner, null); // asked again instead of answering the question
      return deliver(uid, text, o);
    },
    /** "I Agree": sends the message that waited, after a reply still on its way. It answers for the account, so no
     *  other screen keeps asking (what waited there is dropped, not sent behind their back). */
    accept: async (uid: string, o: KumaSend): Promise<KumaSendResult> => {
      const text = chatOf(uid).state.waiting[o.owner];
      const c = chatOf(uid);
      put(uid, c, { waiting: {} });
      if (!text) return 'ignored';
      if (c.turn) {
        while (c.turn) await c.turn;
        // Deleted, or switched to another account, while it waited: it must not go out from there.
        if (c.gone || !listeners.has(uid)) return 'ignored';
      }
      return deliver(uid, text, o);
    },
    /** "Not now", or the screen went away: the message is dropped, nothing is sent. */
    dismiss: (uid: string, owner: string) => hold(uid, owner, null),
    remove: (uid: string, id: string) => {
      const c = chatOf(uid);
      put(uid, c, { messages: c.state.messages.filter((m) => m.id !== id) });
      save(uid, c);
    },
    /** The account's data was wiped from this phone: forget it here too, replies still on their way included. */
    wipe: () => {
      const uids = [...chats.keys()];
      chats.forEach((c) => (c.gone = true));
      chats.clear();
      uids.forEach((uid) => listeners.get(uid)?.forEach((l) => l()));
    },
  };
}
