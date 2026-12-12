# Run report: RAG baseline (BM25 chunks, top-k retrieval)

- Kind: rag-baseline
- Generated: 2026-12-12T07:14:23.506Z
- Claim: MM-2026-04117

## Score

| Metric | Value |
|---|---|
| Planted ground-truth items | 15 |
| Found | 4 (27%) |
| Missed | 11 |
| Hallucinated (unmatched) | 2 |
| Citation-verified rate (scorer) | 1.000 |
| Citations checked / verified | 17 / 17 |
| Citations struck | 0 |
| Money recompute clean | yes |
| Scope dollars correct vs ground truth | yes |
| Timeline issues flagged | 2 |

## Found (4)

- HERO-C1
- HERO-C5
- HERO-T1
- HERO-T2

## Missed (11)

- HERO-C2
- HERO-C3
- HERO-C4
- HERO-C6
- HERO-T3
- HERO-T4
- HERO-M1
- HERO-M2
- HERO-M3
- HERO-M4
- HERO-M5

## Hallucinated / unmatched (2)

- rag-tl-1
- rag-tl-2

## Notes

- Corpus chunked into 1345 chunks; 5 policy topics probed.
- Full scope totals in the corpus are v1 $14439.50 and v3 $18666.20; the baseline's totals cover retrieved rows only.
- Contradictions: 5 policy topics probed; both sides co-retrieved for 2. Topics where only one side made the top-6 are silently missed.
- Timeline: 4 dated events extracted from 29 retrieved chunks; the checker flagged 2 issues. Events never retrieved cannot be flagged.
- Missing evidence: every probed item is referenced somewhere in the retrieved chunks, so the baseline concludes each is present and reports none missing. References masquerade as presence; absence cannot be retrieved.
- Money: 8 carrier rows and 11 contractor rows were retrieved out of the full scope tables; totals cover retrieved rows only.
