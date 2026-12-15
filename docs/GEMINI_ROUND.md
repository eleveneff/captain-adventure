# Gemini round protocol (Captain Adventure)

Approved by John, Dec 15, 2026. Applies to every Gemini round on Captain Adventure.

## Where work happens
- Staging repo: https://github.com/eleveneff/captain-adventure-staging (Pages: https://eleveneff.github.io/captain-adventure-staging/).
- **Start from the latest staging `main`** (`git fetch && git checkout -B gemini/<round> origin/main`).
- **Push only to `gemini/<round>`** (example: `gemini/v83j-landmarks`). Never push to `main`. Never touch eleveneff/captain-adventure (live).
- Work only on the stream at the top of [docs/QUEUE.md](QUEUE.md). One stream at a time.
- Read [specs/](../specs/) for your stream first: the acceptance tests are written before you code. Your round is done when its spec tests pass.
- Read docs/LESSONS.md before you start; append your lessons after.

## Before you report
1. `npm i --no-save puppeteer-core` (Chrome at /usr/bin/google-chrome or set CHROME_PATH).
2. `npm run check` (tests your working tree) — or, for attachments, `node tests/clean-tip-check.mjs <folder>` (applies them to a clean tip).
3. The GitHub Action on your branch runs the same check. It must be green.
4. Report the **SUMMARY block verbatim** (from `===== SUMMARY` to `RESULT:`). No paraphrase, no hand-picked numbers.

## What the check enforces (blocking)
- Full suite: version-guard, import-exists, interior-rooms, room-inventory, v82, smoke, arcade, liberty, washington, arch (only "an arch hold pauses the world loop" is known-flaky).
- Every `<script src>` file exists; zero HTTP 404s, page errors or console errors in the live loop.
- Player box and hero mesh fully inside the viewport in each interior and lodge room's entry shot.
- v82 Rushmore >= 1,000 tris (a GLB that never loads fails).
- Shared assets used by another module are unchanged (tests/baselines/shared-assets.json).
- Golden screenshots (tests/golden/), seed and clock pinned, 6% tolerance. Blocking only on the reference box (`npm run check:strict`); on CI or your machine drift prints as DRIFT and the reviewer checks it by eye before folding.
- Spec tests marked `accepted` must pass. Open specs report XFAIL/XPASS and do not block.
- Budget (iPad Pro 12.9 M1): about 400 draws / 300k tris, pixel ratio cap 1.5. Live loop at 1194x834 pr 0.75 plus one 2732x2048 frame at pr 1.5. Shown as OK/OVER on every line.

## AUTO-BOUNCE
A round that fails the check (RESULT: FAIL, or no SUMMARY pasted) is **returned to Gemini with the raw check output and gets no full review**. Fix it, re-run, and resubmit. Only rounds with RESULT: PASS get a visual review and are folded.

## After a pass
Passing pieces are folded into staging `main` promptly so the base does not drift. The live site changes only with John's OK.
