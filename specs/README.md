# Specs (test-first)

Each request gets one JSON file here, written **before** Gemini codes. `tests/clean-tip-check.mjs` runs every test in every spec.

- `status: "open"`: work not done yet. A failing test reports **XFAIL** and does not block; a passing one reports **XPASS** (ready for review).
- `status: "accepted"`: the feature is folded. The tests are now regression guards and **FAIL blocks** the round.
- `check` must be an id that exists in the CHECKS table of tests/clean-tip-check.mjs. Add the check there in the same commit as the spec.

Copy TEMPLATE.json to start a new spec.
