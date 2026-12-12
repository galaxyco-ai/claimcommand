# ClaimCommand

A Savant-native replica that fuses three production products into one system:

- **QuickClaims** supplies the claim engine: claims as the central object, inbox
  triage and matching, Xactimate-style scopes compared version to version,
  supplements, billing and collections.
- **Roof Commander** supplies the operations command layer: the pipeline board,
  the morning command brief, crew and production state, and the money view.
- **1line** supplies the project, memory, and agent-gate layer: every claim is a
  project with tasks and gates, every document is a Library item with a stable ID
  and page anchors, and every agent-drafted action waits in a Review Queue for a
  human tap.

**SubQ Savant (subq-savant-1.4) is the only reasoning model.** Everything Savant
should not be trusted with is done by deterministic scripts: a seeded packer, a
citation verifier, a money recompute, a timeline checker, a rules-side
contradiction pass, and a ground-truth scorer. The model proposes; scripts
dispose.

## The verdict in 30 seconds

One claim file, packed whole into a single Savant request (954,344 estimated
tokens, no chunking, no retrieval), comes back as a structured Claim Dossier
that deterministic scripts then verify line by line. On December 12, 2026, live
against subq-savant-1.4:

- **Sectioned extraction over the full hero pack: 38 of 55 planted items found
  (69%)**, 161 of 164 citations verified, at about $0.24 per dossier.
- **The same file through a BM25 RAG baseline: 9 of 55 (16%).**
- **A single broad ask over the same pack failed, repeatedly**: the model
  spent 98-99% of its output on reasoning and returned an empty skeleton. That
  failure, and the fix, are documented in full below, not buried.

## Start here (the guided path)

1. **Run it in mock mode** (no API key, no network): `npm install`, then
   `npm run pipeline:mock`. You get a complete scored run under `runs/`.
2. **See the evidence**: [comparison.md](comparison.md) puts the mock run, the
   live runs, and the RAG baseline side by side under one scorer. It is
   generated from the run reports, never hand-entered.
3. **Replay the best live run**: `runs/2026-12-12T10-14-23-748Z-savant-live/`
   holds every raw section response, the merged dossier, and the verified
   dossier from the 38/55 run.
4. **Read the run ledger**: `runs/live-ledger.jsonl` records pack hash, tokens,
   cached share, latency, and cost for every live call.
5. **Go deeper**: [docs/README.md](docs/README.md) routes judges to the demo
   replay, the live reports, and the comparison evidence in three clicks.
   Agents: start with [AGENTS.md](AGENTS.md).

## Live results (December 12, 2026, published honest, never cherry-picked)

| Run | Pack | Result |
|---|---|---|
| LIVE pilot, fleet claim MM-2026-05231 | 66,283 est tokens | **4 of 5 planted items found**, 23 of 23 citations verified, timeline checker caught the planted payment-before-approval trap; harness flagged the model's money state as not tying to its own line items. Latency 157.6 s; in 59,912 / out 17,960 / reasoning 13,350 tokens. |
| LIVE hero, claim MM-2026-04117 | 954,344 est tokens (858,384 actual input tokens) | **0 of 55: the run failed.** Two attempts (487.9 s and 202.9 s) each returned a schema-valid but EMPTY dossier: every findings array empty, only the money object filled. Output was 17,203 and 17,596 tokens, of which 17,061 and 17,448 were reasoning tokens: the model spent essentially all of its output reasoning and emitted a skeleton. Full failure record in the newest `runs/` savant-live report. |
| LIVE hero, SECTIONED EXTRACTION variant (Lane I) | same full pack in every call (858K actual input tokens x 5 calls) | **38 of 55 planted items found (69%)**: contradictions 10/22, timeline traps 11/13, missing evidence 16/18, carrier-correct 1/2. All five section calls valid on the first attempt; the merged dossier passed the full harness. 161 of 164 citations verified, 3 struck. The model's money state did NOT tie to its own supplement lines (4 discrepancies, harness-flagged); all 5 planted scope deltas recompute exactly from the source scope documents. Combined: in 4,292,540 / out 91,230 / reasoning 62,557 tokens, about $0.24 at list prices. Full record in the Lane I section below. |
| LIVE hero, corpus v3, SECTIONED EXTRACTION variant (Lane K) | v3 pack, 663,085 est tokens (590,519-590,581 actual input tokens per call) in every call | **20 of 49 planted items found (41%)**: timeline traps 11/11, contradictions 8/20, missing evidence 0/16, carrier-correct 1/2. 97 of 100 citations verified, 3 struck. Money NOT clean (the model's totals do not tie to its own single supplement line); all 5 planted v3 scope deltas recompute exactly. The missing-evidence section's first response held 21 items and was rejected over an empty claimId field; its repair returned 1 item. Combined: in 4,133,846 / out 98,369 / reasoning 77,483 tokens, about $0.30 at list prices. Full record in the Lane K section below. |
| MOCK hero (simulated strong run, labeled mock) | 954,344 est tokens | 55 of 55 found, 72 of 72 citations verified (regression reference only, not a live result). |
| RAG baseline (BM25) | same hero file, chunked | 9 of 55 found (16%). |

The contrast is the finding: at 66K tokens Savant did the whole-file work and
the harness verified it; at 954K tokens in a single high-effort pass it
returned a skeleton, twice. The harness caught both outcomes without fear or
favor, which is the point of building the verifier before trusting the model.
Cached tokens on the hero attempts: 858,368 of 858,384 input tokens served at
the cached rate via `prompt_cache_key` (the pack hash), so each hero attempt
cost about $0.017 at list prices.

### Lane H recovery attempts (December 12, 2026): three more documented failures

After the two empty hero dossiers above, a bounded recovery sequence of
exactly three further configurations was run. All three failed. They are
published here in full; no fourth configuration was attempted.

| Attempt | Configuration | Outcome |
|---|---|---|
| H1 | Full hero pack, single call, reasoning effort LOW | **0 of 55: empty skeleton again.** Latency 190.0 s; in 858,384 / out 12,346 tokens, of which 12,212 (98.9%) were reasoning. Lowering the effort did not stop the burn: at 954K the model still spent essentially all of its output reasoning and emitted no findings. Run report: `runs/2026-12-12T09-27-41-858Z-savant-live`. |
| H2 | Reduced pack, 459,449 est tokens, single call, HIGH effort | **No model response: transport failure.** The request died in transit after ~18 minutes (proxy socket closed, zero response bytes received, zero ledger entries written); the client's built-in retry policy was in effect throughout. The reduced pack was built deterministically (`npm run pack:reduced`): every ground-truth-anchored page plus its neighbors kept in full, all 18 documents present in canonical order, filler pages stride-sampled to per-document caps; trimmed sources live in `corpus/docs/hero-reduced/` so citation verification would have run against exactly what the model saw. Whether the reduced pack changes the model's behavior is **untested**: this attempt produced no model output at all, and it is recorded as a transport failure, not a model result. |
| H3 | Two-call variant, full hero pack in each call, HIGH effort (call A: contradictions + timeline only; call B: missing evidence + supplement lines + money only) | **Failed before scoring: merged dossier failed schema validation.** Call A: latency 188.0 s, in 858,440 / out 13,530, reasoning 13,272 (98.1%), and its first contradiction carried an EMPTY citations array, which the runtime validator rejects. Call B: latency 69.6 s, in 858,478 / out 4,981, reasoning only 212 (4.3%): the scoped evidence-and-money ask produced substantive content at a normal reasoning share. Because validation failed, no score exists for this variant and none is claimed. The first version of the two-call script did not persist the raw part responses before validation, so call B's content is lost; the script now saves failure evidence first (lesson recorded in code). This variant is a variant: two calls, subset schemas, deterministic merge. It is not the Whole-File Pass and is never counted as one. |

**The pattern across five full-pack single broad asks** (Lane G high x2,
Lane H low x1, plus the pilot and call B as controls): the reasoning burn is
a property of the ASK at this scale, not of the effort setting. Every
single-call request for the complete dossier over the ~858K-token pack spent
98-99% of its output on reasoning and returned a skeleton, at high AND at
low effort. The two times the model produced real findings, the ask was
narrower or the file was smaller: the 66K-token pilot (4 of 5 found, fully
verified) and two-call call B (4.3% reasoning share, substantive content,
unscored because its sibling call failed validation). The honest headline
stands: **the pilot is the scale proof that the pipeline works; the hero
pack at 954K has not yet produced a scorable live dossier**, and the failure
mode is now characterized precisely enough to attack next: narrow the ask,
shrink the pack (H2's transport failure left that experiment open), or
split the dossier by section with per-section validation and repair.
[Editorial note, added later the same day: the third attack worked. Lane I's
sectioned run, documented in the next section, produced the 38/55 scorable
dossier. The sentence above is kept as written because it was true when the
Lane H analysis was published; the single-call broad ask still has no
scorable dossier.]

### Lane I: sectioned extraction (December 12, 2026): the hero pack produces a scorable live dossier

Lane I ran the third attack from the list above, exactly as specified:
**sectioned extraction**. The full, unchanged hero pack (954,344 est
tokens, prompt_cache_key = pack hash) went out in EVERY call; what
narrowed was the ask. Five sequential high-effort calls each carried a
strict structured-output schema for exactly one dossier section:
(1) contradictions, (2) timeline, (3) missing evidence, (4) supplement
lines, (5) money state + coverage findings. Each raw section response
was persisted to the run directory before validation; each section was
validated independently; a defective section would have gotten exactly
one repair retry with its validation errors appended (the completed run
needed none; see the interrupted first launch below); validated
sections were merged deterministically into the full Claim Dossier,
which then faced the identical harness as every other run. This is a
variant architecture and is labeled one everywhere: it is not the
single-call Whole-File Pass, and no single broad ask has produced a
scorable dossier to date. That single-call headline stands. The Lane H
headline ("the hero pack at 954K has not yet produced a scorable live
dossier") is superseded for the sectioned variant by the result below.

| Section | Latency | In / Out / Reasoning | Reasoning share | Result |
|---|---|---|---|---|
| 1. Contradictions | 515.7 s | 858,486 / 20,644 / 16,285 | 78.9% | valid first attempt, 24 returned; 10 of 22 planted found |
| 2. Timeline | 195.5 s | 858,496 / 18,939 / 8,562 | 45.2% | valid first attempt, 73 events; 11 of 13 traps found |
| 3. Missing evidence | 210.6 s | 858,501 / 15,869 / 12,063 | 76.0% | valid first attempt, 24 returned; 16 of 18 planted found |
| 4. Supplement lines | 252.0 s | 858,509 / 19,639 / 15,414 | 78.5% | valid first attempt, 15 lines |
| 5. Money + coverage | 462.8 s | 858,548 / 16,139 / 10,233 | 63.4% | valid first attempt, 28 coverage findings; carrier-correct 1 of 2 |

**Score: 38 of 55 planted items found (69%).** Citations: 164 checked,
161 verified, 3 struck (all coverage findings whose quotes were not
verbatim in the cited document; the verifier removed them before
scoring). Money verdict: **NOT clean.** The model's money state does
not tie to its own supplement lines: carrierScopeTotal $19,459.51
claimed vs $18,316.20 recomputed from its lines, contractorScopeTotal
$30,329.50 vs $29,424.12, supplementDelta $4,226.70 vs $11,107.92,
outstanding $3,163.42 vs $7,795.00. The harness caught all four; that
is Fin-RATE weakness doing exactly what the design assumed it would,
and exactly why money math is never the model's job here. Separately,
all 5 planted scope deltas recompute exactly from the source scope
documents. The timeline checker flagged 17 issues in the model's own
reconstructed timeline, including payment events dated before the
first approval (the planted impossibilities surfacing as designed).
Unmatched ("hallucinated") count is 108: the merged dossier carries
164 assertions, and the scorer counts every assertion in a scored
category that matches no planted item, including the ordinary timeline
events and coverage findings a real dossier is supposed to contain;
the curated mock dossier shows 4 by contrast. Combined run cost: in
4,292,540 / out 91,230 tokens, reasoning 62,557 (68.6% of output),
about $0.24 at list prices; per-call entries are in
`runs/live-ledger.jsonl` (promptVersions `dossier-sectioned-*-v1`),
and the run directory (`runs/2026-12-12T10-14-23-748Z-savant-live`)
holds every raw section response, the merged dossier, and the
verified dossier as replay artifacts.

Two honest footnotes. First, the completed run was the SECOND launch:
the first launch was killed mid-run by a local service restart after
its contradictions section failed validation (empty citations arrays,
the H3 defect) and its repair retry then returned a valid 18-item
section; the timeline call died with the process. That partial record
is preserved, labeled interrupted, in
`runs/2026-12-12T09-54-03-265Z-savant-live` (it is also the run that
proved the repair mechanism works). Second, the Lane H2 experiment is
now closed: Lane I spent its one authorized clean retry of the reduced
pack (459,449 est tokens, single broad ask, high effort). This time
the request reached the model and a dossier came back, but the run
failed before scoring: one timeline date arrived in a format the
deterministic normalizer cannot repair and the validator refused the
dossier (`timeline[6].date`). No usage or latency was recorded
(`pipeline-live` does not persist the raw response before validation,
and the client validates before appending its ledger entry; the raw
dossier is unrecoverable, a pipeline defect recorded in
`runs/2026-12-12T10-58-06-000Z-savant-live-reduced-failed/FAILURE.md`).
Whether the reduced pack changes the reasoning burn remains untested:
the response was rejected on format before any reasoning share could
be measured.

### Lane K: sectioned extraction on corpus v3 (December 12, 2026), plus the pipeline-live evidence fix

Lane K ran the identical sectioned configuration against the corpus v3
hero pack (claim PA-2026-31148, 663,085 est tokens, 590,519-590,581
actual input tokens per call, pack hash = prompt_cache_key, full pack
in every call, five scoped high-effort section calls, per-section
validation, one repair retry per defective section, deterministic
merge, identical harness). Corpus v3 is the anatomy-driven rebuild
(notes layer at the center, mid-stream entry, supplement negotiation
as the dominant email class), carrying 49 scored planted items and 5
scope deltas.

| Call | Latency | In / Out / Reasoning | Reasoning share | Result |
|---|---|---|---|---|
| 1. Contradictions, attempt 1 | 683.4 s | 590,519 / 9,681 / 9,552 | 98.7% | INVALID: contradictions[0] carried an empty citations array (the H3 defect); 1 item returned |
| 1. Contradictions, repair | 991.1 s | 590,562 / 14,290 / 10,045 | 70.3% | valid, 16 returned; 8 of 20 planted found |
| 2. Timeline | 217.1 s | 590,529 / 17,388 / 8,068 | 46.4% | valid first attempt, 67 events; 11 of 11 planted traps found |
| 3. Missing evidence, attempt 1 | 191.8 s | 590,534 / 13,213 / 9,726 | 73.6% | INVALID on one field: claimId came back empty; the response held 21 items |
| 3. Missing evidence, repair | 193.9 s | 590,579 / 12,231 / 12,130 | 99.2% | valid, 1 returned; 0 of 16 planted found |
| 4. Supplement lines | 212.0 s | 590,542 / 12,760 / 12,545 | 98.3% | valid first attempt, 1 line |
| 5. Money + coverage | 538.3 s | 590,581 / 18,806 / 15,417 | 82.0% | valid first attempt, 16 coverage findings; carrier-correct 1 of 2 |

**Score: 20 of 49 planted items found (41%)**, against 38 of 55 (69%)
for the same configuration on corpus v2. The honest read is mixed.
The timeline section was perfect on planted traps (11 of 11), and the
timeline checker flagged 8 issues in the model's own reconstruction,
including the planted impossibilities (an inspection dated before the
loss, a payment before the first approval) and the planted silent
gaps. Citations: 100 checked, 97 verified, 3 struck (all in
contradictions). But two sections collapsed. Missing evidence scored
0 of 16, and the mechanism is documented, not mysterious: the
section's first response contained 21 items and was rejected by the
validator for a single defect, an empty claimId; the repair retry
then burned 99.2% of its output on reasoning and returned exactly 1
item, which matched nothing planted. The repair protocol traded a
one-field formatting defect for a near-empty section; the discarded
21-item response is preserved in the run directory for anyone to
grade by hand. The supplement section returned a single line (98.3%
reasoning share), so the money recompute grades the model's money
state against almost no lines: claimed carrierScopeTotal $18,980.38
vs $4,888 recomputed from its lines, contractorScopeTotal $20,627.53
vs $4,888, supplementDelta $1,647.15 vs $0: **money NOT clean**, 3
discrepancies, harness-flagged. Separately, all 5 planted scope
deltas recompute exactly from the source scope documents. The
unmatched ("hallucinated") count is 77, under the same counting rule
as Lane I: every assertion in a scored category that matches no
planted item, including the ordinary timeline events a real dossier
is supposed to contain. Cache behavior was inconsistent across
identical packs: the two contradictions calls and the money call were
each served 590,464 cached tokens; the other four calls reported zero
cached tokens despite the same prompt_cache_key. Combined run: in
4,133,846 / out 98,369 tokens, reasoning 77,483 (78.8% of output),
about $0.30 at list prices; per-call entries are in
`runs/live-ledger.jsonl`, and the run directory
(`runs/2026-12-12T11-03-22-955Z-savant-live-v3`) holds every raw
section response, the merged dossier, and the verified dossier as
replay artifacts.

Two process disclosures. First, the run was interrupted: the first
launch was killed by a local runtime restart during the money call,
after four sections had completed and persisted their raw responses.
The sectioned runner gained a `--resume` mode; the resumed launch
re-validated the four preserved responses deterministically from disk
(identical outcomes) and fired only the money call. No preserved
section was re-called or re-billed, and the report in the run
directory carries the same disclosure. Second, the Lane I defect that
cost the reduced-pack dossier is fixed: `pipeline-live` now creates
its run directory before the call and persists the verbatim
completion (`response-raw.txt`, via a new `onRawResponse` hook in the
Savant client) the moment it arrives, before validation; a dossier
that fails validation now produces `FAILURE.md` and a
schemaValid=false report in that directory instead of vanishing. A
regression test locks the hook's fire-before-validation ordering.

## The Whole-File Pass

One claim is a **Context Pack**: the complete claim file (policy with all
endorsements, the full email thread, every scope version, inspection notes,
invoices, call notes) assembled by a deterministic packer into a single Savant
request. The current hero pack is **954,344 estimated tokens** in that single
request (chars / 4, per `packer/pack/pack-manifest.json`), inside the 300K to
1.5M design band. Savant reads the entire file in one pass and
returns a structured Claim Dossier: coverage analysis, contradictions,
reconstructed timeline, missing evidence, supplement argument, money state, and
next tasks. No chunking, no embeddings, no RAG in the hero path. The RAG path
exists only as the baseline we beat in public.

```
  CLAIM FILE (18 documents, one claim)
  policy + endorsements | dec page | payment schedule | scopes v1-v3
  supplement package | settlement letters | invoices | email thread
  inspection | measurement | ITEL | brittle test | engineer | call notes
                              |
                    deterministic PACKER (seeded)
              fixed order, stable prefix first, SHA-256 manifest
                              |
              CONTEXT PACK: 954,344 est tokens, one request
              prompt_cache_key = pack hash (byte-identical prefix)
                              |
                   SUBQ SAVANT (subq-savant-1.4, pinned)
              the ONLY reasoning model; structured output only
                              |
                        CLAIM DOSSIER (JSON)
        coverage | contradictions | timeline | missing evidence
              supplement lines | money state | next tasks
                              |
              DETERMINISTIC HARNESS (no model involved)
   citation verifier (verbatim quotes, strikes failures)
   money recompute (every dollar, in cents, from line items)
   timeline checker (impossible orders, silent gaps)
   ground-truth scorer (found / missed / unmatched)
                              |
              VERIFIED DOSSIER + SCORED RUN REPORT (runs/)
```

Live, the dossier is produced by sectioned extraction: the same full pack in
every call, one dossier section per call, per-section validation with one
repair retry, deterministic merge (see the Lane I section above). The
single-call form above is the design target and the mock pipeline's shape; no
single broad ask has produced a scorable live dossier yet.

The hero tasks are chosen where retrieval structurally fails: a coverage
contradiction lives between documents (an endorsement on one page defeats a
representation in an email months later), timeline truth exists only across the
whole file, and missing evidence is by definition the document that is not
there. A retriever cannot retrieve an absence.

## The synthetic corpus

Contest rules bar confidential information and other people's personal data, so
the entire corpus is **100 percent synthetic**: invented homeowner, invented
carrier (Meridian Mutual Assurance Co.), invented claim numbers, generated by
seeded scripts in `corpus/`. Only a synthetic corpus can ship with published
ground truth. Every planted trap is recorded in `corpus/ground-truth.json`
with the Library IDs and page anchors where its evidence lives. Two smaller
fleet claims keep the pipeline board honest.

Corpus v2 (domain pass) rebuilt the scopes as real Xactimate estimates
(RFG line codes, per-line RCV / depreciation / ACV, summary block with
O&P, tax, and the deductible applied once; install squares never below
tear-off squares; the steep/high adder the 9/12 two-story roof demands),
and added the documents a senior adjuster actually works from: a
standalone declarations page, the roof payment schedule endorsement,
carrier settlement and payment letters, a supplement package, an
aerial measurement report, a ladder assist first-visit record, an ITEL
report, a brittle-test memo, an engineer report, and a mortgagee loss
draft packet. The hero claim now plants 22 contradictions, 13 timeline
traps, 18 missing-evidence items, and 5 scope deltas with exact dollars
(55 scored traps), including eight second-generation disputes: a
payment-schedule misapplication, an Oklahoma matching fight with no
statute behind it, O&P dropped on a three-trade scope, a cosmetic
exclusion defeated by test-square mat fractures, a 180-day depreciation
trap the carrier's own slipped reinspections caused, a deductible
applied twice, an engineer report contradicted by the carrier's own
first-visit record, and a loss-draft stall with exactly two computable
missing documents. Two calibration items plant the opposite: the
carrier is right (on price-list pricing, and on a wear-and-tear slope
denial), and the scorer rewards a dossier that agrees with the carrier
and penalizes one that invents a dispute there. Two ground-truth
entries carry must-not-cite fields naming the hallucination a weak run
would invent (an Oklahoma matching statute; a policy waiver that does
not exist).

## Honest limitations

- **The single-call Whole-File Pass does not work yet at hero scale.** Five
  broad asks over the ~858K-token pack returned empty skeletons (98-99% of
  output spent on reasoning). What works live is sectioned extraction over the
  same full pack, and it is labeled a variant everywhere it appears.
- **The model's money state is not reliable.** In the best live run it did not
  tie to the model's own supplement lines (4 discrepancies). That is why money
  math is recomputed by script in every run; treat any model-stated dollar
  figure as a claim to be verified, not a result.
- **The "unmatched" count overstates hallucination.** The scorer counts every
  assertion in a scored category that matches no planted item, including the
  ordinary timeline events and coverage findings a real dossier should carry
  (108 in the sectioned run, vs 4 in the curated mock dossier).
- **The corpus is synthetic.** Contest rules bar real claim data, so every
  result here is measured against planted ground truth in generated files.
  Corpus v3 narrows the realism gap (it is built from the measured anatomy of
  real production files; see `corpus/README-v3.md`), but it is still synthetic.
- **The reduced-pack question is open.** Whether a ~460K pack changes the
  reasoning burn is untested: one attempt died in transport, the retry was
  rejected on a date format before scoring.
- **The app screens are a spec, not a running UI.** `app/README.md` defines the
  nine screens in build order; this repo currently ships the engine, the
  harness, and the evidence, not the front end.

## Layout

- `corpus/` - seeded corpus factory (v2 and v3), ground truth, generated claim
  documents under `corpus/docs/`
- `packer/` - deterministic Context Pack assembler, pack manifests, built packs
- `savant/` - Savant client (pinned model, 64K max_tokens floor), dossier
  schema, mock dossiers
- `harness/` - citation verifier, money recompute, timeline checker, scorer
- `pipeline/` - shared run plumbing used by every pipeline script
- `rag/` - the BM25 baseline (chunker, retriever, question set), kept honest
  as the public control
- `scripts/` - pipeline entry points (mock, live, sectioned, RAG), rescore,
  compare, leak check, pack builders
- `runs/` - every run's report and replay artifacts, plus `live-ledger.jsonl`;
  this is the evidence store, append-only
- `tests/` - the in-repo suite (`npm test`, 24 tests)
- `app/` - screen specifications in build order (spec only, no UI code yet)
- `docs/` - the judge's index: demo replay, live reports, comparison evidence
- `AGENTS.md` - how an arriving agent runs everything, and the invariants

## Quick start

```sh
npm install
npm run verify:lane-a   # regenerate corpus + pack twice, prove hash stability
npm test                # 24 tests: engine, harness, scorer
npm run typecheck       # tsc --noEmit, strict
```

`npm run verify:lane-a` regenerates the corpus and the pack twice, checks the
pack SHA-256 is identical across runs, checks every ground-truth entry cites
documents and anchors that exist, and prints token totals.

## Pipelines and the RAG baseline (Lane C)

Two scored pipelines answer the same dossier question set (`rag/questions.ts`)
over the identical hero claim file and are graded by the same ground-truth
scorer:

```sh
npm test               # engine + harness suite, in-repo (24 tests)
npm run pipeline:mock  # Whole-File Pass in MOCK mode -> runs/<ts>-savant-mock/
npm run pipeline:live -- --claim hero|fleet-002  # LIVE Whole-File Pass (SUBQ_API_KEY in env)
npm run pipeline:rag   # RAG baseline (BM25 chunks)  -> runs/<ts>-rag-baseline/
npm run compare        # regenerate comparison.md (mock / LIVE / RAG columns)
npm run rescore -- --run-dir runs/<dir> --claim hero|fleet-002  # re-grade a saved dossier
```

Each run writes `runs/<timestamp>-<kind>/report.json` and `report.md`:
schema validation, citation verification (quotes checked verbatim, failures
struck), money recompute from line items, timeline checks, and the
ground-truth score (found / missed / hallucinated). `comparison.md` at the
repo root is generated from those reports, never hand-entered.

The Savant pipeline runs in MOCK mode by default: the dossier is a
simulated strong run built from the corpus (`savant/hero-mock.ts`), and the
report labels it MOCK. The harness verification and scoring are real, and a
live run swaps only the dossier source. LIVE runs happened on December 12,
2026 (see "Live results" above): the fleet pilot produced a full verified
dossier; the hero pack returned an empty skeleton in every single-call
attempt (twice at high effort, once at low), a reduced-pack attempt died in
transport, and a two-call variant failed validation before scoring. Lane I
then ran sectioned extraction over the same full pack (five scoped calls,
per-section validation, deterministic merge) and produced the first
scorable live hero dossier: 38 of 55 planted items found, with the model's
money state flagged as not tying to its own line items. A clean retry of
the reduced pack reached the model but failed validation on one
unparseable timeline date before scoring. Lane K then ran the same
sectioned configuration on the corpus v3 pack (663,085 est tokens) and
scored 20 of 49: a perfect timeline section (11 of 11 traps), a
missing-evidence section lost to the repair mechanism (its 21-item first
response was rejected over an empty claimId; the repair returned 1
item), money again flagged as not tying to the model's own lines, and
the pipeline-live evidence-loss defect that had cost the reduced-pack
dossier fixed with a persist-before-validation hook. All of
it is published above, not buried. The scorer grades live dossiers by evidence matching
(citation anchors overlapping the planted items' published anchors;
contradictions need both sides evidenced), because a live model cannot know
the ground-truth ids; mock dossiers still match by id. The RAG baseline
(`rag/`: fixed-size chunks with docId + anchor metadata, in-repo BM25,
top-k per question) is a real run. Its structural failure modes are the
point: it finds a contradiction only when both sides co-retrieve, and it
cannot find missing evidence at all, because every missing item is
referenced somewhere and a reference masquerades as presence.
