# Captain Adventure

Kid-friendly ISEE Lower Level practice game (three.js r186, no build step).

- **Live:** https://eleveneff.github.io/captain-adventure/ (repo eleveneff/captain-adventure). Changes only with John's OK.
- **Staging:** https://eleveneff.github.io/captain-adventure-staging/ (repo eleveneff/captain-adventure-staging). A red **STAGING** badge shows at the top of the screen here only.

## For John's Gemini Bot (read before every round)
1. Work only on the **ACTIVE** stream at the top of [docs/QUEUE.md](docs/QUEUE.md). One stream at a time.
2. Start from the latest staging `main`: `git fetch origin && git checkout -B gemini/<round> origin/main`.
3. **Push only to `gemini/<round>`. Never push to `main`.** Never touch the live repo.
4. Your acceptance tests are already written in [specs/](specs/). Make them pass.
5. Run `npm i --no-save puppeteer-core && npm run check`. The GitHub Action runs the same check on every push and PR.
6. Report the SUMMARY block **verbatim**. A round with `RESULT: FAIL` is auto-bounced with the raw output and gets no review.

Full protocol: [docs/GEMINI_ROUND.md](docs/GEMINI_ROUND.md). Lessons: [docs/LESSONS.md](docs/LESSONS.md) (read before, append after).
