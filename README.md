# Followthrough

Tell Followthrough what you're owed or still waiting on, attach your proof, and it manages the emails, replies, follow-ups and deadlines until there's an outcome.

Followthrough is a personal agent that lives on a Fly.io Sprite. It is for situations where someone owes you something or hasn't delivered what they promised: money, a refund, a payment, a response, a decision, a service or an action.

## What it does

- You describe the situation in one sentence and attach your proof.
- It writes the email. You approve it. It sends from its own address.
- It reads the reply, explains it in plain language and suggests the next step.
- If there's no response, it prepares a follow-up for your approval.
- It tracks important deadlines and warns you before they pass.
- Nothing is sent without your approval.

## How it runs

| Part | What we use |
|---|---|
| Home | One Fly.io Sprite, served at its own `sprites.app` link |
| App | Node.js, server-rendered pages, phone first |
| Storage | SQLite on the Sprite's own disk |
| Email | AgentMail, through a Sprites connector |
| Writing and reading | OpenAI, through a Sprites connector (OpenRouter managed connector as backup) |
| Proof files | Box, through a Sprites connector |
| Notifications | Email, plus Slack through a Sprites connector (optional) |

No provider keys live on the Sprite. Every outside call goes through the Sprites gateway.

## Run it

Setup steps are in [docs/13_SETUP.md](docs/13_SETUP.md).

## Documents

| File | What's in it |
|---|---|
| [docs/00_START_HERE.md](docs/00_START_HERE.md) | Owner rules, git rules, build order. Read first. |
| [docs/01_PRODUCT.md](docs/01_PRODUCT.md) | Approved product wording |
| [docs/02_HACKATHON_REQUIREMENTS.md](docs/02_HACKATHON_REQUIREMENTS.md) | Every Hacksgiving rule and how we meet it |
| [docs/03_SPRITES_PLATFORM.md](docs/03_SPRITES_PLATFORM.md) | How Sprites work and what we rely on |
| [docs/04_INTEGRATIONS.md](docs/04_INTEGRATIONS.md) | Each connector, what it does for us, the exact calls |
| [docs/05_ARCHITECTURE.md](docs/05_ARCHITECTURE.md) | System design |
| [docs/06_DATABASE.md](docs/06_DATABASE.md) | Tables and fields |
| [docs/07_APP_ROUTES.md](docs/07_APP_ROUTES.md) | Pages and endpoints |
| [docs/08_SECURITY_AND_PRIVACY.md](docs/08_SECURITY_AND_PRIVACY.md) | Approval, keys, untrusted mail, privacy |
| [docs/09_BUILD_PLAN.md](docs/09_BUILD_PLAN.md) | Build steps in order |
| [docs/10_TESTING.md](docs/10_TESTING.md) | Checks before calling anything done |
| [docs/11_DEMO_AND_SUBMISSION.md](docs/11_DEMO_AND_SUBMISSION.md) | Demo script and submission steps |
| [docs/12_AGENT_INSTRUCTIONS.md](docs/12_AGENT_INSTRUCTIONS.md) | Instructions for the AI agent building this |
| [docs/13_SETUP.md](docs/13_SETUP.md) | Setting up Fly.io, the Sprite and connectors |
| [docs/14_LESSONS_FROM_OTHER_ENTRIES.md](docs/14_LESSONS_FROM_OTHER_ENTRIES.md) | What other Hacksgiving builders learned |
| [RESOURCES.md](RESOURCES.md) | Every link and document for this build |
