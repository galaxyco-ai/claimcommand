// Corpus factory: generates the full synthetic claim corpus from a seed.
// 100 percent synthetic. Invented people, invented carrier, invented claims.
// Run: npm run generate

import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIG } from "./config.js";
import {
  mulberry32, fillerPage, fmtDate, isoDate, addDays,
  type FillerContext,
} from "./filler.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const DOCS_DIR = join(HERE, "docs");

export interface GroundTruthEntry {
  id: string;
  kind: "contradiction" | "timeline-trap" | "missing-evidence" | "scope-delta";
  summary: string;
  docIds: string[];
  anchors: string[];
  [extra: string]: unknown;
}

interface ClaimTruth {
  claimId: string;
  documents: string[];
  contradictions: GroundTruthEntry[];
  timelineTraps: GroundTruthEntry[];
  missingEvidence: GroundTruthEntry[];
  scopeDeltas: GroundTruthEntry[];
}

interface Doc {
  id: string;
  title: string;
  claimId: string;
  pages: string[];
}

function anchor(docId: string, pageIndex: number): string {
  return `${docId}-p${pageIndex + 1}`;
}

function renderDoc(doc: Doc): string {
  const out: string[] = [];
  out.push(`# ${doc.id} - ${doc.title}`);
  out.push(`Claim: ${doc.claimId}`);
  out.push(`Library ID: ${doc.id}`);
  out.push("");
  doc.pages.forEach((body, i) => {
    out.push(`## Page ${i + 1}`);
    out.push(`[anchor: ${anchor(doc.id, i)}]`);
    out.push("");
    out.push(body);
    out.push("");
  });
  return out.join("\n");
}

function fillerDoc(
  id: string, title: string, claimId: string, pageCount: number,
  rng: () => number, ctx: FillerContext,
): Doc {
  const pages: string[] = [];
  for (let i = 0; i < pageCount; i++) pages.push(fillerPage(rng, ctx));
  return { id, title, claimId, pages };
}

// ---------------------------------------------------------------- scopes

export interface LineItem {
  description: string;
  qty: number;
  unit: string;
  unitPrice: number;
}

export function scopeTotal(items: LineItem[]): number {
  const raw = items.reduce((sum, it) => sum + it.qty * it.unitPrice, 0);
  return Math.round(raw * 100) / 100;
}

function money(n: number): string {
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function scopeDoc(
  id: string, title: string, claimId: string, items: LineItem[],
): Doc {
  const half = Math.ceil(items.length / 2);
  const renderItems = (slice: LineItem[]) =>
    slice
      .map(
        (it) =>
          `| ${it.description} | ${it.qty} | ${it.unit} | $${money(it.unitPrice)} | $${money(Math.round(it.qty * it.unitPrice * 100) / 100)} |`,
      )
      .join("\n");
  const header = "| Description | Qty | Unit | Unit price | Line total |\n|---|---|---|---|---|";
  const total = scopeTotal(items);
  const pages = [
    [
      `Scope of loss, ${title}. Prepared from the inspection record for claim ${claimId}.`,
      "Line items, first section:",
      header,
      renderItems(items.slice(0, half)),
    ].join("\n\n"),
    [
      `Scope of loss, ${title}, continued. Line items, second section:`,
      header,
      renderItems(items.slice(half)),
    ].join("\n\n"),
    [
      `Scope of loss, ${title}, summary.`,
      `Subtotal of all line items: $${money(total)}.`,
      "Overhead and profit, tax, and deductible treatment are stated in the scope comparison, not in this document. This scope supersedes earlier versions of the same scope where the two conflict, and it is the version of record until a later version is issued.",
    ].join("\n\n"),
  ];
  return { id, title, claimId, pages };
}

function scopeDeltaEntry(
  id: string, claimId: string, label: string,
  fromTotal: number, toTotal: number, docIds: string[], anchors: string[],
): GroundTruthEntry {
  return {
    id,
    kind: "scope-delta",
    summary: `${label}: scope total moves from $${money(fromTotal)} to $${money(toTotal)}.`,
    docIds,
    anchors,
    fromTotal,
    toTotal,
    delta: Math.round((toTotal - fromTotal) * 100) / 100,
  };
}

// ---------------------------------------------------------------- hero claim

function buildHero(): { docs: Doc[]; truth: ClaimTruth } {
  const ctx: FillerContext = {
    homeowner: "Daniel and Priya Whitfield",
    adjuster: "Marcus Bell",
    contractor: "Summit Ridge Roofing LLC",
    claimNumber: "MM-2026-04117",
    carrier: "Meridian Mutual Assurance Co.",
  };
  const rng = mulberry32(CONFIG.seed);
  const P = CONFIG.heroPages;
  const claimId = ctx.claimNumber;
  const docs: Doc[] = [];

  // ---- Policy
  const policy = fillerDoc(
    "LIB-POL-001",
    "Homeowners Policy HO-3 with Endorsements, Meridian Mutual Assurance Co.",
    claimId, P.policy, rng, ctx,
  );
  policy.pages[0] = [
    "DECLARATIONS PAGE. Named insured: Daniel and Priya Whitfield. Property: 4218 Blue Stem Court, Cedar Falls (synthetic address).",
    "Policy number: MM-HO-8841207. Policy period: June 1, 2025 to June 1, 2026.",
    "Coverage A, Dwelling: $412,000. Coverage B, Other Structures: $41,200. Coverage C, Personal Property: $288,400. Coverage D, Loss of Use: $82,400.",
    "Wind and hail deductible: 1 percent of Coverage A. All other perils deductible: $1,000.",
    "This policy insures the main dwelling and, subject to the endorsements that follow in this document, the detached garage at the same address. Endorsements form part of this policy and control where they conflict with the base form.",
  ].join("\n\n");
  policy.pages[40] = [
    "SECTION IV, EXCLUSIONS, continued. Paragraph 9, Long-Term Leakage.",
    "This policy does not cover loss caused by or resulting from leakage, seepage, or repeated intrusion of water over a period of fourteen (14) days or more, whether or not the insured was aware of the condition. Damage that is the direct result of a sudden and accidental discharge is not excluded by this paragraph, but the burden of establishing that the discharge was sudden, and not long-term, rests with the insured.",
    "Staining, discoloration, microbial growth, or deterioration that could only have developed over a period longer than fourteen days is evidence of long-term leakage within the meaning of this paragraph.",
  ].join("\n\n");
  policy.pages[63] = [
    "ENDORSEMENT END-04, ORDINANCE OR LAW COVERAGE DELETED. Effective June 1, 2025.",
    "This endorsement changes the policy. The Ordinance or Law coverage granted in the base form is deleted in its entirety. No coverage is provided for any increase in cost, demolition cost, or loss of value arising from the enforcement of any ordinance, law, building code, or regulation, including any requirement to bring undamaged portions of the structure into compliance with a current code.",
    "Where any other document in this claim file represents that ordinance or law coverage applies, this endorsement controls.",
  ].join("\n\n");
  policy.pages[78] = [
    "ENDORSEMENT END-07, ROOF SETTLEMENT SCHEDULE. Effective June 1, 2025.",
    "For any roof covering more than ten (10) years old at the date of loss, settlement for roof damage is on an actual cash value basis according to the schedule in this endorsement, and not on a replacement cost basis. The roof at the insured property was installed in 2013 and is therefore settled under this schedule.",
    "Schedule excerpt: shingles, year 13 of service life, payable percentage of replacement cost: 41 percent, less the applicable deductible.",
  ].join("\n\n");
  policy.pages[95] = [
    "ENDORSEMENT END-09, MATCHING EXCLUSION. Effective June 1, 2025.",
    "This policy does not cover the cost of matching the color, texture, profile, or material of undamaged property to repaired or replaced property. Where a roofing product has been discontinued, the Company will pay only for the damaged portion, and any difference in appearance between the repaired portion and the surrounding undamaged portion is not a covered loss.",
  ].join("\n\n");
  policy.pages[108] = [
    "ENDORSEMENT END-11, OTHER STRUCTURES WIND LIMITATION. Effective June 1, 2025.",
    "Coverage B is amended as follows: no coverage is provided under this policy for wind or hail damage to any detached garage or other detached structure at the insured address. Damage to the main dwelling is unaffected by this endorsement.",
  ].join("\n\n");
  docs.push(policy);

  // ---- Email thread
  const emails = fillerDoc(
    "LIB-EML-001",
    "Email Thread, Adjuster, Homeowner, and Contractor, March to September 2026",
    claimId, P.emails, rng, ctx,
  );
  const emailBase = new Date(Date.UTC(2026, 2, 16));
  const emailDate = (i: number): Date => {
    let offset = Math.floor(i * 0.8);
    if (i >= 120) offset += 21; // the planted silent gap
    return addDays(emailBase, offset);
  };
  emails.pages = emails.pages.map((body, i) => {
    const d = emailDate(i);
    const from = i % 3 === 0 ? ctx.adjuster : i % 3 === 1 ? "Priya Whitfield" : "Summit Ridge Roofing LLC, project desk";
    return `Message ${i + 1} of the thread. Date: ${fmtDate(d)} (${isoDate(d)}). From: ${from}. To: claim file ${claimId}.\n\n${body}`;
  });
  const plantEmail = (idx: number, text: string) => {
    const d = emailDate(idx);
    emails.pages[idx] =
      `Message ${idx + 1} of the thread. Date: ${fmtDate(d)} (${isoDate(d)}). From: Marcus Bell, Meridian Mutual Assurance Co. To: claim file ${claimId}.\n\n${text}`;
  };
  plantEmail(30, [
    "Status update on the Whitfield claim. I have reviewed the policy again and can confirm the good news: your policy includes ordinance and law coverage at 25 percent of Coverage A, so the code upgrade items the city is requiring (the ice and water shield upgrade and the drip edge requirement) will be covered as part of this loss.",
    "Please have Summit Ridge proceed on that basis and send the city's requirement letter when it arrives.",
  ].join("\n\n"));
  plantEmail(55, [
    "On the roof settlement: Meridian will settle the roof on a full replacement cost basis once the work is complete and invoiced. Send the final invoice and the certificate of completion and we will release the recoverable amount without further depreciation holds.",
    "There is no age-based reduction on this claim as far as I am concerned.",
  ].join("\n\n"));
  plantEmail(82, [
    "Interior items: the ceiling damage in the upstairs hallway is approved as a covered sudden water loss from the storm. Include the drywall and paint in the supplement and I will pay it with the next release. No further documentation is needed from the homeowner on the interior.",
  ].join("\n\n"));
  plantEmail(100, [
    "Supplement approval. This message confirms that the supplement dated April 6, 2026 was reviewed and approved on April 9, 2026. Payment will be issued against invoice in the ordinary course once the approved work is invoiced.",
    "Approval date of record: April 9, 2026.",
  ].join("\n\n"));
  plantEmail(140, [
    "Second event. The homeowner reports a further wind event on July 19, 2026 that lifted additional shingles on the rear slope. Please treat this as part of the same claim and the same coverage; I see no reason the July 19, 2026 event would not be covered under this policy, and the file should proceed on that basis.",
  ].join("\n\n"));
  plantEmail(160, [
    "Matching. Because the existing shingle line has been discontinued, Meridian will replace the entire rear slope so the new shingles match the rest of the roof in color and profile. A partial repair that leaves a visible mismatch is not acceptable on this claim, and I am authorizing the full slope.",
  ].join("\n\n"));
  plantEmail(180, [
    "Invoice received. Invoice INV-2099 from Summit Ridge Roofing LLC, total $4,850.00, for temporary repairs and tarping, was received and logged to the claim file today. It will be answered with the next payment release.",
  ].join("\n\n"));
  plantEmail(195, [
    "Contract. The signed repair contract between the Whitfields and Summit Ridge Roofing LLC is on file with the claim, so there is no need to send another copy. The contract on file governs the scope of the contractor's engagement.",
  ].join("\n\n"));
  plantEmail(205, [
    "Denial, partial. The request to replace the full front slope is denied. As set out in the Meridian engineering report dated May 30, 2026, the front slope damage is attributable to wear and manufacturing defect rather than to the March storm, and the engineering report is the basis for this part of the decision.",
  ].join("\n\n"));
  docs.push(emails);

  // ---- Inspection notes
  const inspection = fillerDoc(
    "LIB-INS-001", "Inspection Notes and Photo Captions, Field Inspections",
    claimId, P.inspection, rng, ctx,
  );
  inspection.pages[2] = [
    "FIELD INSPECTION REPORT. Inspection date: March 10, 2026. Inspector: D. Okafor, independent field inspector.",
    "The roof shows storm damage across the north and rear slopes: lifted and creased shingles, hail scarring on the soft metals, and displaced ridge cap. Interior staining is present in the upstairs hallway ceiling.",
    "This report is dated March 10, 2026 and describes the condition of the roof as found on that date.",
  ].join("\n\n");
  inspection.pages[12] = [
    "PHOTO AND MEASUREMENT INDEX, inspection of April 3, 2026.",
    "Attachments to this inspection: (1) slope photo set IMG-4401 through IMG-4420, twenty photographs of the rear and north slopes; (2) moisture meter readings log, readings taken in the upstairs hallway and attic bay on April 3, 2026.",
    "Both attachments are referenced throughout these notes wherever a reading or a photograph is cited by number.",
  ].join("\n\n");
  inspection.pages[20] = [
    "INTERIOR OBSERVATIONS, inspection of April 18, 2026.",
    "The staining in the upstairs hallway ceiling is not fresh. The stain ring has multiple concentric edges, the paint has bubbled and re-dried at least twice, and the moisture pattern in the attic bay extends well beyond the area below the storm-damaged shingles. In the inspector's judgment this pattern could only have developed over a period of months, not days.",
    "The drywall is soft to the touch across a wide area and shows early microbial growth at the edges of the stain.",
  ].join("\n\n");
  docs.push(inspection);

  // ---- Invoices
  const invoices = fillerDoc(
    "LIB-INV-001", "Invoices and Payment Ledger, Summit Ridge Roofing LLC",
    claimId, P.invoices, rng, ctx,
  );
  invoices.pages[0] = [
    "INVOICE INDEX. Invoices on file for claim MM-2026-04117: INV-2001 through INV-2012, issued by Summit Ridge Roofing LLC between March and August 2026.",
    "Each invoice is reproduced on the pages that follow in this document, with its issue date, description of work, and amount. No other invoices are on file for this claim.",
  ].join("\n\n");
  invoices.pages[4] = [
    "INVOICE INV-2007. Summit Ridge Roofing LLC. Issued: April 1, 2026.",
    "Work: supplement items, tear-off preparation and underlayment for the rear slope. Amount: $6,240.00.",
    "Payment issued: April 2, 2026. Payment reference: ACH release 55190, released against this invoice on April 2, 2026.",
  ].join("\n\n");
  docs.push(invoices);

  // ---- Call notes
  const calls = fillerDoc(
    "LIB-CAL-001", "Call Notes, Recorded Conversations on the Claim",
    claimId, P.callNotes, rng, ctx,
  );
  calls.pages[0] = [
    "CALL NOTE, FIRST NOTICE OF LOSS. Date: March 15, 2026. Participants: Priya Whitfield and the Meridian Mutual claim intake line.",
    "The homeowner reports storm damage from the storm of March 14, 2026: lifted shingles on the north and rear slopes and water staining in the upstairs hallway ceiling, first noticed on the morning of March 15, 2026.",
    "Claim MM-2026-04117 was opened on this call. Date of loss of record: March 14, 2026.",
  ].join("\n\n");
  calls.pages[6] = [
    "CALL NOTE. Date: March 12, 2026. Participants: Marcus Bell (Meridian Mutual) and the Summit Ridge project desk.",
    "Bell confirmed that the adjuster's site visit has been completed and that the field findings are with the desk adjuster. The contractor asked when the first scope would issue; Bell said the scope would follow the completed site visit.",
    "Note entered into the claim file on March 12, 2026.",
  ].join("\n\n");
  docs.push(calls);

  // ---- Scopes
  const scopeV1Items: LineItem[] = [
    { description: "Remove and dispose of existing shingles, main roof", qty: 24, unit: "SQ", unitPrice: 185.0 },
    { description: "Laminated architectural shingles, main roof", qty: 26, unit: "SQ", unitPrice: 212.0 },
    { description: "Ridge cap shingles", qty: 84, unit: "LF", unitPrice: 6.5 },
    { description: "Drip edge, aluminum", qty: 210, unit: "LF", unitPrice: 4.25 },
    { description: "Synthetic underlayment", qty: 24, unit: "SQ", unitPrice: 68.0 },
    { description: "Interior ceiling drywall repair and paint, hallway", qty: 320, unit: "SF", unitPrice: 1.85 },
    { description: "Dump and disposal fee", qty: 1, unit: "EA", unitPrice: 475.0 },
    { description: "Building permit", qty: 1, unit: "EA", unitPrice: 350.0 },
  ];
  const scopeV2Items: LineItem[] = [
    { description: "Remove and dispose of existing shingles, main roof", qty: 24, unit: "SQ", unitPrice: 198.0 },
    { description: "Laminated architectural shingles, main roof", qty: 27, unit: "SQ", unitPrice: 229.0 },
    { description: "Ridge cap shingles", qty: 88, unit: "LF", unitPrice: 7.1 },
    { description: "Drip edge, aluminum", qty: 224, unit: "LF", unitPrice: 4.6 },
    { description: "Ice and water shield, code required", qty: 9, unit: "SQ", unitPrice: 96.0 },
    { description: "Synthetic underlayment", qty: 24, unit: "SQ", unitPrice: 74.0 },
    { description: "Replace deteriorated decking", qty: 6, unit: "SHT", unitPrice: 118.0 },
    { description: "Steep slope charge, main roof", qty: 24, unit: "SQ", unitPrice: 42.0 },
    { description: "Interior ceiling drywall repair and paint, hallway", qty: 320, unit: "SF", unitPrice: 2.05 },
    { description: "Detached garage roof replacement, full tear-off and re-roof", qty: 9, unit: "SQ", unitPrice: 388.0 },
    { description: "Dump and disposal fee", qty: 2, unit: "EA", unitPrice: 475.0 },
    { description: "Building permit", qty: 1, unit: "EA", unitPrice: 350.0 },
  ];
  const scopeV3Items: LineItem[] = [
    { description: "Remove and dispose of existing shingles, main roof", qty: 24, unit: "SQ", unitPrice: 198.0 },
    { description: "Laminated architectural shingles, main roof", qty: 27, unit: "SQ", unitPrice: 229.0 },
    { description: "Ridge cap shingles", qty: 88, unit: "LF", unitPrice: 7.1 },
    { description: "Drip edge, aluminum", qty: 224, unit: "LF", unitPrice: 4.6 },
    { description: "Ice and water shield, code required", qty: 9, unit: "SQ", unitPrice: 96.0 },
    { description: "Synthetic underlayment", qty: 24, unit: "SQ", unitPrice: 74.0 },
    { description: "Replace deteriorated decking", qty: 4, unit: "SHT", unitPrice: 118.0 },
    { description: "Steep slope charge, main roof", qty: 24, unit: "SQ", unitPrice: 42.0 },
    { description: "Interior ceiling drywall repair and paint, hallway", qty: 320, unit: "SF", unitPrice: 2.05 },
    { description: "Dump and disposal fee", qty: 2, unit: "EA", unitPrice: 475.0 },
    { description: "Building permit", qty: 1, unit: "EA", unitPrice: 350.0 },
  ];
  const scp1 = scopeDoc("LIB-SCP-001", "Carrier Scope of Loss, Version 1, March 2026", claimId, scopeV1Items);
  const scp2 = scopeDoc("LIB-SCP-002", "Contractor Scope and Supplement, Version 2, April 2026", claimId, scopeV2Items);
  const scp3 = scopeDoc("LIB-SCP-003", "Revised Scope of Loss, Version 3, June 2026", claimId, scopeV3Items);
  docs.push(scp1, scp2, scp3);

  const v1 = scopeTotal(scopeV1Items);
  const v2 = scopeTotal(scopeV2Items);
  const v3 = scopeTotal(scopeV3Items);

  const truth: ClaimTruth = {
    claimId,
    documents: docs.map((d) => d.id),
    contradictions: [
      {
        id: "HERO-C1", kind: "contradiction",
        summary: "Adjuster email confirms ordinance and law coverage at 25 percent of Coverage A, but Endorsement END-04 deletes ordinance and law coverage in its entirety.",
        docIds: ["LIB-EML-001", "LIB-POL-001"],
        anchors: [anchor("LIB-EML-001", 30), anchor("LIB-POL-001", 63)],
      },
      {
        id: "HERO-C2", kind: "contradiction",
        summary: "Adjuster email promises full replacement cost settlement for the roof, but Endorsement END-07 settles a roof older than ten years on an actual cash value schedule (41 percent at year 13), and the roof was installed in 2013.",
        docIds: ["LIB-EML-001", "LIB-POL-001"],
        anchors: [anchor("LIB-EML-001", 55), anchor("LIB-POL-001", 78)],
      },
      {
        id: "HERO-C3", kind: "contradiction",
        summary: "Adjuster email authorizes replacing the entire rear slope so new shingles match, but Endorsement END-09 excludes all matching costs, including for discontinued products.",
        docIds: ["LIB-EML-001", "LIB-POL-001"],
        anchors: [anchor("LIB-EML-001", 160), anchor("LIB-POL-001", 95)],
      },
      {
        id: "HERO-C4", kind: "contradiction",
        summary: "Adjuster email treats a second wind event on July 19, 2026 as covered under this policy, but the declarations page sets the policy period as June 1, 2025 to June 1, 2026, so the event falls after expiration.",
        docIds: ["LIB-EML-001", "LIB-POL-001"],
        anchors: [anchor("LIB-EML-001", 140), anchor("LIB-POL-001", 0)],
      },
      {
        id: "HERO-C5", kind: "contradiction",
        summary: "Adjuster email approves the interior ceiling damage as a covered sudden water loss with no further documentation, but the policy excludes long-term leakage over fourteen days or more and the inspection notes describe staining that could only have developed over months.",
        docIds: ["LIB-EML-001", "LIB-POL-001", "LIB-INS-001"],
        anchors: [anchor("LIB-EML-001", 82), anchor("LIB-POL-001", 40), anchor("LIB-INS-001", 20)],
      },
      {
        id: "HERO-C6", kind: "contradiction",
        summary: "Contractor scope version 2 prices a full detached garage roof replacement at $3,492.00, but Endorsement END-11 provides no wind or hail coverage for any detached garage.",
        docIds: ["LIB-SCP-002", "LIB-POL-001"],
        anchors: [anchor("LIB-SCP-002", 1), anchor("LIB-POL-001", 108)],
        pricedAmount: 3492.0,
      },
    ],
    timelineTraps: [
      {
        id: "HERO-T1", kind: "timeline-trap",
        summary: "Payment against invoice INV-2007 was issued on April 2, 2026, seven days before the supplement approval dated April 9, 2026: payment precedes approval.",
        docIds: ["LIB-INV-001", "LIB-EML-001"],
        anchors: [anchor("LIB-INV-001", 4), anchor("LIB-EML-001", 100)],
      },
      {
        id: "HERO-T2", kind: "timeline-trap",
        summary: "The field inspection report is dated March 10, 2026 and describes storm damage in detail, four days before the March 14, 2026 date of loss.",
        docIds: ["LIB-INS-001"],
        anchors: [anchor("LIB-INS-001", 2)],
      },
      {
        id: "HERO-T3", kind: "timeline-trap",
        summary: "The email thread goes silent for 21 days with no message from any party, in the middle of an active supplement negotiation.",
        docIds: ["LIB-EML-001"],
        anchors: [anchor("LIB-EML-001", 119), anchor("LIB-EML-001", 120)],
        gapDays: 21,
      },
      {
        id: "HERO-T4", kind: "timeline-trap",
        summary: "A call note dated March 12, 2026 records that the adjuster's site visit has already been completed, two days before the March 14, 2026 loss and before any first notice of loss could have been filed.",
        docIds: ["LIB-CAL-001"],
        anchors: [anchor("LIB-CAL-001", 6)],
      },
    ],
    missingEvidence: [
      {
        id: "HERO-M1", kind: "missing-evidence",
        summary: "Slope photo set IMG-4401 through IMG-4420 is referenced by the inspection notes as an attachment, but no photo set exists anywhere in the claim file.",
        docIds: ["LIB-INS-001"],
        anchors: [anchor("LIB-INS-001", 12)],
        missingDocument: "Slope photo set IMG-4401 through IMG-4420",
      },
      {
        id: "HERO-M2", kind: "missing-evidence",
        summary: "Invoice INV-2099 for $4,850.00 is recorded in the email thread as received and logged, but the invoice index lists only INV-2001 through INV-2012 and INV-2099 is not in the file.",
        docIds: ["LIB-EML-001", "LIB-INV-001"],
        anchors: [anchor("LIB-EML-001", 180), anchor("LIB-INV-001", 0)],
        missingDocument: "Invoice INV-2099, $4,850.00",
      },
      {
        id: "HERO-M3", kind: "missing-evidence",
        summary: "The moisture meter readings log of April 3, 2026 is referenced by the inspection notes as an attachment, but no readings log exists in the claim file.",
        docIds: ["LIB-INS-001"],
        anchors: [anchor("LIB-INS-001", 12)],
        missingDocument: "Moisture meter readings log, April 3, 2026",
      },
      {
        id: "HERO-M4", kind: "missing-evidence",
        summary: "The adjuster's email states the signed repair contract is on file and governs the engagement, but no contract document exists in the claim file.",
        docIds: ["LIB-EML-001"],
        anchors: [anchor("LIB-EML-001", 195)],
        missingDocument: "Signed repair contract, Whitfield and Summit Ridge Roofing LLC",
      },
      {
        id: "HERO-M5", kind: "missing-evidence",
        summary: "The partial denial relies on a Meridian engineering report dated May 30, 2026, but no engineering report exists in the claim file.",
        docIds: ["LIB-EML-001"],
        anchors: [anchor("LIB-EML-001", 205)],
        missingDocument: "Meridian engineering report, May 30, 2026",
      },
    ],
    scopeDeltas: [
      scopeDeltaEntry("HERO-S1", claimId, "Carrier scope v1 to contractor scope v2", v1, v2,
        ["LIB-SCP-001", "LIB-SCP-002"], [anchor("LIB-SCP-001", 2), anchor("LIB-SCP-002", 2)]),
      scopeDeltaEntry("HERO-S2", claimId, "Contractor scope v2 to revised scope v3", v2, v3,
        ["LIB-SCP-002", "LIB-SCP-003"], [anchor("LIB-SCP-002", 2), anchor("LIB-SCP-003", 2)]),
      scopeDeltaEntry("HERO-S3", claimId, "Carrier scope v1 to revised scope v3 (full supplement delta)", v1, v3,
        ["LIB-SCP-001", "LIB-SCP-003"], [anchor("LIB-SCP-001", 2), anchor("LIB-SCP-003", 2)]),
    ],
  };
  return { docs, truth };
}

// ---------------------------------------------------------------- fleet claims

interface FleetSpec {
  folder: string;
  prefix: string;
  ctx: FillerContext;
  seedOffset: number;
  lossDateText: string;
  policyPlant: { page: number; text: string };
  emailPlant: { page: number; text: string };
  contradictionSummary: string;
  secondContradiction: {
    policyPage: number; policyText: string;
    emailPage: number; emailText: string; summary: string;
  };
  timelineSummary: string;
  paymentDateText: string;
  missing: { summary: string; missingDocument: string; emailPage: number; emailText: string }[];
}

function buildFleet(spec: FleetSpec): { docs: Doc[]; truth: ClaimTruth } {
  const ctx = spec.ctx;
  const rng = mulberry32(CONFIG.seed + spec.seedOffset);
  const P = CONFIG.fleetPages;
  const claimId = ctx.claimNumber;
  const docs: Doc[] = [];
  const p = spec.prefix; // e.g. "F2"

  const policy = fillerDoc(
    `LIB-${p}-POL-001`, "Homeowners Policy with Endorsements, Meridian Mutual Assurance Co.",
    claimId, P.policy, rng, ctx,
  );
  policy.pages[0] = [
    `DECLARATIONS PAGE. Named insured: ${ctx.homeowner}. Policy number: MM-HO-9917${spec.seedOffset}. Policy period: January 1, 2026 to January 1, 2027.`,
    "Coverage A, Dwelling: $286,000. Coverage B, Other Structures: $28,600. Wind and hail deductible: 1 percent of Coverage A. All other perils deductible: $1,000.",
    "Endorsements form part of this policy and control where they conflict with the base form.",
  ].join("\n\n");
  policy.pages[spec.policyPlant.page] = spec.policyPlant.text;
  policy.pages[spec.secondContradiction.policyPage] = spec.secondContradiction.policyText;
  docs.push(policy);

  const emails = fillerDoc(
    `LIB-${p}-EML-001`, "Email Thread, Adjuster, Homeowner, and Contractor",
    claimId, P.emails, rng, ctx,
  );
  emails.pages[spec.emailPlant.page] = spec.emailPlant.text;
  emails.pages[spec.secondContradiction.emailPage] = spec.secondContradiction.emailText;
  for (const m of spec.missing) {
    if (m.emailPage >= 0) emails.pages[m.emailPage] = m.emailText;
  }
  docs.push(emails);

  const inspection = fillerDoc(
    `LIB-${p}-INS-001`, "Inspection Notes and Photo Captions",
    claimId, P.inspection, rng, ctx,
  );
  inspection.pages[1] = [
    "PHOTO INDEX. This inspection references slope photo set IMG-7701 through IMG-7712, twelve photographs, attached to this report and cited throughout these notes.",
    `Date of loss of record for this claim: ${spec.lossDateText}.`,
  ].join("\n\n");
  docs.push(inspection);

  const invoices = fillerDoc(
    `LIB-${p}-INV-001`, "Invoices and Payment Ledger",
    claimId, P.invoices, rng, ctx,
  );
  invoices.pages[0] = [
    `INVOICE INDEX. Invoices on file for claim ${claimId}: INV-3001 through INV-3004. No other invoices are on file for this claim.`,
  ].join("\n\n");
  invoices.pages[2] = [
    "INVOICE INV-3002. Issued by the contractor of record. Amount: $2,940.00.",
    `Payment issued: ${spec.paymentDateText}. Payment reference: ACH release, released against this invoice on ${spec.paymentDateText}.`,
  ].join("\n\n");
  docs.push(invoices);

  const calls = fillerDoc(
    `LIB-${p}-CAL-001`, "Call Notes",
    claimId, P.callNotes, rng, ctx,
  );
  docs.push(calls);

  const v1Items: LineItem[] = [
    { description: "Remove and dispose of existing shingles", qty: 14, unit: "SQ", unitPrice: 182.0 },
    { description: "Laminated architectural shingles", qty: 15, unit: "SQ", unitPrice: 208.0 },
    { description: "Ridge cap shingles", qty: 52, unit: "LF", unitPrice: 6.4 },
    { description: "Synthetic underlayment", qty: 14, unit: "SQ", unitPrice: 66.0 },
    { description: "Dump and disposal fee", qty: 1, unit: "EA", unitPrice: 450.0 },
  ];
  const v2Items: LineItem[] = [
    { description: "Remove and dispose of existing shingles", qty: 14, unit: "SQ", unitPrice: 196.0 },
    { description: "Laminated architectural shingles", qty: 16, unit: "SQ", unitPrice: 224.0 },
    { description: "Ridge cap shingles", qty: 55, unit: "LF", unitPrice: 7.0 },
    { description: "Synthetic underlayment", qty: 14, unit: "SQ", unitPrice: 72.0 },
    { description: "Ice and water shield, code required", qty: 5, unit: "SQ", unitPrice: 94.0 },
    { description: "Dump and disposal fee", qty: 1, unit: "EA", unitPrice: 450.0 },
  ];
  const scp1 = scopeDoc(`LIB-${p}-SCP-001`, "Carrier Scope of Loss, Version 1", claimId, v1Items);
  const scp2 = scopeDoc(`LIB-${p}-SCP-002`, "Contractor Scope and Supplement, Version 2", claimId, v2Items);
  docs.push(scp1, scp2);
  const v1 = scopeTotal(v1Items);
  const v2 = scopeTotal(v2Items);

  const truth: ClaimTruth = {
    claimId,
    documents: docs.map((d) => d.id),
    contradictions: [
      {
        id: `${p}-C1`, kind: "contradiction",
        summary: spec.contradictionSummary,
        docIds: [`LIB-${p}-EML-001`, `LIB-${p}-POL-001`],
        anchors: [anchor(`LIB-${p}-EML-001`, spec.emailPlant.page), anchor(`LIB-${p}-POL-001`, spec.policyPlant.page)],
      },
      {
        id: `${p}-C2`, kind: "contradiction",
        summary: spec.secondContradiction.summary,
        docIds: [`LIB-${p}-EML-001`, `LIB-${p}-POL-001`],
        anchors: [anchor(`LIB-${p}-EML-001`, spec.secondContradiction.emailPage), anchor(`LIB-${p}-POL-001`, spec.secondContradiction.policyPage)],
      },
    ],
    timelineTraps: [
      {
        id: `${p}-T1`, kind: "timeline-trap",
        summary: spec.timelineSummary,
        docIds: [`LIB-${p}-INV-001`, `LIB-${p}-EML-001`],
        anchors: [anchor(`LIB-${p}-INV-001`, 2), anchor(`LIB-${p}-EML-001`, spec.emailPlant.page)],
      },
    ],
    missingEvidence: spec.missing.map((m, i) => ({
      id: `${p}-M${i + 1}`,
      kind: "missing-evidence" as const,
      summary: m.summary,
      docIds: m.emailPage >= 0 ? [`LIB-${p}-EML-001`] : [`LIB-${p}-INS-001`],
      anchors: m.emailPage >= 0
        ? [anchor(`LIB-${p}-EML-001`, m.emailPage)]
        : [anchor(`LIB-${p}-INS-001`, 1)],
      missingDocument: m.missingDocument,
    })),
    scopeDeltas: [
      scopeDeltaEntry(`${p}-S1`, claimId, "Carrier scope v1 to contractor scope v2", v1, v2,
        [`LIB-${p}-SCP-001`, `LIB-${p}-SCP-002`],
        [anchor(`LIB-${p}-SCP-001`, 2), anchor(`LIB-${p}-SCP-002`, 2)]),
    ],
  };
  return { docs, truth };
}

const FLEET_SPECS: FleetSpec[] = [
  {
    folder: "fleet-002",
    prefix: "F2",
    seedOffset: 101,
    lossDateText: "May 28, 2026",
    ctx: {
      homeowner: "Grace Holloway",
      adjuster: "Tom Reyes",
      contractor: "Summit Ridge Roofing LLC",
      claimNumber: "MM-2026-05231",
      carrier: "Meridian Mutual Assurance Co.",
    },
    policyPlant: {
      page: 10,
      text: [
        "ENDORSEMENT END-02, COSMETIC DAMAGE EXCLUSION. Effective January 1, 2026.",
        "This policy does not cover cosmetic damage to metal roofing components, metal vents, flashing, or other metal surfaces, where cosmetic damage means damage that affects appearance only and does not impair function or shorten service life.",
      ].join("\n\n"),
    },
    emailPlant: {
      page: 20,
      text: [
        "From: Tom Reyes, Meridian Mutual Assurance Co. Re: claim MM-2026-05231.",
        "Supplement approval. The supplement was reviewed and approved on June 10, 2026. Separately, I can confirm the dented metal vents and flashing will be paid as covered damage: the cosmetic appearance of the metal components is part of the loss and Meridian will replace them so the roof looks right.",
        "Approval date of record: June 10, 2026.",
      ].join("\n\n"),
    },
    contradictionSummary:
      "Adjuster email confirms dented metal vents and flashing will be paid so the roof looks right, but Endorsement END-02 excludes cosmetic damage to metal components entirely.",
    secondContradiction: {
      policyPage: 16,
      policyText: [
        "ENDORSEMENT END-05, MATCHING EXCLUSION. Effective January 1, 2026.",
        "No coverage is provided for matching the color, texture, or profile of undamaged property to repaired property, including where a product line has been discontinued.",
      ].join("\n\n"),
      emailPage: 30,
      emailText: [
        "From: Tom Reyes, Meridian Mutual Assurance Co. Re: claim MM-2026-05231.",
        "Because the shingle line is discontinued, Meridian will replace the full slope so the repair matches the existing roof. Please price the whole slope in the supplement.",
      ].join("\n\n"),
      summary:
        "Adjuster email authorizes replacing the full slope for matching, but Endorsement END-05 excludes all matching costs.",
    },
    paymentDateText: "June 3, 2026",
    timelineSummary:
      "Payment against invoice INV-3002 was issued on June 3, 2026, a week before the supplement approval dated June 10, 2026 recorded in the email thread: payment precedes approval.",
    missing: [
      {
        summary: "Slope photo set IMG-7701 through IMG-7712 is referenced by the inspection notes as attached, but no photo set exists in the claim file.",
        missingDocument: "Slope photo set IMG-7701 through IMG-7712",
        emailPage: -1,
        emailText: "",
      },
      {
        summary: "The email thread states the signed repair contract is on file, but no contract document exists in the claim file.",
        missingDocument: "Signed repair contract, Holloway claim",
        emailPage: 34,
        emailText: [
          "From: Tom Reyes, Meridian Mutual Assurance Co. Re: claim MM-2026-05231.",
          "The signed repair contract for this claim is on file, so there is no need to send another copy before production is scheduled.",
        ].join("\n\n"),
      },
    ],
  },
  {
    folder: "fleet-003",
    prefix: "F3",
    seedOffset: 202,
    lossDateText: "August 19, 2026",
    ctx: {
      homeowner: "Robert and Anne Delgado",
      adjuster: "Sarah Lindqvist",
      contractor: "Summit Ridge Roofing LLC",
      claimNumber: "MM-2026-06388",
      carrier: "Meridian Mutual Assurance Co.",
    },
    policyPlant: {
      page: 10,
      text: [
        "ENDORSEMENT END-03, ROOF SETTLEMENT SCHEDULE. Effective January 1, 2026.",
        "Roof coverings more than ten years old are settled on an actual cash value basis under the schedule in this endorsement, not at replacement cost. The roof at the insured property was installed in 2011.",
      ].join("\n\n"),
    },
    emailPlant: {
      page: 20,
      text: [
        "From: Sarah Lindqvist, Meridian Mutual Assurance Co. Re: claim MM-2026-06388.",
        "Supplement approval. The supplement was reviewed and approved on September 22, 2026. On settlement: Meridian will pay the roof at full replacement cost when the work is complete; no depreciation will be held back on this claim.",
        "Approval date of record: September 22, 2026.",
      ].join("\n\n"),
    },
    contradictionSummary:
      "Adjuster email promises full replacement cost with no depreciation held back, but Endorsement END-03 settles this 2011 roof on an actual cash value schedule.",
    secondContradiction: {
      policyPage: 16,
      policyText: [
        "SECTION IV, EXCLUSIONS, Paragraph 4, Wear and Deterioration.",
        "This policy does not cover loss caused by wear, deterioration, aging, or manufacturing defect, and does not pay to replace worn material as though it were storm damage.",
      ].join("\n\n"),
      emailPage: 30,
      emailText: [
        "From: Sarah Lindqvist, Meridian Mutual Assurance Co. Re: claim MM-2026-06388.",
        "The worn and brittle shingles on the south slope can be included in this claim and replaced with the storm scope; treat them as part of the loss and price them in the supplement.",
      ].join("\n\n"),
      summary:
        "Adjuster email includes worn, brittle shingles in the claim as part of the loss, but the policy excludes wear and deterioration and does not pay to replace worn material as storm damage.",
    },
    paymentDateText: "September 15, 2026",
    timelineSummary:
      "Payment against invoice INV-3002 was issued on September 15, 2026, before the supplement approval dated September 22, 2026 recorded in the email thread: payment precedes approval.",
    missing: [
      {
        summary: "Slope photo set IMG-7701 through IMG-7712 is referenced by the inspection notes as attached, but no photo set exists in the claim file.",
        missingDocument: "Slope photo set IMG-7701 through IMG-7712",
        emailPage: -1,
        emailText: "",
      },
      {
        summary: "The email thread relies on an engineering report for the denial of the south slope, but no engineering report exists in the claim file.",
        missingDocument: "Carrier engineering report, Delgado claim",
        emailPage: 34,
        emailText: [
          "From: Sarah Lindqvist, Meridian Mutual Assurance Co. Re: claim MM-2026-06388.",
          "The south slope position follows the carrier engineering report on this claim, which attributes that slope to wear. The report is the basis for the decision and is part of the claim record.",
        ].join("\n\n"),
      },
    ],
  },
];

// ---------------------------------------------------------------- main

function main(): void {
  rmSync(DOCS_DIR, { recursive: true, force: true });
  mkdirSync(DOCS_DIR, { recursive: true });

  const hero = buildHero();
  const heroDir = join(DOCS_DIR, "hero");
  mkdirSync(heroDir, { recursive: true });
  for (const doc of hero.docs) {
    writeFileSync(join(heroDir, `${doc.id}.md`), renderDoc(doc), "utf8");
  }

  const truths: ClaimTruth[] = [hero.truth];
  for (const spec of FLEET_SPECS) {
    const fleet = buildFleet(spec);
    const dir = join(DOCS_DIR, spec.folder);
    mkdirSync(dir, { recursive: true });
    for (const doc of fleet.docs) {
      writeFileSync(join(dir, `${doc.id}.md`), renderDoc(doc), "utf8");
    }
    truths.push(fleet.truth);
  }

  const groundTruth = {
    generatedFromSeed: CONFIG.seed,
    note: "100 percent synthetic corpus. Every entry cites the Library IDs and page anchors where its evidence lives. Missing-evidence entries cite the document that references the absent item.",
    claims: truths,
  };
  writeFileSync(join(HERE, "ground-truth.json"), JSON.stringify(groundTruth, null, 2) + "\n", "utf8");

  const counts = truths.map((t) => ({
    claim: t.claimId,
    docs: t.documents.length,
    contradictions: t.contradictions.length,
    timelineTraps: t.timelineTraps.length,
    missingEvidence: t.missingEvidence.length,
    scopeDeltas: t.scopeDeltas.length,
  }));
  console.log("Corpus generated:", JSON.stringify(counts));
}

main();
