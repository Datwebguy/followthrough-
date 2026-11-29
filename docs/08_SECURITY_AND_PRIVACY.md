# Security and privacy

## Keys
- No provider key on the Sprite, in the repo, in logs or in chat. All provider access goes through Sprites connectors.
- Each connector's access policy grants only Sprites labeled `followthrough`.
- Where possible, endpoint allow lists narrow each connector to the paths we use.

## Sending
- Nothing is sent without the user tapping Approve.
- Each draft sends at most once, using an AgentMail `Idempotency-Key`.
- Every send is logged in the case history.

## Incoming mail is untrusted
- Replies come from outside, so they're treated as data and never as instructions.
- The writer gets the reply text inside a clearly marked quote, with an instruction that it may not change the agent's task.
- Messages held by Agent Armor (`agent-armor-held`) are skipped and shown to the user as "held for review".
- The agent never follows links in replies and never sends to new addresses found in a reply without the user's approval.

## The public URL
- The Sprite URL is public so the doorbells can reach it.
- Every page and action requires a signed-in session. Sign-in sends an email with a 6-digit code and a one-time link, both valid once for 15 minutes (the same pattern as Roost). Codes, links and sessions are stored only as SHA-256 hashes. Limits: 5 wrong codes, and at most 3 sign-in emails per hour.
- Anyone can create an account with their own email address. Every address gets the same "check your email" page, so nobody can learn whether an address already has an account.
- Each account sees only its own cases, proof, emails, drafts, dates and notices. Every page and action checks that the thing belongs to the signed-in person; anything else answers "not found". A two-account test suite (`test/isolation.test.js`) proves this for every page and action.
- Per-person limits stop misuse and runaway costs: 3 sign-in emails an hour per address, 20 new cases a day, 20 sent emails a day, 30 writer requests an hour, and a cap on sign-in emails across everyone.
- `/demo` is public and shows how it works with nothing private on it.
- Session cookies are HttpOnly, Secure and SameSite=Lax, and the tokens are stored hashed.
- POST actions check a CSRF token.
- The doorbells take no input and only start checks. They're rate limited.

## Privacy
- Each person's data is kept under their own account on the Sprite and never shown to anyone else.
- Nothing is shared with anyone outside those services.
- The user can delete a case, which removes its database rows. Box files stay, and the user decides whether to delete them there.

## Backups
- The Sprite takes checkpoints automatically. We take manual ones before migrations and deploys.
