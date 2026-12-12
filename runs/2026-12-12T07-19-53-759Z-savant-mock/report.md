# Run report: Savant Whole-File Pass (MOCK mode, simulated strong run)

- Kind: savant-mock (MOCK: no live model call; numbers are a mock-mode simulation)
- Generated: 2026-12-12T07:19:53.759Z
- Claim: MM-2026-04117
- Pack SHA-256: 2b88b432d55ccde5bace765688412df81474f5958e57ae861443ca1bdfeb34bc
- Pack estimated tokens: 337786

## Score

| Metric | Value |
|---|---|
| Planted ground-truth items | 15 |
| Found | 15 (100%) |
| Missed | 0 |
| Hallucinated (unmatched) | 3 |
| Citation-verified rate (scorer) | 1.000 |
| Citations checked / verified | 29 / 29 |
| Citations struck | 0 |
| Money recompute clean | yes |
| Scope dollars correct vs ground truth | yes |
| Timeline issues flagged | 8 |

## Found (15)

- HERO-C1
- HERO-C2
- HERO-C3
- HERO-C4
- HERO-C5
- HERO-C6
- HERO-T1
- HERO-T2
- HERO-T3
- HERO-T4
- HERO-M1
- HERO-M2
- HERO-M3
- HERO-M4
- HERO-M5

## Missed (0)

- none

## Hallucinated / unmatched (3)

- mock-tl-loss
- mock-tl-t1-approval
- mock-tl-t3-end

## Notes

- MOCK mode: no live Savant call was made. The dossier is a simulated strong run built from the corpus (savant/hero-mock.ts); the harness verification and scoring are real.
- A live run (SUBQ_API_KEY set, mock off) replaces the dossier source; every harness step is unchanged.
- Scorer semantics: the 3 unmatched items are ordinary timeline events (the loss itself, the supplement approval, the thread-resume contact) that carry no ground-truth id; the scorer counts any unscored-category item without a planted match as hallucinated.
