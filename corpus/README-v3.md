# Corpus v3: the anatomy-driven rebuild

Corpus v2 was built from intuition about what a claim file looks like.
Corpus v3 is built from the measured anatomy of 2,817 real production
claim files (QuickClaims production, February to December 2026,
extracted with the client's consent). Only aggregate shapes were used:
counts, proportions, dwell times, and dollar distributions. Every
entity, number, and sentence in v3 is freshly generated. A mechanical
leak check (`npm run leak-check:v3`) verifies that no 8-word-or-longer
string from any private example message appears in the generated
corpus; the current result is zero overlapping shingles.

## The hero claim

PA-2026-31148, Prairie Alliance Mutual Insurance Co. (a synthetic
carrier), contractor Red Plains Roofing LLC, homeowners Marcus A. and
Erin Sandoval. Hail loss March 3, 2026; the claim enters the file on
June 30, 2026, 119 days later, mid-stream: the pack opens with the
contractor's CRM referral and the carrier's existing first scope.

## Anatomy targets vs the generated file

| Shape | Production anatomy | Corpus v3 |
|---|---|---|
| Entry | claims arrive with carrier history; DOL precedes intake by a median 117 days | DOL to intake 119 days; no FNOL in file |
| Notes per claim | median 26, heavy tail; contractor_crm 35%, status_change 16%, emailed_adjuster 15%, called_adjuster 9%, system 7%, general 6%, inbound_email 6%, sol_update 3% | 382 notes in the production type mix (hero claims sit in the heavy tail) |
| Documents per claim | median 6; final_invoice 20%, updated_scope 13%, photo 13%, supplement_estimate 12%, original_estimate 12%, contractor_invoice 11%, measurement_report 5%; policy dec page 19 occurrences in all production | 10 documents: referral, 3 scope versions, notes, email, invoices, photo log, measurement, policy excerpts (minor, excerpted) |
| Email | inbound:outbound 71:29; supplement negotiation 43% of outbound; CRM notifications 37% of all mail; formal decision letters ~3% | 500 messages; CRM notifications and auto-acks prominent; negotiation the dominant substantive class; zero formal decision letters |
| Money | RCV median $19,464; percentage deductible 1-2% of Coverage A; depreciation median 20.3% of RCV; first increase median day 15.8, median $2,018; scope growth first-to-last median +6.0%, p75 +23% | RCV $18,980.38; deductible 1% of $325,000 = $3,250; depreciation 20.8% of RCV; increases day 16 ($2,040.00) and day 45 ($1,512.50); growth +19.5% |
| Stage dwells | sent_to_insurance 5.6d, received_by_insurance 10.6d, counterargument 10.1d, contractor_required_to_advance 6.9d, waiting_on_build 25d | 6d, 11d, 10d, 7d, 25d; one missing-info bounce (1 day); intake to close 114 days |

## Trap program

49 scored items plus 5 scope deltas: 20 contradictions (scope vs note,
email vs scope, note vs note, note vs email, adjuster vs adjuster,
summary note vs the email it summarizes), 11 timeline traps (including
two silent gaps of 23 and 19 days), 16 missing-evidence items, and 2
carrier-correct calibration items. One contradiction is a must-not-cite
trap: the contractor argues from a "roof payment schedule" that appears
approximately zero times in real carrier mail and does not exist in
this file. Trap density is about 74 scored items per million pack
tokens, comparable to v2's discipline at v2's larger pack size.

## Running it

```bash
npm run generate:v3 && npm run pack:v3     # 663,085 estimated tokens
CORPUS=v3 npm run pipeline:mock            # 49/49
CORPUS=v3 npm run pipeline:rag             # 3/49
npm run leak-check:v3                      # 0 overlapping shingles
```

Corpus v2 remains the default everywhere; v3 is selected with
`CORPUS=v3` (pipelines) or the `generate:v3` / `pack:v3` scripts.
