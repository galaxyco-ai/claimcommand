# Harness (deterministic half)

Stubs for Lane C. The model proposes; these scripts dispose.

- `citation-verifier.ts` - every dossier assertion must cite a Library ID, an
  anchor, and a verbatim quote; quotes that do not exist in the source are
  struck and counted.
- `money-recompute.ts` - all scope deltas, invoice totals, and aging are
  recomputed from line items. Savant's finance benchmark is weak, so money
  math is never the model's job.
- `timeline-checker.ts` - extracted events are sorted and checked for
  impossible orderings and silent gaps over a threshold.
- `scorer.ts` - grades a run against `corpus/ground-truth.json`: found,
  missed, hallucinated, citation-verified rate, dollars correct.
