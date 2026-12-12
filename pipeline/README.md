# Pipeline plumbing

`common.ts` is the shared spine every pipeline script in `../scripts/` runs
on: corpus selection (the `CORPUS` env var, `v2` by default, `v3` for the
anatomy-driven corpus), pack and ground-truth loading, harness invocation
(citation verification, money recompute, timeline check, scoring), and run
report writing (`report.json` + `report.md` into `../runs/<timestamp>-<kind>/`,
plus the live ledger append).

If you are changing how runs are graded or reported, it happens here, once,
for every pipeline. Entry points live in `../scripts/`; this directory holds
no entry points of its own.
