# Runtime fingerprints, OTA reach, and the retired legacy dance

> Reference detail split out of `CLAUDE.md` on 2026-09-14 to keep that file short.
> `CLAUDE.md` carries the rule; this file carries the working detail behind it.

> **Decision 2026-09-14: the legacy dance is retired.** Fernando's call. Production OTAs now
> ship plainly from a clean `integration`, reaching the two 1.0.2 runtimes only. The procedure
> below is preserved in case it is ever needed again — it is not a standing practice.

## ⚠️ THE FINGERPRINT SITUATION (read before ANY production `eas update`)

**The rule still holds; the table below is September's (history).** An update reaches only installs whose runtime matches exactly.
For which build is live now and what runs on it, use `node scripts/live.mjs`.

**Rewritten 9/13 — the dance is no longer the default path.** `runtimeVersion.policy: fingerprint`
means any native-affecting change forks a new runtime, and an `eas update` reaches only installs
whose fingerprint matches **exactly**. The 1.0.2 pair added two runtimes without retiring the four
older ones, so **six are live**:

| Live runtime | Platform | Version | Reached by a plain `eas update`? |
|---|---|---|---|
| `0b28936ff1…` | iOS | **1.0.2 (build 16)** | **YES — matches `integration` HEAD** |
| `4f22459fa5…` | Android | **1.0.2 (vc 9)** | **YES — matches `integration` HEAD** |
| `dcd5c6e8…` | iOS | 1.0.1 (build 13) | no — dance only |
| `b631334f…` | Android | 1.0.1 (vc 7) | no — dance only |
| `1290042160…` | iOS | 1.0.0 | no — dance only |
| `a5a1e511…` | Android | 1.0.0 (Play v6) | no — dance only |

**Verified 9/13:** `npx expo-updates fingerprint:generate` on a clean `integration` returns
`0b28936ff1f32b63d6a665434e256858863ac91d` (iOS) and `4f22459fa5fd494b9fc574294cb8a457b163ab50`
(Android) — character-for-character the 1.0.2 build runtimes. **So a plain `eas update --branch
production` from clean `integration` reaches 1.0.2 users with no dance at all.** That is how the
9/7 spelling fix shipped.

**The dance still exists, for the legacy four only:** `git checkout ab7b051^ -- assets/images/` in
the working tree → fingerprint-check (`npx expo-updates fingerprint:generate`, expect the 1.0.1
pair) → publish → flip `app.json` to 1.0.0 (working tree only) → fingerprint-check (expect the
1.0.0 pair) → publish → restore tree → verify via `eas update:list`. Ran clean 8/25 and 9/1, 4/4
both times. **Never publish on a mismatch; never commit the flip or the asset restore.**

**Decide per ship whether the legacy four are worth it — and the case for dropping them got
stronger on 9/14**, when 1.0.2 was confirmed live on both stores. Every install that updates moves
to a 1.0.2 runtime, so the legacy four only hold users who have not updated since ~8/20. They
already missed the 9/7 spelling fix. The dance doubles the work and the risk on every ship.
**Fernando's call, not a standing rule** — the procedure above stays in force until he retires it.

**Dev channel is exempt, but stale:** the newest dev build (build 14, 8/22) sits on the 1.0.1-era
fingerprint `f609d1c0…`. **A fresh dev build is required before testing anything on today's
`integration`.**

---
