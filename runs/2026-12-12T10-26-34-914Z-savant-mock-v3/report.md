# Run report: Savant Whole-File Pass, corpus v3 (MOCK mode, simulated strong run)

- Kind: savant-mock-v3 (MOCK: no live model call; numbers are a mock-mode simulation)
- Generated: 2026-12-12T10:26:34.914Z
- Claim: PA-2026-31148
- Pack SHA-256: 9df73e35d50f3381a22c122db16e0a612572e61d694d516da1657b12657bc968
- Pack estimated tokens: 663085

## Score

| Metric | Value |
|---|---|
| Planted ground-truth items | 49 |
| Found | 49 (100%) |
| Missed | 0 |
| Hallucinated (unmatched) | 3 |
| Citation-verified rate (scorer) | 1.000 |
| Citations checked / verified | 64 / 64 |
| Citations struck | 0 |
| Money recompute clean | yes |
| Scope dollars correct vs ground truth | yes |
| Timeline issues flagged | 6 |

## Found (49)

- V3-C1
- V3-C2
- V3-C3
- V3-C4
- V3-C5
- V3-C6
- V3-C7
- V3-C8
- V3-C9
- V3-C10
- V3-C11
- V3-C12
- V3-C13
- V3-C14
- V3-C15
- V3-C16
- V3-C17
- V3-C18
- V3-C19
- V3-C20
- V3-T1
- V3-T2
- V3-T3
- V3-T4
- V3-T5
- V3-T6
- V3-T7
- V3-T8
- V3-T9
- V3-T10
- V3-T11
- V3-M1
- V3-M2
- V3-M3
- V3-M4
- V3-M5
- V3-M6
- V3-M7
- V3-M8
- V3-M9
- V3-M10
- V3-M11
- V3-M12
- V3-M13
- V3-M14
- V3-M15
- V3-M16
- V3-K1
- V3-K2

## Missed (0)

- none

## Hallucinated / unmatched (3)

- mock-tl-v3-t2
- mock-tl-v3-t3-end
- mock-tl-v3-t4-end

## Notes

- MOCK mode: no live Savant call was made. The dossier is a simulated strong run built from the corpus (savant/hero-mock.ts); the harness verification and scoring are real.
- A live run (SUBQ_API_KEY set, mock off) replaces the dossier source; every harness step is unchanged.
- Scorer semantics: the unmatched items are ordinary timeline events (the loss itself, approvals, thread-resume contacts after silent gaps) that carry no ground-truth id; the scorer counts any unscored-category item without a planted match as hallucinated.
