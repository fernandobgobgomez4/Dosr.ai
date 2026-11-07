// Habit events — the habit builder's five private signals (table and rules:
// supabase/migrations/0029_habit_events.sql). Fire-and-forget: at most one row
// per user, event and local day (duplicates are ignored server-side), signed-in
// users only, and a failure (offline, table not created yet) is swallowed.
// Props are numbers, booleans and the anchor key only: never a compound name,
// a dose or any health value.
import { supabase } from './supabase';
import { localDateStr } from './dates';

export type HabitEvent = 'day_sealed' | 'anchor_set' | 'evening_open' | 'welcome_back' | 'habit_day_66';
type Props = Record<string, number | boolean | string>;

// One send per event per day per app session, before the network is touched.
const sent = new Set<string>();

export function trackHabit(event: HabitEvent, props: Props = {}): void {
  const day = localDateStr();
  const key = `${event}@${day}`;
  if (sent.has(key)) return;
  sent.add(key);
  void (async () => {
    try {
      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user?.id;
      if (!userId) {
        sent.delete(key); // not signed in yet: let a later call try again
        return;
      }
      const { error } = await supabase
        .from('habit_events')
        .upsert({ user_id: userId, event, day, props }, { onConflict: 'user_id,event,day', ignoreDuplicates: true });
      if (error) console.warn('[habitEvents]', event, error.message);
    } catch (e) {
      console.warn('[habitEvents]', event, e);
    }
  })();
}
