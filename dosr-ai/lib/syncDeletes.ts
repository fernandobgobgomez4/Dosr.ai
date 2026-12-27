// Deletes, recorded in the cloud by exact id (migration 0044: user_settings.deleted_ids + note_deletes), D10.
// Two phones on one account: a row missing from the cloud may have been deleted on the other phone, or lost
// some other way. Only a recorded delete says which, so only that removes a row from this phone.
//
// Written before the push that deletes the rows, and read after the pull that finds a row missing: by the
// time the row is gone, its record is there. Until the migration runs both calls do nothing, and a missing
// row simply stays on the phone and goes back up, as before. Ids only: nothing about what the row was.
import { supabase } from './supabase';

const CHUNK = 500;
// The column or the function isn't there (migration not run).
const MISSING = new Set(['42703', '42883', 'PGRST202', 'PGRST204']);
// The server is having a moment (overloaded, restarting, an expired sign-in): ask again, don't decide.
const PASSING = /^(08|40|53|55|57|PGRST0|PGRST30)/;
const later = (code: string | undefined) => !code || PASSING.test(code);
let off = false;

/** Which of `ids` have a recorded delete. null = the question itself failed: decide nothing now. */
export async function recordedDeletes(userId: string, list: string, ids: string[]): Promise<Set<string> | null> {
  if (off || !ids.length) return new Set();
  const { data, error } = await supabase.from('user_settings').select('deleted_ids').eq('user_id', userId).maybeSingle();
  if (error) {
    if (later(error.code)) return null;
    if (MISSING.has(error.code)) off = true;
    return new Set(); // the server said no: nothing is known to be deleted, so nothing is removed
  }
  const all = (data as { deleted_ids?: Record<string, Record<string, unknown>> | null } | null)?.deleted_ids?.[list];
  return new Set(all && typeof all === 'object' ? ids.filter((id) => Object.prototype.hasOwnProperty.call(all, id)) : []);
}

/** Record deletes (`add`) and forget the ones put back (`clear`). The server merges the ids into what's there,
 *  one phone at a time, so two phones never overwrite each other. 'off' = nowhere to record them. */
export async function noteDeletes(list: string, add: string[], clear: string[]): Promise<'done' | 'off' | 'failed'> {
  if (off) return 'off';
  for (let i = 0; i < Math.max(add.length, clear.length); i += CHUNK) {
    const { data, error } = await supabase.rpc('note_deletes', { p_list: list, p_add: add.slice(i, i + CHUNK), p_clear: clear.slice(i, i + CHUNK) });
    if (!error && data === false) return 'off'; // no settings row yet to hold it (a brand-new account)
    if (!error) continue;
    if (later(error.code)) return 'failed'; // the push waits and tries again
    // The server said no. Backing up never waits on this record: the delete still goes through, and at
    // worst another phone puts the row back.
    if (MISSING.has(error.code)) off = true;
    return 'off';
  }
  return 'done';
}
