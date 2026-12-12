# Savant vs RAG baseline: identical questions, identical scorer

Both pipelines answer the same dossier question set over the identical synthetic hero claim file and are graded by the same ground-truth scorer (harness/scorer.ts) against the same planted ground truth. Generated from the run reports under runs/; no hand-entered numbers.

| Metric | Savant Whole-File Pass (MOCK mode, simulated strong run) | Savant Whole-File Pass (LIVE, subq-savant-1.4) [sectioned extraction variant] | RAG baseline (BM25 chunks, top-k retrieval) |
|---|---|---|---|
| Planted items found | 55/55 (100%) | 38/55 (69%) | 9/55 (16%) |
| Missed | 0 | 17 | 46 |
| Hallucinated (unmatched) | 4 | 108 | 5 |
| Citation-verified rate | 1.000 | 1.000 | 1.000 |
| Citations struck by verifier | 0 | 3 | 0 |
| Money recompute clean | yes | NO | yes |
| Scope dollars correct | yes | NO | yes |
| Timeline issues flagged | 12 | 17 | 6 |

The LIVE column is a real subq-savant-1.4 Whole-File Pass over the hero pack (see the newest runs/ savant-live report for latency, usage, and cost). The MOCK column is the simulated strong run, kept for regression comparison and labeled mock everywhere it appears. RAG is a real run of the in-repo BM25 baseline.

## Corpus v3 (anatomy-driven rebuild)

Same question set, same scorer, new claim file: corpus v3 is rebuilt from the measured anatomy of real production claim files (mid-stream entry, a notes layer at the center, supplement negotiation as the dominant email class, percentage deductible, negotiated scope increments). The v2 table above is untouched; v3 numbers come only from v3 run reports.

| Metric | Savant Whole-File Pass, corpus v3 (MOCK mode, simulated strong run) | Savant Whole-File Pass, corpus v3 (LIVE, subq-savant-1.4) [sectioned extraction variant] | RAG baseline, corpus v3 (BM25 chunks, top-k retrieval) |
|---|---|---|---|
| Planted items found | 49/49 (100%) | 20/49 (41%) | 3/49 (6%) |
| Missed | 0 | 29 | 46 |
| Hallucinated (unmatched) | 3 | 77 | 7 |
| Citation-verified rate | 1.000 | 1.000 | 1.000 |
| Citations struck by verifier | 0 | 3 | 0 |
| Money recompute clean | yes | NO | yes |
| Scope dollars correct | yes | NO | yes |
| Timeline issues flagged | 6 | 8 | 4 |

The LIVE v3 column is a real subq-savant-1.4 run over the v3 pack. The MOCK v3 column is the simulated strong run, labeled mock everywhere it appears. RAG v3 is a real run of the in-repo BM25 baseline over the v3 corpus.
