# Run report: Savant Whole-File Pass (LIVE, subq-savant-1.4)

- Kind: savant-live
- Generated: 2026-12-12T09:23:18.282Z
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
- Latency 202920 ms; usage in=858384, out=17596, cached=858368, reasoning=17448; estimated cost $0.0174 at list prices.
- dossier.json (raw model output) and dossier-verified.json (after the citation verifier struck unverifiable assertions) are saved in this run directory as the demo replay artifacts.
- No separate low-effort extraction pass exists in the pipeline: the dossier call is the single structured pass, so there was no extraction step to run.
- FAILURE RECORD (honest, not cherry-picked): this hero attempt and the first attempt (runs/2026-12-12T09-19-47-340Z-savant-live, latency 487,935 ms) both returned a schema-valid but EMPTY dossier: every findings array empty, only the money object filled. Output tokens were 17,203 and 17,596, of which 17,061 and 17,448 were reasoning tokens, so the model spent essentially its entire output on reasoning and emitted a skeleton. This is the empty-response failure mode the client docs warn about, in skeleton form. Per the run plan the hero pass was retried exactly once; the retry failed the same way, so no further hero attempts were made in this lane. The pilot claim (66K-token pack) returned a full dossier in the same session, so the failure is specific to the 954K-token hero pack at high effort.
