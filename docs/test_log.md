# Test log

Live checks on the real Sprite. Date, result and output for each.

## Step 1: Sprite and connectors (2026-11-29)

### Sprite
- Sprite `followthrough` created in organization `tom-richardson`, label `followthrough` applied.
- Result: passed. `sprite info` shows the URL `https://followthrough-b65ln.sprites.app` and the label.

### Gateway, from outside a Sprite
- `curl https://api.sprites.dev/v1/gateway/list` returns `{"error":"authentication failed"}` (401), as the docs say.

### Gateway, from inside the Sprite
- Command: `sprite exec -- curl -s https://api.sprites.dev/v1/gateway/list`
- Result: passed. Lists AgentMail and OpenRouter as connected.

### AgentMail
- `GET /v0/auth/me` through the gateway: HTTP 200. Key scope: the inbox `followthrough@agentmail.to` only.
- `GET /v0/inboxes`: HTTP 403 (missing `inbox_read`), expected for an inbox-scoped key. The app uses the one inbox directly.
- `GET /v0/inboxes/followthrough@agentmail.to/messages`: HTTP 200, no messages.
- Result: passed. Nothing was sent.

### OpenRouter (writing backup)
- `POST /v1/chat/completions` through the gateway with `nvidia/nemotron-3-ultra-550b-a55b:free`, `nvidia/nemotron-3.5-lightning:free` and `baidu/ernie-5.5-flash-preview:free`: HTTP 200, each answered "ready".
- `google/gemma-4-26b-a4b-it:free` and `google/gemma-4-31b-it:free`: HTTP 429, rate limited upstream (shared free pool). The writer must retry and fall back to another model.
- `GET /v1/models`: HTTP 200, 439 models, 10 free.
- Result: passed.

### OpenAI
- Not yet connected. The Sprite's gateway list does not show it. Result: waiting on the connector.

### Box
- Not yet connected. Result: waiting on the connector. The upload check is still to do.

## Step 2: App skeleton (2026-11-29)

- `npm test`: 5 tests passed (migrations create all tables, run once and in order, a failing migration changes nothing, case status values are enforced, home page and health check answer).
- Deploy: `scripts/deploy.sh` took checkpoint v5 first, then cloned the branch to `/home/sprite/followthrough`, ran `npm ci` and created the service `web` with `--http-port 8080`.
- On the Sprite: `curl localhost:8080/healthz` returned `{"ok":true}` (HTTP 200) and the home page rendered.
- Database on the Sprite disk: `/home/sprite/followthrough/data/followthrough.db`, migration `001_init.sql` applied, 11 tables.
- `sprite-env services list` shows `web` running with `http_port` 8080.
- The Sprite link, requested from outside, is sent to the Fly sign-in page (HTTP 302), because it is private for now.
- Still to prove: opening the link after the Sprite has paused wakes the app. Needs the owner's phone (signed in to Fly) now, or the public link once sign-in exists in Step 3.
- Note: the Sprite runs Node 24. The app works on Node 22 and 24 (`engines` is `>=22`).
- Phone check (2026-11-29, 10:26): the owner opened `https://followthrough-b65ln.sprites.app` on a phone, signed in to Fly. The home page loaded with the approved sentence. Screenshot: `docs/proof/step2_phone_home.jpg`. The Sprite's state just before the request was not recorded, so the wake-after-pause check is repeated in Step 3 once the link is public, with the state checked before the request.

## Step 3: Sign-in, doorbells and keep-awake (2026-11-29)

Studied before building (ideas only, no code copied): Roost (sign-in, mail reading, daily wake), Swappy (doorbell and safety-net tick), Rusuban (Tasks API lease), Doris (untrusted data and no-leak tests), Skald (public demo page), Night Shift (keep-awake during work).

### Automated tests: `npm test`, 31 of 31 passed
- A signed-out visit to `/` goes to `/signin` (HTTP 303). Signed-out actions get 401.
- The owner's address gets one email with a 6-digit code and a link. Another address sees the same page and nothing is sent.
- A code works once, and expires after 15 minutes. A link works once, and expires after 15 minutes.
- Five wrong codes void the sign-in, even if the right code follows.
- At most three sign-in emails an hour.
- Codes, links and sessions are stored only as SHA-256 hashes (the database dump holds none of them).
- The session cookie is HttpOnly, Secure, SameSite=Lax. A session ends after 30 days.
- Signed-in actions need the CSRF token (missing, wrong and cross-site requests get 403). The sign-in forms need their own token.
- With no owner address saved, nobody can sign in and nothing is sent.
- Doorbells answer without sign-in, ignore the body (junk, broken, instruction-like and 9 KB bodies change nothing and send nothing), refuse bodies over 10 KB, and are rate limited (the 7th tick in a minute gets 429).
- A check never runs twice at once, and always releases its keep-awake hold, also when a part fails.
- No public page or doorbell answer shows private data (case title, other party, owed text, reply text, the owner address). No key-like text in the source.

### Live, on the Sprite (checkpoint v6 taken before the deploy)
- `GET /` signed out: HTTP 303 to `/signin`.
- `POST /signout` signed out: HTTP 401.
- `POST /hooks/email` with an instruction-like JSON body: HTTP 202. `POST /hooks/tick`: HTTP 202. The database shows `job_runs`: email done, tick done. Users 0, sign-in links 0 (the junk body created nothing).
- Migrations applied: `001_init.sql`, `002_signin_and_limits.sql`.
- Keep-awake against the real Tasks API: during a lease, `GET /v1/tasks` listed the task with an expiry five minutes ahead. After release the list was empty.

### Live sign-in with the owner's real address (2026-11-29)
- The owner's address was saved on the Sprite only (`scripts/configure.js owner`), not in the repo.
- First tries sent nothing: the AgentMail connector's access had been switched off in the dashboard ("connection denies all sprites by default"). The owner turned it back on.
- The next try still sent nothing, because the app kept the old connector list for 5 minutes. Fixed: a missing connector re-reads the list once (`test/gateway.test.js`). Checkpoint v8 before that deploy.
- Then the email arrived in the owner's Gmail with a code and a link.
- The first code entry hit Fly's "The Sprite isn't answering" page (HTTP 502) while the Sprite woke: `docs/proof/step3_502_on_wake.jpg`. The app itself had no record of that request.
- A later entry said "That didn't work": the owner typed the code from the earlier email, and the app only checked the newest code. Fixed: every code still within its 15 minutes works, wrong guesses count across all of them, and signing in voids the rest (`test/signin.test.js`, 3 new tests). Checkpoint v9 before that deploy.
- The owner then signed in on the phone with the emailed code at 09:57:28 UTC: `docs/proof/step3_code_waking.jpg` (the "Waking up" note showing while the request waited) and `docs/proof/step3_signed_in.jpg` (home page with Sign out). The database shows that code as used, with one 30 day session.

### Link made public (2026-11-29, after the live sign-in worked)
- `sprite config update --url-auth public`. Checked from outside the Sprite:
  - `GET /`: HTTP 303 to `/signin` (0.33 s, Sprite was cold before the request).
  - `GET /signin`, `/demo`, `/healthz`: HTTP 200.
  - `POST /signout` signed out: HTTP 401.

### Waking on request (Roost's warning)
- Service stopped by hand (`sprite-env services stop web`): its state became "failed" and it did **not** start on request. Three requests to the public link got HTTP 502 (0.4 s, 30.3 s, 30.5 s). Started again by hand: HTTP 200 in 0.21 s.
- Service crashed (`kill -9`): the runtime restarted it within 5 seconds and the link answered HTTP 200 in 0.10 s.
- Rule: never stop the service by hand. `scripts/deploy.sh` uses restart, not stop.

### Wake times after real pauses (2026-11-29, measured from outside, public link)
| Idle before the request | Sprite state before | First page | Next page |
|---|---|---|---|
| 1 minute | warm | 0.27 s | 0.27 s |
| 3 minutes | warm | 0.29 s | 0.23 s |
| about 6.5 minutes (a manual tick ran at 10:04) | cold | 0.32 s | 0.27 s |
| 15 minutes | cold | 1.15 s | 0.31 s |
All HTTP 200. The longest first load was 1.15 s, after 15 minutes asleep. The 502 the owner saw earlier happened once, during the first sign-in tries; it did not happen in these four checks. Still watched.

### The 30 minute check
- `tick.yml` pushed to `main` (owner's OK). Started once by hand from GitHub at 10:04 UTC: **success** in 7 s (the workflow fails on any error answer, so the doorbell accepted it). https://github.com/Datwebguy/followthrough-/actions/runs/46250489337
- The first scheduled slot (10:07 UTC) did **not** run. GitHub skipped or delayed it, as other builders reported.
- Railway was tried as a more reliable caller (owner's request): refused, "Free plan resource provision limit exceeded". Nothing was created there.
- Railway, again, inside the owner's existing project `greenlight` (owner's OK; nothing else there touched): a function `followthrough-tick`, cron `17,47 * * * *`, source in `scripts/railway_tick.ts`.
  - Run when created, 10:42 UTC: Railway log "attempt 1: HTTP 202 {"ok":true,"started":true}"; the Sprite recorded a tick at 10:42:34.
  - Railway's API tool failed to set the schedule directly ("updateVmCronSchedule is not a function"); staging the change and applying it worked. Only that one change was applied (checked first, marked not destructive).
  - First scheduled slot (10:47) ran late: Railway logged HTTP 202; the Sprite recorded a tick at 11:00:21 that came from neither GitHub (no new runs) nor me.
  - **11:17 slot: on schedule.** Sprite recorded a tick at 11:18:42; Railway logged "attempt 1: HTTP 202" at 11:18:49. Railway takes about 1.5 minutes to start the job.
- GitHub scheduled slots 10:07, 10:37 and 11:07 did not run. GitHub stays as the backup only.

### Still to prove
