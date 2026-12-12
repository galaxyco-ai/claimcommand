# Run report: Savant Whole-File Pass (MOCK mode, simulated strong run)

- Kind: savant-mock (MOCK: no live model call; numbers are a mock-mode simulation)
- Generated: 2026-12-12T10:18:41.908Z
- Claim: MM-2026-04117
- Pack SHA-256: aa2186ba3f9143605bc49edd1484a15f366648c1fbb1d45cb476264f8adf9124
- Pack estimated tokens: 954344

## Score

| Metric | Value |
|---|---|
| Planted ground-truth items | 55 |
| Found | 55 (100%) |
| Missed | 0 |
| Hallucinated (unmatched) | 4 |
| Citation-verified rate (scorer) | 1.000 |
| Citations checked / verified | 72 / 72 |
| Citations struck | 0 |
| Money recompute clean | yes |
| Scope dollars correct vs ground truth | yes |
| Timeline issues flagged | 12 |

## Found (55)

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

## Missed (0)

- none

## Hallucinated / unmatched (4)

- mock-tl-hero-t2
- mock-tl-hero-t3-end
- mock-tl-hero-t7-end
- mock-tl-hero-t11

## Notes

- MOCK mode: no live Savant call was made. The dossier is a simulated strong run built from the corpus (savant/hero-mock.ts); the harness verification and scoring are real.
- A live run (SUBQ_API_KEY set, mock off) replaces the dossier source; every harness step is unchanged.
- Scorer semantics: the unmatched items are ordinary timeline events (the loss itself, approvals, thread-resume contacts after silent gaps) that carry no ground-truth id; the scorer counts any unscored-category item without a planted match as hallucinated.
