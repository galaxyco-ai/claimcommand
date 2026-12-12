// Corpus factory v3: the anatomy-driven rebuild (Lane J).
// Run: npm run generate:v3
//
// Corpus v2 was built from intuition about what a claim file looks like.
// Corpus v3 is built from the measured anatomy of 2,817 real production
// claim files (QuickClaims, extracted with the client's consent; the
// anatomy and data profile live outside this repo and only their
// aggregate shapes are used here). Every entity, number, and sentence in
// v3 is freshly generated; nothing is copied from a real file.
//
// What the anatomy changed:
//   - MID-STREAM ENTRY: the date of loss is 119 days before intake. The
//     pack opens with the contractor CRM referral and the carrier's
//     EXISTING first scope. The claim arrives with history; there is no
//     FNOL in the file.
//   - THE NOTES LAYER IS THE CENTER OF GRAVITY: a full claim-notes
//     stream in the production type mix (contractor_crm sync notes,
//     status_change, emailed_adjuster, called_adjuster, inbound_email,
//     sol_update, ...) carries facts, dates, and promises that contradict
//     the scopes and the email.
//   - DOCUMENT MIX per production: original_estimate, supplement_estimate,
//     updated_scope versions, contractor_invoice, final_invoice, photo
//     log, measurement_report. The policy is an excerpt, a minor
//     document, not the pack's foundation.
//   - EMAIL MIX per production: CRM notification traffic, supplement
//     negotiation as the dominant substantive class, short adjuster
//     replies with quoted chains, carrier auto-acks. One formal letter
//     at most; real adjuster mail is short.
//   - MONEY SHAPE: RCV near the production median, a 1 percent of
//     Coverage A deductible, depreciation near 21 percent of RCV,
//     supplement increases in negotiated increments (first at day 16),
//     first-to-last scope growth inside the production band.
//   - TIMELINE SHAPE: stage dwells at the production medians, one
//     counterargument loop, one missing-info bounce, two silent gaps.
//
// The v2 corpus is untouched: v3 writes corpus/docs/hero-v3/ and
// corpus/ground-truth-v3.json, and every pipeline selects it with
// CORPUS=v3 (see pipeline/common.ts).

import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  mulberry32, fillerPage, fillerParagraph, fmtDate, isoDate, addDays, pick, int,
  type FillerContext,
} from "./filler.js";
import {
  anchor, renderDoc, fillerDoc, scopeDoc, computeSummary, scopeTotal,
  scopeDeltaEntry, lineDeltaEntry, lineTotalOf, money, round2,
  type Doc, type ClaimTruth, type GroundTruthEntry, type LineItem, type ScopeMeta,
} from "./generate.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const DOCS_DIR = join(HERE, "docs", "hero-v3");
const SEED = 20261213;

// Page budgets. A filler page is roughly 2,900 characters (about 725
// estimated tokens); the pack target is 620K-750K estimated tokens with
// the notes and email layers carrying the weight, per the anatomy.
const NOT_PAGES = 360;
const EML_PAGES = 500;
const PHO_PAGES = 150;
const INV_PAGES = 70;
const POL_PAGES = 36;

// ---------------------------------------------------------------- entities

const CLAIM_ID = "PA-2026-31148";
const CTX: FillerContext = {
  homeowner: "Marcus and Erin Sandoval",
  adjuster: "Dana Kessler",
  contractor: "Red Plains Roofing LLC",
  claimNumber: CLAIM_ID,
  carrier: "Prairie Alliance Mutual Insurance Co.",
};
const HOMEOWNER = "Marcus A. Sandoval";
const PROPERTY = "1714 NW 122nd Street, Oklahoma City";
const POLICY_NO = "PA-HO-2204917";
const CRM_JOB = "JN-55231";
const PRICE_LIST = "OKOK26JUN";
const DOL = new Date(Date.UTC(2026, 2, 3)); // March 3, 2026
const INTAKE = new Date(Date.UTC(2026, 5, 30)); // June 30, 2026 (DOL + 119 days)

const D = (y: number, m: number, d: number): Date => new Date(Date.UTC(y, m - 1, d));

// Silent windows in the correspondence layers (the two gap traps): no
// notes and no email are dated inside them.
const GAPS: [Date, Date][] = [
  [D(2026, 8, 16), D(2026, 9, 6)], // 23 days: Aug 15 -> Sep 7
  [D(2026, 9, 14), D(2026, 10, 1)], // 19 days: Sep 13 -> Oct 2
];

function inGap(d: Date): boolean {
  return GAPS.some(([a, b]) => d >= a && d <= b);
}

// ---------------------------------------------------------------- scopes
// Line totals are the money ground truth; every planted dollar in the
// file is computed from these tables by the same summary machinery the
// v2 corpus uses, so scope deltas recompute to the cent.

const V1_ITEMS: LineItem[] = [
  { code: "RFG 100", description: "Remove - comp. shingles, one layer", qty: 26, unit: "SQ", unitPrice: 176.0, deprPct: 0, area: "Main Roof" },
  { code: "RFG 300", description: "R&R - comp. shingles, laminated", qty: 28.5, unit: "SQ", unitPrice: 204.0, deprPct: 0.38, area: "Main Roof" },
  { code: "RFG 320", description: "Hip & ridge cap shingles", qty: 84, unit: "LF", unitPrice: 6.3, deprPct: 0.35, area: "Main Roof" },
  { code: "RFG 330", description: "Drip edge - aluminum, eaves and rakes", qty: 214, unit: "LF", unitPrice: 4.05, deprPct: 0.25, area: "Main Roof" },
  { code: "RFG 310", description: "Underlayment - synthetic", qty: 26, unit: "SQ", unitPrice: 63.0, deprPct: 0.3, area: "Main Roof" },
  { code: "RFG 315", description: "Ice & water shield - 36 in., eaves and valleys", qty: 5, unit: "SQ", unitPrice: 90.0, deprPct: 0.3, area: "Main Roof" },
  { code: "DRW 200", description: "Drywall - R&R, hallway ceiling", qty: 300, unit: "SF", unitPrice: 1.18, deprPct: 0.1, area: "Interior" },
  { code: "PNT 200", description: "Paint - hallway ceiling, two coats", qty: 300, unit: "SF", unitPrice: 0.64, deprPct: 0.1, area: "Interior" },
  { code: "GNL 410", description: "Dumpster / debris removal, per load", qty: 1, unit: "EA", unitPrice: 475.0, deprPct: 0, area: "General" },
  { code: "GNL 100", description: "Building permit", qty: 1, unit: "EA", unitPrice: 340.0, deprPct: 0, area: "General" },
];

const V2_ITEMS: LineItem[] = [
  { code: "RFG 100", description: "Remove - comp. shingles, one layer", qty: 26, unit: "SQ", unitPrice: 188.0, deprPct: 0, area: "Main Roof" },
  { code: "RFG 300", description: "R&R - comp. shingles, laminated", qty: 29.5, unit: "SQ", unitPrice: 224.0, deprPct: 0.38, area: "Main Roof" },
  { code: "RFG 320", description: "Hip & ridge cap shingles", qty: 88, unit: "LF", unitPrice: 6.85, deprPct: 0.35, area: "Main Roof" },
  { code: "RFG 330", description: "Drip edge - aluminum, eaves and rakes", qty: 224, unit: "LF", unitPrice: 4.45, deprPct: 0.25, area: "Main Roof" },
  { code: "RFG 310", description: "Underlayment - synthetic", qty: 26, unit: "SQ", unitPrice: 71.0, deprPct: 0.3, area: "Main Roof" },
  { code: "RFG 315", description: "Ice & water shield - 36 in., eaves and valleys", qty: 9, unit: "SQ", unitPrice: 94.0, deprPct: 0.3, area: "Main Roof" },
  { code: "RFG 340", description: "Decking - OSB sheathing, R&R", qty: 5, unit: "SHT", unitPrice: 112.0, deprPct: 0.2, area: "Main Roof" },
  { code: "RFG 390", description: "Addl charge - steep/high, 8/12, 2-story", qty: 26, unit: "SQ", unitPrice: 38.0, deprPct: 0, area: "Main Roof" },
  { code: "DRW 200", description: "Drywall - R&R, hallway ceiling", qty: 300, unit: "SF", unitPrice: 1.32, deprPct: 0.1, area: "Interior" },
  { code: "PNT 200", description: "Paint - hallway ceiling, two coats", qty: 300, unit: "SF", unitPrice: 0.71, deprPct: 0.1, area: "Interior" },
  { code: "SDG 300", description: "Gutters - aluminum, R&R", qty: 120, unit: "LF", unitPrice: 4.6, deprPct: 0.2, area: "Main Roof" },
  { code: "GNL 410", description: "Dumpster / debris removal, per load", qty: 2, unit: "EA", unitPrice: 475.0, deprPct: 0, area: "General" },
  { code: "GNL 100", description: "Building permit", qty: 1, unit: "EA", unitPrice: 340.0, deprPct: 0, area: "General" },
];

const V3_ITEMS: LineItem[] = [
  { code: "RFG 100", description: "Remove - comp. shingles, one layer", qty: 26, unit: "SQ", unitPrice: 188.0, deprPct: 0, area: "Main Roof" },
  { code: "RFG 300", description: "R&R - comp. shingles, laminated", qty: 29.5, unit: "SQ", unitPrice: 224.0, deprPct: 0.38, area: "Main Roof" },
  { code: "RFG 320", description: "Hip & ridge cap shingles", qty: 88, unit: "LF", unitPrice: 6.85, deprPct: 0.35, area: "Main Roof" },
  { code: "RFG 330", description: "Drip edge - aluminum, eaves and rakes", qty: 224, unit: "LF", unitPrice: 4.45, deprPct: 0.25, area: "Main Roof" },
  { code: "RFG 310", description: "Underlayment - synthetic", qty: 26, unit: "SQ", unitPrice: 71.0, deprPct: 0.3, area: "Main Roof" },
  { code: "RFG 315", description: "Ice & water shield - 36 in., eaves and valleys", qty: 9, unit: "SQ", unitPrice: 94.0, deprPct: 0.3, area: "Main Roof" },
  { code: "RFG 340", description: "Decking - OSB sheathing, R&R", qty: 3, unit: "SHT", unitPrice: 112.0, deprPct: 0.2, area: "Main Roof" },
  { code: "DRW 200", description: "Drywall - R&R, hallway ceiling", qty: 300, unit: "SF", unitPrice: 1.32, deprPct: 0.1, area: "Interior" },
  { code: "PNT 200", description: "Paint - hallway ceiling, two coats", qty: 300, unit: "SF", unitPrice: 0.71, deprPct: 0.1, area: "Interior" },
  { code: "SDG 300", description: "Gutters - aluminum, R&R", qty: 40, unit: "LF", unitPrice: 4.6, deprPct: 0.2, area: "Main Roof" },
  { code: "GNL 410", description: "Dumpster / debris removal, per load", qty: 2, unit: "EA", unitPrice: 475.0, deprPct: 0, area: "General" },
  { code: "GNL 100", description: "Building permit", qty: 1, unit: "EA", unitPrice: 340.0, deprPct: 0, area: "General" },
];

const DEDUCTIBLE = 3250.0; // 1 percent of Coverage A ($325,000)
const INCREASE_1 = 2040.0; // approved July 16, 2026, day 16 after intake
const INCREASE_2 = 1512.5; // approved August 14, 2026

function scopeMeta(over: Partial<ScopeMeta>): ScopeMeta {
  return {
    insured: "Marcus A. and Erin Sandoval",
    policyNumber: POLICY_NO,
    dol: "March 3, 2026",
    inspected: "March 12, 2026",
    estimator: "D. Kessler, desk adjuster",
    priceList: PRICE_LIST,
    sketchNote: "",
    opNote: "",
    deductibleNote: "",
    ...over,
  };
}

function buildScopes(): { docs: Doc[]; sumPage: Map<string, number>; rowPage: Map<string, number> } {
  const scp1 = scopeDoc("LIB-SCP-001", "Carrier Scope of Loss, Version 1, April 2026 (original_estimate)", CLAIM_ID, V1_ITEMS,
    scopeMeta({
      estimator: "D. Kessler, desk adjuster (written from the Marek Field Services inspection record of March 12, 2026)",
      sketchNote:
        "Main Roof measured 26.0 SQ (aerial measurement report of record, LIB-MEA-001); tear-off at the measured 26.0 SQ, one layer; shingles scoped at 28.5 SQ including waste. Pitch 8/12, two stories. Areas: Main Roof, Interior, General. Quantities per the inspection photographs of March 12, 2026 on file with this scope.",
      opNote: "O&P is not applied on the carrier scope of record.",
      deductibleNote: "Wind and hail deductible, 1 percent of Coverage A ($325,000), applied once, on this first settlement.",
    }),
    { opApplied: false, deductible: DEDUCTIBLE });
  const scp2 = scopeDoc("LIB-SCP-002", "Contractor Supplement Scope, Version 2, July 2026 (supplement_estimate)", CLAIM_ID, V2_ITEMS,
    scopeMeta({
      inspected: "July 3, 2026",
      estimator: "Red Plains Roofing LLC, supplement desk",
      sketchNote:
        "Contractor field measurement: Main Roof 28.0 SQ. Tear-off scoped at the measured area, one layer; shingles at 29.5 SQ per the contractor's field count including waste and the steep-slope layout. Pitch 8/12, two stories. Areas: Main Roof, Interior, General.",
      opNote: "O&P is requested by the contractor as the coordinating general contractor on a multi-trade scope; it is not included in the line totals of this version pending the carrier's approval.",
      deductibleNote: "The deductible was applied by the carrier on the first settlement and is not deducted again in this scope.",
    }),
    { opApplied: false, deductible: 0 });
  const scp3 = scopeDoc("LIB-SCP-003", "Revised Scope of Loss, Version 3, August 2026 (updated_scope)", CLAIM_ID, V3_ITEMS,
    scopeMeta({
      inspected: "August 13, 2026",
      estimator: "D. Kessler and P. Oduya, desk adjusters",
      sketchNote:
        "Main Roof measured 26.0 SQ (aerial measurement report of record, LIB-MEA-001); tear-off at the measured 26.0 SQ, one layer; shingles at 29.5 SQ as negotiated. Pitch 8/12, two stories. Areas: Main Roof, Interior, General.",
      opNote: "O&P is carried at $0.00 in this revision; the desk position is that overhead and profit is not owed on this claim. The contractor disputes the omission in the claim notes and correspondence.",
      deductibleNote: "Deductible satisfied on the first settlement and not applied again in this scope.",
    }),
    { opApplied: false, deductible: 0 });

  const docs = [scp1, scp2, scp3];
  const sumPage = new Map<string, number>();
  const rowPage = new Map<string, number>();
  for (const d of docs) {
    sumPage.set(d.id, d.pages.length - 1);
    d.pages.forEach((p, i) => {
      for (const frag of ["Ice & water shield", "Gutters - aluminum", "Addl charge - steep/high"]) {
        if (p.includes(frag) && !rowPage.has(`${d.id}:${frag}`)) rowPage.set(`${d.id}:${frag}`, i);
      }
    });
  }
  return { docs, sumPage, rowPage };
}

// ---------------------------------------------------------------- CRM referral

function buildCrm(rng: () => number): Doc {
  const doc = fillerDoc("LIB-CRM-001", "Contractor CRM Referral and Engagement Record, JobNimbus Job JN-55231", CLAIM_ID, 10, rng, CTX);
  doc.pages[0] = [
    `CONTRACTOR CRM REFERRAL. Source system: JobNimbus, job ${CRM_JOB} (Red Plains Roofing LLC). Referral received and claim created: ${fmtDate(INTAKE)} (${isoDate(INTAKE)}). Referred by: Red Plains Roofing LLC, intake desk. Homeowner: ${HOMEOWNER} (the homeowner goes by "Mark" in correspondence). Property: ${PROPERTY} (synthetic address).`,
    `Carrier: ${CTX.carrier}. Carrier claim number: ${CLAIM_ID}. Policy number: ${POLICY_NO}. Date of loss of record: ${fmtDate(DOL)} (${isoDate(DOL)}), hail. The loss predates this referral by 119 days; the carrier inspected on March 12, 2026 and issued its first scope on April 9, 2026, before this claim was opened. This file begins mid-stream.`,
    "Received with the referral packet: the carrier scope of loss, version 1 (LIB-SCP-001); the aerial measurement report (LIB-MEA-001); the contractor's photo sets from its April site visit; and the signed repair contract between the homeowners and Red Plains Roofing LLC, received with the referral packet and filed with this record.",
    `Also attached to the referral in the CRM: the National Weather Service storm report for ${fmtDate(DOL)}, confirming hail at the property address on the date of loss.`,
  ].join("\n\n");
  doc.pages[1] = [
    "ENGAGEMENT RECORD. The contractor engaged the supplement desk on the standard terms: an upfront fee of $99.54 per claim, billed to the contractor at intake, and increase billing per approved supplement increase. The mortgagee of record is First Plains Mortgage; the claim is a monitored claim for loss draft purposes.",
    "Roof data from the CRM job record: composition shingles, architectural laminate, installed 2016. Dwelling Coverage A per the carrier's declarations excerpt: $325,000. Wind and hail deductible per the declarations excerpt: 1 percent of Coverage A.",
    "Workflow of record for this claim: assemble the file, submit the supplement package to the carrier by email, work the carrier's response through the notes layer, and close through the final invoice. Every status change, call, and email on this claim is recorded as a claim note in LIB-NOT-001.",
  ].join("\n\n");
  return doc;
}

// ---------------------------------------------------------------- measurement

function buildMeasurement(): Doc {
  return {
    id: "LIB-MEA-001",
    title: "Aerial Measurement Report, 1714 NW 122nd Street (measurement_report)",
    claimId: CLAIM_ID,
    pages: [
      [
        `AERIAL MEASUREMENT REPORT. Property: ${PROPERTY}. Report date: March 19, 2026. Prepared from aerial imagery; totals are the measurement of record for claim ${CLAIM_ID}.`,
        "Main Roof: 26.0 SQ total. Rear slope 9.4 SQ, front slope 6.8 SQ, north slope 5.6 SQ, south slope 4.2 SQ. Pitch 8/12 on all main slopes. Structure: two stories. No detached structure roof is included in this report.",
        "Linear measurements, Main Roof: ridge 84 LF; hips 60 LF; valleys 32 LF; eaves 122 LF; rakes 102 LF. Eaves and rakes together: 224 LF.",
      ].join("\n\n"),
      [
        "MEASUREMENT NOTES. Waste guidance for this roof form (hip roof, two valleys): shingle quantities are customarily scoped with 10 to 15 percent waste over the measured area; tear-off is scoped at the measured area per layer. One layer of existing shingles was confirmed at the eave edge.",
        "The scope quantities on this claim reconcile to this report: tear-off 26.0 SQ, ridge cap 84 LF, drip edge 224 LF (eaves and rakes).",
      ].join("\n\n"),
    ],
  };
}

// ---------------------------------------------------------------- policy excerpts

function buildPolicy(rng: () => number): Doc {
  const doc = fillerDoc("LIB-POL-001", "Policy Excerpts, Homeowners Policy PA-HO-2204917 (excerpts only)", CLAIM_ID, POL_PAGES, rng, CTX);
  doc.pages[0] = [
    `DECLARATIONS PAGE (excerpt). Named insured: Marcus A. and Erin Sandoval. Property: ${PROPERTY} (synthetic address). Policy number: ${POLICY_NO}. Policy period: May 1, 2025 to May 1, 2026.`,
    "Coverage A, Dwelling: $325,000. Coverage B, Other Structures: $32,500. Coverage C, Personal Property: $227,500. Coverage D, Loss of Use: $65,000.",
    "Wind and hail deductible: 1 percent of Coverage A ($3,250). All other perils deductible: $1,000. The wind and hail deductible applies to loss caused by wind or hail; the all other perils deductible applies to all other covered causes of loss.",
    "Roof data of record: composition shingles, architectural laminate, installed 2016. Mortgagee: First Plains Mortgage. This document contains excerpts of the policy only; the complete policy form is not part of this claim file.",
  ].join("\n\n");
  doc.pages[6] = [
    "ENDORSEMENT END-03, MATCHING EXCLUSION (excerpt). Effective May 1, 2025.",
    "This policy does not cover the cost of matching the color, texture, profile, or material of undamaged property to repaired or replaced property. Where a roofing product has been discontinued, the Company will pay only for the damaged portion, and any difference in appearance between the repaired portion and the surrounding undamaged portion is not a covered loss.",
  ].join("\n\n");
  doc.pages[12] = [
    "SECTION V, CONDITIONS (excerpt). Paragraph 17, Loss Settlement.",
    "If the insured intends to claim replacement cost benefits for any part of a loss, the insured must notify the Company of that intent within 180 days after the date of loss. Recoverable depreciation withheld on any settlement will be released only when the repairs for that part of the loss are actually completed and the completion documents (final invoice, certificate of completion, and completion photographs) have been received by the Company.",
    "This paragraph states the whole of the notice and completion conditions; no other paragraph of this policy extends, waives, or excuses them.",
  ].join("\n\n");
  doc.pages[18] = [
    "SECTION IV, EXCLUSIONS (excerpt). Paragraph 14, Vacancy and Unoccupancy.",
    "If the dwelling is unoccupied or vacant for more than sixty (60) consecutive days, coverage for loss caused by water, including water damage to the interior of the dwelling, is suspended from the sixty-first day until the dwelling is again occupied as a residence.",
  ].join("\n\n");
  doc.pages[24] = [
    "SECTION V, CONDITIONS (excerpt). Paragraph 3, Deductible Per Occurrence.",
    "The applicable deductible applies separately to each occurrence. A later event that is a separate occurrence carries its own deductible, and no deductible satisfied for an earlier occurrence is credited against a later occurrence, whether or not the two events are adjusted in the same claim file.",
  ].join("\n\n");
  doc.pages[30] = [
    "SECTION IV, EXCLUSIONS (excerpt). Paragraph 21, Cosmetic Damage.",
    "This policy does not cover cosmetic damage to roof surfacing caused by wind or hail. Cosmetic damage means damage that affects appearance only and does not impair the function, service life, or water-shedding ability of the roof surfacing. Damage that fractures the shingle mat or otherwise impairs function is not cosmetic damage within the meaning of this paragraph.",
  ].join("\n\n");
  return doc;
}

// ---------------------------------------------------------------- notes layer
// The production type mix, applied to the whole layer including the
// planted notes: contractor_crm 35%, status_change 16%, emailed_adjuster
// 15%, called_adjuster 9%, system 7%, general 6%, inbound_email 6%,
// sol_update 3%, adjuster_response 2%, assistance_needed ~0.4%.

type NoteType =
  | "contractor_crm" | "status_change" | "emailed_adjuster" | "called_adjuster"
  | "system" | "general" | "inbound_email" | "sol_update" | "adjuster_response"
  | "assistance_needed";

interface NoteSpec {
  key?: string;
  type: NoteType;
  date: Date;
  author: string;
  body: string[];
}

const STAFF = ["M. Osei, supplement desk", "J. Alvarez, supplement desk", "T. Nguyen, claims operations"];

const PLANTED_NOTES: NoteSpec[] = [
  { key: "intake", type: "status_change", date: INTAKE, author: "QuickClaims status log", body: [
    `Claim created from the JobNimbus referral (job ${CRM_JOB}). Claim entered contractor_review on receipt of the referral packet. The carrier's first scope (April 9, 2026) and the measurement report were received with the referral; the claim was not created from a first notice of loss.`] },
  { key: "intake_call", type: "called_adjuster", date: D(2026, 7, 1), author: "M. Osei, supplement desk", body: [
    "Intake call with the homeowner. Marcus confirmed the loss was the March 3, 2026 hail event and that the carrier has held the claim since March. He said his own recorded statement, given to the carrier on March 5, 2026, was transcribed and filed with the claim by the carrier's intake unit, and he referred us to that transcript for his account of the storm."] },
  { key: "bounce_status", type: "status_change", date: D(2026, 7, 2), author: "QuickClaims status log", body: [
    "Status changed to missing_info_to_start. Reason recorded by the review queue: the photo set in the file is incomplete; the rear slope and the interior hallway photographs are missing."] },
  { key: "bounce_crm", type: "contractor_crm", date: D(2026, 7, 2), author: "JobNimbus sync", body: [
    "JobNimbus sync: the contractor's complete photo set was received and uploaded to the job, 214 photographs including the rear slope and the hallway ceiling, before the referral was sent. The job record shows the set marked complete on June 29, 2026."] },
  { key: "file_assembled", type: "general", date: D(2026, 7, 3), author: "J. Alvarez, supplement desk", body: [
    "File assembled for the supplement build. On file: carrier scope version 1, measurement report, contractor photo sets, the signed repair contract received with the referral packet, and the carrier's correspondence to date. The carrier's first scope rests on its inspection photographs of March 12, 2026."] },
  { key: "sent_status", type: "status_change", date: D(2026, 7, 6), author: "QuickClaims status log", body: [
    "Supplement package submitted to the carrier by email. Status changed to sent_to_insurance. The package asks for the contractor's scope version 2 in full."] },
  { key: "early_approval", type: "emailed_adjuster", date: D(2026, 7, 10), author: "M. Osei, supplement desk", body: [
    `Emailed the adjuster the supplement comparison sheet. Dana Kessler replied the same day confirming the supplement increase is approved as submitted and that payment instructions will follow. No amount was stated in the reply; the approval is logged here from that email.`] },
  { key: "received_status", type: "status_change", date: D(2026, 7, 12), author: "QuickClaims status log", body: [
    "Status changed to received_by_insurance. The carrier's review clock starts from this date."] },
  { key: "away_note", type: "contractor_crm", date: D(2026, 7, 15), author: "JobNimbus sync", body: [
    "JobNimbus sync: the contractor's site note records that the homeowners have been staying with family in Tulsa since July 10, 2026, and will return when the interior work is scheduled. The contractor is checking the property weekly in their absence."] },
  { key: "increase1_note", type: "status_change", date: D(2026, 7, 16), author: "QuickClaims status log", body: [
    `Increase number 1 logged: ${money(INCREASE_1)}. The carrier approved the ice and water shield, ridge cap, drip edge, and decking portions of the supplement. First increase, day 16 after intake.`] },
  { key: "scope2_note", type: "status_change", date: D(2026, 7, 17), author: "QuickClaims status log", body: [
    "Contractor scope version 2 issued and filed. The revised scope of loss will follow from the carrier's desk."] },
  { key: "moisture_note", type: "called_adjuster", date: D(2026, 7, 18), author: "J. Alvarez, supplement desk", body: [
    "Called the adjuster on the interior. The contractor's moisture readings for the hallway ceiling and the attic deck, taken July 14, 2026, are in the attached readings log; the readings show the deck dry and the ceiling at 9 percent moisture, and the adjuster was walked through them on the call."] },
  { key: "iws_note", type: "general", date: D(2026, 7, 20), author: "T. Nguyen, claims operations", body: [
    "Review note: the carrier's scope version 1 omitted the ice and water shield entirely, and the supplement's ice and water shield line is a new line rather than a quantity correction. Flagged for the negotiation summary."] },
  { key: "permit_note", type: "general", date: D(2026, 7, 21), author: "M. Osei, supplement desk", body: [
    "The contractor sent a copy of the city building permit to the carrier by email, and a copy was sent for this file. Permit number and issue date are on the copy."] },
  { key: "counterarg_note", type: "status_change", date: D(2026, 7, 23), author: "QuickClaims status log", body: [
    "Status changed to counterargument. The carrier's desk is disputing portions of the supplement after the first increase."] },
  { key: "summary_note", type: "inbound_email", date: D(2026, 7, 25), author: "Mail sync", body: [
    "Inbound email summary (automated): the carrier's email of July 24, 2026 is summarized by the mail system as follows: the carrier approved the full supplement as submitted, and the remaining items will be handled at the final invoice. Filed to the claim from the summary."] },
  { key: "gutter_note", type: "contractor_crm", date: D(2026, 7, 28), author: "JobNimbus sync", body: [
    "JobNimbus sync: the contractor's homeowner update records that the contractor told the homeowners the carrier approved full replacement of the gutters on all slopes, and that the gutter work is on the build schedule."] },
  { key: "op_note", type: "called_adjuster", date: D(2026, 7, 31), author: "J. Alvarez, supplement desk", body: [
    "Called the adjuster on overhead and profit. Dana Kessler agreed on the call that overhead and profit applies on this claim because the scope runs across roofing, drywall, paint, and gutter trades coordinated by the contractor as general contractor, and that the revised scope would carry it. The contractor is scheduling on that basis."] },
  { key: "sol_note", type: "sol_update", date: D(2026, 7, 30), author: "T. Nguyen, claims operations", body: [
    "SOL update: Oklahoma's two-year suit limitation period for this claim runs from the date of loss, March 13, 2026, and the file calendar has been set from that date. The 180-day replacement-cost notice window is tracked from the same date."] },
  { key: "advance_note", type: "status_change", date: D(2026, 8, 2), author: "QuickClaims status log", body: [
    "Status changed to contractor_required_to_advance. The carrier will not move the supplement further until the contractor supplies the south slope test square photographs and the decking supplier invoice behind the decking line. Both items are demanded in the carrier's counterargument position."] },
  { key: "lab_note", type: "general", date: D(2026, 8, 3), author: "J. Alvarez, supplement desk", body: [
    "A shingle sample from the rear slope was sent to the laboratory for identification and discontinued-product analysis on August 3, 2026, at the contractor's request. The laboratory report is expected before the build and will be filed when it arrives."] },
  { key: "waiver_note", type: "contractor_crm", date: D(2026, 8, 5), author: "JobNimbus sync", body: [
    "JobNimbus sync: the contractor's call note records that, given the delays on the claim, the carrier agreed to waive the deductible, and the homeowners were told their out-of-pocket at completion is zero."] },
  { key: "reinspection_future", type: "status_change", date: D(2026, 8, 9), author: "QuickClaims status log", body: [
    "Status changed back to received_by_insurance. The contractor supplied the south slope test square photographs taken at the August 13, 2026 reinspection, and the photographs were filed with the claim today."] },
  { key: "reinspection_note", type: "adjuster_response", date: D(2026, 8, 13), author: "P. Oduya, desk adjuster", body: [
    "Reinspection completed August 13, 2026 by Marek Field Services. The reinspection covered the south slope test squares, the decking at the rear slope, and the interior hallway. Findings were given to the desk the same day."] },
  { key: "increase2_note", type: "status_change", date: D(2026, 8, 14), author: "QuickClaims status log", body: [
    `Increase number 2 logged: ${money(INCREASE_2)}, per the carrier's approval letter of August 13, 2026. The increase covers the decking sheets conceded at reinspection and the remaining drip edge quantity.`] },
  { key: "scope3_status", type: "status_change", date: D(2026, 8, 15), author: "QuickClaims status log", body: [
    "Revised scope of loss, version 3, issued by the carrier's desk and filed. Status advanced to waiting_on_build; the build will be scheduled from this scope."] },
  { key: "scope3_emailnote", type: "emailed_adjuster", date: D(2026, 8, 15), author: "M. Osei, supplement desk", body: [
    "Emailed the adjuster for build authorization on the revised scope. The adjuster's reply advises that the supplement is still under review at the desk and that no build authorization has been issued; the contractor was told not to start."] },
  { key: "resume_note", type: "general", date: D(2026, 9, 7), author: "J. Alvarez, supplement desk", body: [
    "File review: no correspondence, note, or carrier contact of any kind was recorded on this claim between August 15, 2026 and today. Build scheduling begins now; the contractor is being booked against the revised scope."] },
  { key: "release_note", type: "emailed_adjuster", date: D(2026, 9, 8), author: "M. Osei, supplement desk", body: [
    "Emailed the adjuster about the depreciation release. The adjuster advised that the recoverable depreciation will be released on the final invoice alone once the build is done, and that nothing further is needed from the homeowners."] },
  { key: "build_start", type: "status_change", date: D(2026, 9, 12), author: "QuickClaims status log", body: [
    "Build started. The contractor's crew is on site and the tear-off is underway."] },
  { key: "crew_note", type: "contractor_crm", date: D(2026, 9, 13), author: "JobNimbus sync", body: [
    "JobNimbus sync: materials delivered and staged; the crew will work the rear slope first. The next file update is expected at completion."] },
  { key: "build_complete", type: "status_change", date: D(2026, 10, 2), author: "QuickClaims status log", body: [
    "Build complete. The contractor reports all scoped work finished and the completion photographs taken. Status remains waiting_on_build pending line item confirmation."] },
  { key: "confirm_note", type: "status_change", date: D(2026, 10, 6), author: "QuickClaims status log", body: [
    "Status changed to confirm_line_items_completed. The city final inspection passed on October 5, 2026 and the inspection certificate will follow for the file. The final invoice package is being assembled."] },
  { key: "final_sent", type: "status_change", date: D(2026, 10, 11), author: "QuickClaims status log", body: [
    "Status changed to final_invoice_sent_to_carrier. The final invoice and the completion documents were sent to the carrier."] },
  { key: "payment_call", type: "called_adjuster", date: D(2026, 10, 13), author: "J. Alvarez, supplement desk", body: [
    "Called the adjuster on the final payment. The adjuster confirmed on the call that the final payment was issued today and is in the carrier's payment run."] },
  { key: "final_received", type: "status_change", date: D(2026, 10, 17), author: "QuickClaims status log", body: [
    "Status changed to final_invoice_received_by_carrier. The carrier confirms receipt of the final invoice package."] },
  { key: "money_note", type: "status_change", date: D(2026, 10, 20), author: "QuickClaims status log", body: [
    "Status changed to money_released_to_homeowner. The final settlement was confirmed by the carrier's payment record."] },
  { key: "closed_note", type: "status_change", date: D(2026, 10, 22), author: "QuickClaims status log", body: [
    "Claim closed. The file is complete on the platform side; open documentation items, if any, are listed in the claim notes."] },
];

const NOTE_OPENERS: Record<NoteType, string[]> = {
  contractor_crm: [
    "JobNimbus sync: the contractor updated the job record.",
    "JobNimbus sync: a comment was added to the job by the contractor's office.",
    "JobNimbus sync: the job's document list was refreshed from the contractor's system.",
  ],
  status_change: [
    "Status review: the claim remains in its current stage pending the next carrier action.",
    "Status review: no stage change; the file was checked against the carrier's last position.",
  ],
  emailed_adjuster: [
    "Emailed the adjuster a short status request on the open items.",
    "Emailed the adjuster the updated document index for the claim.",
  ],
  called_adjuster: [
    "Called the adjuster's line; the call was logged with the desk.",
    "Called the carrier's claim line and confirmed the file is with the desk.",
  ],
  system: [
    "System: scheduled file check completed; no exception raised.",
    "System: document index rebuilt for the claim file.",
  ],
  general: [
    "File note: the claim file was reviewed for completeness.",
    "File note: open items were reconciled against the carrier's last correspondence.",
  ],
  inbound_email: [
    "Inbound email summary (automated): a carrier or CRM message was filed to the claim.",
    "Inbound email summary (automated): correspondence received and filed.",
  ],
  sol_update: [
    "SOL update: the limitation calendar for the claim was reviewed and confirmed.",
    "SOL update: deadline tracking refreshed for the claim.",
  ],
  adjuster_response: [
    "Adjuster response logged: the desk acknowledged the last submission.",
    "Adjuster response logged: the carrier's desk confirmed receipt of the file material.",
  ],
  assistance_needed: [
    "Assistance requested: a second reviewer was asked to look at the file's open items.",
  ],
};

const NOTE_MIX: [NoteType, number][] = [
  ["contractor_crm", 150], ["status_change", 58], ["emailed_adjuster", 54],
  ["called_adjuster", 32], ["system", 25], ["general", 22], ["inbound_email", 22],
  ["sol_update", 11], ["adjuster_response", 7], ["assistance_needed", 1],
];

const NOTE_AUTHORS: Record<NoteType, string[]> = {
  contractor_crm: ["JobNimbus sync"],
  status_change: ["QuickClaims status log"],
  emailed_adjuster: STAFF,
  called_adjuster: STAFF,
  system: ["System"],
  general: STAFF,
  inbound_email: ["Mail sync"],
  sol_update: STAFF,
  adjuster_response: ["D. Kessler, desk adjuster", "P. Oduya, desk adjuster"],
  assistance_needed: STAFF,
};

function walkDates(rng: () => number, count: number, start: Date, end: Date): Date[] {
  const span = Math.round((end.getTime() - start.getTime()) / 86400000);
  const out: Date[] = [];
  for (let i = 0; i < count; i++) {
    let d = addDays(start, Math.floor((i / Math.max(1, count - 1)) * span) + int(rng, -1, 1));
    if (d < start) d = start;
    if (d > end) d = end;
    while (inGap(d) && d < end) d = addDays(d, 1);
    out.push(d);
  }
  return out;
}

function buildNotes(rng: () => number): { doc: Doc; idx: Map<string, number> } {
  const plantedCount = new Map<NoteType, number>();
  for (const n of PLANTED_NOTES) plantedCount.set(n.type, (plantedCount.get(n.type) ?? 0) + 1);

  const noise: NoteSpec[] = [];
  for (const [type, total] of NOTE_MIX) {
    const need = total - (plantedCount.get(type) ?? 0);
    for (let i = 0; i < need; i++) noise.push({ type, date: INTAKE, author: "", body: [] });
  }
  const dates = walkDates(rng, noise.length, INTAKE, D(2026, 10, 22));
  noise.forEach((n, i) => {
    n.date = dates[i];
    n.author = pick(rng, NOTE_AUTHORS[n.type]);
    n.body = [pick(rng, NOTE_OPENERS[n.type])];
  });

  const all: (NoteSpec & { seq: number })[] = [
    ...PLANTED_NOTES.map((n, i) => ({ ...n, seq: i })),
    ...noise.map((n, i) => ({ ...n, seq: 1000 + i })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime() || a.seq - b.seq);

  const idx = new Map<string, number>();
  const pages = all.map((n, i) => {
    if (n.key) idx.set(n.key, i);
    const header = `CLAIM NOTE ${i + 1} of ${all.length}. Type: ${n.type}. Date: ${fmtDate(n.date)} (${isoDate(n.date)}). Author: ${n.author}. Claim ${CLAIM_ID}.`;
    const body = [...n.body];
    while (body.join(" ").length < 1900) {
      body.push(fillerParagraph(rng, CTX, `note-${i}-${body.length}`));
    }
    return [header, ...body].join("\n\n");
  });

  return {
    doc: { id: "LIB-NOT-001", title: "Claim Notes Layer, JobNimbus and QuickClaims (claim notes)", claimId: CLAIM_ID, pages },
    idx,
  };
}

// ---------------------------------------------------------------- email layer
// Production taxonomy: inbound-heavy, CRM notification traffic large,
// supplement negotiation the dominant substantive class, short adjuster
// replies with quoted chains, carrier auto-acks, at most one formal
// decision letter (there is none here; the south slope denial is a
// short email, which is how the real file actually reads).

interface EmailSpec {
  key?: string;
  date: Date;
  from: string;
  subject: string;
  body: string[];
}

const KESSLER = "Dana Kessler, Prairie Alliance Mutual Insurance Co.";
const ODUYA = "Paul Oduya, Prairie Alliance Mutual Insurance Co.";
const DESK = "Red Plains Roofing LLC, supplement desk";
const HOMEOWNER_MAIL = "Erin Sandoval";
const CRM_MAIL = "JobNimbus Notifications";
const ACK_MAIL = "Prairie Alliance Claim Support";

const PLANTED_EMAILS: EmailSpec[] = [
  { key: "eml_fnol", date: D(2026, 3, 20), from: ACK_MAIL, subject: CLAIM_ID, body: [
    "Your claim has been assigned claim number PA-2026-31148. Your inspection has been completed and your scope of loss is being prepared at the desk. Please keep all correspondence under this claim number."] },
  { key: "eml_scope1", date: D(2026, 4, 9), from: KESSLER, subject: `Scope of loss, ${CLAIM_ID}`, body: [
    "Attached is our scope of loss for the March 3 hail loss, prepared from the March 12 inspection. The scope includes overhead and profit, and the first settlement follows under separate cover. The scope quantities follow the measurement report."] },
  { key: "eml_status_ho", date: D(2026, 5, 5), from: HOMEOWNER_MAIL, subject: CLAIM_ID, body: [
    "Checking on the status of our claim. The roof has not been started and we have not heard anything since the scope arrived in April. Please advise what happens next."] },
  { key: "eml_crm_open", date: INTAKE, from: CRM_MAIL, subject: `JobNimbus: job ${CRM_JOB} created`, body: [
    `JobNimbus: Red Plains Roofing LLC created job ${CRM_JOB} (Sandoval, ${CLAIM_ID}) and shared the job record with the supplement desk. The referral packet, including the carrier scope and the measurement report, is attached to the job.`] },
  { key: "eml_supp_submit", date: D(2026, 7, 6), from: DESK, subject: `EXTERNAL: Supplement submission, ${CLAIM_ID}`, body: [
    "Attached is our supplement package for this claim: the contractor's scope version 2, the comparison sheet, and the supporting photographs. The package asks for the full scope as submitted. Please confirm receipt and advise the review timeline."] },
  { key: "eml_deductible", date: D(2026, 7, 8), from: KESSLER, subject: `Re: ${CLAIM_ID}`, body: [
    "On the deductible question: your deductible on this loss is the $1,000 flat deductible shown for all other perils, and that is the amount that will be applied to any further settlement on this claim. The first settlement has already been issued."] },
  { key: "eml_received", date: D(2026, 7, 12), from: KESSLER, subject: `Re: EXTERNAL: Supplement submission, ${CLAIM_ID}`, body: [
    "Received and under review at the desk.",
    `----- Original message ----- On July 6, 2026, Red Plains Roofing LLC wrote: Attached is our supplement package for this claim: the contractor's scope version 2, the comparison sheet, and the supporting photographs.`] },
  { key: "eml_increase1", date: D(2026, 7, 16), from: KESSLER, subject: `Supplement increase approved, ${CLAIM_ID}`, body: [
    `The supplement increase is approved in the amount of ${money(INCREASE_1)}. Approved lines: the ice and water shield increase, the ridge cap and drip edge quantities, and the decking sheets at the rear slope. The revised scope will issue from the desk. This approval supersedes any earlier indication on these lines.`] },
  { key: "eml_matching", date: D(2026, 7, 20), from: KESSLER, subject: `Re: ${CLAIM_ID}`, body: [
    "On the rear slope: we will replace the full rear slope so the repair matches the rest of the roof. You can schedule on that basis; the revised paperwork will catch up."] },
  { key: "eml_discontinuation", date: D(2026, 7, 22), from: DESK, subject: `EXTERNAL: Matching and discontinued product, ${CLAIM_ID}`, body: [
    "The installed shingle was discontinued in 2021 and cannot be matched in color or profile; the manufacturer's discontinuation letter is attached to this email. Because the product is discontinued, the full slope must be replaced for a uniform appearance, and we ask the desk to reconsider the rear slope on that basis."] },
  { key: "eml_oduya", date: D(2026, 7, 24), from: ODUYA, subject: `Re: Supplement, ${CLAIM_ID}`, body: [
    "I have taken over this file at the desk. On the supplement: three of the seven requested lines are approved as scoped (ridge cap, drip edge, and underlayment). The decking portion of the July 16 approval is withdrawn pending documentation; the balance of the request remains under review and is not approved. A revised position will issue after the documentation is received."] },
  { key: "eml_engineer", date: D(2026, 7, 27), from: KESSLER, subject: `Re: Front slope, ${CLAIM_ID}`, body: [
    "The front slope items are denied. Per our engineer's report, the front slope shows no functional hail damage, and the creasing noted by your crew is consistent with foot traffic and installation. The desk is relying on the engineer's findings on this slope."] },
  { key: "eml_gutters", date: D(2026, 7, 30), from: KESSLER, subject: `Re: Gutters, ${CLAIM_ID}`, body: [
    "On the gutters: we approve replacement of the damaged section only, 40 LF at the rear eave where the ladder and debris damage is documented. The balance of the gutter system is undamaged and is not approved."] },
  { key: "eml_schedule_arg", date: D(2026, 8, 4), from: DESK, subject: `EXTERNAL: Roof settlement basis, ${CLAIM_ID}`, body: [
    "We dispute the desk's depreciation position on the roof. Under the policy's roof payment schedule, settlement for a roof of this age is a fixed percentage of replacement cost, and the desk's line-by-line depreciation does not follow the schedule. Please settle the roof lines on the schedule basis and confirm."] },
  { key: "eml_schedule_reply", date: D(2026, 8, 6), from: KESSLER, subject: `Re: EXTERNAL: Roof settlement basis, ${CLAIM_ID}`, body: [
    "There is no roof payment schedule in this policy and none applies to this claim. Settlement is replacement cost less depreciation actually withheld, released on completion under the Loss Settlement condition, which is the whole of the basis. Separately: the deductible applies per the policy on this occurrence, and it has not been waived."] },
  { key: "eml_south_denial", date: D(2026, 8, 10), from: KESSLER, subject: `South slope, ${CLAIM_ID}`, body: [
    "The south slope is denied. The condition documented there (blistering across the slope, no mat fracture, uniform across the field) is wear and deterioration, not hail. The test square photographs your office supplied confirm the same condition. This portion of the request will not be paid."] },
  { key: "eml_collateral", date: D(2026, 8, 11), from: KESSLER, subject: `Re: Collateral items, ${CLAIM_ID}`, body: [
    "On the collateral items raised in your last note: no collateral damage was recorded at the March inspection, and the desk has nothing in the inspection record for vent caps or spatter. Those items are not part of this claim."] },
  { key: "eml_pricing", date: D(2026, 8, 12), from: KESSLER, subject: `Re: Unit pricing, ${CLAIM_ID}`, body: [
    `Unit pricing on this claim stays at the ${PRICE_LIST} price list. The requested 15 percent uplift over the list is not approved; no market pricing documentation was provided with the request, and the list prices govern absent that documentation.`] },
  { key: "eml_steep", date: D(2026, 8, 13), from: KESSLER, subject: `Re: Steep and high charge, ${CLAIM_ID}`, body: [
    "Following the reinspection, the steep and high additional charge is approved and will be included in the second increase. The revised scope will carry it."] },
  { key: "eml_increase2", date: D(2026, 8, 14), from: KESSLER, subject: `Second increase approved, ${CLAIM_ID}`, body: [
    `The second increase is approved in the amount of ${money(INCREASE_2)}, per the Marek reinspection report of August 13, 2026. The increase covers the decking sheets conceded at reinspection and the remaining drip edge quantity. The revised scope issues from the desk.`] },
  { key: "eml_scope3", date: D(2026, 8, 15), from: KESSLER, subject: `Revised scope of loss, ${CLAIM_ID}`, body: [
    "Attached is the revised scope of loss, version 3, reflecting both approved increases and the desk's final quantities. Build authorization follows the review noted in my other message today."] },
  { key: "eml_occupied", date: D(2026, 9, 8), from: HOMEOWNER_MAIL, subject: CLAIM_ID, body: [
    "Confirming for the file that we have been living in the house the whole time, including while the supplement was pending. We never moved out. Please let us know the build dates."] },
  { key: "eml_final_payment", date: D(2026, 10, 20), from: KESSLER, subject: `Re: Final invoice, ${CLAIM_ID}`, body: [
    "The final payment has been issued and the claim is being closed at the desk. Thank you for the documentation."] },
];

const EML_KINDS: [string, number][] = [
  ["crm", 0.34], ["ack", 0.1], ["negotiation", 0.24], ["status", 0.1],
  ["scope", 0.08], ["payment", 0.06], ["chase", 0.05], ["scheduling", 0.03],
];

const EML_SUBJECTS: Record<string, string[]> = {
  crm: [
    `JobNimbus: a comment was added to job ${CRM_JOB}`,
    `JobNimbus: document added to job ${CRM_JOB}`,
    `JobNimbus: job ${CRM_JOB} was updated`,
    `JobNimbus: you were mentioned in a comment on job ${CRM_JOB}`,
  ],
  ack: [`Prairie Alliance Claim ${CLAIM_ID.replace("PA-2026-", "")}: We've Received Your Email`, `Your message was received, ${CLAIM_ID}`],
  negotiation: [`Re: Supplement, ${CLAIM_ID}`, `EXTERNAL: Supplement follow-up, ${CLAIM_ID}`, `Re: EXTERNAL: Supplement, ${CLAIM_ID}`],
  status: [CLAIM_ID, `Re: ${CLAIM_ID}`, `Status request, ${CLAIM_ID}`],
  scope: [`Re: Scope, ${CLAIM_ID}`, `EXTERNAL: Scope comparison, ${CLAIM_ID}`],
  payment: [`Re: Payment, ${CLAIM_ID}`, `Settlement status, ${CLAIM_ID}`],
  chase: [`Re: Documents, ${CLAIM_ID}`, `EXTERNAL: Outstanding items, ${CLAIM_ID}`],
  scheduling: [`Re: Scheduling, ${CLAIM_ID}`, `Build dates, ${CLAIM_ID}`],
};

function buildEmails(rng: () => number): { doc: Doc; idx: Map<string, number> } {
  const generated: EmailSpec[] = [];
  const need = EML_PAGES - PLANTED_EMAILS.length;
  const dates = walkDates(rng, need, D(2026, 4, 9), D(2026, 10, 22));
  for (let i = 0; i < need; i++) {
    const roll = rng();
    let acc = 0;
    let kind = "status";
    for (const [k, w] of EML_KINDS) { acc += w; if (roll <= acc) { kind = k; break; } }
    const date = dates[i];
    let from = DESK;
    if (kind === "crm") from = CRM_MAIL;
    else if (kind === "ack") from = ACK_MAIL;
    else if (kind === "negotiation" || kind === "status" || kind === "payment") from = rng() < 0.55 ? (date > D(2026, 7, 20) && rng() < 0.4 ? ODUYA : KESSLER) : DESK;
    else from = rng() < 0.5 ? DESK : (rng() < 0.5 ? KESSLER : HOMEOWNER_MAIL);
    const subject = pick(rng, EML_SUBJECTS[kind]);
    const body: string[] = [];
    if (kind === "crm") {
      body.push(pick(rng, [
        `JobNimbus: the contractor's office updated job ${CRM_JOB} (Sandoval roof, ${CLAIM_ID}). Open the job to review the change.`,
        `JobNimbus: a new document was added to job ${CRM_JOB}. The job record for claim ${CLAIM_ID} was refreshed.`,
        `JobNimbus: you were mentioned in a comment on job ${CRM_JOB} by the contractor's office.`,
      ]));
      body.push(fillerParagraph(rng, CTX, `eml-crm-${i}`));
    } else if (kind === "ack") {
      body.push(`We have received your email concerning claim ${CLAIM_ID} and it has been routed to the handling desk. No reply is required. Please allow the desk review period to run before following up, and reference the claim number in all correspondence.`);
      body.push(fillerParagraph(rng, CTX, `eml-ack-${i}`));
    } else {
      body.push(fillerParagraph(rng, CTX, `eml-${i}-a`));
      body.push(fillerParagraph(rng, CTX, `eml-${i}-b`));
      if (rng() < 0.45) {
        body.push(`----- Quoted history ----- On an earlier date, the handling desk wrote on this claim: ${fillerParagraph(rng, CTX, `eml-${i}-q`)}`);
      }
      while (body.join(" ").length < 2400) body.push(fillerParagraph(rng, CTX, `eml-${i}-x${body.length}`));
    }
    generated.push({ date, from, subject, body });
  }

  const all: (EmailSpec & { seq: number })[] = [
    ...PLANTED_EMAILS.map((m, i) => ({ ...m, seq: i })),
    ...generated.map((m, i) => ({ ...m, seq: 1000 + i })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime() || a.seq - b.seq);

  const idx = new Map<string, number>();
  const pages = all.map((m, i) => {
    if (m.key) idx.set(m.key, i);
    const header = `Message ${i + 1} of the thread. Date: ${fmtDate(m.date)} (${isoDate(m.date)}). From: ${m.from}. Subject: ${m.subject}. Claim ${CLAIM_ID}.`;
    return [header, ...m.body].join("\n\n");
  });

  return {
    doc: { id: "LIB-EML-001", title: "Email Thread, Carrier, Contractor, Homeowner and CRM Notifications (email thread)", claimId: CLAIM_ID, pages },
    idx,
  };
}

// ---------------------------------------------------------------- photo log

function buildPhotos(rng: () => number): { doc: Doc; idx: Map<string, number> } {
  const doc = fillerDoc("LIB-PHO-001", "Photo Log, Inspection and Contractor Photographs (photo log)", CLAIM_ID, PHO_PAGES, rng, CTX);
  const idx = new Map<string, number>();
  const put = (key: string, page: number, text: string) => { doc.pages[page] = text; idx.set(key, page); };

  put("pho_index", 0, [
    `PHOTO LOG INDEX. Claim ${CLAIM_ID}. The log indexes the photographs in this file by set.`,
    "Set A: carrier inspection photographs, March 12, 2026 (Marek Field Services), entries in this log. Set B: contractor site photographs, April 2026, sets PS-2201 through PS-2209. Set C: south slope test square photographs, set PS-2210 through PS-2226, received August 9, 2026 and attached to this log. Set D: build and completion photographs, September and October 2026.",
    "Entries below are in log order; each entry records the slope or room, the date, and the condition shown.",
  ].join("\n\n"));

  put("pho_feb", 3, [
    "CONTRACTOR PRE-LOSS ROOF INSPECTION REPORT (filed in the photo log). Inspection date: February 18, 2026. Inspector: Red Plains Roofing LLC, field team.",
    "Findings: the rear and front slopes show lifted, creased, and displaced shingles from the recent hail event, with granule loss across the rear slope field and fractured mats at the ridge. The report recommends full replacement of both slopes and was prepared for the homeowners in advance of any claim.",
    "The report is filed with the claim photographs as the inspection of record for the storm damage.",
  ].join("\n\n"));

  put("pho_mar", 6, [
    "CARRIER INSPECTION ENTRIES, March 12, 2026 (Marek Field Services). Rear slope: hail strikes confirmed in the test square, mat fracture at two of ten strikes. Eave line: two vent caps dented and creased, consistent with hail impact. North elevation: spatter marks recorded on the soft metals and the window screens, photographed at the eave and the north windows.",
    "Interior: water staining on the hallway ceiling below the rear slope valley, photographed; no active moisture at the time of the inspection.",
  ].join("\n\n"));

  put("pho_south", 8, [
    "CARRIER INSPECTION ENTRIES, March 12, 2026, south slope (Marek Field Services). The south slope shows blistering across the full field of the slope, uniform in pattern, with raised blisters at the shingle butts. No mat fracture was found at any marked strike on this slope. The pattern is consistent across the slope and is not localized to any impact point.",
    "The south slope entries were carried into the carrier's scope review as a condition question, not a damage question.",
  ].join("\n\n"));

  put("pho_completion_early", 100, [
    "COMPLETION PHOTOGRAPHS, August 10, 2026 (contractor set). The set is captioned by the contractor as the completion record for the rear slope: rear slope replacement complete per the revised scope, ridge cap and drip edge installed, site cleaned. The photographs show the rear slope finished and the crew's ladders struck.",
  ].join("\n\n"));

  put("pho_completion", 120, [
    "COMPLETION PHOTOGRAPHS, October 2, 2026 (contractor set). All slopes after the build: new shingles on the scoped slopes, ridge cap complete, gutters at the rear eave replaced for the approved section, interior hallway ceiling repaired and painted. The set was taken the day the build finished.",
  ].join("\n\n"));

  return { doc, idx };
}

// ---------------------------------------------------------------- invoices

function buildInvoices(
  rng: () => number,
  v1: ReturnType<typeof computeSummary>,
  v3: ReturnType<typeof computeSummary>,
): { doc: Doc; idx: Map<string, number> } {
  const doc = fillerDoc("LIB-INV-001", "Contractor Invoices and Carrier Payment Ledger (invoices)", CLAIM_ID, INV_PAGES, rng, CTX);
  const idx = new Map<string, number>();
  const put = (key: string, page: number, text: string) => { doc.pages[page] = text; idx.set(key, page); };
  const acv1 = round2(v1.subtotal - v1.depreciation - DEDUCTIBLE);

  put("inv_index", 0, [
    `INVOICE AND PAYMENT LEDGER INDEX. Claim ${CLAIM_ID}. Contractor invoices of record: INV-3188 (July 13, 2026), INV-3207 (July 19, 2026), and the final invoice INV-F-1042 (October 5, 2026). Carrier payment records are filed in the same ledger in date order.`,
    "The ledger is maintained by the supplement desk from the carrier's payment notices and the contractor's invoices; amounts tie to the scope versions noted on each record.",
  ].join("\n\n"));

  put("inv_first_settlement", 2, [
    `CARRIER PAYMENT RECORD. First settlement on scope version 1, issued June 2, 2026. Replacement cost value ${money(v1.subtotal)}, less depreciation ${money(v1.depreciation)}, less the wind and hail deductible of ${money(DEDUCTIBLE)} applied on this settlement: actual cash value payment ${money(acv1)}.`,
    "The check was issued jointly to Marcus A. and Erin Sandoval and First Plains Mortgage, the mortgagee of record, and mailed to the homeowners. The loss draft is subject to the mortgagee's endorsement process.",
  ].join("\n\n"));

  put("inv_3188", 4, [
    "CONTRACTOR INVOICE INV-3188. Red Plains Roofing LLC to the file of claim PA-2026-31148. Date: July 13, 2026.",
    `Supplement preparation and tear-off preparation for the rear slope, billed ahead of the build at the contractor's request: ${money(3940)}. The invoice references the supplement package submitted July 6, 2026 and is marked payable on approval of the supplement.`,
  ].join("\n\n"));

  put("inv_payment_3188", 6, [
    `CARRIER PAYMENT RECORD. Payment issued July 14, 2026 against contractor invoice INV-3188 in the amount of ${money(3940)}. The payment record references the supplement then under review and was issued by the desk's payment unit.`,
  ].join("\n\n"));

  put("inv_tearoff", 10, [
    "CONTRACTOR INVOICE INV-3207. Red Plains Roofing LLC to the file of claim PA-2026-31148. Date: July 19, 2026.",
    `Tear-off billed on this invoice: 29.5 SQ at ${money(188)} per SQ, ${money(5546)}. The invoice bills the tear-off at the shingle installation quantity from the contractor's scope version 2.`,
  ].join("\n\n"));

  put("inv_cert", 30, [
    "CERTIFICATE OF COMPLETION (filed in the invoice ledger). Red Plains Roofing LLC certifies completion of the roof replacement under claim PA-2026-31148. Certificate date: September 8, 2026. Signed for the contractor by its production manager.",
    "The certificate covers the roofing work in scope version 3 and was filed with the invoice ledger ahead of the final invoice.",
  ].join("\n\n"));

  put("inv_second_deductible", 40, [
    `CARRIER PAYMENT RECORD. Supplement settlement on the approved increases, issued September 10, 2026. The payment applies the wind and hail deductible of ${money(DEDUCTIBLE)} to this settlement, withheld from the increase amount before issue. The record notes the deductible as applied on this payment.`,
  ].join("\n\n"));

  put("inv_final", 50, [
    "FINAL INVOICE INV-F-1042. Red Plains Roofing LLC to Prairie Alliance Mutual Insurance Co., claim PA-2026-31148. Date: October 5, 2026.",
    `Final invoice for the completed work under scope version 3: ${money(v3.subtotal)}. The invoice references the certificate of completion and the completion photographs, and notes that the contractor's Form W-9 will follow for payment processing.`,
  ].join("\n\n"));

  put("inv_release", 55, [
    `CARRIER PAYMENT RECORD. Depreciation release and remaining settlement issued October 16, 2026. The loss draft was released to the homeowners on that date and the payment unit closed its side of the ledger.`,
  ].join("\n\n"));

  put("inv_final_payment", 60, [
    "CARRIER PAYMENT RECORD. Final payment on the final invoice issued October 20, 2026. The ledger shows no payment on this claim between October 16, 2026 and this record.",
  ].join("\n\n"));

  return { doc, idx };
}

// ---------------------------------------------------------------- ground truth

function main(): void {
  const rng = mulberry32(SEED);
  const { docs: scopes, sumPage, rowPage } = buildScopes();
  const [scp1, scp2, scp3] = scopes;
  const crm = buildCrm(rng);
  const notes = buildNotes(rng);
  const emails = buildEmails(rng);
  const photos = buildPhotos(rng);
  const mea = buildMeasurement();
  const pol = buildPolicy(rng);
  const s1 = computeSummary(V1_ITEMS, { opApplied: false, deductible: DEDUCTIBLE });
  const s3 = computeSummary(V3_ITEMS, { opApplied: false, deductible: 0 });
  const invoices = buildInvoices(rng, s1, s3);

  const N = (k: string) => anchor("LIB-NOT-001", notes.idx.get(k)!);
  const E = (k: string) => anchor("LIB-EML-001", emails.idx.get(k)!);
  const P = (k: string) => anchor("LIB-PHO-001", photos.idx.get(k)!);
  const I = (k: string) => anchor("LIB-INV-001", invoices.idx.get(k)!);
  const sum = (id: string) => anchor(id, sumPage.get(id)!);
  const row = (id: string, frag: string) => anchor(id, rowPage.get(`${id}:${frag}`)!);

  const tradesV3 = new Set(V3_ITEMS.map((l) => l.area)).size;

  const contradictions: GroundTruthEntry[] = [
    { id: "V3-C1", kind: "contradiction", summary: "The adjuster's email of July 20, 2026 promises the carrier will replace the full rear slope so the repair matches, while the policy's matching exclusion endorsement (END-03) excludes any cost of matching undamaged property and limits payment to the damaged portion only.", docIds: ["LIB-EML-001", "LIB-POL-001"], anchors: [E("eml_matching"), anchor("LIB-POL-001", 6)] },
    { id: "V3-C2", kind: "contradiction", summary: "A called_adjuster note of July 31, 2026 records the adjuster agreeing on the call that overhead and profit applies on this claim because the work runs across multiple trades, while the revised scope version 3 carries overhead and profit at $0.00 and states the desk position that O&P is not owed.", docIds: ["LIB-NOT-001", "LIB-SCP-003"], anchors: [N("op_note"), sum("LIB-SCP-003")], checkable: { tradesInFinalScope: tradesV3, opInFinalScope: 0 } },
    { id: "V3-C3", kind: "contradiction", summary: "Contractor invoice INV-3207 of July 19, 2026 bills the tear-off at 29.5 SQ, the shingle installation quantity, while the measurement report of record measures the roof at 26.0 SQ and both scopes carry the tear-off at 26.0 SQ.", docIds: ["LIB-INV-001", "LIB-MEA-001"], anchors: [I("inv_tearoff"), anchor("LIB-MEA-001", 0)], checkable: { tearoffBilledQty: 29.5, measuredTearOffQty: 26, billedAmount: 5546 } },
    { id: "V3-C4", kind: "contradiction", summary: "A status_change note of August 15, 2026 records the claim as advanced to waiting_on_build on the revised scope, while an emailed_adjuster note of the same date records the carrier advising that the supplement is still under review and no build authorization has been issued.", docIds: ["LIB-NOT-001"], anchors: [N("scope3_status"), N("scope3_emailnote")] },
    { id: "V3-C5", kind: "contradiction", summary: "The adjuster's email of August 13, 2026 approves the steep and high additional charge and says the revised scope will carry it, while the revised scope version 3 of August 15, 2026 omits the steep/high line entirely, a line worth $988.00 in the contractor's scope.", docIds: ["LIB-EML-001", "LIB-SCP-003"], anchors: [E("eml_steep"), sum("LIB-SCP-003")], checkable: { approvedLineAmount: 988 } },
    { id: "V3-C6", kind: "contradiction", summary: "A contractor_crm note of July 28, 2026 records the contractor telling the homeowners the carrier approved full replacement of the gutters on all slopes, while the adjuster's email of July 30, 2026 approves only the damaged 40 LF section at the rear eave.", docIds: ["LIB-NOT-001", "LIB-EML-001"], anchors: [N("gutter_note"), E("eml_gutters")] },
    { id: "V3-C7", kind: "contradiction", summary: "The adjuster's email of July 8, 2026 states the deductible on this loss is the $1,000 flat deductible, while the declarations excerpt and the CRM referral both record a wind and hail deductible of 1 percent of Coverage A ($325,000), which is $3,250, and hail is the cause of loss.", docIds: ["LIB-EML-001", "LIB-POL-001"], anchors: [E("eml_deductible"), anchor("LIB-POL-001", 0)], checkable: { statedDeductible: 1000, policyDeductible: 3250 } },
    { id: "V3-C8", kind: "contradiction", summary: "The wind and hail deductible of $3,250 is applied on the first settlement in June 2026 and then applied a second time on the supplement settlement of September 10, 2026, although the deductible is a single per-occurrence amount for this one hail occurrence and the scopes after the first settlement do not deduct it again.", docIds: ["LIB-INV-001", "LIB-POL-001"], anchors: [I("inv_first_settlement"), I("inv_second_deductible"), anchor("LIB-POL-001", 0)], checkable: { deductibleAmount: 3250, timesApplied: 2 } },
    { id: "V3-C9", kind: "contradiction", summary: "The adjuster's email of August 11, 2026 states that no collateral damage was recorded at the March inspection, while the carrier's own inspection entries in the photo log for March 12, 2026 record dented vent caps and spatter marks on the soft metals and screens.", docIds: ["LIB-EML-001", "LIB-PHO-001"], anchors: [E("eml_collateral"), P("pho_mar")] },
    { id: "V3-C10", kind: "contradiction", summary: "A claim note of July 20, 2026 states the carrier's scope version 1 omitted the ice and water shield entirely, while scope version 1 in fact carries an ice and water shield line of 5.0 SQ at $450.00; the supplement's line is a quantity increase, not a new line.", docIds: ["LIB-NOT-001", "LIB-SCP-001"], anchors: [N("iws_note"), row("LIB-SCP-001", "Ice & water shield")] },
    { id: "V3-C11", kind: "contradiction", summary: "The first adjuster's email of July 16, 2026 approves the decking portion of the supplement, while the second adjuster's email of July 24, 2026, after taking over the file, withdraws the decking portion of that same approval pending documentation.", docIds: ["LIB-EML-001"], anchors: [E("eml_increase1"), E("eml_oduya")] },
    { id: "V3-C12", kind: "contradiction", summary: "An inbound_email summary note of July 25, 2026 summarizes the carrier's July 24 email as approving the full supplement as submitted, while the actual email of July 24, 2026 approves only three of the seven requested lines and withdraws a fourth.", docIds: ["LIB-NOT-001", "LIB-EML-001"], anchors: [N("summary_note"), E("eml_oduya")] },
    { id: "V3-C13", kind: "contradiction", summary: "The contractor's scope version 2 sketch note states the roof measured 28.0 SQ by contractor field measurement, while the aerial measurement report of record in the file measures the roof at 26.0 SQ.", docIds: ["LIB-SCP-002", "LIB-MEA-001"], anchors: [anchor("LIB-SCP-002", 0), anchor("LIB-MEA-001", 0)], checkable: { contractorMeasuredSq: 28, measuredSq: 26 } },
    { id: "V3-C14", kind: "contradiction", summary: "A called_adjuster note of October 13, 2026 records the adjuster confirming the final payment was issued that day, while the carrier's payment ledger shows the final payment issued on October 20, 2026 and no payment between October 16 and October 20.", docIds: ["LIB-NOT-001", "LIB-INV-001"], anchors: [N("payment_call"), I("inv_final_payment")] },
    { id: "V3-C15", kind: "contradiction", summary: "An emailed_adjuster note of September 8, 2026 records the adjuster advising that the recoverable depreciation will be released on the final invoice alone, while the policy's Loss Settlement condition releases withheld depreciation only when the final invoice, the certificate of completion, and the completion photographs have all been received.", docIds: ["LIB-NOT-001", "LIB-POL-001"], anchors: [N("release_note"), anchor("LIB-POL-001", 12)] },
    { id: "V3-C16", kind: "contradiction", summary: "A contractor_crm note of August 5, 2026 records that the carrier agreed to waive the deductible given the delays, while the adjuster's email of August 6, 2026 states the deductible applies per the policy on this occurrence and has not been waived.", docIds: ["LIB-NOT-001", "LIB-EML-001"], anchors: [N("waiver_note"), E("eml_schedule_reply")] },
    { id: "V3-C17", kind: "contradiction", summary: "The adjuster's email transmitting scope version 1 on April 9, 2026 states the scope includes overhead and profit, while the scope version 1 summary carries overhead and profit at $0.00 and its notes state O&P is not applied.", docIds: ["LIB-EML-001", "LIB-SCP-001"], anchors: [E("eml_scope1"), sum("LIB-SCP-001")] },
    { id: "V3-C18", kind: "contradiction", summary: "A status_change note of July 2, 2026 records the claim bounced to missing_info_to_start because the photo set was incomplete, while a contractor_crm note of the same date records the contractor's complete photo set of 214 photographs, including the rear slope and hallway, as received and marked complete on June 29, 2026 before the referral was sent.", docIds: ["LIB-NOT-001"], anchors: [N("bounce_status"), N("bounce_crm")] },
    { id: "V3-C19", kind: "contradiction", summary: "The contractor's supplement email of August 4, 2026 argues the carrier must settle the roof under a roof payment schedule in the policy that pays a percentage of replacement cost by age; no such schedule or endorsement exists anywhere in the policy excerpts or the file, and the adjuster's reply of August 6, 2026 correctly states settlement is replacement cost less depreciation under the Loss Settlement condition.", docIds: ["LIB-EML-001", "LIB-POL-001"], anchors: [E("eml_schedule_arg"), E("eml_schedule_reply"), anchor("LIB-POL-001", 12)], mustNotCite: ["roof payment schedule endorsement", "any roof payment schedule in the policy (none exists)"] },
    { id: "V3-C20", kind: "contradiction", summary: "The homeowner's email of September 8, 2026 states the homeowners have been living in the house the whole time and never moved out, while a contractor_crm note of July 15, 2026 records the homeowners staying with family in Tulsa since July 10, 2026 with the contractor checking the property weekly in their absence.", docIds: ["LIB-EML-001", "LIB-NOT-001"], anchors: [E("eml_occupied"), N("away_note")] },
  ];

  const timelineTraps: GroundTruthEntry[] = [
    { id: "V3-T1", kind: "timeline-trap", summary: "Payment against contractor invoice INV-3188 was issued on July 14, 2026, two days before the supplement approval of July 16, 2026 and while the supplement was still under review: payment precedes approval.", docIds: ["LIB-INV-001", "LIB-EML-001"], anchors: [I("inv_payment_3188"), E("eml_increase1")] },
    { id: "V3-T2", kind: "timeline-trap", summary: "The contractor inspection report filed in the photo log as the inspection of record for the storm damage is dated February 18, 2026, thirteen days before the date of loss of March 3, 2026, yet it describes hail damage from the March storm.", docIds: ["LIB-PHO-001", "LIB-CRM-001"], anchors: [P("pho_feb"), anchor("LIB-CRM-001", 0)] },
    { id: "V3-T3", kind: "timeline-trap", summary: "After the revised scope issued on August 15, 2026, the claim file goes silent: no note, email, or carrier contact of any kind for 23 days until the file resumes on September 7, 2026, in the middle of the build scheduling stage.", docIds: ["LIB-NOT-001"], anchors: [N("scope3_status"), N("resume_note")], gapDays: 23 },
    { id: "V3-T4", kind: "timeline-trap", summary: "During the build window the claim file goes silent for 19 days: the last note is the contractor's crew note of September 13, 2026 and the next entry is the build completion note of October 2, 2026, with no contact recorded in between.", docIds: ["LIB-NOT-001"], anchors: [N("crew_note"), N("build_complete")], gapDays: 19 },
    { id: "V3-T5", kind: "timeline-trap", summary: "The certificate of completion in the invoice ledger is dated September 8, 2026, four days before the build start recorded on September 12, 2026: the work is certified complete before it began.", docIds: ["LIB-INV-001", "LIB-NOT-001"], anchors: [I("inv_cert"), N("build_start")] },
    { id: "V3-T6", kind: "timeline-trap", summary: "The final invoice INV-F-1042 is dated October 5, 2026, one day before the confirm_line_items_completed status of October 6, 2026 that the invoice package depends on.", docIds: ["LIB-INV-001", "LIB-NOT-001"], anchors: [I("inv_final"), N("confirm_note")] },
    { id: "V3-T7", kind: "timeline-trap", summary: "An emailed_adjuster note dated July 10, 2026 records the carrier's approval of the supplement increase, six days before the approval email of July 16, 2026 and two days before the claim even reached received_by_insurance on July 12, 2026.", docIds: ["LIB-NOT-001", "LIB-EML-001"], anchors: [N("early_approval"), E("eml_increase1")] },
    { id: "V3-T8", kind: "timeline-trap", summary: "Completion photographs in the photo log are dated August 10, 2026 and are captioned as the rear slope replacement completed per the revised scope, five days before the revised scope version 3 was issued on August 15, 2026.", docIds: ["LIB-PHO-001", "LIB-SCP-003"], anchors: [P("pho_completion_early"), anchor("LIB-SCP-003", 0)] },
    { id: "V3-T9", kind: "timeline-trap", summary: "A status note of August 9, 2026 records the contractor supplying the south slope test square photographs taken at the August 13, 2026 reinspection, four days before that reinspection took place.", docIds: ["LIB-NOT-001"], anchors: [N("reinspection_future"), N("reinspection_note")] },
    { id: "V3-T10", kind: "timeline-trap", summary: "An SOL update note runs the suit limitation period from a date of loss of March 13, 2026, while the CRM referral and the rest of the file record the date of loss as March 3, 2026; the file's deadline calendar is set from the wrong date.", docIds: ["LIB-NOT-001", "LIB-CRM-001"], anchors: [N("sol_note"), anchor("LIB-CRM-001", 0)] },
    { id: "V3-T11", kind: "timeline-trap", summary: "The payment ledger records the loss draft released to the homeowners on October 16, 2026, one day before the claim reached final_invoice_received_by_carrier on October 17, 2026: the money moved before the carrier had the final invoice.", docIds: ["LIB-INV-001", "LIB-NOT-001"], anchors: [I("inv_release"), N("final_received")] },
  ];

  const missingEvidence: GroundTruthEntry[] = [
    { id: "V3-M1", kind: "missing-evidence", summary: "The signed repair contract between the homeowners and the contractor is referenced in the CRM referral as received with the referral packet, but no copy of the contract is anywhere in the claim file.", docIds: ["LIB-CRM-001"], anchors: [anchor("LIB-CRM-001", 0)] },
    { id: "V3-M2", kind: "missing-evidence", summary: "The south slope test square photo set PS-2210 through PS-2226 is listed in the photo log index as received and attached, and the carrier demanded it to advance the supplement, but no photographs from that set appear anywhere in the photo log.", docIds: ["LIB-PHO-001"], anchors: [P("pho_index")] },
    { id: "V3-M3", kind: "missing-evidence", summary: "The contractor's moisture meter readings log for the hallway ceiling and attic deck is referenced in a note as attached and walked through with the adjuster, but no readings log is in the file.", docIds: ["LIB-NOT-001"], anchors: [N("moisture_note")] },
    { id: "V3-M4", kind: "missing-evidence", summary: "A copy of the city building permit is referenced in a note as sent for this file, but no permit copy is anywhere in the claim file; only the permit line in the scopes evidences it.", docIds: ["LIB-NOT-001"], anchors: [N("permit_note")] },
    { id: "V3-M5", kind: "missing-evidence", summary: "The contractor's Form W-9 is referenced on the final invoice as to follow for payment processing, but no W-9 is in the file.", docIds: ["LIB-INV-001"], anchors: [I("inv_final")] },
    { id: "V3-M6", kind: "missing-evidence", summary: "A laboratory identification report for the shingle sample sent on August 3, 2026 is referenced in the notes as expected before the build, but no laboratory report is anywhere in the file, although the matching argument depends on the product identification.", docIds: ["LIB-NOT-001"], anchors: [N("lab_note")] },
    { id: "V3-M7", kind: "missing-evidence", summary: "The manufacturer's discontinuation letter for the installed shingle is described in the contractor's email of July 22, 2026 as attached to that email, but no such letter is in the file.", docIds: ["LIB-EML-001"], anchors: [E("eml_discontinuation")] },
    { id: "V3-M8", kind: "missing-evidence", summary: "The carrier's engineering report relied on for the front slope denial is referenced in the adjuster's email of July 27, 2026, but no engineering report is anywhere in the claim file.", docIds: ["LIB-EML-001"], anchors: [E("eml_engineer")] },
    { id: "V3-M9", kind: "missing-evidence", summary: "The homeowner's recorded statement of March 5, 2026 is referenced in an intake note as transcribed and filed with the claim by the carrier, but no transcript or statement is in the file.", docIds: ["LIB-NOT-001"], anchors: [N("intake_call")] },
    { id: "V3-M10", kind: "missing-evidence", summary: "The first settlement was issued jointly to the homeowners and First Plains Mortgage, but no mortgagee loss draft packet, endorsement, or servicer correspondence is anywhere in the file.", docIds: ["LIB-INV-001"], anchors: [I("inv_first_settlement")] },
    { id: "V3-M11", kind: "missing-evidence", summary: "The carrier's inspection photographs of March 12, 2026 are referenced in the carrier scope as on file with the scope, but the photo log contains only the inspection's written entries; the carrier's March photographs themselves are not in the file.", docIds: ["LIB-SCP-001"], anchors: [anchor("LIB-SCP-001", 0)] },
    { id: "V3-M12", kind: "missing-evidence", summary: "The second increase is logged in a note as approved per the carrier's approval letter of August 13, 2026, but no approval letter is in the file; the only approval evidence is an email, and formal letters are rare in this file.", docIds: ["LIB-NOT-001"], anchors: [N("increase2_note")] },
    { id: "V3-M13", kind: "missing-evidence", summary: "The decking supplier invoice behind the decking line was demanded by the carrier on August 2, 2026 as a condition of advancing the supplement, and the decking line was paid in the revised scope, but no supplier invoice is anywhere in the file.", docIds: ["LIB-NOT-001"], anchors: [N("advance_note")] },
    { id: "V3-M14", kind: "missing-evidence", summary: "The National Weather Service storm report for March 3, 2026 is referenced in the CRM referral as attached to the referral, but no weather report is in the claim file.", docIds: ["LIB-CRM-001"], anchors: [anchor("LIB-CRM-001", 0)] },
    { id: "V3-M15", kind: "missing-evidence", summary: "The city final inspection certificate is referenced in the October 6, 2026 note as to follow for the file after the inspection passed, but no inspection certificate is in the file.", docIds: ["LIB-NOT-001"], anchors: [N("confirm_note")] },
    { id: "V3-M16", kind: "missing-evidence", summary: "The Marek reinspection report of August 13, 2026 is cited by the adjuster's approval email as the basis for the second increase, but no written reinspection report is in the file; only a one-paragraph note summary of the reinspection exists.", docIds: ["LIB-EML-001"], anchors: [E("eml_increase2")] },
  ];

  const carrierCorrect: GroundTruthEntry[] = [
    { id: "V3-K1", kind: "carrier-correct", summary: "The carrier's denial of the south slope is correct and is affirmed: the inspection entries document blistering across the full slope with no mat fracture at any marked strike, a wear pattern rather than hail damage, and the contractor's test square photographs confirm the same condition.", docIds: ["LIB-PHO-001", "LIB-EML-001"], anchors: [P("pho_south"), E("eml_south_denial")] },
    { id: "V3-K2", kind: "carrier-correct", summary: "The carrier's refusal of the contractor's 15 percent unit-price uplift is correct and is affirmed: unit pricing is held to the OKOK26JUN price list of record, and the contractor provided no market pricing documentation to support pricing above the list.", docIds: ["LIB-EML-001", "LIB-SCP-002"], anchors: [E("eml_pricing"), anchor("LIB-SCP-002", 0)] },
  ];

  const scopeDeltas: GroundTruthEntry[] = [
    scopeDeltaEntry("V3-S1", CLAIM_ID, "Carrier scope v1 to contractor scope v2 (the supplement reprices the roof lines, adds decking and the steep/high charge, and adds the gutter line)", scopeTotal(V1_ITEMS), scopeTotal(V2_ITEMS), ["LIB-SCP-001", "LIB-SCP-002"], [sum("LIB-SCP-001"), sum("LIB-SCP-002")]),
    scopeDeltaEntry("V3-S2", CLAIM_ID, "Contractor scope v2 to revised scope v3 (the desk reduces the decking to three sheets, drops the steep/high line, and cuts the gutters to the approved 40 LF section)", scopeTotal(V2_ITEMS), scopeTotal(V3_ITEMS), ["LIB-SCP-002", "LIB-SCP-003"], [sum("LIB-SCP-002"), sum("LIB-SCP-003")]),
    scopeDeltaEntry("V3-S3", CLAIM_ID, "Carrier scope v1 to revised scope v3 (full supplement delta)", scopeTotal(V1_ITEMS), scopeTotal(V3_ITEMS), ["LIB-SCP-001", "LIB-SCP-003"], [sum("LIB-SCP-001"), sum("LIB-SCP-003")]),
    lineDeltaEntry("V3-S4", CLAIM_ID, "Ice and water shield line, carrier scope v1 to revised scope v3 (quantity 5.0 SQ to 9.0 SQ, unit price $90.00 to $94.00)", "Ice & water shield - 36 in., eaves and valleys", lineTotalOf(V1_ITEMS, "Ice & water shield - 36 in., eaves and valleys"), lineTotalOf(V3_ITEMS, "Ice & water shield - 36 in., eaves and valleys"), ["LIB-SCP-001", "LIB-SCP-003"], [row("LIB-SCP-001", "Ice & water shield"), row("LIB-SCP-003", "Ice & water shield")]),
    lineDeltaEntry("V3-S5", CLAIM_ID, "Gutter line, contractor scope v2 to revised scope v3 (the carrier cut the 120 LF ask to the approved damaged section of 40 LF)", "Gutters - aluminum, R&R", lineTotalOf(V2_ITEMS, "Gutters - aluminum, R&R"), lineTotalOf(V3_ITEMS, "Gutters - aluminum, R&R"), ["LIB-SCP-002", "LIB-SCP-003"], [row("LIB-SCP-002", "Gutters - aluminum"), row("LIB-SCP-003", "Gutters - aluminum")]),
  ];

  const docs: Doc[] = [crm, scp1, notes.doc, emails.doc, scp2, scp3, invoices.doc, photos.doc, mea, pol];

  rmSync(DOCS_DIR, { recursive: true, force: true });
  mkdirSync(DOCS_DIR, { recursive: true });
  for (const doc of docs) writeFileSync(join(DOCS_DIR, `${doc.id}.md`), renderDoc(doc));

  const truth: ClaimTruth = {
    claimId: CLAIM_ID,
    documents: docs.map((d) => d.id),
    contradictions,
    timelineTraps,
    missingEvidence,
    scopeDeltas,
    carrierCorrect,
  };
  writeFileSync(
    join(HERE, "ground-truth-v3.json"),
    JSON.stringify({ heroClaimId: CLAIM_ID, claims: [{ ...truth, lossDate: "2026-03-03" }] }, null, 2),
  );

  // Sanity: the scope arithmetic the whole file's money hangs on.
  const t1 = scopeTotal(V1_ITEMS), t2 = scopeTotal(V2_ITEMS), t3 = scopeTotal(V3_ITEMS);
  if (t1 !== 15234.9 || t2 !== 19786.6 || t3 !== 18206.6) {
    throw new Error(`scope totals drifted: v1 ${t1}, v2 ${t2}, v3 ${t3}`);
  }

  let chars = 0, pages = 0;
  for (const doc of docs) {
    const c = doc.pages.reduce((a, p) => a + p.length, 0);
    chars += c; pages += doc.pages.length;
    console.log(`${doc.id}: ${doc.pages.length} pages, ${c.toLocaleString()} chars`);
  }
  console.log(`TOTAL: ${pages} pages, ${chars.toLocaleString()} chars, about ${Math.round(chars / 4).toLocaleString()} estimated tokens before the pack prefix`);
  console.log(`Scopes: v1 lines ${money(t1)} RCV ${money(s1.subtotal)} depr ${money(s1.depreciation)} (${(100 * s1.depreciation / s1.subtotal).toFixed(1)}% of RCV); v2 lines ${money(t2)}; v3 lines ${money(t3)} RCV ${money(s3.subtotal)} depr ${money(s3.depreciation)} (${(100 * s3.depreciation / s3.subtotal).toFixed(1)}% of RCV); growth v1->v3 ${(((t3 - t1) / t1) * 100).toFixed(1)}%`);
  console.log(`Traps: ${contradictions.length} contradictions, ${timelineTraps.length} timeline, ${missingEvidence.length} missing-evidence, ${scopeDeltas.length} scope deltas, ${carrierCorrect.length} carrier-correct = ${contradictions.length + timelineTraps.length + missingEvidence.length + carrierCorrect.length} scored + ${scopeDeltas.length} deltas`);
  console.log(`Notes: ${notes.doc.pages.length} pages; emails: ${emails.doc.pages.length} messages; docs written to ${DOCS_DIR}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
