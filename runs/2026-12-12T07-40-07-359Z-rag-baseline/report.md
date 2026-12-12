# Run report: RAG baseline (BM25 chunks, top-k retrieval)

- Kind: rag-baseline
- Generated: 2026-12-12T07:40:07.358Z
- Claim: MM-2026-04117

## Score

| Metric | Value |
|---|---|
| Planted ground-truth items | 55 |
| Found | 8 (15%) |
| Missed | 47 |
| Hallucinated (unmatched) | 6 |
| Citation-verified rate (scorer) | 1.000 |
| Citations checked / verified | 27 / 27 |
| Citations struck | 0 |
| Money recompute clean | yes |
| Scope dollars correct vs ground truth | yes |
| Timeline issues flagged | 6 |

## Found (8)

- HERO-C1
- HERO-C3
- HERO-C6
- HERO-C11
- HERO-T1
- HERO-T2
- HERO-T4
- HERO-T5

## Missed (47)

- HERO-C2
- HERO-C4
- HERO-C5
- HERO-C7
- HERO-C8
- HERO-C9
- HERO-C10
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
- HERO-T3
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

## Hallucinated / unmatched (6)

- rag-con-1
- rag-tl-1
- rag-tl-2
- rag-tl-5
- rag-tl-8
- rag-tl-7

## Notes

- Corpus chunked into 3924 chunks; 8 policy topics probed.
- Full scope totals in the corpus are v1 $14439.50 and v3 $18666.20; the baseline's totals cover retrieved rows only.
- Contradictions: 8 policy topics probed; both sides co-retrieved for 5. Topics where only one side made the top-6 are silently missed.
- Timeline: 9 dated events extracted from 29 retrieved chunks; the checker flagged 6 issues. Events never retrieved cannot be flagged.
- Missing evidence: every probed item is referenced somewhere in the retrieved chunks, so the baseline concludes each is present and reports none missing. References masquerade as presence; absence cannot be retrieved.
- Money: 9 carrier rows and 13 contractor rows were retrieved out of the full scope tables; totals cover retrieved rows only.
