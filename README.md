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

## Live results (December 12, 2026, published honest, never cherry-picked)

| Run | Pack | Result |
|---|---|---|
| LIVE pilot, fleet claim MM-2026-05231 | 66,283 est tokens | **4 of 5 planted items found**, 23 of 23 citations verified, timeline checker caught the planted payment-before-approval trap; harness flagged the model's money state as not tying to its own line items. Latency 157.6 s; in 59,912 / out 17,960 / reasoning 13,350 tokens. |
| LIVE hero, claim MM-2026-04117 | 954,344 est tokens (858,384 actual input tokens) | **0 of 55: the run failed.** Two attempts (487.9 s and 202.9 s) each returned a schema-valid but EMPTY dossier: every findings array empty, only the money object filled. Output was 17,203 and 17,596 tokens, of which 17,061 and 17,448 were reasoning tokens: the model spent essentially all of its output reasoning and emitted a skeleton. Full failure record in the newest `runs/` savant-live report. |
| MOCK hero (simulated strong run, labeled mock) | 954,344 est tokens | 55 of 55 found, 72 of 72 citations verified (regression reference only, not a live result). |
| RAG baseline (BM25) | same hero file, chunked | 8 of 55 found (15%). |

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

## Layout

- `corpus/` - seeded corpus factory and `ground-truth.json`
- `packer/` - deterministic Context Pack assembler and pack manifest
- `savant/` - Savant client (pinned model, 64K max_tokens floor, run ledger)
- `harness/` - citation verifier, money recompute, timeline checker, scorer
- `app/` - the application screens (Command Brief, Pipeline Board, Claim Story,
  Dossier Review, Review Queue, Project and Tasks, Library, Savant vs RAG,
  Run Ledger)

## Lane A quick start

```sh
npm install
npm run verify:lane-a   # regenerate corpus + pack twice, prove hash stability
```

`npm run verify:lane-a` regenerates the corpus and the pack twice, checks the
pack SHA-256 is identical across runs, checks every ground-truth entry cites
documents and anchors that exist, and prints token totals.

## Pipelines and the RAG baseline (Lane C)

Two scored pipelines answer the same dossier question set (`rag/questions.ts`)
over the identical hero claim file and are graded by the same ground-truth
scorer:

```sh
npm test               # engine + harness suite, in-repo (23 tests)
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
transport, and a two-call variant failed validation before scoring. All of
it is published above, not buried. The scorer grades live dossiers by evidence matching
(citation anchors overlapping the planted items' published anchors;
contradictions need both sides evidenced), because a live model cannot know
the ground-truth ids; mock dossiers still match by id. The RAG baseline
(`rag/`: fixed-size chunks with docId + anchor metadata, in-repo BM25,
top-k per question) is a real run. Its structural failure modes are the
point: it finds a contradiction only when both sides co-retrieve, and it
cannot find missing evidence at all, because every missing item is
referenced somewhere and a reference masquerades as presence.
