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
- Only the owner's address can sign in. Other addresses get the same "check your email" page and receive nothing.
- `/demo` is public and shows how it works with nothing private on it.
- Session cookies are HttpOnly, Secure and SameSite=Lax, and the tokens are stored hashed.
- POST actions check a CSRF token.
- The doorbells take no input and only start checks. They're rate limited.

## Privacy
- One user's data stays on their own Sprite and in their own AgentMail and Box.
- Nothing is shared with anyone outside those services.
- The user can delete a case, which removes its database rows. Box files stay, and the user decides whether to delete them there.

## Backups
- The Sprite takes checkpoints automatically. We take manual ones before migrations and deploys.
