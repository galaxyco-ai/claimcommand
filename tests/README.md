# Tests

One file, `run.ts`, run with `npm test` (24 tests, no framework, plain
assertions with a PASS line per test). Coverage concentrates where the design
says trust must be earned: the Savant client's hard rules (model pin,
64K `max_tokens` floor, key handling), the dossier schema and its
normalizations, the citation verifier's strike behavior, the money recompute,
the timeline checker, and the scorer in both grading modes (by ID for mock
dossiers, by evidence anchors for live ones), including the carrier-correct
calibration direction.

The suite runs with no API key and no network; live behavior is exercised
through recorded-shape fixtures, not calls.
