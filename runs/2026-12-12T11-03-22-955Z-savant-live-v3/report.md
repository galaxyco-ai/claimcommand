# Run report: Savant Whole-File Pass, corpus v3 (LIVE, subq-savant-1.4) [sectioned extraction variant]

- Kind: savant-live-v3
- Generated: 2026-12-12T12:14:34.171Z
- Claim: PA-2026-31148
- Pack SHA-256: 9df73e35d50f3381a22c122db16e0a612572e61d694d516da1657b12657bc968
- Pack estimated tokens: 663085

## Score

| Metric | Value |
|---|---|
| Planted ground-truth items | 49 |
| Found | 20 (41%) |
| Missed | 29 |
| Hallucinated (unmatched) | 77 |
| Citation-verified rate (scorer) | 1.000 |
| Citations checked / verified | 100 / 97 |
| Citations struck | 3 |
| Money recompute clean | NO |
| Scope dollars correct vs ground truth | NO |
| Timeline issues flagged | 8 |

## Found (20)

- V3-C6
- V3-C7
- V3-C9
- V3-C10
- V3-C14
- V3-C16
- V3-C17
- V3-C20
- V3-T1
- V3-T2
- V3-T3
- V3-T4
- V3-T5
- V3-T6
- V3-T7
- V3-T8
- V3-T9
- V3-T10
- V3-T11
- V3-K2

## Missed (29)

- V3-C1
- V3-C2
- V3-C3
- V3-C4
- V3-C5
- V3-C8
- V3-C11
- V3-C12
- V3-C13
- V3-C15
- V3-C18
- V3-C19
- V3-M1
- V3-M2
- V3-M3
- V3-M4
- V3-M5
- V3-M6
- V3-M7
- V3-M8
- V3-M9
- V3-M10
- V3-M11
- V3-M12
- V3-M13
- V3-M14
- V3-M15
- V3-M16
- V3-K1

## Hallucinated / unmatched (77)

- CON-03
- CON-06
- CON-07
- CON-09
- CON-13
- CF-01
- CF-02
- CF-03
- CF-04
- CF-05
- CF-06
- CF-07
- CF-09
- CF-10
- CF-11
- CF-12
- CF-13
- CF-14
- CF-15
- CF-16
- PA-2026-31148
- T-03-2026-03-05
- T-04-2026-03-12
- T-05-2026-03-13
- T-06-2026-03-19
- T-07-2026-03-20
- T-08-2026-04-09
- T-09-2026-06-02
- T-10-2026-06-29
- T-11-2026-06-30
- T-12-2026-06-30
- T-13-2026-07-01
- T-14-2026-07-02
- T-15-2026-07-03
- T-16-2026-07-06
- T-17-2026-07-08
- T-19-2026-07-10
- T-20-2026-07-12
- T-21-2026-07-13
- T-23-2026-07-16
- T-24-2026-07-17
- T-25-2026-07-18
- T-26-2026-07-19
- T-27-2026-07-20
- T-28-2026-07-21
- T-29-2026-07-22
- T-30-2026-07-23
- T-31-2026-07-24
- T-32-2026-07-25
- T-33-2026-07-27
- T-34-2026-07-30
- T-35-2026-07-31
- T-36-2026-08-02
- T-37-2026-08-03
- T-38-2026-08-04
- T-39-2026-08-05
- T-40-2026-08-06
- T-42-2026-08-10
- T-44-2026-08-11
- T-45-2026-08-12
- T-46-2026-08-13
- T-47-2026-08-13
- T-48-2026-08-14
- T-50-2026-08-15
- T-51-2026-09-07
- T-52-2026-09-08
- T-54-2026-09-10
- T-55-2026-09-12
- T-57-2026-10-02
- T-59-2026-10-05
- T-60-2026-10-06
- T-61-2026-10-11
- T-62-2026-10-13
- T-64-2026-10-17
- T-65-2026-10-20
- T-66-2026-10-20
- T-67-2026-10-22

## Notes

- VARIANT DISCLOSURE: sectioned extraction, NOT the canonical single-call Whole-File Pass. The full, unchanged hero pack (663,085 est tokens, pack hash = prompt_cache_key) was sent complete in each of five sequential high-effort calls; each call carried a strict structured-output schema for exactly ONE dossier section (1 contradictions, 2 timeline, 3 missing evidence, 4 supplement lines, 5 money state + coverage findings). Each raw section response was persisted before validation; each section was validated independently; a defective section got exactly one repair retry with the validation errors appended; validated sections were merged deterministically into the full Claim Dossier and run through the identical harness as every other pipeline. Labeled as a variant here, in the README, and in comparison.md wherever its numbers appear.
- Combined usage across all section calls (including any repair): in=4133846, out=98369, cached=1771392, reasoning=77483 (78.8% of output); combined latency 3027785 ms; estimated cost $0.3031 at list prices. Per-call entries are in runs/live-ledger.jsonl (promptVersions dossier-sectioned-*-v1).
- RESUME DISCLOSURE: the first launch of this run was killed mid-run by a local runtime restart during the money-coverage call, after four sections had completed and persisted their raw responses. This report comes from a resumed launch: the four preserved section responses were re-validated deterministically from disk (identical outcomes: contradictions repaired/16 items, timeline ok/67, missing-evidence repaired/1, supplement ok/1) and ONLY the money-coverage call was fired new. Preserved-section usage and latency are reconstructed from their original per-call entries in runs/live-ledger.jsonl and are included in the combined totals; no preserved section was re-called or re-billed.
- Score by category: contradiction 8/20.
- Score by category: timeline-trap 11/11.
- Score by category: missing-evidence 0/16.
- Score by category: carrier-correct 1/2.
- Scope deltas (deterministic, recomputed from the source scope documents by the harness): 5/5 match ground truth; the model's own money figures are graded separately by the money recompute (clean: NO).
- nextTasks is empty by construction: no section call asked for it. The 49 scored items live entirely in the five requested sections.
- Replay artifacts in this run directory: section-*-raw.json (raw model response per section, saved before validation), section-*-repair-raw.json when a repair ran, sections-summary.json, dossier.json (merged, pre-verification), dossier-verified.json (after the citation verifier).
- Section contradictions (Contradictions): repaired after 2 attempts, 16 item(s), latency 991142 ms, in=590562, out=14290, cached=590464, reasoning=10045 (70.3% of output).
- Section timeline (Timeline): ok, 67 item(s), latency 217105 ms, in=590529, out=17388, cached=0, reasoning=8068 (46.4% of output).
- Section missing-evidence (Missing evidence): repaired after 2 attempts, 1 item(s), latency 193940 ms, in=590579, out=12231, cached=0, reasoning=12130 (99.2% of output).
- Section supplement (Scope deltas and supplement argument): ok, 1 item(s), latency 211985 ms, in=590542, out=12760, cached=0, reasoning=12545 (98.3% of output).
- Section money-coverage (Money state and coverage summary): ok, 16 item(s), latency 538319 ms, in=590581, out=18806, cached=590464, reasoning=15417 (82.0% of output).
