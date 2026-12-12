# Packer

Assembles one complete claim file into a single Context Pack: the artifact
Savant actually reads. Deterministic and seeded: fixed document order, the
stable prefix (`prefix.txt`) first and byte-identical across runs, so the
pack's SHA-256 is stable and can serve as the request's `prompt_cache_key`.

- `pack.ts` - builds the corpus v2 hero pack into `pack/` (also fleet claims).
- `pack-v3.ts` - builds the corpus v3 pack into `pack-v3/`.
- Each pack directory holds `context-pack.txt` (the exact text sent) and
  `pack-manifest.json` (per-document SHA-256, char and estimated-token counts,
  and the pack hash). Token estimates are chars / 4, rounded up per document.
- `pack-reduced/` - the ~460K-token reduced hero pack, built by
  `../scripts/build-reduced-pack.ts`: every ground-truth-anchored page kept in
  full, filler stride-sampled. Whether it changes model behavior is untested
  (see the README's honest limitations).

Rebuild with `npm run pack`, `npm run pack:v3`, or `npm run pack:reduced`.
`npm run verify:lane-a` proves the v2 pack hash is identical across two
regenerations.
