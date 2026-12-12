# Reduced-pack retry (Lane I): reached the model, failed validation

Configuration: reduced hero pack, 459,449 est tokens
(`packer/pack-reduced/`, built by `npm run pack:reduced`), single broad
ask, reasoning effort HIGH, via `npm run pipeline:live -- --claim hero
--pack-dir pack-reduced --docs hero-reduced`. This was the one clean
retry of Lane H attempt H2, whose first try died in transport before
reaching the model. One attempt only was authorized and one was made.

Outcome: **the request reached the model and a dossier came back, but
the run failed before scoring.** The client-side parse rejected the
response:

```
SavantResponseError: dossier failed schema validation:
timeline[6].date: must be an ISO date (YYYY-MM-DD)
```

One timeline date arrived in a format the deterministic date
normalizer cannot repair, and the runtime validator (correctly)
refused the dossier. No score exists for this configuration and none
is claimed.

What is NOT known: usage, latency, and the dossier's content. The
wall clock from launch to the error was about 14 minutes, but that
includes client retry behavior and is not a measured model latency.
`scripts/pipeline-live.ts` does not persist the raw response before
validation (the persist-first discipline the two-call and sectioned
scripts were given after Lane H), and `runDossier` validates before
it appends the run ledger, so this attempt left no ledger entry and
the raw dossier is unrecoverable. That is a pipeline defect worth
fixing in its own right; it is recorded here rather than papered over.

Net for the reduced pack: H2 proved nothing (transport), this retry
proves the model answers at 459K tokens but can still fail on a
single unparseable date in a broad single ask. The question whether
the reduced pack changes the reasoning-burn behavior remains
**untested**: the response was rejected on format before any
reasoning-share measurement could be recorded.
