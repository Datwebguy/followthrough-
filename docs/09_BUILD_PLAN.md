# Build plan

Each step has a proof. A step isn't finished until its proof is shown.

## Step 1: Sprite and connectors
- Create the Sprite `followthrough` and give it the label `followthrough`.
- Add connectors: AgentMail (own key), OpenAI (owner's key, pasted into the connector), Box (OAuth) and Slack Bot (optional). Grant each one the `followthrough` label.
- Make the URL public.
- **Proof:** from inside the Sprite, `curl -s https://api.sprites.dev/v1/gateway/list` shows each connector, and one real call works for each service.

## Step 2: App skeleton
- Node.js 22 project: Hono, better-sqlite3, migrations.
- Service `web` created with `--http-port`.
- **Proof:** the Sprite link opens the app after the Sprite has paused (wake on request).

## Step 3: Sign-in
- Sign-in link by email through AgentMail, plus sessions and CSRF protection.
- **Proof:** you sign in from the phone, and a signed-out request to `/` is redirected to sign-in.

## Step 4: Cases
- New case from one sentence plus proof, with the writer pulling out the details. The user confirms them.
- Home and case pages.
- **Proof:** a real case is created and shown with the right details.

## Step 5: Email out
- First draft, approval, then send. AgentMail drafts are used, with an idempotency key on every send.
- **Proof:** the email arrives at a real outside address, and approving twice doesn't send twice.

## Step 6: Email in
- Doorbell plus mail sync: skip held mail, match by thread, explain the reply and suggest the next step.
- **Proof:** a real reply to the sent email shows up in the case with an explanation.

## Step 7: Follow-ups and deadlines
- Daily tick through a scheduled GitHub Actions workflow, follow-up drafts after silence, and deadline warnings.
- **Proof:** with the interval set short for a test case, a follow-up draft and a deadline notice appear.

## Step 8: Proof files
- A Box folder per case, with upload and list.
- **Proof:** the file is visible in Box and listed on the case page.

## Step 9: Notifications
- An email notice to the user, plus Slack if switched on.
- **Proof:** the notice arrives and its link opens the right case.

## Step 10: Safety and tests
- Run everything in [10_TESTING.md](10_TESTING.md).
- **Proof:** the test output and a checklist with each item marked passed.

## Step 11: Demo and submission
- Follow [11_DEMO_AND_SUBMISSION.md](11_DEMO_AND_SUBMISSION.md).
- Posting and submitting need the owner's OK.
