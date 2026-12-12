# Harness (deterministic half)

The model proposes; these scripts dispose. Implementations integrated from
the Lane B engine; the Lane A file names remain as re-export shims.

- `citations.ts` (shim: `citation-verifier.ts`) - every dossier assertion
  must cite a docId, an anchor, and a verbatim quote; assertions whose
  quotes do not exist verbatim in the source document are struck and
  counted. The dossier's verified rate is computed here, never by the model.
- `money.ts` (shim: `money-recompute.ts`) - all scope deltas, invoice
  totals, and outstanding balances are recomputed from line items and
  compared in cents. Savant's finance benchmark is weak, so money math is
  never the model's job.
- `timeline.ts` (shim: `timeline-checker.ts`) - extracted events are
  checked for impossible orderings (payment before approval, inspection
  after repair start), events before the loss, and silent gaps over a
  threshold.
- `scorer.ts` - grades a dossier against `corpus/ground-truth.json`: found,
  missed, hallucinated, citation-verified rate. The synthetic ground truth
  is complete by design, so an unmatched item in a scored category counts
  as a hallucination for scoring purposes.
- `index.ts` - barrel export of all four modules.

Run the suite with `npm test`. Run a full scored pipeline with
`npm run pipeline:mock` (Savant, mock mode) or `npm run pipeline:rag`
(the RAG baseline, same scorer).
