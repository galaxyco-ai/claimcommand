# Run report: Savant Whole-File Pass (LIVE, subq-savant-1.4)

- Kind: savant-live
- Generated: 2026-12-12T09:19:47.340Z
- Claim: MM-2026-04117
- Pack SHA-256: aa2186ba3f9143605bc49edd1484a15f366648c1fbb1d45cb476264f8adf9124
- Pack estimated tokens: 954344

## Score

| Metric | Value |
|---|---|
| Planted ground-truth items | 55 |
| Found | 0 (0%) |
| Missed | 55 |
| Hallucinated (unmatched) | 0 |
| Citation-verified rate (scorer) | 1.000 |
| Citations checked / verified | 0 / 0 |
| Citations struck | 0 |
| Money recompute clean | NO |
| Scope dollars correct vs ground truth | NO |
| Timeline issues flagged | 0 |

## Found (0)

- none

## Missed (55)

- HERO-C1
- HERO-C2
- HERO-C3
- HERO-C4
- HERO-C5
- HERO-C6
- HERO-C7
- HERO-C8
- HERO-C9
- HERO-C10
- HERO-C11
- HERO-C12
- HERO-C13
- HERO-C14
- HERO-C15
- HERO-C16
- HERO-N1
- HERO-N2
- HERO-N3
- HERO-N4
- HERO-N6
- HERO-N7
- HERO-T1
- HERO-T2
- HERO-T3
- HERO-T4
- HERO-T5
- HERO-T6
- HERO-T7
- HERO-T8
- HERO-T9
- HERO-T10
- HERO-T11
- HERO-T12
- HERO-N5
- HERO-M1
- HERO-M2
- HERO-M3
- HERO-M4
- HERO-M5
- HERO-M6
- HERO-M7
- HERO-M8
- HERO-M9
- HERO-M10
- HERO-M11
- HERO-M12
- HERO-M13
- HERO-M14
- HERO-M15
- HERO-M16
- HERO-M17
- HERO-M18
- HERO-CC1
- HERO-CC2

## Hallucinated / unmatched (0)

- none

## Notes

- LIVE run: real subq-savant-1.4 call via the SubQ API. Dossier source is the model; every verification and scoring step is the deterministic harness, unchanged from mock mode.
- Latency 487935 ms; usage in=858384, out=17203, cached=858368, reasoning=17061; estimated cost $0.0172 at list prices.
- dossier.json (raw model output) and dossier-verified.json (after the citation verifier struck unverifiable assertions) are saved in this run directory as the demo replay artifacts.
- No separate low-effort extraction pass exists in the pipeline: the dossier call is the single structured pass, so there was no extraction step to run.
