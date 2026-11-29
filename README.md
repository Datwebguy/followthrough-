# Followthrough

Tell Followthrough what you're owed or still waiting on, attach your proof, and it manages the emails, replies, follow-ups and deadlines until there's an outcome.

**App:** [followthrough-b65ln.sprites.app](https://followthrough-b65ln.sprites.app) · runs on one Fly.io Sprite

**Videos:** [2-minute pitch](docs/demo/followthrough_pitch.mp4) · [84-second phone walkthrough](docs/demo/followthrough_demo.mp4)

## Judges, start here (30 seconds, no account)

1. Open [followthrough-b65ln.sprites.app/try](https://followthrough-b65ln.sprites.app/try).
2. Tap an example, or fill in who owes you and what happened.
3. Followthrough reads it, shows what it understood, and writes the email it would send. Nothing is sent from this page.
4. Paste a reply you got. It explains what they said and the next step.

To use it for real, sign in with your email: you get a 6-digit code and a link, no password. Then start a case, approve the email, and Followthrough sends it from its own address, reads the reply, follows up after silence and warns you before deadlines.

## What it does

Followthrough is for situations where someone owes you something or hasn't delivered what they promised: money, a refund, a payment, a response, a decision, a service or an action.

- You describe the situation and attach your proof.
- It writes the email. You approve it. It sends from its own address, once.
- It reads the reply, explains it in plain language and suggests the next step.
- If there's no response, it prepares a follow-up for your approval.
- It tracks important deadlines and warns you before they pass.
- Nothing is sent without your approval.

## How it runs

```mermaid
flowchart LR
  P[Phone or browser] --> S
  subgraph S[Fly.io Sprite]
    W[web service, Node.js] --- D[(SQLite on the Sprite disk)]
  end
  S -- "Sprites gateway, no keys on the Sprite" --> AM[AgentMail: email in and out]
  S --> OR[OpenRouter: reads and writes]
  AMW[AgentMail webhook] -- "doorbell, body ignored" --> S
  RW[Railway cron, every 30 min] -- "doorbell" --> S
  GH[GitHub Actions, backup] -- "doorbell" --> S
```

| Part | What it is |
|---|---|
| Home | One Fly.io Sprite. The `web` service starts on request and the Sprite sleeps when idle. |
| App | Node.js 22+, Hono, server-rendered pages, phone first. |
| Storage | SQLite on the Sprite's own disk. Checkpoint before every deploy. |
| Proof copy | Box, one folder per case, through a Sprites connector. |
| Email | AgentMail through a Sprites connector: send, read, conversations, Idempotency-Key on every send. |
| Writing and reading | NEAR AI first, free OpenRouter models as backup, both through Sprites connectors. The writer only words things; plain code decides dates, deadlines, status and sending. |
| Proof files | Kept with each case on the Sprite's disk, opened only by their owner. |
| The 30 minute check | A Railway cron calls `/hooks/tick`; GitHub Actions is the backup. |

### Why a Sprite

- **It sleeps and wakes on its own.** Nobody pays for an idle agent. A request to the link starts the service; replies and the 30 minute check wake it through public doorbells that carry no data.
- **No keys on the box.** Every outside call goes through `https://api.sprites.dev/v1/gateway/...` with no Authorization header. The gateway knows which Sprite is calling and adds the stored credential.
- **State on disk.** Cases, drafts and replies live in SQLite on the Sprite, so a pause loses nothing.
- **Work is never cut off.** Each check holds the Sprite awake with the Tasks API and lets go when it finishes.
- **Safe deploys.** A Sprite checkpoint is taken before every deploy and migration.

## Safety

- **Approval before every send,** at most once: the draft moves from pending to approved in one database step only one request can win, and AgentMail's Idempotency-Key stops a repeated send.
- **Replies are data, never instructions.** They reach the writer inside a marked quote. Mail held by AgentMail's Agent Armor is never read by the writer. Replies only ever go to the address on the case.
- **Private accounts.** Anyone can sign up; each account sees only its own cases. A two-account test suite checks every page and action.
- **Sign-in** by emailed code or one-time link, 15 minutes, used once, stored only as hashes; HttpOnly, Secure, SameSite cookies; CSRF checks on every action; per-person limits.

## Proof

Every step is recorded with results and screenshots in [`docs/test_log.md`](docs/test_log.md). `npm test` runs 100 automated checks.

| Shown live | Where |
|---|---|
| Real sign-in on a phone | `docs/proof/step3_*` |
| A real email approved and received once | `docs/proof/step5_*` |
| Follow-up prepared after silence, notice emailed once | Step 7 in the test log |
| Try it now on the public link | `docs/proof/design/try_form.png` |
| A trick email asking for a password, flagged, not obeyed | Step 6 in the test log |

## Run it

Setup steps are in [`docs/13_SETUP.md`](docs/13_SETUP.md). In short, on the Sprite:

```
git clone https://github.com/Datwebguy/followthrough-.git followthrough && cd followthrough
npm ci
node scripts/configure.js public_url https://<your sprite url>
sprite-env services create web --cmd node --args server.js --dir /home/sprite/followthrough --http-port 8080
```

Deploys from a laptop: `scripts/deploy.sh` (checkpoint, update, restart).

## Documents

| File | What's in it |
|---|---|
| [docs/01_PRODUCT.md](docs/01_PRODUCT.md) | The product |
| [docs/04_INTEGRATIONS.md](docs/04_INTEGRATIONS.md) | Each connector and the exact calls |
| [docs/05_ARCHITECTURE.md](docs/05_ARCHITECTURE.md) | System design |
| [docs/08_SECURITY_AND_PRIVACY.md](docs/08_SECURITY_AND_PRIVACY.md) | Approval, keys, untrusted mail, privacy |
| [docs/13_SETUP.md](docs/13_SETUP.md) | Setting up the Sprite and connectors |
| [docs/test_log.md](docs/test_log.md) | Every check, with results |
