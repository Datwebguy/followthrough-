# Sprites: what we rely on

All facts below come from the Sprites docs (links in RESOURCES.md), read Nov 29, 2026.

## What a Sprite is
A hardware-isolated Linux computer for agents: 8 vCPUs, managed memory and 100 GB of storage. It runs while something is using it and pauses when idle (about 30 seconds). Compute is billed only while it's active.

## Lifecycle
- **Warm pause:** the VM is suspended with memory intact. It wakes in 100 to 500 ms and processes resume.
- **Cold pause:** after a longer idle period, memory is dropped. It wakes in 1 to 2 seconds and processes start fresh.
- Open TCP connections drop on any pause.
- **Disk persists**, including files, packages and SQLite databases. Memory doesn't. Treat `/tmp` as scratch.

**What this means for us:** keep all state in SQLite on disk. Never rely on in-memory timers.

## Services
- A service is a process the runtime owns. It starts at boot, restarts on crash and returns after a cold wake.
- `--http-port` routes the Sprite's URL to our app and **starts the app on an incoming request**. Only one service can have an HTTP port.
- Create ours with:
  ```
  sprite-env services create web --cmd node --args "server.js" --dir /home/sprite/followthrough --http-port 8080
  ```
- Logs: `/.sprite/logs/services/web.log`
- Tested on our Sprite (Nov 29, 2026): a service **stopped by hand** stays down and the URL answers 502, even on request. A **crashed** service is restarted by the runtime within seconds. So never stop `web` by hand; restart it.

## The Sprite URL
- The format is `https://<name>-<org-id>.sprites.app`. Run `sprite info` to see it.
- It's **private by default**: only the org can reach it.
- `sprite config update --url-auth public` makes it public. The docs say to use this for demos and webhooks only.

**What this means for us:** outside callers (the email doorbell and the daily wake) need a public URL. So the URL is public and **the app has its own sign-in**. Every page and action checks it.

## Keeping a run alive
- The **Tasks API**, on the socket `/.sprite/api.sock`, holds the Sprite awake for up to 1 hour per task.
- We use it only while processing a batch, such as reading new mail and drafting replies, so the run isn't cut off mid-way. We release it when finished.

## Checkpoints
- Copy-on-write snapshots of the filesystem, taken automatically after work, on idle and on shutdown, or by hand.
- You can restore to any checkpoint.
- We take a manual checkpoint before every database migration and before each deploy.

## Connectors
- A credential stored once in the org, plus a deny-by-default access policy and a gateway endpoint:
  `https://api.sprites.dev/v1/gateway/<provider>/<connection_id>/<path>`
- No `Authorization` header is needed. The gateway identifies the calling Sprite.
- Calls only work **from inside a running Sprite**, not from a laptop or CI.
- Access is granted by Sprite name prefix, Sprite labels or allow-all. We use the label `followthrough`.
- Endpoint allow and block lists can narrow each connector. These are set through the Connectors API. Block rules win.
- `curl -s https://api.sprites.dev/v1/gateway/list` shows connected providers.
- The Gateway Playground on each connector's page tests calls without code.
- **OpenRouter** is a connector you add with your own OpenRouter key. The managed one-click version was not offered on our account on Nov 29, 2026 (checked in the dashboard and the gateway list).

## Common gateway errors
- `403 connection denies all sprites by default`: grant access to our Sprite.
- `403 endpoint not allowed`: check the allow and block lists.
- `401` from the gateway: the call didn't come from inside a Sprite.
