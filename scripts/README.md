# Scripts

Every entry point is an npm script in `../package.json`. Shared plumbing
lives in `../pipeline/common.ts`; these files are the thin, runnable tops.

| Script file | npm command | What it does |
|---|---|---|
| `pipeline.ts` | `npm run pipeline:mock` | Whole-File Pass in mock mode (no key, no network) |
| `pipeline-live.ts` | `npm run pipeline:live -- --claim hero\|fleet-002` | Single broad-ask live run; raw response persisted before validation |
| `pipeline-live-sectioned.ts` | `npm run pipeline:live-sectioned` | Sectioned extraction over the full pack; the configuration that scored 38/55 live |
| `pipeline-live-twocall.ts` | `npm run pipeline:live-twocall` | Two-call variant; a documented experiment that failed validation, kept for the record |
| `pipeline-rag.ts` | `npm run pipeline:rag` | BM25 RAG baseline under the same scorer |
| `rescore.ts` | `npm run rescore -- --run-dir runs/<dir> --claim hero\|fleet-002` | Re-grade a stored dossier with no API spend |
| `compare.ts` | `npm run compare` | Regenerate `../comparison.md` from the run reports (never hand-edit that file) |
| `build-reduced-pack.ts` | `npm run pack:reduced` | Build the ~460K reduced hero pack into `../packer/pack-reduced/` |
| `verify-lane-a.ts` | `npm run verify:lane-a` | Regenerate corpus + pack twice; prove pack hash stability and ground-truth anchor integrity |
| `leak-check-v3.ts` | `npm run leak-check:v3` | Maintainer-only: 8-word shingle check of corpus v3 against the private audit examples (directory not in this repo) |

Corpus selection for the pipelines is the `CORPUS` env var (`v2` default,
`v3`). Live scripts need `SUBQ_API_KEY` in the environment.
