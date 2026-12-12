# Corpus

The synthetic claim files everything in this repo is measured against.
Contest rules bar confidential information and other people's personal data,
so every document here is generated: invented homeowners, invented carriers,
invented claim numbers, seeded scripts. Only a synthetic corpus can ship with
published ground truth.

## Two corpora

- **v2 (default)** - `generate.ts` builds three claims: the hero
  (MM-2026-04117, Meridian Mutual Assurance Co., 18 documents) and two fleet
  claims. Scopes are real Xactimate-style estimates. Ground truth:
  `ground-truth.json`: on the hero, 55 scored items (22 contradictions, 13
  timeline traps, 18 missing-evidence items, 2 carrier-correct calibration
  items) plus 5 scope deltas checked separately for exact dollars. Generated documents land in `docs/hero/`, `docs/fleet-002/`,
  `docs/fleet-003/`, plus `docs/hero-reduced/` (the trimmed sources behind the
  reduced pack).
- **v3** - `generate-v3.ts` builds one hero claim (PA-2026-31148) from the
  measured anatomy of real production claim files: mid-stream entry, a notes
  layer at the center, supplement negotiation as the dominant email class.
  Ground truth: `ground-truth-v3.json` (49 scored items + 5 scope deltas).
  Full design record: [README-v3.md](README-v3.md). Documents land in
  `docs/hero-v3/`.

## Files

- `config.ts` - shared corpus configuration (claim IDs, paths).
- `filler.ts` - seeded filler generation that gives documents realistic bulk
  (the long email thread and policy body are what push the hero pack to
  954,344 estimated tokens).
- `docs/` - the generated documents, one Markdown file per Library item, each
  with stable page anchors that citations point at.

Regenerate with `npm run generate` (v2) or `npm run generate:v3` (v3).
Generation is seeded and deterministic: the same code produces byte-identical
documents, which is what makes the pack hash stable (see `../packer/`).
