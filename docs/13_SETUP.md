# Setup

## 1. Fly.io account
Sign up at https://fly.io/app/sign-up. Hacksgiving compute is free on the Free plan.

## 2. Sprites CLI (on the machine you build from)
```
curl -fsSL https://sprites.dev/install.sh | sh
sprite login
```
Check the current install command at https://docs.fly.io/sprites/cli/installation.

## 3. Create the Sprite
```
sprite create followthrough
sprite info                       # shows the URL
sprite config update --url-auth public
```
Add the label `followthrough` to the Sprite (see the CLI commands reference).

## 4. Connectors (dashboard: your organization, then Connectors, then Add connection)
| Connector | Type | Access |
|---|---|---|
| AgentMail | your AgentMail API key (create one at https://console.agentmail.to) | label `followthrough` |
| OpenAI | your OpenAI API key (https://platform.openai.com/api-keys), pasted into the connector | label `followthrough` |
| OpenRouter (backup) | your OpenRouter key (https://openrouter.ai/keys), pasted into the connector | label `followthrough` |
| Box | OAuth, approve in Box | label `followthrough` |
| Slack (Bot) | OAuth (optional) | label `followthrough` |

Test each one in its Gateway Playground. Then, from inside the Sprite:
```
curl -s https://api.sprites.dev/v1/gateway/list
```

## 5. AgentMail doorbell
In the AgentMail console, add a webhook for the event `message.received` pointing to
`https://<your sprite url>/hooks/email`.

## 6. The 30 minute check
Two outside callers ring `https://<your sprite url>/hooks/tick` every 30 minutes. The link is not a secret, and the calls carry no data.

**Railway (main caller).** A Railway Function (Bun, one file) that sends `POST` to the doorbell, retries up to 4 times, and exits. Cron schedule `17,47 * * * *`, restart policy Never. Ours is `followthrough-tick` inside the Railway project `greenlight`, because the free plan would not allow another project. The source is in `scripts/railway_tick.ts`. To change the link without editing code, set the variable `FOLLOWTHROUGH_TICK_URL` on that function.

**GitHub Actions (backup).** `.github/workflows/tick.yml` at :07 and :37. The repository variable `SPRITE_URL` overrides the built-in link. GitHub only runs scheduled workflows from `main`, and it can skip runs.

## 6b. Sign-in
On the Sprite, save the one address that can sign in and the public link:
```
cd /home/sprite/followthrough
node scripts/configure.js owner you@example.com
node scripts/configure.js public_url https://<your sprite url>
```
Only after sign-in works, make the link public: `sprite config update --url-auth public`.

## 7. Run the app on the Sprite
```
sprite console
git clone <this repo> followthrough && cd followthrough
npm install
sprite-env services create web --cmd node --args "server.js" --dir /home/sprite/followthrough --http-port 8080
```
Open the Sprite URL on your phone and sign in with your email.
