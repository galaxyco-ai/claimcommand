# Run report: Savant Whole-File Pass (LIVE pilot, fleet claim MM-2026-05231)

- Kind: savant-live-fleet
- Generated: 2026-12-12T09:10:37.744Z
- Claim: MM-2026-05231
- Pack SHA-256: 8b6e718cf0458f80f6482fcbf7acced206d989573f6ff5e399eae06589dcb45a
- Pack estimated tokens: 66283

## Score

| Metric | Value |
|---|---|
| Planted ground-truth items | 5 |
| Found | 4 (80%) |
| Missed | 1 |
| Hallucinated (unmatched) | 16 |
| Citation-verified rate (scorer) | 1.000 |
| Citations checked / verified | 23 / 23 |
| Citations struck | 0 |
| Money recompute clean | NO |
| Scope dollars correct vs ground truth | NO |
| Timeline issues flagged | 4 |

## Found (4)

- F2-C1
- F2-C2
- F2-T1
- F2-M1

## Missed (1)

- F2-M2

## Hallucinated / unmatched (16)

- CTR-3
- CTR-4
- CTR-5
- CF-1
- CF-2
- CF-3
- CF-4
- CF-5
- CF-6
- ME-1
- ME-2
- ME-3
- TL-1
- TL-2
- TL-4
- TL-5

## Notes

- LIVE run: real subq-savant-1.4 call via the SubQ API. Dossier source is the model; every verification and scoring step is the deterministic harness, unchanged from mock mode.
- Latency 157613 ms; usage in=59912, out=17960, cached=0, reasoning=13350; estimated cost $0.0150 at list prices.
- dossier.json (raw model output) and dossier-verified.json (after the citation verifier struck unverifiable assertions) are saved in this run directory as the demo replay artifacts.
- No separate low-effort extraction pass exists in the pipeline: the dossier call is the single structured pass, so there was no extraction step to run.
- Re-scored in place by scripts/rescore.ts after the scorer gained evidence (citation-anchor) matching; the dossier and ledger are the original live run, unchanged.
