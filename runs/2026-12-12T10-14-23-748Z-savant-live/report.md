# Run report: Savant Whole-File Pass (LIVE, subq-savant-1.4) [sectioned extraction variant]

- Kind: savant-live
- Generated: 2026-12-12T10:41:40.627Z
- Claim: MM-2026-04117
- Pack SHA-256: aa2186ba3f9143605bc49edd1484a15f366648c1fbb1d45cb476264f8adf9124
- Pack estimated tokens: 954344

## Score

| Metric | Value |
|---|---|
| Planted ground-truth items | 55 |
| Found | 38 (69%) |
| Missed | 17 |
| Hallucinated (unmatched) | 108 |
| Citation-verified rate (scorer) | 1.000 |
| Citations checked / verified | 164 / 161 |
| Citations struck | 3 |
| Money recompute clean | NO |
| Scope dollars correct vs ground truth | NO |
| Timeline issues flagged | 17 |

## Found (38)

- HERO-C1
- HERO-C5
- HERO-C6
- HERO-C9
- HERO-C11
- HERO-C12
- HERO-C13
- HERO-N1
- HERO-N4
- HERO-N7
- HERO-T1
- HERO-T2
- HERO-T4
- HERO-T5
- HERO-T6
- HERO-T8
- HERO-T9
- HERO-T10
- HERO-T11
- HERO-T12
- HERO-N5
- HERO-M1
- HERO-M2
- HERO-M3
- HERO-M4
- HERO-M5
- HERO-M6
- HERO-M7
- HERO-M8
- HERO-M9
- HERO-M10
- HERO-M11
- HERO-M13
- HERO-M14
- HERO-M15
- HERO-M16
- HERO-M17
- HERO-CC2

## Missed (17)

- HERO-C2
- HERO-C3
- HERO-C4
- HERO-C7
- HERO-C8
- HERO-C10
- HERO-C14
- HERO-C15
- HERO-C16
- HERO-N2
- HERO-N3
- HERO-N6
- HERO-T3
- HERO-T7
- HERO-M12
- HERO-M18
- HERO-CC1

## Hallucinated / unmatched (108)

- C-01
- C-02
- C-05
- C-07
- C-10
- C-12
- C-13
- C-14
- C-18
- C-19
- C-20
- C-21
- C-23
- C-24
- CF-01
- CF-02
- CF-03
- CF-04
- CF-05
- CF-06
- CF-07
- CF-08
- CF-09
- CF-10
- CF-11
- CF-12
- CF-13
- CF-14
- CF-17
- CF-18
- CF-19
- CF-20
- CF-21
- CF-22
- CF-25
- CF-26
- CF-27
- CF-28
- ME-03
- ME-08
- ME-09
- ME-19
- ME-20
- ME-21
- ME-23
- ME-24
- T01
- T05
- T06
- T07
- T08
- T09
- T10
- T13
- T14
- T16
- T17
- T18
- T20
- T21
- T22
- T23
- T24
- T25
- T26
- T27
- T28
- T29
- T31
- T32
- T33
- T34
- T35
- T36
- T37
- T39
- T42
- T43
- T44
- T45
- T46
- T47
- T48
- T49
- T50
- T51
- T52
- T53
- T54
- T55
- T56
- T57
- T58
- T59
- T60
- T61
- T62
- T63
- T64
- T65
- T66
- T67
- T68
- T69
- T70
- T71
- T72
- T73

## Notes

- VARIANT DISCLOSURE: sectioned extraction, NOT the canonical single-call Whole-File Pass. The full, unchanged hero pack (954,344 est tokens, pack hash = prompt_cache_key) was sent complete in each of five sequential high-effort calls; each call carried a strict structured-output schema for exactly ONE dossier section (1 contradictions, 2 timeline, 3 missing evidence, 4 supplement lines, 5 money state + coverage findings). Each raw section response was persisted before validation; each section was validated independently; a defective section got exactly one repair retry with the validation errors appended; validated sections were merged deterministically into the full Claim Dossier and run through the identical harness as every other pipeline. Labeled as a variant here, in the README, and in comparison.md wherever its numbers appear.
- Combined usage across all section calls (including any repair): in=4292540, out=91230, cached=2575232, reasoning=62557 (68.6% of output); combined latency 1636635 ms; estimated cost $0.2431 at list prices. Per-call entries are in runs/live-ledger.jsonl (promptVersions dossier-sectioned-*-v1).
- Score by category: contradiction 10/22.
- Score by category: timeline-trap 11/13.
- Score by category: missing-evidence 16/18.
- Score by category: carrier-correct 1/2.
- Scope deltas (deterministic, recomputed from the source scope documents by the harness): 5/5 match ground truth; the model's own money figures are graded separately by the money recompute (clean: NO).
- nextTasks is empty by construction: no section call asked for it. The 55 scored items live entirely in the five requested sections.
- Replay artifacts in this run directory: section-*-raw.json (raw model response per section, saved before validation), section-*-repair-raw.json when a repair ran, sections-summary.json, dossier.json (merged, pre-verification), dossier-verified.json (after the citation verifier).
- Section contradictions (Contradictions): ok, 24 item(s), latency 515666 ms, in=858486, out=20644, cached=858368, reasoning=16285 (78.9% of output).
- Section timeline (Timeline): ok, 73 item(s), latency 195480 ms, in=858496, out=18939, cached=858368, reasoning=8562 (45.2% of output).
- Section missing-evidence (Missing evidence): ok, 24 item(s), latency 210646 ms, in=858501, out=15869, cached=0, reasoning=12063 (76.0% of output).
- Section supplement (Scope deltas and supplement argument): ok, 15 item(s), latency 252027 ms, in=858509, out=19639, cached=0, reasoning=15414 (78.5% of output).
- Section money-coverage (Money state and coverage summary): ok, 28 item(s), latency 462816 ms, in=858548, out=16139, cached=858496, reasoning=10233 (63.4% of output).
