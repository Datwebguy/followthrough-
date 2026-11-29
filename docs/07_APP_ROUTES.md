# App routes

Every page and action requires sign-in, except the sign-in pages, `/demo`, `/healthz` and the two doorbells.

## Pages
| Route | Page |
|---|---|
| `GET /` | Home: what needs you, what's waiting, what's closed, and what you've got back |
| `GET /new` | New case: one sentence plus proof |
| `GET /cases/:id` | Case: timeline, latest explanation, draft to approve, deadlines, proof |
| `GET /settings` | Your email, Slack on or off, follow-up interval |
| `GET /signin` | Enter your email to get a code and a sign-in link |
| `GET /signin/:token` | Opens the session from the emailed link |
| `GET /demo` | Public. How it works, with nothing private on it |
| `GET /healthz` | Public. Says the app is up |

## Actions
| Route | What it does |
|---|---|
| `POST /signin` | Emails a 6-digit code and a link through AgentMail, only to the owner's address. Every address sees the same answer |
| `POST /signin/code` | Signs in with the emailed code |
| `POST /signout` | Ends the session |
| `POST /cases` | Creates a case from the sentence, uploads proof, prepares the first draft |
| `POST /cases/:id/details` | Saves the user's corrections to details or deadlines |
| `POST /cases/:id/evidence` | Adds proof to the Box folder |
| `POST /drafts/:id/approve` | Sends once, using the idempotency key |
| `POST /drafts/:id/edit` | Saves edits; the user approves after |
| `POST /drafts/:id/reject` | Drops the draft |
| `POST /cases/:id/close` | Records the outcome |
| `POST /cases/:id/reopen` | Reopens a closed case |

## Doorbells (public, no sign-in, no trust)
| Route | What it does |
|---|---|
| `POST /hooks/email` | Starts a mail sync. Ignores the body. Rate limited. |
| `POST /hooks/tick` | Starts a mail sync, follow-up check and deadline check. Ignores the body. Rate limited. |

## Outside calls (all through the Sprites gateway)
| Service | Calls |
|---|---|
| AgentMail | create inbox (once), list and get messages, get thread, create and send draft, send, reply, get attachment, update labels |
| OpenAI | Responses API with JSON output |
| Box | create folder, upload file, list folder items |
| Slack | post message (optional) |
