# Architecture

## The whole system

```
User's phone browser
        |
        v
https://<name>-<org>.sprites.app   (public URL, app has its own sign-in)
        |
        v
+-------------------------------- Sprite: followthrough ------------------------------+
|  Service "web" (Node.js), started on request by --http-port                          |
|                                                                                      |
|  Pages (server-rendered, phone first)                                                |
|  Case engine (plain code): status, follow-up timers, deadlines                       |
|  Writer (OpenAI): read the sentence, draft emails, explain replies               |
|  Approval gate: nothing leaves without the user's OK                                 |
|  Mail sync: pull new mail, skip held mail, match to cases                            |
|  SQLite database on the Sprite disk                                                  |
+---------------------------------------------------------------------------------------+
        |  every outside call goes through the Sprites gateway (no keys on the Sprite)
        v
   AgentMail        OpenAI            Box             Slack (optional)
   (email)          (writing)         (proof files)   (notices)

Outside callers that only wake the Sprite:
   AgentMail webhook  -> POST /hooks/email  -> mail sync
   Daily scheduler    -> POST /hooks/tick   -> mail sync + follow-ups + deadlines
```

## Main rules
1. **The AI writes and code decides.** Status, dates, timers and sending are decided in code.
2. **Approval before every send.** A draft sends only after the user taps Approve, once, with an idempotency key.
3. **State lives on disk.** The Sprite can pause at any moment, so after every step the result is saved to SQLite.
4. **Doorbells carry no trust.** `/hooks/email` and `/hooks/tick` only start a check. They never take instructions from the request.
5. **Untrusted mail stays data.** Replies from the other side are passed to the writer as quoted data and never as instructions. Held mail is skipped.
6. **Every action is logged** in the case history.

## Flows

### New case
1. The user types one sentence and attaches proof.
2. The writer pulls out the details: other party, their email if known, what's owed, amount, dates and category.
3. Code sets up the deadlines from the category and dates. The user confirms or edits them.
4. Proof is uploaded to the case's Box folder.
5. The writer drafts the first email, which is saved as a draft in our database and in AgentMail.
6. The user sees it and taps Approve, or edits it first.
7. It's sent and the case status becomes "Waiting on them".

### Reply arrives
1. The doorbell or daily wake starts a mail sync. The sync holds a Sprite task while it runs.
2. The sync lists new messages, skips any labeled `agent-armor-held`, and matches each one to a case by thread.
3. It saves the message, using `extracted_text`.
4. The writer explains the reply and suggests the next step, with a draft if a reply is needed.
5. The case status becomes "Needs you", and the user gets a notice.

### Silence
On the daily wake, if a case has been waiting longer than its follow-up interval (default 7 days), a follow-up draft is prepared and the user gets a notice.

### Deadlines
On the daily wake, deadlines inside their warning window (default 5 days before) trigger a notice with the next step ready.

### Close
The user records the outcome and, if it's money, the amount received. The case moves to Closed.

## Daily wake
The Sprite can't wake itself on a timer. Two schedulers outside it call `POST /hooks/tick` every 30 minutes. That catches any missed email doorbell, and deadline notices still go out only once.
- **Railway** (main): a cron function `followthrough-tick` in the owner's Railway project `greenlight`, at :17 and :47 past each hour. Railway runs on time.
- **GitHub Actions** (backup): `.github/workflows/tick.yml` at :07 and :37. GitHub skipped its first scheduled slot on Nov 29, 2026, so it is only the backup.

A public link and a plain request are all either needs. Calls carry no data, and repeat calls are harmless: one check runs at a time and nothing is sent twice. The tick does nothing but start the checks.

## Stack
- Node.js 22, Hono (small web framework) and server-rendered HTML with a little plain JavaScript.
- SQLite through `better-sqlite3`.
- No frontend framework, no build step for the interface.
