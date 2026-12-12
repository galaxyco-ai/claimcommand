# Savant vs RAG baseline: identical questions, identical scorer

Both pipelines answer the same dossier question set over the identical synthetic hero claim file and are graded by the same ground-truth scorer (harness/scorer.ts) against the same planted ground truth. Generated from the run reports under runs/; no hand-entered numbers.

| Metric | Savant Whole-File Pass (MOCK mode, simulated strong run) | Savant Whole-File Pass (LIVE, subq-savant-1.4) | RAG baseline (BM25 chunks, top-k retrieval) |
|---|---|---|---|
| Planted items found | 55/55 (100%) | 0/55 (0%) | 8/55 (15%) |
| Missed | 0 | 55 | 47 |
| Hallucinated (unmatched) | 4 | 0 | 6 |
| Citation-verified rate | 1.000 | 1.000 | 1.000 |
| Citations struck by verifier | 0 | 0 | 0 |
| Money recompute clean | yes | NO | yes |
| Scope dollars correct | yes | NO | yes |
| Timeline issues flagged | 12 | 0 | 6 |

The LIVE column is a real subq-savant-1.4 Whole-File Pass over the hero pack (see the newest runs/ savant-live report for latency, usage, and cost). The MOCK column is the simulated strong run, kept for regression comparison and labeled mock everywhere it appears. RAG is a real run of the in-repo BM25 baseline.
