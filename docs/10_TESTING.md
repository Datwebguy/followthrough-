# Testing

Nothing is called done until it passes here, with the output shown.

## Automated tests (in the repo, `npm test`)
- Case engine: status changes, follow-up timing and deadline warnings, with a fixed clock.
- Approval gate: a draft can't send without approval and can't send twice.
- Mail sync: held mail is skipped, replies are matched by thread, and duplicate messages are ignored.
- Writer output: bad or missing JSON is rejected safely.
- Sign-in: links expire and work once, protected routes redirect, and CSRF tokens are checked.
- Doorbells ignore their request body.

Test fixtures live only in `test/` and never appear in the product.

## Live checks (on the real Sprite)
1. The Sprite link wakes the app after a pause.
2. Each connector call works from inside the Sprite.
3. A real email goes out to an outside address and the real reply comes back into the right case.
4. A reply that tries to give the agent instructions is treated as text only.
5. A follow-up is prepared after the (shortened) silence period.
6. A deadline warning arrives.
7. Proof uploads to Box and is listed on the case.
8. The notice email and Slack message arrive.
9. The app works on a phone screen.
10. No key appears anywhere: run `env`, read the logs, search the repo.

## Record
For each live check, write the date, the result and a screenshot or output in `docs/test_log.md`.
