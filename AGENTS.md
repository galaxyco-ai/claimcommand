# AGENTS.md: operating ClaimCommand

You are an agent arriving cold at the ClaimCommand repo. This file tells you
how to run everything, the invariants you must not break, and where the
evidence lives. Humans: [README.md](README.md) is your front door;
[docs/README.md](docs/README.md) is the judge's index.

## What this is

ClaimCommand fuses QuickClaims (claim engine), Roof Commander (operations
layer), and 1line (project / Library / agent-gate layer) into one system whose
only reasoning model is SubQ Savant (`subq-savant-1.4`). A deterministic packer
assembles one complete claim file into a single Context Pack; Savant returns a
structured Claim Dossier; deterministic scripts verify every assertion, dollar,
and date. The model proposes; scripts dispose.

## Invariants (do not break these)

1. **Money math is never the model's job.** Every dollar in a dossier is
   recomputed from line items in cents by `harness/money.ts`. A model-stated
   figure is a claim, not a result. Savant's finance benchmark is weak; the
   best live run's money state did not tie to its own lines, and the harness
   flagging that is the system working.
2. **Pin the model.** Always `subq-savant-1.4`. The `latest` alias does not
   inherit the dedicated rate pool.
3. **`max_tokens` floor is 64,000.** The client hard-fails below it. Reasoning
   is always on and billed as output; a low cap returns empty responses after
   the budget burns on reasoning.
4. **`prompt_cache_key` = the pack hash** (SHA-256 of the Context Pack) on
   every live request. The pack's stable prefix is packed first and must stay
   byte-identical across runs of the same corpus, or caching and cost claims
   break.
5. **Tools and structured outputs never combine in one call.** Structured
   output is `json_schema` strict mode.
6. **Temperature is fixed at 1 by the provider.** Determinism lives in fixed
   pack order, prompts, schemas, and verifiers, never in the model.
7. **Persist raw responses before validation.** Every live pipeline writes the
   raw model response and, on failure, a `FAILURE.md` into the run directory
   before any validator runs. Evidence loss is a defect (it happened once; see
   `runs/2026-12-12T10-58-06-000Z-savant-live-reduced-failed/FAILURE.md`).
8. **Publish honestly.** Scores are never cherry-picked. Failures ship in
   `runs/` with the same prominence as successes, and `comparison.md` is
   generated from run reports, never hand-entered. Mock results are labeled
   MOCK everywhere they appear.
9. **The corpus is 100% synthetic.** Never add real claim data, real names, or
   real documents. Contest rules bar them, and the ground truth must stay
   publishable.

## Run everything

Requires Node >= 20. No API key is needed for anything except live runs.

```sh
npm install
npm test                                   # 23 tests: engine, harness, scorer
npm run typecheck                          # tsc --noEmit (strict)
npm run verify:lane-a                      # regenerate corpus v2 + pack twice; proves pack hash stability and ground-truth anchor integrity
```

### Mock pipeline (no key, no network)

```sh
npm run pipeline:mock                      # corpus v2 hero -> runs/<ts>-savant-mock/
CORPUS=v3 npm run pipeline:mock            # corpus v3 hero -> runs/<ts>-savant-mock-v3/
```

Mock mode (`SAVANT_MOCK=1` under the hood) substitutes a simulated strong
dossier built from the corpus. Harness verification and scoring are real. Mock
scores are regression references, never live results.

### Live runs (need `SUBQ_API_KEY` in the environment)

```sh
export SUBQ_API_KEY=...                    # see .env.example; never commit a key
npm run pipeline:live -- --claim hero      # single broad ask, corpus v2 (fleet-002 also accepted)
npm run pipeline:live-sectioned            # sectioned extraction over the full pack (the configuration that scored 38/55)
CORPUS=v3 npm run pipeline:live-sectioned  # sectioned extraction over the corpus v3 pack
npm run pipeline:live-twocall              # two-call variant (documented experiment; failed validation, kept for the record)
```

Live runs are slow by design (a sectioned hero run is five sequential calls,
roughly 27 minutes total) and append to `runs/live-ledger.jsonl`.

### RAG baseline and comparison

```sh
npm run pipeline:rag                       # BM25 baseline, same questions, same scorer
CORPUS=v3 npm run pipeline:rag             # baseline over corpus v3
npm run compare                            # regenerate comparison.md from runs/ (never edit comparison.md by hand)
npm run rescore -- --run-dir runs/<dir> --claim hero   # re-grade a stored dossier with no API spend
```

### Corpora and packs

```sh
npm run generate                           # regenerate corpus v2 documents + ground-truth.json
npm run pack                               # rebuild the v2 Context Pack + manifest
npm run generate:v3                        # regenerate corpus v3 (anatomy-driven; see corpus/README-v3.md)
npm run pack:v3                            # rebuild the v3 Context Pack + manifest
npm run pack:reduced                       # build the reduced (~460K) hero pack into packer/pack-reduced/
npm run leak-check:v3                      # maintainer-only: 8-word shingle check of corpus v3 against the private audit examples
```

Corpus selection is the `CORPUS` env var (`v2` default, `v3`), read in
`pipeline/common.ts`.

**Regeneration hazard (verified, not yet fixed):** `npm run generate`
rewrites `corpus/docs/` wholesale and regenerates only the v2 documents. It
deletes `corpus/docs/hero-reduced/` and `corpus/docs/hero-v3/` without
rebuilding them. After running it (or `npm run verify:lane-a`, which runs
it), restore the full tree with `npm run generate:v3` and
`npm run pack:reduced`, or `git checkout -- corpus/docs` if you changed
nothing on purpose. The v2 outputs themselves are byte-identical across
regenerations; only the sibling directories are collateral. The leak check reads private example messages from
`QC_AUDIT_EXAMPLES` (default `~/workspace/qc-audit-private/examples`); that
directory is not in this repo and never will be. On a machine without it the
check cannot run; the committed result (zero overlapping shingles) is recorded
in `corpus/README-v3.md`.

## Where the evidence lives

- `runs/<timestamp>-<kind>/report.json` and `report.md`: schema validation,
  citation verification, money recompute, timeline checks, ground-truth score
  for one run. Start from the newest report of the kind you care about.
- `runs/<timestamp>-savant-live/`: raw section responses, merged dossier, and
  verified dossier for live runs (the replay artifacts).
- `runs/live-ledger.jsonl`: one line per live call: pack hash, tokens in/out,
  cached tokens, reasoning tokens, latency, estimated cost.
- `comparison.md`: mock vs live vs RAG under one scorer, generated.
- `corpus/ground-truth.json` / `corpus/ground-truth-v3.json`: every planted
  item, its category, and the Library IDs and page anchors where its evidence
  lives.
- `packer/pack/pack-manifest.json` (and `pack-v3/`, `pack-reduced/`): per
  document SHA-256, char and token counts, and the pack hash.

## Known failure modes (read before running live)

- **Broad ask, hero scale = empty skeleton.** A single request for the
  complete dossier over the ~858K-token pack spends 98-99% of output on
  reasoning and returns no findings, at high and low effort. Use sectioned
  extraction for hero-scale live work.
- **Live dossiers are graded by evidence matching**, not by ground-truth ID
  (a live model cannot know the IDs): a finding counts when its citation
  anchors overlap the planted item's published anchors; contradictions need
  both sides evidenced. Mock dossiers match by ID.
- **Unmatched is not the same as hallucinated.** The scorer counts every
  assertion in a scored category that matches no planted item, including
  legitimate timeline events and coverage findings.
