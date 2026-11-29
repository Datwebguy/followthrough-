# Integrations

Every integration goes through a Sprites connector. No provider key is stored on the Sprite or in this repo.

## 1. AgentMail: sending and receiving email (core)
**Connector:** AgentMail, API key (bring your own).

**Connector rules from the catalog:** "Email resources only, with polling for incoming mail. Sending messages has real external effects and may consume AgentMail usage. Domain, API-key and AgentID administration are not supported."

**What we use:**
- **One inbox for the user.** Each case gets its own thread, so replies land in the right case.
- **Drafts:** each outgoing email is first created as an AgentMail draft and sent only after the user approves (`inboxes.drafts.create`, `inboxes.drafts.send`).
- **Messages:** `inboxes.messages.send` for a new case, `inboxes.messages.reply` inside an existing thread, `inboxes.messages.get` to read replies.
- **Threads:** `inboxes.threads.get` loads a case's conversation.
- **Reply extraction:** every message carries `extracted_text`, the reply without quoted history. We give that to the writer, not the raw body.
- **Attachments:** builders report that attachment downloads are **not supported** by the built-in AgentMail connector (Roost). Proof is uploaded in the app instead. If needed later, add AgentMail as a Custom API connector, as Gather did.
- **Plan limits:** free plan about 3 inboxes (Doris) and a 100 emails a day send limit (Probate). We use one inbox per user.
- **Labels:** we mark message state such as `ft-read` and `ft-case-<id>`.
- **Idempotency:** we send an `Idempotency-Key` header on every send, so an approval can never send twice.
- **Agent Armor:** scans incoming mail for prompt injection. Messages held for review are labeled `agent-armor-held`. Since we read by polling, we **must check this label ourselves** and never act on a held message.

**How new mail reaches us:**
1. **Doorbell:** an AgentMail webhook, created in the AgentMail console, posts to our public `/hooks/email`. The app **ignores the payload** and reads new mail itself through the gateway. That way no webhook secret is needed on the Sprite, and a fake call does nothing but trigger a harmless check.
2. **Daily wake:** a scheduled call to `/hooks/tick` also checks for mail, so nothing is missed if a doorbell fails.

**Base URL:** `https://api.agentmail.to/v0/`, reached through the gateway path.

## 2. OpenAI: writing and reading (core)
**Connector:** OpenAI, API key (bring your own). The catalog says it covers "OpenAI's Responses, Chat Completions and Embeddings APIs from a Sprite without an OpenAI key inside it." The owner's OpenAI key is pasted into the connector in the Fly.io dashboard, never on the Sprite.

**Backup:** OpenRouter connector, added with the owner's own OpenRouter key (free to create at https://openrouter.ai/keys). Gateway path: `/v1/chat/completions`. Free models (names ending `:free`) work for testing but share rate limits, so a busy model can answer 429; the model name is a setting. Confirmed working on Nov 29, 2026.

**What it does:**
- Turns the user's one sentence into case details: who, what's owed, amount, dates and category.
- Writes each email draft.
- Explains each reply in plain language and suggests the next step.

**What it never does:** decide dates, deadlines, status or whether to send. Plain code does that.

**Call:** the OpenAI Responses API (`POST /v1/responses`) through the gateway, with structured JSON output that we check before using. Confirm the exact gateway path in the connector's Gateway Playground.

## 3. Box: proof files (core, and a hackathon partner)
**Connector:** Box, OAuth.

**What it does:** stores proof for each case (receipts, screenshots, cancellation emails) in a folder per case: `Followthrough/<case title>`.

**Notes from the catalog:**
- Box needs read and write permission, even for downloads.
- Refresh tokens expire after 60 days and can be used only once. If access lapses, reconnect from the dashboard. Existing Sprite grants are kept.
- Metadata may include shared links, so we never show raw links to anyone else.

**Calls:** create a folder, upload a file and list files, through the gateway. Confirm the upload path in the Gateway Playground first.

## 4. Slack: notifications (optional)
**Connector:** Slack (Bot), OAuth.
**What it does:** sends the user a short message when something needs them, such as "Approve the reply to Ryanair?" with a link to the case.

## 5. Notification by email (built in)
Through the same AgentMail inbox, we send a short notice to the user's own address when something needs them.

## Considered and not used now
- **Pinecone** (partner): not needed. SQLite search covers one person's cases.
- **Apify** (partner): not needed for chasing by email.
- **TypeSafe AI** (partner): not needed.
- **Ollama Cloud** (partner): a possible alternative writer to OpenAI.
- **Resend:** send-only, while AgentMail also receives.
