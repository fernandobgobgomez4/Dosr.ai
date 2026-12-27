// One push at a time per table (D10). Two at once can land in either order: a slow "add" that lands after the
// "delete" that followed it brings the row back, and nothing on the phone remembers. So a change made while a
// push is out waits for its answer, then the newest state goes.
//
// A push that never answers gives up its place after CAP_MS and counts as failed, but it may still land. Until
// it answers, nothing is settled (the rows stay marked as unsure), and when it does everything unsure is sent
// again, so the newest state always lands last. A relaunch keeps the marks (lib/syncMarks.ts).
import { supabase } from './supabase';
import { bumpPush, noteSync, syncGen } from './syncHealth';

const CAP_MS = 90_000;
// A batch of photos on a weak line is slow, not hung: a second run beside it would upload them twice.
const PHOTO_CAP_MS = 15 * 60_000;
type Lane = { gen: number; busy: object | null; again: boolean; late: number };
const lanes = new Map<string, Lane>();

/** Is there a sign-in to send with? Without one the server gives no error: it shows no rows, and says a delete
 *  worked without doing it. Neither is an answer about this account (D11). */
export async function hasSignIn(): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  return !!data.session;
}
/** A read of the account's own data; null, like a failed one, when there's no sign-in. */
export const readSignedIn = async <T>(read: () => Promise<T>): Promise<T | null> => ((await hasSignIn()) ? read() : null);
// Counts as offline, so it tries again.
async function mustSignIn() {
  if (!(await hasSignIn())) throw new TypeError('network: no sign-in to send with');
}

/** Send now, or once the push that's out is done. `start` runs at once and marks what's about to be sent as
 *  unsure; what it returns does the sending. Marking can't wait for the sign-in check: that can take seconds, and
 *  a change put back meanwhile would look like nothing happened (D11). `settle` runs only when the send was
 *  confirmed, for the same account, with nothing older still able to land. */
export function runPush(tag: string, start: (gen: number) => () => Promise<boolean>, settle: () => void) {
  const gen = syncGen();
  let lane = lanes.get(tag);
  if (!lane || lane.gen !== gen) lanes.set(tag, (lane = { gen, busy: null, again: false, late: 0 }));
  const l = lane;
  if (l.busy) {
    l.again = true;
    return;
  }
  const me = {};
  l.busy = me;
  // An older push that can still land may land on top of this one, whenever it answers: then this one settles
  // nothing, and one more goes once the older is in.
  const clean = l.late === 0;
  const next = () => {
    if (!l.again || gen !== syncGen()) return;
    l.again = false;
    bumpPush(tag);
  };
  const cap = setTimeout(() => {
    l.busy = null;
    l.late += 1;
    noteSync(tag, false, undefined, gen);
    next();
  }, tag === 'progressPhotos' ? PHOTO_CAP_MS : CAP_MS);
  const end = (ok: boolean, e?: unknown) => {
    clearTimeout(cap);
    if (l.busy !== me) {
      l.late -= 1;
      if (gen === syncGen()) bumpPush(tag);
      return;
    }
    l.busy = null;
    noteSync(tag, ok, e, gen);
    if (ok && gen === syncGen() && clean) settle();
    if (ok && !clean && !l.late) l.again = true;
    next();
  };
  const send = start(gen);
  mustSignIn().then(() => gen === syncGen() && send()).then(end, (e) => end(false, e));
}
