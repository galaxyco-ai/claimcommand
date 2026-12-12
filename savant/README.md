# Savant client

The only door to the model. SubQ Savant is the only reasoning model in this
system, and this directory is the whole interface to it.

- `savant.ts` - the client implementation: pinned model `subq-savant-1.4`,
  `max_tokens` hard floor of 64,000, structured output via `json_schema`
  strict mode, retry/backoff, `prompt_cache_key` set to the pack hash, and a
  JSONL run ledger entry per call (tokens, cached share, reasoning tokens,
  latency, estimated cost at $0.10 / $0.50 / $0.01 per 1M in / out / cached).
- `client.ts` - the public re-export surface for the client (the Lane A file
  name); the implementation lives in `savant.ts`.
- `schema.ts` - the Claim Dossier schema and its validator, including the wire
  variant and the deterministic normalizations a live response needs before
  validation (for example ISO date coercion).
- `mock.ts` - the canned dossier returned in mock mode for unit tests.
- `hero-mock.ts` - the simulated strong hero dossier built from the corpus,
  used by `npm run pipeline:mock`. Labeled MOCK in every report it produces.

Mock mode is `SAVANT_MOCK=1` (or the client's mock option): no API key, no
network. Live mode reads the key from `SUBQ_API_KEY` only. See
[../AGENTS.md](../AGENTS.md) for the invariants this client enforces.
