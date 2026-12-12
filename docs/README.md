# Judge's index

Three clicks to everything that matters. All numbers below trace to committed
run reports; nothing here is hand-entered marketing.

## 1. The demo replay

The best live run, end to end, as committed artifacts:
[runs/2026-12-12T10-14-23-748Z-savant-live/](../runs/2026-12-12T10-14-23-748Z-savant-live/)

- `section-*-raw.json`: the five raw Savant section responses, persisted before
  validation, over the full 954,344-token pack in every call.
- `dossier.json`: the deterministic merge of the validated sections.
- `dossier-verified.json`: the same dossier after the citation verifier struck
  the 3 assertions whose quotes were not verbatim.
- `report.md` / `report.json`: the scored result, **38 of 55 planted items
  found (69%)**, money verdict NOT clean (4 discrepancies, harness-flagged).

To watch the pipeline run with no API key: `npm install && npm run
pipeline:mock`, then read the newest `runs/<ts>-savant-mock/report.md`.

## 2. The live run reports

Every live attempt is published, including the failures:

| Run directory | What it shows |
|---|---|
| [runs/2026-12-12T09-10-37-744Z-savant-live-fleet/](../runs/2026-12-12T09-10-37-744Z-savant-live-fleet/) | The 66K-token pilot: 4 of 5 found, 23 of 23 citations verified |
| [runs/2026-12-12T09-19-47-340Z-savant-live/](../runs/2026-12-12T09-19-47-340Z-savant-live/) and [runs/2026-12-12T09-23-18-282Z-savant-live/](../runs/2026-12-12T09-23-18-282Z-savant-live/) | The hero pack, single broad ask at high effort: schema-valid empty dossiers, twice |
| [runs/2026-12-12T09-27-41-858Z-savant-live/](../runs/2026-12-12T09-27-41-858Z-savant-live/) | Low-effort broad ask: empty skeleton again (98.9% reasoning) |
| [runs/2026-12-12T09-54-03-265Z-savant-live/](../runs/2026-12-12T09-54-03-265Z-savant-live/) | First sectioned launch, interrupted mid-run; its `INTERRUPTED.md` and the repair-retry evidence |
| [runs/2026-12-12T10-14-23-748Z-savant-live/](../runs/2026-12-12T10-14-23-748Z-savant-live/) | Sectioned extraction: 38 of 55 (69%), the first scorable live hero dossier |
| [runs/2026-12-12T10-58-06-000Z-savant-live-reduced-failed/](../runs/2026-12-12T10-58-06-000Z-savant-live-reduced-failed/) | Reduced-pack retry: reached the model, rejected on one date format; `FAILURE.md` records the pipeline defect it exposed |

The per-call ledger for all of it is
[runs/live-ledger.jsonl](../runs/live-ledger.jsonl): pack hash, tokens,
cached share, latency, cost.

## 3. The comparison evidence

[comparison.md](../comparison.md) is generated from the run reports by
`npm run compare` (never hand-edited): the mock run, the live sectioned run,
and the BM25 RAG baseline answer the same questions over the same file under
the same scorer. Corpus v3 (built from the measured anatomy of real
production claim files) has its own section in the same file, with its RAG
baseline at 3 of 49 (6%).

Ground truth for every score:
[corpus/ground-truth.json](../corpus/ground-truth.json) (v2) and
[corpus/ground-truth-v3.json](../corpus/ground-truth-v3.json) (v3), with the
Library IDs and page anchors where each planted item's evidence lives.
