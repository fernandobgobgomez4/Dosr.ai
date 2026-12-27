// The app's one record of unsent changes (lib/syncMarks.ts), kept on the phone through lib/storage.ts: a mark
// joins the same disk write as the change it describes. Keys end in the account's id like its lists do, so
// delete-account's wipe takes them.
import { scopedKey } from './localUserId';
import { onPersistentWipe, readPersistentValue, updatePersistentValue } from './storage';
import { createSyncMarks, NO_EDITS, type Edits, type IdMap } from './syncMarks';

const KEY = { seen: 'syncSeen', edits: 'syncEdits' } as const;

export const syncMarks = createSyncMarks({
  load: async (owner) => ({
    seen: await readPersistentValue<IdMap>(scopedKey(KEY.seen, owner), {}),
    edits: await readPersistentValue<Edits>(scopedKey(KEY.edits, owner), NO_EDITS),
  }),
  save: (owner, what, value) => updatePersistentValue<unknown>(scopedKey(KEY[what], owner), () => value, null),
});
onPersistentWipe(syncMarks.close);
