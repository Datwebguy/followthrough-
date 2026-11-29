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

### Still to prove (needs the owner's address, or the link made public)
- A real sign-in code and link emailed to the owner's address, then used once on the phone. Blocked: the address was left blank.
- The link made public, only after the live sign-in works.
- Waking on request: a stopped or paused service starts again on a request to the public link (Roost reported that a stopped service did not).
- The 30 minute check running on schedule from GitHub Actions. Blocked: scheduled workflows only run from the default branch, so `tick.yml` has to reach `main`.
- cron-job.org as a second caller (owner action).
