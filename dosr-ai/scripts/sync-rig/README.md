# Sync rig

The app's real sync, storage and onboarding code on made-up phones and one made-up cloud. No network, no Supabase, no Sentry.
Not in the gate: a full run takes minutes. Run it when a change touches `lib/SessionContext.tsx`, `lib/storage.ts` or any `*Sync*` / `sync*` file.

```
node scripts/sync-rig/run.mjs                          20 seeds
node scripts/sync-rig/run.mjs --seeds 100 --jobs 8     more, faster (needs free memory)
node scripts/sync-rig/run.mjs --only fuzz --from 26 --seeds 1     one seed again
```

The first run installs two test packages in the computer's temp folder. That is the only time it goes online.

| File | What it checks |
|---|---|
| `phones.js` | two phones, offline, app closed, sign-out, with and without migration 0044 |
| `lost-answers.js` | a write lands but its answer never arrives |
| `lanes.js`, `lane-alone.js` | overlapping, hung and late uploads |
| `onboarding.js` | the plan from onboarding meets an account that already has data |
| `checkins.js` | weekly check-ins and body measurements |
| `storage.js` | `lib/storage.ts` |
| `migration.js` | 0044 in a throwaway Postgres |
| `fuzz.js` | random steps on two phones; every row must end as its own phone last left it, and a new phone must see the same |

`SEED` sets how long every request and disk call takes, and `fuzz.js`'s steps. A failure prints its seed and steps. The steps repeat exactly; the timing repeats closely, not to the millisecond, so a rare failure can need a few tries.
`DOSR_ROOT=<path to another dosr-ai folder>` runs the same tests on that copy's code.

App time runs 20 times faster. `sync()` waits until the app has nothing left to do, so a busy computer can't fail a run.

Known and accepted: before 0044 runs, a delete can be put back by a second phone. After a lost answer, a stack's rows can be in the cloud twice; the pull keeps the newest.
