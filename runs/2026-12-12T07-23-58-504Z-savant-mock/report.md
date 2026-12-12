# Run report: Savant Whole-File Pass (MOCK mode, simulated strong run)

- Kind: savant-mock (MOCK: no live model call; numbers are a mock-mode simulation)
- Generated: 2026-12-12T07:23:58.503Z
- Claim: MM-2026-04117
- Pack SHA-256: 7d84c16e01a0c360367e56b0f0c3f9641549bab6b789cb3b10bc79464a9ff938
- Pack estimated tokens: 937096

## Score

| Metric | Value |
|---|---|
| Planted ground-truth items | 44 |
| Found | 44 (100%) |
| Missed | 0 |
| Hallucinated (unmatched) | 4 |
| Citation-verified rate (scorer) | 1.000 |
| Citations checked / verified | 59 / 59 |
| Citations struck | 0 |
| Money recompute clean | yes |
| Scope dollars correct vs ground truth | yes |
| Timeline issues flagged | 12 |

## Found (44)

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

## Missed (0)

- none

## Hallucinated / unmatched (4)

- mock-tl-loss
- mock-tl-t1-approval
- mock-tl-hero-t3-end
- mock-tl-hero-t7-end

## Notes

- MOCK mode: no live Savant call was made. The dossier is a simulated strong run built from the corpus (savant/hero-mock.ts); the harness verification and scoring are real.
- A live run (SUBQ_API_KEY set, mock off) replaces the dossier source; every harness step is unchanged.
- Scorer semantics: the unmatched items are ordinary timeline events (the loss itself, approvals, thread-resume contacts after silent gaps) that carry no ground-truth id; the scorer counts any unscored-category item without a planted match as hallucinated.
