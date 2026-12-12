# Run report: RAG baseline, corpus v3 (BM25 chunks, top-k retrieval)

- Kind: rag-baseline-v3
- Generated: 2026-12-12T10:26:44.230Z
- Claim: PA-2026-31148

## Score

| Metric | Value |
|---|---|
| Planted ground-truth items | 49 |
| Found | 3 (6%) |
| Missed | 46 |
| Hallucinated (unmatched) | 7 |
| Citation-verified rate (scorer) | 1.000 |
| Citations checked / verified | 20 / 20 |
| Citations struck | 0 |
| Money recompute clean | yes |
| Scope dollars correct vs ground truth | yes |
| Timeline issues flagged | 4 |

## Found (3)

- V3-T1
- V3-T2
- V3-T11

## Missed (46)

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
- V3-T3
- V3-T4
- V3-T5
- V3-T6
- V3-T7
- V3-T8
- V3-T9
- V3-T10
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

## Hallucinated / unmatched (7)

- rag-con-1
- rag-me-1
- rag-me-2
- rag-tl-7
- rag-tl-4
- rag-tl-5
- rag-tl-2

## Notes

- Corpus chunked into 2902 chunks; 4 policy topics probed.
- Full scope totals in the corpus are v1 $15234.90 and v3 $18206.60; the baseline's totals cover retrieved rows only.
- Contradictions: 4 policy topics probed; both sides co-retrieved for 1. Topics where only one side made the top-6 are silently missed.
- Timeline: 7 dated events extracted from 29 retrieved chunks; the checker flagged 4 issues. Events never retrieved cannot be flagged.
- Missing evidence: every probed item is referenced somewhere in the retrieved chunks, so the baseline concludes each is present and reports none missing. References masquerade as presence; absence cannot be retrieved.
- Money: 10 carrier rows and 12 contractor rows were retrieved out of the full scope tables; totals cover retrieved rows only.
