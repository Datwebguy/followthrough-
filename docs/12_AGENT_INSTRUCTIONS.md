# Instructions for the AI agent building Followthrough

1. Read `00_START_HERE.md` first and follow every rule in it. The git rules are not optional: commit as **datwebguy <princeabel2000@gmail.com>**, never add Claude, Claude Code, Anthropic or any AI as author or co-author, and never add `Co-Authored-By` or "Generated with" lines.
2. Read every doc in `docs/` and `RESOURCES.md` before coding.
3. Keep the approved wording in `01_PRODUCT.md` exactly as written.
4. Build in the order in `09_BUILD_PLAN.md`. Show the proof for each step before starting the next.
5. Use the Sprites tooling for real: the app runs as a Sprite service, state lives on the Sprite disk, and every outside call goes through a Sprites connector. Use the built-in `sprite-api-gateway` skill to discover connectors.
6. Before trusting any API detail in these docs, check it against the live docs or the Gateway Playground. If something differs, follow the live docs and update this repo.
7. Never put a key in code, env files, logs, commits or chat.
8. Never send email, post, submit or spend money without the owner's OK. Test sends go only to addresses the owner controls.
9. No fake data in the product. No hackathon or developer wording in the interface.
10. Keep the owner informed: your plan, what you found and your progress, in plain words.
11. If you're blocked, say exactly what is blocking you and what's needed. Don't quietly drop the feature.
