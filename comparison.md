# Savant vs RAG baseline: identical questions, identical scorer

Both pipelines answer the same dossier question set over the identical synthetic hero claim file and are graded by the same ground-truth scorer (harness/scorer.ts) against the same planted ground truth. Generated from the run reports under runs/; no hand-entered numbers.

| Metric | Savant Whole-File Pass (MOCK mode, simulated strong run) | RAG baseline (BM25 chunks, top-k retrieval) |
|---|---|---|
| Planted items found | 44/44 (100%) | 9/44 (20%) |
| Missed | 0 | 35 |
| Hallucinated (unmatched) | 4 | 6 |
| Citation-verified rate | 1.000 | 1.000 |
| Citations struck by verifier | 0 | 0 |
| Money recompute clean | yes | yes |
| Scope dollars correct | yes | yes |
| Timeline issues flagged | 12 | 7 |

Savant result is MOCK (simulated strong run; live numbers pending an API key). RAG result is a real run of the in-repo BM25 baseline. The comparison machinery, not the mock score, is the deliverable at this stage.
