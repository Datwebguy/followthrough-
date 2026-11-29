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
