# Lessons from other Hacksgiving entries

Read Nov 29, 2026 from the public READMEs of 23 entries. Each point names its source.

## Public link and sign-in
- Almost every entry with private data makes the Sprite URL public and adds its own gate.
- **Roost** (amjedidiah/roost) does what we planned, and does it well: sign in with your email, get a 6-digit code **and** a one-time link, valid once for 15 minutes. Codes, links and sessions are stored only as SHA-256 hashes. Limits: 5 wrong codes, and a cap on sign-in emails.
  **We copy this pattern:** code plus link, so it also works when the link opens in a different browser from the app.
- Simpler gates used by others: an owner token in a header (Alfred), a shared demo token (Finch), a password (Deal Hunter), a passcode (Skald). These are weaker for a product holding private emails and proof.
- Good habit from Skald, Finch and Probate: a **public demo page** that shows how it works without exposing anyone's data. We add `/demo` with nothing private on it.

## The email doorbell
- **Swappy** (omerbhr129/swappy-inbox) uses exactly our design. An AgentMail webhook only says "look". The app ignores the body and reads the inbox through the connector. "The public URL is only a doorbell."
- **Night Shift** checks a signature on GitHub webhooks instead (HMAC). That needs a secret on the Sprite, and we don't need one because we ignore the body.

## The daily wake
- Sprites have no scheduler. Everyone uses an outside caller:
  - GitHub Actions: Roost (daily), Swappy (every morning, **plus every 20 minutes as a safety net in case a webhook was missed**), Doris (every 10 minutes), Reacalcul (hourly).
  - cron-job.org: Errand.
  - Upstash QStash signed tick every 5 minutes: Rusuban.
  - Cloudflare Worker cron: Station of One, **after GitHub Actions skipped scheduled slots**.
- **Our change:** the tick runs every 30 minutes, not once a day. Each tick is cheap, catches missed doorbells, and sends deadline notices at most once. If GitHub Actions skips runs, add cron-job.org as a second caller.
- Hold a Tasks API lease during each unit of work, as Rusuban and Night Shift do.

## AgentMail connector limits (from builders who hit them)
- **Roost:** send, list messages, get message and get thread work through the built-in connector. **Attachment downloads don't** ("endpoint is not supported by the AgentMail connector").
- **Gather:** switched to a **Custom API connector** for AgentMail (base `https://api.agentmail.to`, Bearer header, test `/v0/inboxes`) because the built-in one blocked endpoints it needed.
- **Our change:** proof is uploaded in the app, not read from email attachments. If we later need attachments or other blocked endpoints, add AgentMail as a Custom API connector. The key still stays in the connector.
- **Plan limits:** Doris reports AgentMail's free plan allows **3 inboxes**. Probate hit a **100 emails a day** sending limit. One inbox per user fits, and we thread each case.

## Other platform facts reported by builders
- **Roost:** a stopped service did not auto-start on request, so they kept it as an always-on service. Test wake-on-request early, and if it fails, follow Roost.
- **Skald:** the Ollama connector on the free Fly plan answered HTTP 402 (needs credits). We use OpenAI with the owner's key.
- **Reacalcul:** the first request after a sleep took about 7 seconds once. The app should show a short "waking up" note rather than a blank page.
- Box through the connector worked for Roost, Skald and Doris.

## What the strongest entries have in common
- **Rusuban** (Blockchain-Oracle/rusuban), the most complete entry, runs 13 connectors, has a live feed, Tasks API leases, checkpoints and a free trial.
- **Roost, Swappy and Doris** have one clear job, real email and an honest "how it runs" section.
- All of them show proof in the README: real runs, tests and limits stated plainly.
