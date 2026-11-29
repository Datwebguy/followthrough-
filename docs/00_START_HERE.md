# Start here

Read this file fully before writing any code. These rules come from the owner and apply to every session and every agent working on Followthrough.

## Owner rules

1. **No hard-coded or fake data.** No sample cases, invented replies or placeholder numbers in the product. Every case, message and deadline comes from the real user and the real services. Tests may use clearly separate test fixtures that never appear in the product.
2. **Don't stop halfway.** Finish each step fully before moving on. If something blocks you, say exactly what and why.
3. **Don't skip necessary things.** If a step is needed for the product to work properly, do it.
4. **Don't remove things that should be there.** Don't drop features, docs or checks to make the work easier.
5. **Never say "done" without proof.** Done means it was run and shown working: a command output, a screenshot, a recorded flow.
6. **No hackathon wording in the product.** The app, its pages and its messages never mention the hackathon. The planning docs in `docs/` may, during the build.
7. **No developer wording in the interface.** Users see plain words. Never show IDs, status codes, stack traces or technical labels.
8. **No negativity or limitation lists in the product or the repo's public text.** Report problems to the owner privately.
9. **Final cleanup only when the owner asks.** Don't delete planning docs on your own.
10. **Keep the approved wording.** The text in `docs/01_PRODUCT.md` is approved by the owner. Don't rewrite it.
11. **Use the hackathon's own tooling for real jobs.** Sprites, Sprites connectors and the partner tools must each do real work in the product, not appear only for show.
12. **Ask before spending money, publishing or submitting.** That includes posting the demo and sending the submission form.
13. **No keys in chat, code, logs or the repo.** All provider credentials live in Sprites connectors.
14. **Design:** light and clean, phone first, plain words. No purple.
15. **File names:** no dashes in new doc file names. Use underscores.

## Long-term product

Followthrough is a long-term product, not a weekend demo. Build it properly. The hackathon is the first launch, and the product has to keep working after it.

## Git rules (must follow)

- Repository owner: **datwebguy**. Commit as:
  ```
  git config user.name "datwebguy"
  git config user.email "princeabel2000@gmail.com"
  ```
- **Never add Claude, Claude Code, Anthropic or any AI as author or co-author.**
- No `Co-Authored-By` lines, no "Generated with" lines, and no session links in commits, pull requests or files.
- Don't create other repositories. The owner creates repos.
- Don't open pull requests unless the owner asks.

## Build order

Follow [09_BUILD_PLAN.md](09_BUILD_PLAN.md). In short:
1. Sprite and connectors set up and tested from inside the Sprite.
2. App skeleton running as a Sprite service at the Sprite link.
3. Cases: create, list, view.
4. Email: draft, approve, send, receive, explain.
5. Follow-ups and deadlines.
6. Proof files in Box.
7. Notifications.
8. Sign-in, safety checks, tests.
9. Demo and submission, with the owner's OK.
