# Submission (ready to paste; nothing is posted or submitted without the owner's OK)

Form: https://docs.google.com/forms/d/e/1FAIpQLSfZ_xearoDOSRXI3VjAbM4BJlObUdxSFO0SDwyZ8G6M2lapRQ/viewform
Deadline: before midnight PST, Sunday 29 Nov 2026 (30 Nov, 08:00 UTC).

## Code
https://github.com/Datwebguy/followthrough-

## Demo
Pitch video (YouTube): docs/demo/followthrough_pitch.mp4 (2 min, 1080p, light mode). Phone walkthrough: docs/demo/followthrough_demo.mp4 (84 s). Put the YouTube link here once it is uploaded.

## Description
Tell Followthrough what you're owed or still waiting on, attach your proof, and it manages the emails, replies, follow-ups and deadlines until there's an outcome.

## Post (X, Bluesky, LinkedIn or Reddit), tag @flydotio
Followthrough: tell it what you're owed or still waiting on, attach your proof, and it manages the emails, replies, follow-ups and deadlines until there's an outcome. Runs on a @flydotio Sprite, with AgentMail and OpenRouter through Sprites connectors and no keys on the box. Try it, no account: https://followthrough-b65ln.sprites.app/try

## Demo script (under 2 minutes, real flow, phone)
1. Open the link. The front page and the moving flow: Tell, Draft, Approve, Reply, Outcome.
2. Sign in with the emailed code.
3. Start a case with a real situation and attach the proof.
4. Show the details it understood, confirm them.
5. Show the email it wrote. Tap Approve and send. Show it arriving once.
6. Show the reply arriving in the case: What they said, Next step.
7. Show the follow-up waiting for approval, and a deadline warning.
8. Close the case with what came back; show Done and What you've got back.
9. One line: it runs on a Sprite, sleeps when idle, and uses AgentMail and OpenRouter through Sprites connectors with no keys on the box.

## YouTube

Title:
```
Followthrough: an agent that chases the reply you're waiting on (Fly.io Sprites)
```

Description:
```
Followthrough is a personal agent for the things you're waiting on someone else to do: a refund, an answer, a decision, a delivery.

You describe what happened in a sentence and attach your proof. Followthrough reads it, writes the email, and sends it from its own address only after you approve. When they write back, it explains the reply in plain words and suggests your next step. If they go quiet, a follow-up is waiting for you. It warns you before a deadline passes, and your proof is filed in your own Box.

Try it now, no account needed: https://followthrough-b65ln.sprites.app/try
Code: https://github.com/Datwebguy/followthrough-

How it's built
- Fly.io Sprites: one Sprite runs the whole app. It sleeps when nothing is happening and wakes when an email lands or the half-hourly check comes round.
- Sprites connectors: every outside call goes through the gateway, so no API keys live on the machine.
- AgentMail: sends and receives the emails.
- NEAR AI and OpenRouter: read what you wrote and write the drafts. Code decides dates, deadlines and sending.
- Box: keeps your proof, one folder per case.

Nothing is sent without your approval, and every email goes out once.

Built for the Fly.io Hacksgiving hackathon.

0:00 The problem
0:21 What Followthrough does
0:35 Describe what happened
0:55 The email, the reply, the follow-up
1:25 How it runs on a Sprite
```

## X post (attach the video, tag @flydotio)

```
Everyone has a refund or an answer they gave up chasing.

I built Followthrough for the Fly.io Hacksgiving hackathon. You describe what you're waiting on and attach your proof. It writes the email, sends it only after you approve, explains the reply, and follows up when they go quiet.

One @flydotio Sprite, AgentMail, NEAR AI, OpenRouter and Box, all through Sprites connectors with no keys on the box.

Try it, no account: https://followthrough-b65ln.sprites.app/try
Code: https://github.com/Datwebguy/followthrough-
```

## Form answers

Description:
```
Tell Followthrough what you're owed or still waiting on, attach your proof, and it manages the emails, replies, follow-ups and deadlines until there's an outcome.
```
Demo link: the YouTube link, or the X post link.
Code: https://github.com/Datwebguy/followthrough-
Live app: https://followthrough-b65ln.sprites.app/try
