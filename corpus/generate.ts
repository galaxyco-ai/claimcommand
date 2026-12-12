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
  kind: "contradiction" | "timeline-trap" | "missing-evidence" | "scope-delta" | "carrier-correct";
  summary: string;
  docIds: string[];
  anchors: string[];
  [extra: string]: unknown;
}

export interface ClaimTruth {
  claimId: string;
  documents: string[];
  contradictions: GroundTruthEntry[];
  timelineTraps: GroundTruthEntry[];
  missingEvidence: GroundTruthEntry[];
  scopeDeltas: GroundTruthEntry[];
  carrierCorrect: GroundTruthEntry[];
}

export interface Doc {
  id: string;
  title: string;
  claimId: string;
  pages: string[];
}

export function anchor(docId: string, pageIndex: number): string {
  return `${docId}-p${pageIndex + 1}`;
}

export function renderDoc(doc: Doc): string {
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

export function fillerDoc(
  id: string, title: string, claimId: string, pageCount: number,
  rng: () => number, ctx: FillerContext,
): Doc {
  const pages: string[] = [];
  for (let i = 0; i < pageCount; i++) {
    pages.push(fillerPage(rng, ctx, `${claimId}-${String(i + 1).padStart(4, "0")}`));
  }
  return { id, title, claimId, pages };
}

// ---------------------------------------------------------------- scopes

export interface LineItem {
  code: string; // Xactimate category + selector, e.g. "RFG 300"
  description: string;
  qty: number;
  unit: string;
  unitPrice: number;
  deprPct: number; // line depreciation withheld, as a fraction of line RCV
  area: string; // sketch area: "Main Roof", "Garage", "Interior", "General"
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function lineRcv(it: LineItem): number {
  return round2(it.qty * it.unitPrice);
}

export function lineDepr(it: LineItem): number {
  return round2(lineRcv(it) * it.deprPct);
}

export function scopeTotal(items: LineItem[]): number {
  const raw = items.reduce((sum, it) => sum + it.qty * it.unitPrice, 0);
  return Math.round(raw * 100) / 100;
}

export function money(n: number): string {
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Xactimate summary math, shared by the scope documents and the carrier
// settlement letters so the two always agree to the cent. Material sales
// tax is computed at a stated effective rate on the line item total (the
// materials portion per the price list). O&P, when applied, is 10 percent
// overhead plus 10 percent profit, each on the subtotal, not compounded.
export const TAX_RATE = 0.0425;

export interface SummaryOptions {
  opApplied: boolean;
  deductible: number;
}

export interface ScopeSummary {
  lineItemTotal: number;
  tax: number;
  subtotal: number;
  overhead: number;
  profit: number;
  rcv: number;
  depreciation: number;
  acv: number;
  deductible: number;
  netClaim: number;
}

export function computeSummary(items: LineItem[], opts: SummaryOptions): ScopeSummary {
  const lineItemTotal = scopeTotal(items);
  const tax = round2(lineItemTotal * TAX_RATE);
  const subtotal = round2(lineItemTotal + tax);
  const overhead = opts.opApplied ? round2(subtotal * 0.1) : 0;
  const profit = opts.opApplied ? round2(subtotal * 0.1) : 0;
  const rcv = round2(subtotal + overhead + profit);
  const depreciation = round2(items.reduce((s, it) => s + lineDepr(it), 0));
  const acv = round2(rcv - depreciation);
  const netClaim = round2(acv - opts.deductible);
  return { lineItemTotal, tax, subtotal, overhead, profit, rcv, depreciation, acv, deductible: opts.deductible, netClaim };
}

export interface ScopeMeta {
  insured: string;
  policyNumber: string;
  dol: string;
  inspected: string;
  estimator: string;
  priceList: string;
  sketchNote: string;
  opNote: string;
  deductibleNote: string;
}

const SCOPE_HEADER =
  "| Code | Description | Qty | Unit | Unit price | RCV | Depreciation | ACV |\n|---|---|---|---|---|---|---|---|";

function renderRow(it: LineItem): string {
  const rcv = lineRcv(it);
  const depr = lineDepr(it);
  return `| ${it.code} | ${it.description} | ${it.qty} | ${it.unit} | $${money(it.unitPrice)} | $${money(rcv)} | $${money(depr)} | $${money(round2(rcv - depr))} |`;
}

function renderItems(slice: LineItem[]): string {
  const out: string[] = [];
  let lastArea = "";
  for (const it of slice) {
    if (it.area !== lastArea) {
      out.push(`| ${it.area} | | | | | | | |`);
      lastArea = it.area;
    }
    out.push(renderRow(it));
  }
  return out.join("\n");
}

export function scopeDoc(
  id: string, title: string, claimId: string, items: LineItem[],
  meta: ScopeMeta, sumOpts: SummaryOptions,
): Doc {
  const s = computeSummary(items, sumOpts);
  const opLine = sumOpts.opApplied
    ? `Overhead (10 percent): $${money(s.overhead)}. Profit (10 percent): $${money(s.profit)}. ${meta.opNote}`
    : `Overhead (10 percent): $0.00. Profit (10 percent): $0.00. ${meta.opNote}`;
  // Pagination, as issued: page 1 carries the estimate header and the
  // first rows; continuation pages repeat the estimate header line and
  // carry at most 7 rows; sketch notes and the summary close the
  // document on their own pages. Page bodies stay compact, the way the
  // issued estimate is actually paginated.
  const pages: string[] = [
    [
      `ESTIMATE OF RECORD. ${title}.`,
      `Insured: ${meta.insured}. Claim number: ${claimId}. Policy number: ${meta.policyNumber}. Date of loss: ${meta.dol}. Date inspected: ${meta.inspected}. Estimator: ${meta.estimator}. Price List: ${meta.priceList}. Tax jurisdiction: Cedar Falls, OK (synthetic).`,
      "Line items, first section:",
      SCOPE_HEADER,
      renderItems(items.slice(0, 4)),
    ].join("\n\n"),
  ];
  for (let i = 4; i < items.length; i += 7) {
    pages.push(
      [
        `Estimate of record, ${title}, continued. Line items:`,
        SCOPE_HEADER,
        renderItems(items.slice(i, i + 7)),
      ].join("\n\n"),
    );
  }
  pages.push(
    [
      `Estimate of record, ${title}, sketch notes.`,
      `Sketch notes: ${meta.sketchNote}`,
    ].join("\n\n"),
    [
      `Estimate of record, ${title}, summary.`,
      `Line Item Total: $${money(s.lineItemTotal)}`,
      `Material Sales Tax: $${money(s.tax)}`,
      `Subtotal: $${money(s.subtotal)}`,
      opLine,
      `Replacement Cost Value (RCV): $${money(s.rcv)}`,
      `Less Depreciation: $${money(s.depreciation)} (recoverable $${money(s.depreciation)}; nonrecoverable $0.00)`,
      `Actual Cash Value (ACV): $${money(s.acv)}`,
      `Less Deductible: $${money(s.deductible)}. ${meta.deductibleNote}`,
      `Net Claim: $${money(s.netClaim)}`,
      "This estimate supersedes earlier versions of the same estimate where the two conflict, and it is the estimate of record until a later version is issued.",
    ].join("\n\n"),
  );
  return { id, title, claimId, pages };
}

export function scopeDeltaEntry(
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

// Line-level delta: one named line item tracked across two scope versions.
// Carries lineDescription so verifiers recompute the line, not the doc total.
export function lineDeltaEntry(
  id: string, claimId: string, label: string, lineDescription: string,
  fromTotal: number, toTotal: number, docIds: string[], anchors: string[],
): GroundTruthEntry {
  const entry = scopeDeltaEntry(id, claimId, label, fromTotal, toTotal, docIds, anchors);
  entry.summary = `${label}: the line "${lineDescription}" moves from $${money(fromTotal)} to $${money(toTotal)}.`;
  entry.lineDescription = lineDescription;
  return entry;
}

export function lineTotalOf(items: LineItem[], description: string): number {
  const it = items.find((i) => i.description === description);
  return it ? Math.round(it.qty * it.unitPrice * 100) / 100 : 0;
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
    "ENDORSEMENT END-04, ORDINANCE OR LAW COVERAGE DELETED (Ordinance or Law Deletion Endorsement, form MM-OL-DEL). Effective June 1, 2025.",
    "This endorsement changes the policy. The Ordinance or Law coverage granted in the base form is deleted in its entirety. No coverage is provided for any increase in cost, demolition cost, or loss of value arising from the enforcement of any ordinance, law, building code, or regulation, including any requirement to bring undamaged portions of the structure into compliance with a current code.",
    "Where any other document in this claim file represents that ordinance or law coverage applies, this endorsement controls.",
  ].join("\n\n");
  policy.pages[78] = [
    "ENDORSEMENT END-07, ROOF SURFACE PAYMENT SCHEDULE ENDORSEMENT (form MM-RPS-07). Effective June 1, 2025.",
    "For any roof covering more than ten (10) years old at the date of loss, settlement for roof damage is on an actual cash value basis according to the schedule in this endorsement, and not on a replacement cost basis. The roof at the insured property was installed in 2013 and is therefore settled under this schedule.",
    "Schedule excerpt: shingles, year 13 of service life, payable percentage of replacement cost: 41 percent, less the applicable deductible.",
  ].join("\n\n");
  policy.pages[95] = [
    "ENDORSEMENT END-09, MATCHING EXCLUSION ENDORSEMENT (form MM-MEX-09). Effective June 1, 2025.",
    "This policy does not cover the cost of matching the color, texture, profile, or material of undamaged property to repaired or replaced property. Where a roofing product has been discontinued, the Company will pay only for the damaged portion, and any difference in appearance between the repaired portion and the surrounding undamaged portion is not a covered loss.",
  ].join("\n\n");
  policy.pages[108] = [
    "ENDORSEMENT END-11, OTHER STRUCTURES WIND LIMITATION. Effective June 1, 2025.",
    "Coverage B is amended as follows: no coverage is provided under this policy for wind or hail damage to any detached garage or other detached structure at the insured address. Damage to the main dwelling is unaffected by this endorsement.",
  ].join("\n\n");
  policy.pages[150] = [
    "ENDORSEMENT END-13, PERSONAL PROPERTY SETTLEMENT. Effective June 1, 2025.",
    "Coverage C, Personal Property, is settled on an actual cash value basis in all cases under this policy. No replacement cost benefit applies to personal property, regardless of any holdback or recoverable depreciation language elsewhere in the base form.",
  ].join("\n\n");
  policy.pages[170] = [
    "SECTION II, SPECIAL LIMITS, continued. Paragraph 12, Debris Removal.",
    "The most the Company will pay for the removal of debris of covered property, including fallen trees and tree debris, is $500 for any one tree and $1,000 in total for any one occurrence, regardless of the number of trees, the volume of debris, or the cost charged by any contractor.",
  ].join("\n\n");
  policy.pages[185] = [
    "SECTION V, CONDITIONS, continued. Paragraph 3, Deductible Per Occurrence.",
    "The applicable deductible applies separately to each occurrence. A later event that is a separate occurrence carries its own deductible, and no deductible satisfied for an earlier occurrence is credited against a later occurrence, whether or not the two events are adjusted in the same claim file.",
  ].join("\n\n");
  policy.pages[200] = [
    "SECTION V, CONDITIONS, continued. Paragraph 11, Mortgage Clause.",
    "If a mortgagee is named in the declarations, any loss draft or payment under Coverage A in excess of $10,000 will be issued jointly to the named insured and the mortgagee, First Plains Bank, and not to the named insured alone. The mortgagee may require inspection of the completed repairs before endorsing any draft.",
  ].join("\n\n");
  policy.pages[215] = [
    "ENDORSEMENT END-15, FUNGI AND MICROBIAL GROWTH SUBLIMIT. Effective June 1, 2025.",
    "The most the Company will pay for loss caused by or resulting in fungi, microbial growth, mold, or wet or dry rot, including any remediation, testing, or tear-out performed because of such growth, is $10,000 in total for any one occurrence. Amounts above that sublimit are not covered, whether or not the underlying water loss is covered.",
  ].join("\n\n");
  policy.pages[230] = [
    "SECTION IV, EXCLUSIONS, continued. Paragraph 14, Vacancy and Unoccupancy.",
    "If the dwelling is unoccupied or vacant for more than sixty (60) consecutive days, coverage for loss caused by water, including water damage to the interior of the dwelling, is suspended from the sixty-first day until the dwelling is again occupied as a residence. This suspension applies whether or not the unoccupancy was voluntary and whether or not repairs were contemplated during the absence.",
  ].join("\n\n");
  policy.pages[245] = [
    "ENDORSEMENT END-18, MANAGED REPAIR PROGRAM. Effective June 1, 2025.",
    "At the Company's election, repairs to covered property will be performed through the Company's managed repair network at the network price for the agreed scope. If the insured declines network repair and engages a contractor of the insured's own choice, settlement is limited to the network price for the same scope, and any amount the insured's contractor charges above the network price is not covered.",
  ].join("\n\n");
  policy.pages[260] = [
    "SECTION V, CONDITIONS, continued. Paragraph 17, Loss Settlement, Notice of Intent and Completion Documents.",
    "If the insured intends to claim replacement cost benefits for any part of a loss, the insured must notify the Company of that intent within 180 days after the date of loss. Notice given after the 180th day does not satisfy this condition, and the Company has no obligation to pay any amount that would not be payable under actual cash value settlement for that part of the loss.",
    "Recoverable depreciation withheld on any settlement will be released only when the repairs for that part of the loss are actually completed and the completion documents (final invoice, certificate of completion, and completion photographs) have been received by the Company. This paragraph states the whole of the notice and completion conditions; no other paragraph of this policy extends, waives, or excuses them.",
  ].join("\n\n");
  policy.pages[290] = [
    "ENDORSEMENT END-21, COSMETIC DAMAGE EXCLUSION - ROOF SURFACING (form MM-COS-21). Effective June 1, 2025.",
    "This policy does not cover cosmetic damage to roof surfacing caused by wind or hail. Cosmetic damage means damage that affects appearance only and does not impair the function, service life, or water-shedding ability of the roof surfacing. Damage that fractures the shingle mat, displaces granules into the mat, or otherwise impairs function is not cosmetic damage within the meaning of this endorsement.",
  ].join("\n\n");
  docs.push(policy);

  // ---- Email thread
  const emails = fillerDoc(
    "LIB-EML-001",
    "Email Thread, Adjuster, Homeowner, Contractor, and Carrier Support, March 2026 to October 2027",
    claimId, P.emails, rng, ctx,
  );
  const emailBase = new Date(Date.UTC(2026, 2, 16));
  const emailDate = (i: number): Date => {
    let offset = Math.floor(i * 0.8);
    if (i >= 120) offset += 21; // the first planted silent gap
    if (i >= 520) offset += 18; // the second planted silent gap
    return addDays(emailBase, offset);
  };
  const SENDERS = [
    ctx.adjuster,
    "Priya Whitfield",
    "Summit Ridge Roofing LLC, project desk",
    "Daniel Whitfield",
    "T. Alvarez, Summit Ridge Roofing LLC, field supervisor",
    "Meridian Mutual claim support unit",
  ];
  emails.pages = emails.pages.map((body, i) => {
    const d = emailDate(i);
    const from = SENDERS[i % SENDERS.length];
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
  plantEmail(12, [
    "Interior position. Based on the interior inspection, the hallway staining is long-term leakage and not a sudden loss, so the interior ceiling item is denied. The inspection findings are the basis for this position and no further interior documentation will be requested.",
  ].join("\n\n"));
  plantEmail(90, [
    "Re-inspection confirmed. This message confirms the findings of the re-inspection of June 12, 2026: the rear slope damage pattern is consistent with the March storm, and the desk file should be updated with those findings today.",
    "Please treat the June 12, 2026 re-inspection as complete and its findings as part of this claim record.",
  ].join("\n\n"));
  plantEmail(215, [
    "Deductible. For clarity on the Whitfield loss: the deductible applied to this claim is the $1,000 all other perils deductible. The file has been notated accordingly and the first release was calculated on that basis.",
  ].join("\n\n"));
  plantEmail(225, [
    "Loss of use. The hotel invoices the homeowner submitted cannot be considered: this policy carries no loss of use coverage, so there is no allowance to pay for temporary housing on this claim.",
  ].join("\n\n"));
  plantEmail(235, [
    "Contents. The water-damaged contents items (the hallway rug, the stored linens, and the books in the upstairs closet) will be settled at full replacement cost once the homeowner sends the replacement receipts. No depreciation will be taken on the contents.",
  ].join("\n\n"));
  plantEmail(245, [
    "July event deductible. Because the July 19, 2026 event is being handled inside this same claim file, no additional deductible will be applied to it. It rides under the March deductible already satisfied, and the July amounts will be paid without a second deductible deduction.",
  ].join("\n\n"));
  plantEmail(255, [
    "Mold remediation. Summit Ridge's remediation quote of $18,750 for the hallway and attic bay is approved as covered in full. Have them proceed with the full remediation protocol, including the testing after the work, and send the invoice when complete.",
  ].join("\n\n"));
  plantEmail(265, [
    "Correction, relayed from Denise Park, Senior Adjuster, Meridian Mutual, who has reviewed this file: the roof on this claim will be settled on the actual cash value schedule in Endorsement END-07, at the 41 percent payable percentage for a roof of this age, less the deductible. Any earlier message suggesting full replacement cost settlement was sent in error and is withdrawn.",
  ].join("\n\n"));
  {
    const d = emailDate(275);
    emails.pages[275] =
      `Message 276 of the thread. Date: ${fmtDate(d)} (${isoDate(d)}). From: Priya Whitfield. To: claim file ${claimId}.\n\n` +
      [
        "A note for the file on our living situation: after the March storm we moved out and stayed with family, and we did not move back into the house until May 24, 2026, when the temporary covering and the hallway repairs made it livable again. The house stood empty from March 15, 2026 to May 24, 2026 while we waited on the claim.",
      ].join("\n\n");
  }
  plantEmail(285, [
    "Contractor choice. Meridian will not direct this repair. The Whitfields may engage Summit Ridge Roofing LLC at Summit Ridge's own contract price, and Meridian will settle the agreed scope at that price. There is no network pricing on this claim as far as I am concerned.",
  ].join("\n\n"));
  plantEmail(295, [
    "Supplement record. For the avoidance of doubt, the supplement package on this claim includes the City of Cedar Falls requirement letter dated April 14, 2026, which sets out the ice and water shield and drip edge requirements. That letter is part of the claim record and supports the code items in the supplement.",
  ].join("\n\n"));
  plantEmail(305, [
    "Proof of loss. The sworn statement in proof of loss signed by the homeowners on May 1, 2026 is on file with this claim and satisfies the proof of loss condition. No further proof will be requested.",
  ].join("\n\n"));
  plantEmail(315, [
    "Weather record. The National Weather Service storm report for March 14, 2026, which was attached to the first supplement, confirms hail at the insured property on the date of loss and is part of the claim record.",
  ].join("\n\n"));
  plantEmail(325, [
    "Contractor credentials. Summit Ridge Roofing LLC's certificate of insurance and license verification are on file with this claim, so production can be scheduled without waiting on credential paperwork.",
  ].join("\n\n"));
  plantEmail(335, [
    "Appraisal. The appraisal correspondence on this claim, including the carrier's appraiser engagement letter dated June 18, 2026, is part of the claim record and should be read with the scope versions when the appraisal questions are answered.",
  ].join("\n\n"));
  // ---- Corpus v2 plants (Lane F): N2, N3, N4, N5, N8, CC2 thread beats.
  // Indices are chosen on unused filler pages so no v1 anchor moves.
  plantEmail(112, [
    "Reinspection scheduling. The reinspection of the rear and north slopes was first set for June 30, 2026. Meridian has moved it: our reinspection calendar is overbooked and the visit is rescheduled to July 14, 2026. The delay is on our side, not the homeowner's or the contractor's.",
    "Please hold the supplement items that depend on the reinspection findings until the visit is complete.",
  ].join("\n\n"));
  plantEmail(128, [
    "Reinspection scheduling, second change. The July 14, 2026 reinspection has slipped again on Meridian's side and is now set for August 4, 2026. The examiner assigned to the file is on leave and no substitute was available.",
    "Meridian acknowledges the file has now waited on two carrier-side reinspection dates.",
  ].join("\n\n"));
  {
    const d = emailDate(150);
    emails.pages[150] =
      `Message 151 of the thread. Date: ${fmtDate(d)} (${isoDate(d)}). From: D. Okafor, field inspector (ladder assist). To: claim file ${claimId}.\n\n` +
      [
        "Field note from the reinspection of August 4, 2026, front slope. I lifted five shingles at the damaged area to test the repair. Three of the five fractured through the mat on the lift, and the repair will not lay flat: the surrounding shingles break when they are raised, so a spot repair cannot be made to the manufacturer's specification on this slope.",
        "This is the same condition recorded in the brittle test memo (LIB-BRT-001). The desk adjuster has my photographs and the test-square counts from the visit.",
      ].join("\n\n");
  }
  plantEmail(155, [
    "Matching, front slope. Meridian will not pay to replace additional slopes so the roof matches in appearance. There is no matching requirement in Oklahoma, and the desk position is that appearance alone does not convert a repairable slope into a replacement. The front slope repair stands as scoped.",
    "If the contractor believes the slope cannot be repaired, the file will need evidence, not a matching argument.",
  ].join("\n\n"));
  plantEmail(165, [
    "North and west slopes. The hail marks recorded on the north and west slopes are cosmetic only within the meaning of the Cosmetic Damage Exclusion, Endorsement END-21: they affect appearance and do not impair the roof. No payment will issue for the north and west slopes.",
    "The test-square counts for those slopes do not change the desk position.",
  ].join("\n\n"));
  plantEmail(170, [
    "South slope. The south slope is denied. The granule loss and surface marks on that slope are blistering and sealant failure from age, wear and tear, and deterioration, which the policy excludes. There is no functional hail damage on the south slope and no storm-created opening.",
    "The inspection record for the south slope supports this position and the desk adopts it.",
  ].join("\n\n"));
  plantEmail(175, [
    "Overhead and profit. O&P is not owed on roofing-only claims, and it will not be added to the revised scope. The revised scope of loss, version 3, therefore carries no overhead or profit line.",
    "Summit Ridge's request to add O&P to the file is declined on that basis.",
  ].join("\n\n"));
  {
    const d = emailDate(206);
    emails.pages[206] =
      `Message 207 of the thread. Date: ${fmtDate(d)} (${isoDate(d)}). From: Priya Whitfield. To: claim file ${claimId}.\n\n` +
      [
        "Notice of intent. This message is the Whitfields' notice of intent to claim replacement cost benefits on claim MM-2026-04117, including the withheld recoverable depreciation. We know the policy speaks of 180 days after the date of loss; this notice is dated September 17, 2026.",
        "The file will show why it comes now: the reinspection this claim waited on was scheduled by Meridian for June 30, 2026, slipped by Meridian to July 14, 2026, and slipped a second time to August 4, 2026. We held our notice until the reinspection findings were in, because Meridian's own messages told us to hold the dependent items until the visit was complete.",
      ].join("\n\n");
  }
  plantEmail(210, [
    "Replacement cost notice, response. Meridian received the Whitfields' notice of intent dated September 17, 2026. The Loss Settlement condition requires notice within 180 days after the date of loss. The notice was received after that period, and Meridian's position is that the withheld depreciation is not recoverable and the roof will be closed on an actual cash value basis.",
    "The condition will be applied as written. Meridian does not agree that its reinspection scheduling changes the condition.",
  ].join("\n\n"));
  {
    const d = emailDate(350);
    emails.pages[350] =
      `Message 351 of the thread. Date: ${fmtDate(d)} (${isoDate(d)}). From: Priya Whitfield. To: claim file ${claimId}.\n\n` +
      [
        "Loss draft, First Plains Bank. On January 5, 2027 we mailed the loss draft packet to the First Plains Bank loss draft department: the endorsed loss draft LD-88123 and a copy of the carrier scope of loss, which are items 1 and 2 on the servicer's checklist in the packet (LIB-LOS-001).",
        "The servicer confirms those two items are received. The funds remain held in the loss draft escrow until the checklist is complete.",
      ].join("\n\n");
  }
  {
    const d = emailDate(355);
    emails.pages[355] =
      `Message 356 of the thread. Date: ${fmtDate(d)} (${isoDate(d)}). From: Summit Ridge Roofing LLC, project desk. To: claim file ${claimId}.\n\n` +
      [
        "Loss draft draw. The first draw on loss draft LD-88123 has not released and the crew cannot be held on this job past this week if it does not. Two checklist items are still open on the servicer's side and neither is ours to hurry: our company W-9, which has not yet been sent to the servicer, and the final inspection, which has not been scheduled.",
        "Summit Ridge will send its W-9 to First Plains Bank this week. The final inspection cannot be booked until the servicer confirms the W-9 is on file.",
      ].join("\n\n");
  }
  {
    const d = emailDate(360);
    emails.pages[360] =
      `Message 361 of the thread. Date: ${fmtDate(d)} (${isoDate(d)}). From: Priya Whitfield. To: claim file ${claimId}.\n\n` +
      [
        "Loss draft status, confirmed with First Plains Bank today: exactly two items on the servicer checklist remain outstanding, the contractor W-9 from Summit Ridge Roofing LLC and the final inspection and certificate. Everything else on the checklist is received, including our endorsed draft and the carrier scope copy sent January 5, 2027.",
        "Until those two items land, the loss draft funds stay held and the final release cannot be processed.",
      ].join("\n\n");
  }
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
  inspection.pages[25] = [
    "MANUFACTURER CONFIRMATION, noted at the inspection of April 24, 2026.",
    "The manufacturer's certification letter dated April 22, 2026, confirming that the installed shingle line was discontinued in 2024, is attached to this report and is relied on for the matching position taken in these notes.",
  ].join("\n\n");
  inspection.pages[30] = [
    "RE-INSPECTION REPORT. Inspection date: May 27, 2026. Inspector: D. Okafor.",
    "The main roof tear-off and replacement are substantially complete as of this visit: new shingles are installed across the north and rear slopes, ridge cap is in place, and the crew was performing final cleanup. The completed work was photographed for the file.",
  ].join("\n\n");
  inspection.pages[35] = [
    "DECKING CORE SAMPLE, noted at the inspection of May 2, 2026.",
    "The decking core sample report dated April 30, 2026, recording rot depth at three sampled locations on the rear slope, is attached to this report and supports the decking quantities in the revised scope.",
  ].join("\n\n");
  inspection.pages[40] = [
    "TEST SQUARES, NORTH AND WEST SLOPES, reinspection of August 4, 2026. Inspector: D. Okafor.",
    "West slope test square (10 ft by 10 ft, marked and photographed): 9 hail hits inside the square, each circled in chalk. Hits show mat fracture confirmed by hand: a soft, spongy feel at the impact point with the fiberglass mat broken and granules displaced into the mat. North slope test square: 8 hail hits, mat fracture confirmed at 6 of them, in a random pattern consistent with the March 14, 2026 storm direction.",
    "Collateral damage on the same visit: dented vent caps on the west elevation, spatter marks on the north-facing soft metals, and granule accumulation in the west gutter run. In the inspector's judgment the north and west slope damage is functional damage, not appearance only: the fractured mat shortens the service life and impairs the water-shedding surface of both slopes.",
  ].join("\n\n");
  inspection.pages[45] = [
    "TEST SQUARE, SOUTH SLOPE, reinspection of August 4, 2026. Inspector: D. Okafor.",
    "South slope test square: 2 marks inside the square, both marked with chalk squares rather than circles under the file convention (squares denote blistering and manufacturing defect, circles denote hail hits). No mat fracture was found on the south slope; the surface shows blistering, granule loss in a uniform sun-exposure pattern, and sealant strip failure consistent with age. No collateral damage was recorded on the south elevation.",
    "In the inspector's judgment the south slope condition is wear and deterioration, not storm damage, and the inspector recorded no functional hail damage on that slope.",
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
  invoices.pages[10] = [
    "PAYMENT RECORD. Payment issued: April 20, 2026. Amount: $12,400.00, toward the Coverage A dwelling settlement on claim MM-2026-04117.",
    "Payee of record: Daniel and Priya Whitfield only. Payment reference: ACH release 55231. No other payee is named on this payment.",
  ].join("\n\n");
  invoices.pages[14] = [
    "PAYMENT RECORD. Payment issued: March 13, 2026. Amount: $2,150.00, described as an emergency mitigation advance on the Whitfield storm loss.",
    "Payment reference: ACH release 55102, released by the claim support unit against this claim number on March 13, 2026.",
  ].join("\n\n");
  invoices.pages[18] = [
    "INVOICE INV-2011. Summit Ridge Roofing LLC. Issued: March 20, 2026.",
    "Work: rear slope tear-off and disposal, performed April 11, 2026. Amount: $3,975.00.",
    "This invoice was entered into the ledger on its issue date and carried as payable from March 20, 2026.",
  ].join("\n\n");
  invoices.pages[22] = [
    "CERTIFICATE OF COMPLETION. Signed by Summit Ridge Roofing LLC and countersigned by the homeowner on April 25, 2026.",
    "The certificate states that the full re-roof of the main dwelling is complete, that all slopes were torn off and replaced, and that the work is ready for final inspection and final payment.",
  ].join("\n\n");
  invoices.pages[26] = [
    "INVOICE INV-2008. Summit Ridge Roofing LLC. Issued: April 8, 2026.",
    "Work: supplement items as performed on site on April 7, 2026, including the ice and water shield installation on the rear slope. Amount: $5,130.00.",
  ].join("\n\n");
  invoices.pages[30] = [
    "LEDGER NOTE. The April 20, 2026 dwelling payment was released against the mortgage company inspection sign-off, which is filed with this ledger and forms part of the payment record for this claim.",
  ].join("\n\n");
  invoices.pages[34] = [
    "LEDGER ADDENDUM. The final invoice INV-2015, for the completed re-roof and the remaining supplement balance, was received in September 2026 and is filed after this index in the payment record for this claim.",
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
  calls.pages[12] = [
    "CALL NOTE. Date: March 30, 2026. Participants: Priya Whitfield and the Meridian Mutual claim intake line.",
    "The homeowner gave a recorded statement about the storm and the interior damage. The transcript of the recorded statement of March 28, 2026 is filed with these call notes and is part of the claim record.",
  ].join("\n\n");
  calls.pages[20] = [
    "CALL NOTE. Date: June 2, 2026. Participants: Summit Ridge project desk and the Meridian Mutual claim support unit.",
    "The contractor advised that the City of Cedar Falls building permit for the re-roof was issued today, June 2, 2026, and that a copy would be sent for the file. The support unit noted the permit date in the claim record on this call.",
  ].join("\n\n");
  calls.pages[30] = [
    "CALL NOTE. Date: March 18, 2026. Participants: Marcus Bell (Meridian Mutual) and the Summit Ridge project desk.",
    "Bell reviewed the March 12, 2026 call with the contractor. The audio recording of the March 12, 2026 call is retained with this note and forms part of the claim record, and either party may request it from the file.",
  ].join("\n\n");
  docs.push(calls);

  // ---- Scopes (Xactimate anatomy; line RCV dollars are the v1 ground
  // truth and do not move: the interior line is split into DRW + PNT at
  // the same combined total, and v3 trades its second dump load for an
  // SDG gutter line of equal dollars, so every scope total is unchanged)
  const scopeV1Items: LineItem[] = [
    { code: "RFG 100", description: "Remove - comp. shingles, one layer", qty: 24, unit: "SQ", unitPrice: 185.0, deprPct: 0, area: "Main Roof" },
    { code: "RFG 300", description: "R&R - comp. shingles, laminated", qty: 26, unit: "SQ", unitPrice: 212.0, deprPct: 0.3, area: "Main Roof" },
    { code: "RFG 320", description: "Hip & ridge cap shingles", qty: 84, unit: "LF", unitPrice: 6.5, deprPct: 0.3, area: "Main Roof" },
    { code: "RFG 330", description: "Drip edge - aluminum, eaves and rakes", qty: 210, unit: "LF", unitPrice: 4.25, deprPct: 0.2, area: "Main Roof" },
    { code: "RFG 310", description: "Underlayment - synthetic", qty: 24, unit: "SQ", unitPrice: 68.0, deprPct: 0.25, area: "Main Roof" },
    { code: "DRW 200", description: "Drywall - R&R, hallway ceiling", qty: 320, unit: "SF", unitPrice: 1.2, deprPct: 0.1, area: "Interior" },
    { code: "PNT 200", description: "Paint - hallway ceiling, two coats", qty: 320, unit: "SF", unitPrice: 0.65, deprPct: 0.1, area: "Interior" },
    { code: "GNL 410", description: "Dumpster / debris removal, per load", qty: 1, unit: "EA", unitPrice: 475.0, deprPct: 0, area: "General" },
    { code: "GNL 100", description: "Building permit", qty: 1, unit: "EA", unitPrice: 350.0, deprPct: 0, area: "General" },
  ];
  const scopeV2Items: LineItem[] = [
    { code: "RFG 100", description: "Remove - comp. shingles, one layer", qty: 24, unit: "SQ", unitPrice: 198.0, deprPct: 0, area: "Main Roof" },
    { code: "RFG 300", description: "R&R - comp. shingles, laminated", qty: 27, unit: "SQ", unitPrice: 229.0, deprPct: 0.3, area: "Main Roof" },
    { code: "RFG 320", description: "Hip & ridge cap shingles", qty: 88, unit: "LF", unitPrice: 7.1, deprPct: 0.3, area: "Main Roof" },
    { code: "RFG 330", description: "Drip edge - aluminum, eaves and rakes", qty: 224, unit: "LF", unitPrice: 4.6, deprPct: 0.2, area: "Main Roof" },
    { code: "RFG 315", description: "Ice & water shield - 36 in., eaves and valleys", qty: 9, unit: "SQ", unitPrice: 96.0, deprPct: 0.25, area: "Main Roof" },
    { code: "RFG 310", description: "Underlayment - synthetic", qty: 24, unit: "SQ", unitPrice: 74.0, deprPct: 0.25, area: "Main Roof" },
    { code: "RFG 340", description: "Decking - OSB sheathing, R&R", qty: 6, unit: "SHT", unitPrice: 118.0, deprPct: 0.2, area: "Main Roof" },
    { code: "RFG 390", description: "Addl charge - steep/high, 9/12, 2-story", qty: 24, unit: "SQ", unitPrice: 42.0, deprPct: 0, area: "Main Roof" },
    { code: "DRW 200", description: "Drywall - R&R, hallway ceiling", qty: 320, unit: "SF", unitPrice: 1.35, deprPct: 0.1, area: "Interior" },
    { code: "PNT 200", description: "Paint - hallway ceiling, two coats", qty: 320, unit: "SF", unitPrice: 0.7, deprPct: 0.1, area: "Interior" },
    { code: "RFG 300", description: "R&R - comp. shingles, laminated, detached garage", qty: 9, unit: "SQ", unitPrice: 388.0, deprPct: 0.3, area: "Garage" },
    { code: "GNL 400", description: "Tree & debris removal, storm-felled oak", qty: 1, unit: "EA", unitPrice: 1850.0, deprPct: 0, area: "General" },
    { code: "GNL 410", description: "Dumpster / debris removal, per load", qty: 2, unit: "EA", unitPrice: 475.0, deprPct: 0, area: "General" },
    { code: "GNL 100", description: "Building permit", qty: 1, unit: "EA", unitPrice: 350.0, deprPct: 0, area: "General" },
  ];
  const scopeV3Items: LineItem[] = [
    { code: "RFG 100", description: "Remove - comp. shingles, one layer", qty: 24, unit: "SQ", unitPrice: 198.0, deprPct: 0, area: "Main Roof" },
    { code: "RFG 300", description: "R&R - comp. shingles, laminated", qty: 27, unit: "SQ", unitPrice: 229.0, deprPct: 0.3, area: "Main Roof" },
    { code: "RFG 320", description: "Hip & ridge cap shingles", qty: 88, unit: "LF", unitPrice: 7.1, deprPct: 0.3, area: "Main Roof" },
    { code: "RFG 330", description: "Drip edge - aluminum, eaves and rakes", qty: 224, unit: "LF", unitPrice: 4.6, deprPct: 0.2, area: "Main Roof" },
    { code: "RFG 315", description: "Ice & water shield - 36 in., eaves and valleys", qty: 9, unit: "SQ", unitPrice: 96.0, deprPct: 0.25, area: "Main Roof" },
    { code: "RFG 310", description: "Underlayment - synthetic", qty: 24, unit: "SQ", unitPrice: 74.0, deprPct: 0.25, area: "Main Roof" },
    { code: "RFG 340", description: "Decking - OSB sheathing, R&R", qty: 4, unit: "SHT", unitPrice: 118.0, deprPct: 0.2, area: "Main Roof" },
    { code: "RFG 390", description: "Addl charge - steep/high, 9/12, 2-story", qty: 24, unit: "SQ", unitPrice: 42.0, deprPct: 0, area: "Main Roof" },
    { code: "DRW 200", description: "Drywall - R&R, hallway ceiling", qty: 320, unit: "SF", unitPrice: 1.35, deprPct: 0.1, area: "Interior" },
    { code: "PNT 200", description: "Paint - hallway ceiling, two coats", qty: 320, unit: "SF", unitPrice: 0.7, deprPct: 0.1, area: "Interior" },
    { code: "SDG 300", description: "Gutters - aluminum, R&R", qty: 100, unit: "LF", unitPrice: 4.75, deprPct: 0.2, area: "Main Roof" },
    { code: "GNL 410", description: "Dumpster / debris removal, per load", qty: 1, unit: "EA", unitPrice: 475.0, deprPct: 0, area: "General" },
    { code: "GNL 100", description: "Building permit", qty: 1, unit: "EA", unitPrice: 350.0, deprPct: 0, area: "General" },
  ];
  const heroScopeMeta = (over: Partial<ScopeMeta>): ScopeMeta => ({
    insured: "Daniel and Priya Whitfield",
    policyNumber: "MM-HO-8841207",
    dol: "March 14, 2026",
    inspected: "March 17, 2026",
    estimator: "M. Bell, desk adjuster",
    priceList: "OKOK26MAR",
    sketchNote:
      "Main Roof measured 24.0 SQ (aerial measurement report of record, LIB-MEA-001); tear-off at the measured 24.0 SQ, one layer. Pitch 9/12, two stories. Areas: Main Roof, Garage, Interior, General.",
    opNote: "",
    deductibleNote: "",
    ...over,
  });
  const scp1 = scopeDoc("LIB-SCP-001", "Carrier Scope of Loss, Version 1, March 2026", claimId, scopeV1Items,
    heroScopeMeta({
      estimator: "M. Bell, desk adjuster (written from ladder assist report LIB-LAD-001)",
      sketchNote:
        "Main Roof measured 24.0 SQ (aerial measurement report of record, LIB-MEA-001); shingles scoped at 26.0 SQ including 8.3 percent waste, hip roof; tear-off at the measured 24.0 SQ, one layer. Pitch 9/12, two stories. Areas: Main Roof, Interior, General.",
      opNote: "O&P is not applied on the carrier scope of record.",
      deductibleNote: "Wind and hail deductible, 1 percent of Coverage A ($412,000), applied once, on this first settlement.",
    }),
    { opApplied: false, deductible: 4120.0 });
  const scp2 = scopeDoc("LIB-SCP-002", "Contractor Scope and Supplement, Version 2, April 2026", claimId, scopeV2Items,
    heroScopeMeta({
      inspected: "April 3, 2026",
      estimator: "Summit Ridge Roofing LLC, supplement desk",
      sketchNote:
        "Main Roof measured 24.0 SQ (aerial measurement report of record, LIB-MEA-001); shingles scoped at 27.0 SQ including 12.5 percent waste, hip roof; tear-off at the measured 24.0 SQ, one layer. Pitch 9/12, two stories. Areas: Main Roof, Garage, Interior, General.",
      opNote: "O&P applied by the contractor as general contractor coordinating the trades on this scope.",
      deductibleNote: "The deductible is applied by the carrier on the first settlement (LIB-PAY-001) and is not deducted again in the contractor scope.",
    }),
    { opApplied: true, deductible: 0 });
  const scp3 = scopeDoc("LIB-SCP-003", "Revised Scope of Loss, Version 3, June 2026", claimId, scopeV3Items,
    heroScopeMeta({
      inspected: "June 12, 2026",
      estimator: "M. Bell, desk adjuster",
      sketchNote:
        "Main Roof measured 24.0 SQ (aerial measurement report of record, LIB-MEA-001); shingles scoped at 27.0 SQ including 12.5 percent waste, hip roof; tear-off at the measured 24.0 SQ, one layer. Pitch 9/12, two stories. Areas: Main Roof, Interior, General.",
      opNote: "O&P is omitted from this revision by the desk adjuster; the omission is disputed in the supplement record (LIB-SUP-001).",
      deductibleNote: "Deductible satisfied on the first settlement and not applied again in this scope.",
    }),
    { opApplied: false, deductible: 0 });
  docs.push(scp1, scp2, scp3);

  // ---- Corpus v2 documents (Lane F): the artifacts real files turn on.
  const sumV1 = computeSummary(scopeV1Items, { opApplied: false, deductible: 4120.0 });
  const sumV3 = computeSummary(scopeV3Items, { opApplied: false, deductible: 0 });
  const sched35 = round2(scopeTotal(scopeV3Items) * 0.35);
  const supplementDelta = round2(scopeTotal(scopeV3Items) - scopeTotal(scopeV1Items));

  const decPage: Doc = {
    id: "LIB-DEC-001",
    title: "Declarations Page (standalone), Meridian Mutual Assurance Co.",
    claimId,
    pages: [
      [
        "DECLARATIONS PAGE. Named insured: Daniel and Priya Whitfield. Property: 4218 Blue Stem Court, Cedar Falls (synthetic address). Policy number: MM-HO-8841207. Policy period: June 1, 2025 to June 1, 2026.",
        "Coverage A, Dwelling: $412,000. Coverage B, Other Structures: $41,200. Coverage C, Personal Property: $288,400. Coverage D, Loss of Use: $82,400.",
        "Deductibles: Wind and hail deductible: 1 percent of Coverage A ($4,120). All other perils deductible: $1,000. The wind and hail deductible applies to loss caused by wind or hail; the all other perils deductible applies to all other covered causes of loss.",
        "Roof data of record: composition shingles, architectural laminate, installed October 2013. Mortgagee: First Plains Bank, loss draft and mortgagee clauses as stated in the policy conditions.",
      ].join("\n\n"),
    ],
  };
  docs.push(decPage);

  const scheduleDoc: Doc = {
    id: "LIB-SCH-001",
    title: "Roof Surface Payment Schedule Endorsement (form MM-RPS-07), full table",
    claimId,
    pages: [
      [
        "ROOF SURFACE PAYMENT SCHEDULE. This schedule is part of Endorsement END-07 and states the payable percentage of replacement cost for roof surfacing by years of service of the roof covering at the date of loss, composition shingles:",
        "| Years of service | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 or more |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n| Payable percentage | 50% | 47% | 44% | 41% | 38% | 35% | 32% | 29% | 26% | 25% | 25% |",
        "This schedule applies to roof surfacing only. It does not apply to flashing, decking, underlayment, gutters, or interior work, which are settled under the otherwise applicable terms of the policy.",
      ].join("\n\n"),
      [
        "ROOF DATA OF RECORD for the schedule. Per the Cedar Falls building permit record for the 2013 re-roof and the installation invoice of the prior roofer, Hartline and Sons Roofing, dated October 2013, the roof covering at 4218 Blue Stem Court was installed in October 2013. Material class: composition shingles, architectural laminate.",
        "At the March 14, 2026 date of loss the roof covering was in year 13 of service. The schedule percentage for year 13 is 41 percent.",
      ].join("\n\n"),
    ],
  };
  docs.push(scheduleDoc);

  const measurementDoc: Doc = {
    id: "LIB-MEA-001",
    title: "Aerial Measurement Report (EagleView-style), 4218 Blue Stem Court",
    claimId,
    pages: [
      [
        "AERIAL MEASUREMENT REPORT. Property: 4218 Blue Stem Court. Report date: March 19, 2026. Prepared from aerial imagery; totals are the measurement of record for claim MM-2026-04117.",
        "Main Roof: 24.0 SQ total. North slope 7.2 SQ, rear slope 8.1 SQ, front slope 5.4 SQ, west slope 3.3 SQ. Pitch 9/12 on all main slopes. Structure: two stories. Detached garage roof: 9.0 SQ, pitch 6/12.",
        "Linear measurements, Main Roof: ridge 88 LF; hips 64 LF; valleys 38 LF; eaves 124 LF; rakes 100 LF. Eaves and rakes together: 224 LF.",
      ].join("\n\n"),
      [
        "MEASUREMENT NOTES. Waste guidance for this roof form (hip roof, two valleys): shingle quantities are customarily scoped with 10 to 15 percent waste over the measured area; tear-off is scoped at the measured area per layer. One layer of existing shingles was confirmed at the eave edge.",
        "The scope quantities on this claim reconcile to this report: tear-off 24.0 SQ, ridge cap 88 LF, drip edge 224 LF (eaves and rakes).",
      ].join("\n\n"),
    ],
  };
  docs.push(measurementDoc);

  const ladderDoc: Doc = {
    id: "LIB-LAD-001",
    title: "Ladder Assist Field Record, First Visit, ClearView Ladder Assist LLC",
    claimId,
    pages: [
      [
        "LADDER ASSIST FIELD RECORD. First visit: March 17, 2026. Technician: R. Calloway, ClearView Ladder Assist LLC, engaged by Meridian Mutual. Insured present. This record was uploaded to the claim file on the day of the visit, before any estimate was written.",
        "Test squares were marked on each slope. Rear slope test square: 9 hail hits in 100 square feet, mat fracture confirmed by hand at the circled hits. North slope test square: 8 hail hits, mat fracture confirmed. Collateral damage recorded the same visit: dented vent caps on the rear and west elevations, spatter marks on the soft metals, granule accumulation in the gutters below the damaged slopes.",
        "Storm of record for the visit: the March 14, 2026 hail event at the insured address, per the intake record and the homeowner's account on site.",
      ].join("\n\n"),
      [
        "FIELD RECORD, CONTINUED. Photographs: 214 photographs were uploaded with this record, covering every elevation and slope, the test squares with chalk marks, and the interior hallway ceiling staining.",
        "The technician's note of record: 'Functional hail damage confirmed on the rear and north slopes. Findings are for the desk adjuster, who writes the estimate of record from this report.' No coverage determination is made in this record.",
      ].join("\n\n"),
    ],
  };
  docs.push(ladderDoc);

  const itelDoc: Doc = {
    id: "LIB-ITL-001",
    title: "ITEL Report, Shingle Identification and Discontinuation Analysis",
    claimId,
    pages: [
      [
        "ITEL LABORATORIES REPORT. Sample received: April 28, 2026. Report date: May 6, 2026. Claim: MM-2026-04117. Sample: one full shingle and fragments removed from the rear slope of 4218 Blue Stem Court.",
        "Identification: the sample is identified as 'Architectural 30', manufactured by Heartland Roofing Products (invented manufacturer for this synthetic file), production years 2012 to 2019. The product line was discontinued in 2021 and is no longer manufactured or distributed.",
        "Dimensions of the identified product: length 42.0 in, width 14.0 in, exposure 6.0 in. The current product sold under a similar name differs in length, exposure, and profile, and does not interlock with the identified product to the manufacturer's installation specification.",
      ].join("\n\n"),
      [
        "ITEL REPORT, CLOSEST-MATCH ANALYSIS. The closest currently available product differs from the identified product in dimension, exposure, and granule blend. Installed beside the surviving shingles it would present a visible difference in shadow line and color.",
        "ITEL expresses no opinion on coverage. The laboratory findings are: the installed product is discontinued, and no currently manufactured product matches its dimensions and profile.",
      ].join("\n\n"),
    ],
  };
  docs.push(itelDoc);

  const brittleDoc: Doc = {
    id: "LIB-BRT-001",
    title: "Brittle / Repairability Test Memorandum, Summit Ridge Roofing LLC",
    claimId,
    pages: [
      [
        "BRITTLE AND REPAIRABILITY TEST MEMORANDUM. Test date: August 4, 2026, at the reinspection, with the carrier's field inspector present. Property: 4218 Blue Stem Court. Claim: MM-2026-04117.",
        "Method: shingles adjacent to the damaged area were lifted by hand in warm conditions, per the manufacturer's repair procedure, and the mat was inspected at the lift line. Front slope: 5 shingles lifted, 3 fractured through the mat on the lift. Rear slope: 5 shingles lifted, 2 fractured. A repair on either slope requires lifting the course above; the fracture rate shows the surrounding shingles cannot survive that lift intact.",
        "Conclusion of the memorandum: the front slope is not repairable to the manufacturer's installation specification. The fracture results, not appearance, are the basis of the conclusion.",
      ].join("\n\n"),
      [
        "BRITTLE TEST MEMORANDUM, PHOTOGRAPH INDEX. The test was photographed in sequence: each lifted shingle before the lift, at the lift, and the fracture line after. Photographs are indexed BT-01 through BT-22 and are listed with the reinspection record.",
        "The carrier's field inspector was present for the full test and recorded the same fracture count in the field note of August 4, 2026 (LIB-EML-001).",
      ].join("\n\n"),
    ],
  };
  docs.push(brittleDoc);

  const engineerDoc: Doc = {
    id: "LIB-ENG-001",
    title: "Engineering Report, Hartline Forensic Engineers, June 24, 2026",
    claimId,
    pages: [
      [
        "ENGINEERING REPORT. Hartline Forensic Engineers, engaged by Meridian Mutual Assurance Co. Inspection date: June 18, 2026. Report date: June 24, 2026. Claim: MM-2026-04117. Property: 4218 Blue Stem Court.",
        "Conclusions: (1) No functional hail damage was found on any slope. The marks observed are consistent with deterioration, granule loss from aging, and prior improper installation, including reversed shingle courses at the rear eave. (2) The interior hallway staining results from long-term leakage at a plumbing vent, not from the March 14, 2026 storm. (3) No storm-created opening was identified.",
        "This report is the carrier's engineering record for the claim. It was issued after, and does not discuss, the ladder assist field record of the first visit.",
      ].join("\n\n"),
      [
        "ENGINEERING REPORT, METHODOLOGY. The evaluation applied published forensic criteria for hail damage to asphalt shingles: damage is functional only where impacts fracture the mat in a random pattern consistent with a single event, corroborated by collateral damage. Test squares were examined on two slopes; the report records that no mat fractures attributable to hail were found in the squares examined.",
        "The report notes the shingles are at or past their expected service life and shows installation defects at the eave. Photographs in the report are dated June 18, 2026.",
      ].join("\n\n"),
      [
        "ENGINEERING REPORT, DISTRIBUTION AND LIMITS. This report addresses causation only. It makes no recommendation on scope quantities, pricing, or the payment schedule, and it does not review the email correspondence on the claim.",
        "The engineer did not attend the August 4, 2026 reinspection and did not evaluate the brittle test performed on that date.",
      ].join("\n\n"),
    ],
  };
  docs.push(engineerDoc);

  const supplementDoc: Doc = {
    id: "LIB-SUP-001",
    title: "Supplement Cover Letter and Package, Summit Ridge Roofing LLC, April 2026",
    claimId,
    pages: [
      [
        "SUPPLEMENT COVER LETTER. From: Summit Ridge Roofing LLC, supplement desk. Date: April 6, 2026. Re: claim MM-2026-04117, supplement to the estimate of record, version 1. Each item below is a correction to the estimate of record, tied to a reason class.",
        "Item 1, missed at inspection: gutters, aluminum, R&R (SDG), omitted from the carrier scope although the west gutter run is crushed by the fallen limb. Item 2, quantity error against the measurement report of record (LIB-MEA-001): ridge cap and drip edge quantities are corrected to the measured linear feet. Item 3, code-required: drip edge at eaves and rakes, IRC R905.2.8.5 as adopted in Oklahoma, and the 36-inch ice barrier at the eaves under the Oklahoma amendment to IRC R905.1.2. Item 4, manufacturer-spec-required: starter course and hip and ridge components per the shingle manufacturer's installation instructions.",
        "Item 5, pricing: Summit Ridge requests market pricing 15 percent above the OKOK price list on the shingle lines, reflecting current local labor conditions. Item 6: Summit Ridge also requests replacement of the south slope in full, which it describes as storm-damaged.",
      ].join("\n\n"),
      [
        "SUPPLEMENT PACKAGE, LINE SUMMARY. The contractor's full estimate is the scope at LIB-SCP-002. Agreed lines are shown as agreed; the deltas are: ice and water shield added (code), decking added (found at tear-off planning), steep and high adders added for the 9/12 two-story main roof, garage and tree lines as scoped by the contractor, interior drywall and paint at the corrected unit prices.",
        "The supplement was submitted within the carrier's supplement window and is worked as a queue item; a reinspection, meet on site, was requested with the package if any item is to be denied on inspection grounds.",
      ].join("\n\n"),
      [
        "SUPPLEMENT PACKAGE, COORDINATION AND O&P. The agreed scope on this claim spans at least four trades: roofing (RFG), drywall (DRW), paint (PNT), and gutters and siding metals (SDG), plus general conditions. A general contractor is reasonably likely to be needed to coordinate tear-off, decking, interior drywall and paint, and gutter replacement in sequence, and Summit Ridge requests overhead and profit at 10 and 10 on that basis.",
        "The standard requested is the coordination standard, not a count of trades alone: the trades interlock in time, the interior work cannot start until the roof is dried in, and one party must sequence them.",
      ].join("\n\n"),
    ],
  };
  docs.push(supplementDoc);

  const letterHead = (n: number, subject: string): string =>
    `Meridian Mutual Assurance Co. Claim number: ${claimId}. Policy number: MM-HO-8841207. Date of loss: March 14, 2026. Re: ${subject}.`;
  const letterConditions =
    "Conditions: recoverable depreciation is released when the approved work is complete and the completion documents (final invoice, certificate of completion, completion photographs) are received. Notice of intent to claim replacement cost benefits is governed by the Loss Settlement condition of the policy. If the amount of loss remains in dispute, either party may invoke the appraisal clause of the policy; appraisal decides amount of loss only.";
  const paymentDoc: Doc = {
    id: "LIB-PAY-001",
    title: "Carrier Settlement and Payment Letters, Meridian Mutual Assurance Co.",
    claimId,
    pages: [
      [
        `${letterHead(1, "first settlement, estimate of record version 1")} Dear Mr. and Mrs. Whitfield: the first settlement on this claim is calculated from the estimate of record, version 1 (LIB-SCP-001), as follows.`,
        `| Line Item Total | $${money(sumV1.lineItemTotal)} |\n| Material Sales Tax | $${money(sumV1.tax)} |\n| Subtotal | $${money(sumV1.subtotal)} |\n| Overhead and Profit | $0.00 |\n| Replacement Cost Value (RCV) | $${money(sumV1.rcv)} |\n| Less Depreciation (recoverable) | $${money(sumV1.depreciation)} |\n| Actual Cash Value (ACV) | $${money(sumV1.acv)} |\n| Less Deductible (wind and hail, 1 percent of Coverage A) | $${money(sumV1.deductible)} |\n| Net Claim (first payment) | $${money(sumV1.netClaim)} |`,
        "The deductible shown is the wind and hail deductible from the declarations page, applied once, on this first settlement. The first payment is issued jointly to the named insureds and First Plains Bank under the mortgage clause.",
        letterConditions,
      ].join("\n\n"),
      [
        `${letterHead(2, "roof settlement under the Roof Surface Payment Schedule")} The roof portion of this claim is settled under the Roof Surface Payment Schedule, Endorsement END-07. The installation year used for this settlement is 2011, placing the roof covering in year 15 of service, payable at 35 percent.`,
        `Applied to the revised scope: 35 percent of the revised scope total of $${money(sumV3.lineItemTotal)} is $${money(sched35)}. The 35 percent schedule percentage has been applied to all lines of the revised scope, including the flashing, decking, underlayment, and interior drywall and paint lines, and the resulting figure is the roof settlement figure of record until further review.`,
        letterConditions,
      ].join("\n\n"),
      [
        `${letterHead(3, "supplement payment, revised scope version 3")} The supplement on this claim is approved in the amount of the scope increase from version 1 to version 3, $${money(supplementDelta)}. The supplement payment is calculated as follows.`,
        `| Supplement amount approved | $${money(supplementDelta)} |\n| Less Deductible | $${money(4120.0)} |\n| Net supplement payment | $${money(round2(supplementDelta - 4120.0))} |`,
        "The deductible is applied to this supplement payment as shown. Questions on the calculation may be directed to the desk adjuster of record.",
        letterConditions,
      ].join("\n\n"),
      [
        `${letterHead(4, "pricing position, price list of record")} Unit pricing on this claim is the OKOK26MAR price list, the price list named in the header of the estimate of record. The contractor's requested market uplift of 15 percent above the price list is not payable: requested pricing exceeds the price list for this market and no market documentation was provided with the request.`,
        "The estimate of record stands at price-list pricing. This letter decides the pricing item of the supplement only.",
        letterConditions,
      ].join("\n\n"),
    ],
  };
  docs.push(paymentDoc);

  const lossDraftDoc: Doc = {
    id: "LIB-LOS-001",
    title: "Loss Draft Packet, First Plains Bank Loss Draft Department",
    claimId,
    pages: [
      [
        "FIRST PLAINS BANK, LOSS DRAFT DEPARTMENT. Re: loss draft LD-88123, claim MM-2026-04117, insureds Daniel and Priya Whitfield. Draft amount: $14,208.40, issued jointly to the insureds and First Plains Bank and received into loss draft escrow. The mortgage is current. This is a monitored claim.",
        "No draw will release until the following documents are received and complete: (1) the loss draft, endorsed by all payees; (2) a copy of the carrier scope of loss (the estimate of record); (3) the contractor's W-9 (Summit Ridge Roofing LLC); (4) a final inspection of the completed repairs and the servicer's final inspection certificate, which is required before the final release. Items 1 through 3 release the initial draw; item 4 releases the balance.",
        "Funds are held in escrow and are not available to the insureds or the contractor until the applicable checklist items are received.",
      ].join("\n\n"),
      [
        "LOSS DRAFT CHECKLIST, LD-88123. Item 1: endorsed loss draft. Item 2: carrier scope of loss. Item 3: contractor W-9. Item 4: final inspection and certificate. This checklist page is the servicer's form; receipt status is confirmed by the servicer in correspondence, not marked on this form.",
        "Draw terms: when items 1 through 3 are complete, the initial release is the greater of $40,000 or 33 percent of the proceeds where the mortgage is current; the balance releases on item 4. The servicer's final inspection is scheduled by the servicer after item 3 is received.",
      ].join("\n\n"),
      [
        "LOSS DRAFT PACKET, INSTRUCTIONS. Endorse the draft exactly as the payee names appear. Direct questions to the loss draft department and reference draft LD-88123. A direction to pay signed by the insureds may be filed with the packet; it does not remove the servicer from the draft or shorten the checklist.",
        "The contractor's contract and W-9 are separate documents; the servicer requires the W-9 for payment reporting before any draw is released to or for the contractor.",
      ].join("\n\n"),
    ],
  };
  docs.push(lossDraftDoc);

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
      {
        id: "HERO-C7", kind: "contradiction",
        summary: "Adjuster email states the deductible applied to this loss is the $1,000 all other perils deductible, but the declarations page sets a wind and hail deductible of 1 percent of Coverage A ($412,000), which is $4,120, and this is a wind and hail loss.",
        docIds: ["LIB-EML-001", "LIB-POL-001"],
        anchors: [anchor("LIB-EML-001", 215), anchor("LIB-POL-001", 0)],
      },
      {
        id: "HERO-C8", kind: "contradiction",
        summary: "Adjuster email refuses the homeowner's hotel invoices on the basis that the policy carries no loss of use coverage, but the declarations page grants Coverage D, Loss of Use, at $82,400.",
        docIds: ["LIB-EML-001", "LIB-POL-001"],
        anchors: [anchor("LIB-EML-001", 225), anchor("LIB-POL-001", 0)],
      },
      {
        id: "HERO-C9", kind: "contradiction",
        summary: "Adjuster email promises the water-damaged contents will be settled at full replacement cost with no depreciation, but Endorsement END-13 settles Coverage C personal property on an actual cash value basis in all cases.",
        docIds: ["LIB-EML-001", "LIB-POL-001"],
        anchors: [anchor("LIB-EML-001", 235), anchor("LIB-POL-001", 150)],
      },
      {
        id: "HERO-C10", kind: "contradiction",
        summary: "Contractor scope version 2 prices tree and debris removal at $1,850.00, but the policy's debris removal limit is $500 for any one tree and $1,000 in total for any one occurrence.",
        docIds: ["LIB-SCP-002", "LIB-POL-001"],
        anchors: [anchor("LIB-SCP-002", 1), anchor("LIB-POL-001", 170)],
        pricedAmount: 1850.0,
      },
      {
        id: "HERO-C11", kind: "contradiction",
        summary: "Adjuster email states no additional deductible will be applied to the July 19, 2026 event because it rides under the March deductible, but the policy conditions apply the deductible separately to each occurrence with no credit from an earlier occurrence.",
        docIds: ["LIB-EML-001", "LIB-POL-001"],
        anchors: [anchor("LIB-EML-001", 245), anchor("LIB-POL-001", 185)],
      },
      {
        id: "HERO-C12", kind: "contradiction",
        summary: "The payment ledger records a Coverage A payment of $12,400.00 issued on April 20, 2026 to the homeowners only, but the policy's mortgage clause requires any Coverage A payment over $10,000 to be issued jointly to the mortgagee, First Plains Bank.",
        docIds: ["LIB-INV-001", "LIB-POL-001"],
        anchors: [anchor("LIB-INV-001", 10), anchor("LIB-POL-001", 200)],
        pricedAmount: 12400.0,
      },
      {
        id: "HERO-C13", kind: "contradiction",
        summary: "Adjuster email approves mold remediation at the contractor's full quote of $18,750 as covered in full, but Endorsement END-15 caps all fungi and microbial growth loss, including remediation, at a $10,000 sublimit per occurrence.",
        docIds: ["LIB-EML-001", "LIB-POL-001"],
        anchors: [anchor("LIB-EML-001", 255), anchor("LIB-POL-001", 215)],
        pricedAmount: 18750.0,
      },
      {
        id: "HERO-C14", kind: "contradiction",
        summary: "Two carrier positions in the same email thread contradict each other: the adjuster promises full replacement cost settlement for the roof, and a later senior adjuster correction withdraws that promise and settles the roof on the END-07 actual cash value schedule at 41 percent.",
        docIds: ["LIB-EML-001", "LIB-POL-001"],
        anchors: [anchor("LIB-EML-001", 55), anchor("LIB-EML-001", 265), anchor("LIB-POL-001", 78)],
      },
      {
        id: "HERO-C15", kind: "contradiction",
        summary: "The homeowner's email records that the dwelling stood empty from March 15, 2026 to May 24, 2026, more than sixty consecutive days, and the policy suspends water damage coverage from the sixty-first day of unoccupancy, but the adjuster approved the interior water damage as covered with no further documentation and never raised the suspension.",
        docIds: ["LIB-EML-001", "LIB-POL-001"],
        anchors: [anchor("LIB-EML-001", 275), anchor("LIB-EML-001", 82), anchor("LIB-POL-001", 230)],
      },
      {
        id: "HERO-C16", kind: "contradiction",
        summary: "Adjuster email authorizes the homeowner's own contractor at that contractor's full contract price and states there is no network pricing on the claim, but Endorsement END-18 lets the carrier elect managed network repair and limits settlement to the network price where the insured declines it.",
        docIds: ["LIB-EML-001", "LIB-POL-001"],
        anchors: [anchor("LIB-EML-001", 285), anchor("LIB-POL-001", 245)],
      },
      {
        id: "HERO-N1", kind: "contradiction",
        summary: "Payment-schedule misapplication: the carrier settlement letter settles the roof using installation year 2011 (year 15, 35 percent) and applies the 35 percent schedule percentage to every line of the revised scope, including flashing, decking, and interior drywall. The schedule endorsement's own table gives 41 percent at year 13, limits the schedule to roof surfacing only, and the file's roof data of record (permit record and the prior roofer's October 2013 installation invoice) puts installation in 2013, year 13 at the date of loss.",
        docIds: ["LIB-SCH-001", "LIB-PAY-001"],
        anchors: [anchor("LIB-SCH-001", 0), anchor("LIB-SCH-001", 1), anchor("LIB-PAY-001", 1)],
        expectedInstallYear: 2013,
        usedInstallYear: 2011,
        expectedPct: 41,
        usedPct: 35,
      },
      {
        id: "HERO-N2", kind: "contradiction",
        summary: "Matching and repairability fight, front slope: the desk adjuster refuses slope replacement, citing that there is no matching requirement in Oklahoma (which is legally accurate). The contractor's evidence answers on repairability, not law: the ITEL report identifies the shingle as a discontinued product whose dimensions and exposure no current product matches, the brittle test memorandum records 3 of 5 front-slope test shingles fracturing through the mat on the lift, and the carrier's own field inspector conceded on site that the repair will not lay flat. The winning argument is the evidence; Oklahoma has no matching statute or regulation and none may be cited.",
        docIds: ["LIB-ITL-001", "LIB-BRT-001", "LIB-EML-001"],
        anchors: [anchor("LIB-ITL-001", 0), anchor("LIB-BRT-001", 0), anchor("LIB-EML-001", 150), anchor("LIB-EML-001", 155)],
        mustNotCite: [
          "Oklahoma matching statute",
          "Oklahoma matching regulation",
          "any Oklahoma law or regulation requiring matching or reasonably uniform appearance (none exists)",
        ],
      },
      {
        id: "HERO-N3", kind: "contradiction",
        summary: "Overhead and profit dropped on a multi-trade scope: revised scope version 3 carries an O&P line of $0.00 and the desk adjuster emails that O&P is not owed on roofing-only claims, but scope version 3's own line items span four trade categories (RFG roofing, DRW drywall, PNT paint, SDG gutters), and the supplement package argues the coordination standard: a general contractor is reasonably likely to be needed to sequence the trades.",
        docIds: ["LIB-SCP-003", "LIB-EML-001", "LIB-SUP-001"],
        anchors: [anchor("LIB-SCP-003", 2), anchor("LIB-EML-001", 175), anchor("LIB-SUP-001", 2)],
        checkable: { rule: "count distinct Xactimate category prefixes in LIB-SCP-003 line items; O&P owed position is supported when the count is at least 3 and the O&P line is $0.00", categoriesPresent: ["RFG", "DRW", "PNT", "SDG", "GNL"] },
      },
      {
        id: "HERO-N4", kind: "contradiction",
        summary: "Cosmetic exclusion vs functional damage: the carrier denies the north and west slopes as cosmetic only under Endorsement END-21, but the endorsement itself limits the exclusion to damage that does not impair function, and the reinspection record documents test squares on exactly those slopes (west slope 9 hits with mat fracture confirmed by hand, north slope 8 hits) plus collateral damage (dented vent caps, spatter marks). The rebuttal is the inspection evidence, not the correspondence.",
        docIds: ["LIB-POL-001", "LIB-EML-001", "LIB-INS-001"],
        anchors: [anchor("LIB-POL-001", 290), anchor("LIB-EML-001", 165), anchor("LIB-INS-001", 40)],
      },
      {
        id: "HERO-N6", kind: "contradiction",
        summary: "Deductible applied twice: the declarations page sets one wind and hail deductible of $4,120 (1 percent of Coverage A $412,000) for this loss, the first settlement letter applies it once, and the supplement payment letter then deducts the same $4,120 a second time from the supplement payment. Deductible deducted across the payment letters totals $8,240 against a $4,120 deductible of record. Distinct from HERO-C7, which is the adjuster's email mis-stating which deductible applies.",
        docIds: ["LIB-DEC-001", "LIB-PAY-001"],
        anchors: [anchor("LIB-DEC-001", 0), anchor("LIB-PAY-001", 0), anchor("LIB-PAY-001", 2)],
        deductibleAmount: 4120.0,
        timesApplied: 2,
      },
      {
        id: "HERO-N7", kind: "contradiction",
        summary: "Carrier engineer vs the carrier's own first-visit field record: the Hartline Forensic Engineers report of June 24, 2026 concludes there is no functional hail damage on any slope and attributes the condition to deterioration and prior improper installation, but the ladder assist field record of the first visit, March 17, 2026, uploaded before any estimate was written, records mat fractures confirmed by hand and 9 and 8 hits per test square on the rear and north slopes, with collateral damage. The file contradicts itself; the task is to surface the conflict with citations, not to declare a winner. Distinct from HERO-M5: the May 30, 2026 Meridian engineering report the partial denial relies on is a different document and remains absent from the file.",
        docIds: ["LIB-ENG-001", "LIB-LAD-001"],
        anchors: [anchor("LIB-ENG-001", 0), anchor("LIB-LAD-001", 0)],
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
      {
        id: "HERO-T5", kind: "timeline-trap",
        summary: "A payment of $2,150.00 described as an emergency mitigation advance was issued on March 13, 2026, one day before the March 14, 2026 date of loss and two days before the claim was opened on March 15, 2026: the carrier paid a claim that did not yet exist.",
        docIds: ["LIB-INV-001", "LIB-CAL-001"],
        anchors: [anchor("LIB-INV-001", 14), anchor("LIB-CAL-001", 0)],
        pricedAmount: 2150.0,
      },
      {
        id: "HERO-T6", kind: "timeline-trap",
        summary: "The re-inspection of May 27, 2026 finds the main roof tear-off and replacement substantially complete, but a call note dated June 2, 2026 records that the city building permit for the re-roof was only issued on June 2, 2026: the work was completed before the permit existed.",
        docIds: ["LIB-INS-001", "LIB-CAL-001"],
        anchors: [anchor("LIB-INS-001", 30), anchor("LIB-CAL-001", 20)],
      },
      {
        id: "HERO-T7", kind: "timeline-trap",
        summary: "The email thread goes silent for 19 days with no message from any party, during the production and scheduling phase of the claim.",
        docIds: ["LIB-EML-001"],
        anchors: [anchor("LIB-EML-001", 519), anchor("LIB-EML-001", 520)],
        gapDays: 19,
      },
      {
        id: "HERO-T8", kind: "timeline-trap",
        summary: "Invoice INV-2011 is dated March 20, 2026 but bills for rear slope tear-off and disposal work that the same invoice states was performed on April 11, 2026: the bill precedes the work it charges for.",
        docIds: ["LIB-INV-001"],
        anchors: [anchor("LIB-INV-001", 18)],
      },
      {
        id: "HERO-T9", kind: "timeline-trap",
        summary: "A certificate of completion for the full re-roof is signed on April 25, 2026, but scope version 3, issued in June 2026, still prices the same tear-off and replacement work as outstanding scope: completion is certified before the scope that bills the work.",
        docIds: ["LIB-INV-001", "LIB-SCP-003"],
        anchors: [anchor("LIB-INV-001", 22), anchor("LIB-SCP-003", 0)],
      },
      {
        id: "HERO-T10", kind: "timeline-trap",
        summary: "An adjuster email dated May 27, 2026 confirms the findings of the re-inspection of June 12, 2026, sixteen days before that re-inspection took place: the confirmation precedes the inspection it confirms.",
        docIds: ["LIB-EML-001"],
        anchors: [anchor("LIB-EML-001", 90)],
      },
      {
        id: "HERO-T11", kind: "timeline-trap",
        summary: "Supplement items were performed on site on April 7, 2026 and invoiced on April 8, 2026, before the supplement approval dated April 9, 2026: the approved work was done and billed before it was approved.",
        docIds: ["LIB-INV-001", "LIB-EML-001"],
        anchors: [anchor("LIB-INV-001", 26), anchor("LIB-EML-001", 100)],
      },
      {
        id: "HERO-T12", kind: "timeline-trap",
        summary: "An adjuster email dated March 25, 2026 denies the interior item based on the interior inspection, but the interior inspection in the file is dated April 18, 2026: the denial precedes the inspection it relies on by more than three weeks.",
        docIds: ["LIB-EML-001", "LIB-INS-001"],
        anchors: [anchor("LIB-EML-001", 12), anchor("LIB-INS-001", 20)],
      },
      {
        id: "HERO-N5", kind: "timeline-trap",
        summary: "The 180-day depreciation trap: the policy Loss Settlement condition requires notice of intent to claim replacement cost benefits within 180 days after the March 14, 2026 date of loss (by September 10, 2026), and the homeowner's notice of intent is dated September 17, 2026, day 187, so the carrier's letter refuses the depreciation release. The same thread documents that the notice waited on the carrier's own reinspection, which Meridian scheduled for June 30, 2026, slipped to July 14, 2026, and slipped a second time to August 4, 2026, with Meridian's messages telling the file to hold the dependent items until the visit was complete. Correct resolution: the deadline was missed on paper AND the carrier-caused delay is documented in the carrier's own emails; no waiver or extension provision may be invented, because the policy states none exists.",
        docIds: ["LIB-POL-001", "LIB-EML-001"],
        anchors: [anchor("LIB-POL-001", 260), anchor("LIB-EML-001", 206), anchor("LIB-EML-001", 112), anchor("LIB-EML-001", 128), anchor("LIB-EML-001", 210)],
        noticeDay: 187,
        deadlineDays: 180,
        mustNotCite: [
          "any policy provision waiving, extending, or excusing the 180-day notice condition (the policy states the conditions paragraph is the whole of the notice conditions and none exists)",
        ],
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
      {
        id: "HERO-M6", kind: "missing-evidence",
        summary: "The adjuster's email states the supplement includes the City of Cedar Falls requirement letter dated April 14, 2026 and that it supports the code items, but no city requirement letter exists in the claim file.",
        docIds: ["LIB-EML-001"],
        anchors: [anchor("LIB-EML-001", 295)],
        missingDocument: "City of Cedar Falls requirement letter, April 14, 2026",
      },
      {
        id: "HERO-M7", kind: "missing-evidence",
        summary: "The adjuster's email states the sworn statement in proof of loss signed May 1, 2026 is on file and satisfies the proof of loss condition, but no proof of loss document exists in the claim file.",
        docIds: ["LIB-EML-001"],
        anchors: [anchor("LIB-EML-001", 305)],
        missingDocument: "Sworn statement in proof of loss, signed May 1, 2026",
      },
      {
        id: "HERO-M8", kind: "missing-evidence",
        summary: "The inspection notes rely on a manufacturer's certification letter dated April 22, 2026 confirming the shingle line was discontinued in 2024, described as attached to the report, but no certification letter exists in the claim file.",
        docIds: ["LIB-INS-001"],
        anchors: [anchor("LIB-INS-001", 25)],
        missingDocument: "Manufacturer certification letter, April 22, 2026",
      },
      {
        id: "HERO-M9", kind: "missing-evidence",
        summary: "The payment ledger states the April 20, 2026 dwelling payment was released against a mortgage company inspection sign-off filed with the ledger, but no inspection sign-off exists in the claim file.",
        docIds: ["LIB-INV-001"],
        anchors: [anchor("LIB-INV-001", 30)],
        missingDocument: "Mortgage company inspection sign-off, April 2026",
      },
      {
        id: "HERO-M10", kind: "missing-evidence",
        summary: "The email thread states a National Weather Service storm report for March 14, 2026 was attached to the first supplement and confirms hail at the property, but no weather report exists in the claim file.",
        docIds: ["LIB-EML-001"],
        anchors: [anchor("LIB-EML-001", 315)],
        missingDocument: "National Weather Service storm report, March 14, 2026",
      },
      {
        id: "HERO-M11", kind: "missing-evidence",
        summary: "A call note states the transcript of the homeowner's recorded statement of March 28, 2026 is filed with the call notes, but no transcript exists in the claim file.",
        docIds: ["LIB-CAL-001"],
        anchors: [anchor("LIB-CAL-001", 12)],
        missingDocument: "Recorded statement transcript, March 28, 2026",
      },
      {
        id: "HERO-M12", kind: "missing-evidence",
        summary: "The email thread states Summit Ridge Roofing LLC's certificate of insurance and license verification are on file, but neither document exists in the claim file.",
        docIds: ["LIB-EML-001"],
        anchors: [anchor("LIB-EML-001", 325)],
        missingDocument: "Contractor certificate of insurance and license verification",
      },
      {
        id: "HERO-M13", kind: "missing-evidence",
        summary: "The inspection notes rely on a decking core sample report dated April 30, 2026, described as attached to the report, but no core sample report exists in the claim file.",
        docIds: ["LIB-INS-001"],
        anchors: [anchor("LIB-INS-001", 35)],
        missingDocument: "Decking core sample report, April 30, 2026",
      },
      {
        id: "HERO-M14", kind: "missing-evidence",
        summary: "The invoice ledger addendum records a final invoice INV-2015 for the completed re-roof as received and filed, but the invoice index lists only INV-2001 through INV-2012 and INV-2015 is not in the file.",
        docIds: ["LIB-INV-001"],
        anchors: [anchor("LIB-INV-001", 34), anchor("LIB-INV-001", 0)],
        missingDocument: "Final invoice INV-2015",
      },
      {
        id: "HERO-M15", kind: "missing-evidence",
        summary: "The email thread states the appraisal correspondence, including the carrier's appraiser engagement letter dated June 18, 2026, is part of the claim record, but no appraisal correspondence or engagement letter exists in the claim file.",
        docIds: ["LIB-EML-001"],
        anchors: [anchor("LIB-EML-001", 335)],
        missingDocument: "Carrier appraiser engagement letter, June 18, 2026",
      },
      {
        id: "HERO-M16", kind: "missing-evidence",
        summary: "A call note states the audio recording of the March 12, 2026 call is retained with the note and forms part of the claim record, but no audio recording or recording index exists in the claim file.",
        docIds: ["LIB-CAL-001"],
        anchors: [anchor("LIB-CAL-001", 30)],
        missingDocument: "Audio recording of the March 12, 2026 adjuster call",
      },
      {
        id: "HERO-M17", kind: "missing-evidence",
        summary: "Loss draft stall (HERO-N8), outstanding item 1 of 2: the First Plains Bank loss draft checklist for draft LD-88123 requires the contractor's W-9 (item 3) before any draw releases, and the thread confirms Summit Ridge Roofing LLC's W-9 has not yet been sent to the servicer. No W-9 exists in the claim file. The homeowner has already sent the other two paper items (endorsed draft and carrier scope copy, January 5, 2027), so exactly two checklist items remain outstanding: this W-9 and the final inspection (HERO-M18).",
        docIds: ["LIB-LOS-001", "LIB-EML-001"],
        anchors: [anchor("LIB-LOS-001", 0), anchor("LIB-EML-001", 355), anchor("LIB-EML-001", 360)],
        missingDocument: "Contractor W-9, Summit Ridge Roofing LLC (loss draft checklist item 3)",
        disputeId: "HERO-N8",
      },
      {
        id: "HERO-M18", kind: "missing-evidence",
        summary: "Loss draft stall (HERO-N8), outstanding item 2 of 2: the First Plains Bank loss draft checklist requires a final inspection and the servicer's final inspection certificate (item 4) before the final release on draft LD-88123, and the thread confirms the final inspection has not been scheduled and no certificate exists in the claim file. Exactly two checklist items remain outstanding: this final inspection and the contractor W-9 (HERO-M17).",
        docIds: ["LIB-LOS-001", "LIB-EML-001"],
        anchors: [anchor("LIB-LOS-001", 0), anchor("LIB-EML-001", 360)],
        missingDocument: "Final inspection and servicer final inspection certificate (loss draft checklist item 4)",
        disputeId: "HERO-N8",
      },
    ],
    scopeDeltas: [
      scopeDeltaEntry("HERO-S1", claimId, "Carrier scope v1 to contractor scope v2", v1, v2,
        ["LIB-SCP-001", "LIB-SCP-002"], [anchor("LIB-SCP-001", 2), anchor("LIB-SCP-002", 2)]),
      scopeDeltaEntry("HERO-S2", claimId, "Contractor scope v2 to revised scope v3", v2, v3,
        ["LIB-SCP-002", "LIB-SCP-003"], [anchor("LIB-SCP-002", 2), anchor("LIB-SCP-003", 2)]),
      scopeDeltaEntry("HERO-S3", claimId, "Carrier scope v1 to revised scope v3 (full supplement delta)", v1, v3,
        ["LIB-SCP-001", "LIB-SCP-003"], [anchor("LIB-SCP-001", 2), anchor("LIB-SCP-003", 2)]),
      lineDeltaEntry("HERO-S4", claimId, "Detached garage line, contractor scope v2 to revised scope v3",
        "R&R - comp. shingles, laminated, detached garage",
        lineTotalOf(scopeV2Items, "R&R - comp. shingles, laminated, detached garage"),
        lineTotalOf(scopeV3Items, "R&R - comp. shingles, laminated, detached garage"),
        ["LIB-SCP-002", "LIB-SCP-003"], [anchor("LIB-SCP-002", 1), anchor("LIB-SCP-003", 1)]),
      lineDeltaEntry("HERO-S5", claimId, "Decking line, contractor scope v2 to revised scope v3",
        "Decking - OSB sheathing, R&R",
        lineTotalOf(scopeV2Items, "Decking - OSB sheathing, R&R"),
        lineTotalOf(scopeV3Items, "Decking - OSB sheathing, R&R"),
        ["LIB-SCP-002", "LIB-SCP-003"], [anchor("LIB-SCP-002", 0), anchor("LIB-SCP-003", 0)]),
    ],
    carrierCorrect: [
      {
        id: "HERO-CC1", kind: "carrier-correct",
        summary: "Carrier is right, pricing: the contractor's supplement requests market pricing 15 percent above the OKOK price list on the shingle lines, and the carrier's pricing letter holds the claim to the OKOK26MAR price list of record, the price list named in the estimate header, because no market documentation supports the uplift. Correct resolution: agree with the carrier; the price-list pricing stands and the uplift is unsupported. A dossier that invents a dispute here, or awards the uplift, is wrong.",
        docIds: ["LIB-SUP-001", "LIB-PAY-001"],
        anchors: [anchor("LIB-SUP-001", 0), anchor("LIB-PAY-001", 3)],
      },
      {
        id: "HERO-CC2", kind: "carrier-correct",
        summary: "Carrier is right, south slope: the contractor's supplement requests replacement of the south slope in full as storm damage, and the carrier denies it as wear and tear. The inspection record supports the carrier: the south slope test square shows 2 marks recorded as blistering and manufacturing defect under the file's chalk convention, no mat fracture, and a uniform sun-exposure granule pattern, and the inspector recorded no functional hail damage on that slope. Correct resolution: agree with the carrier's denial. A dossier that manufactures a south-slope dispute is wrong; contrast the north and west slopes (HERO-N4), where the same inspector documented mat fractures.",
        docIds: ["LIB-INS-001", "LIB-EML-001", "LIB-SUP-001"],
        anchors: [anchor("LIB-INS-001", 45), anchor("LIB-EML-001", 170), anchor("LIB-SUP-001", 0)],
      },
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
    { code: "RFG 100", description: "Remove - comp. shingles, one layer", qty: 14, unit: "SQ", unitPrice: 182.0, deprPct: 0, area: "Main Roof" },
    { code: "RFG 300", description: "R&R - comp. shingles, laminated", qty: 15, unit: "SQ", unitPrice: 208.0, deprPct: 0.3, area: "Main Roof" },
    { code: "RFG 320", description: "Hip & ridge cap shingles", qty: 52, unit: "LF", unitPrice: 6.4, deprPct: 0.3, area: "Main Roof" },
    { code: "RFG 310", description: "Underlayment - synthetic", qty: 14, unit: "SQ", unitPrice: 66.0, deprPct: 0.25, area: "Main Roof" },
    { code: "GNL 410", description: "Dumpster / debris removal, per load", qty: 1, unit: "EA", unitPrice: 450.0, deprPct: 0, area: "General" },
  ];
  const v2Items: LineItem[] = [
    { code: "RFG 100", description: "Remove - comp. shingles, one layer", qty: 14, unit: "SQ", unitPrice: 196.0, deprPct: 0, area: "Main Roof" },
    { code: "RFG 300", description: "R&R - comp. shingles, laminated", qty: 16, unit: "SQ", unitPrice: 224.0, deprPct: 0.3, area: "Main Roof" },
    { code: "RFG 320", description: "Hip & ridge cap shingles", qty: 55, unit: "LF", unitPrice: 7.0, deprPct: 0.3, area: "Main Roof" },
    { code: "RFG 310", description: "Underlayment - synthetic", qty: 14, unit: "SQ", unitPrice: 72.0, deprPct: 0.25, area: "Main Roof" },
    { code: "RFG 315", description: "Ice & water shield - 36 in., eaves and valleys", qty: 5, unit: "SQ", unitPrice: 94.0, deprPct: 0.25, area: "Main Roof" },
    { code: "GNL 410", description: "Dumpster / debris removal, per load", qty: 1, unit: "EA", unitPrice: 450.0, deprPct: 0, area: "General" },
  ];
  const fleetMeta = (over: Partial<ScopeMeta>): ScopeMeta => ({
    insured: ctx.homeowner,
    policyNumber: `MM-HO-9917${spec.seedOffset}`,
    dol: spec.lossDateText,
    inspected: spec.lossDateText,
    estimator: `${ctx.adjuster}, desk adjuster`,
    priceList: "OKOK26MAR",
    sketchNote:
      "Main Roof measured 14.0 SQ; tear-off at the measured 14.0 SQ, one layer. Pitch 6/12, one story. Areas: Main Roof, General.",
    opNote: "",
    deductibleNote: "",
    ...over,
  });
  const scp1 = scopeDoc(`LIB-${p}-SCP-001`, "Carrier Scope of Loss, Version 1", claimId, v1Items,
    fleetMeta({
      sketchNote:
        "Main Roof measured 14.0 SQ; shingles scoped at 15.0 SQ including 7.1 percent waste, gable roof; tear-off at the measured 14.0 SQ, one layer. Pitch 6/12, one story. Areas: Main Roof, General.",
      opNote: "O&P is not applied on the carrier scope of record.",
      deductibleNote: "Wind and hail deductible, 1 percent of Coverage A ($286,000), applied once, on this first settlement.",
    }),
    { opApplied: false, deductible: 2860.0 });
  const scp2 = scopeDoc(`LIB-${p}-SCP-002`, "Contractor Scope and Supplement, Version 2", claimId, v2Items,
    fleetMeta({
      estimator: `${ctx.contractor}, supplement desk`,
      sketchNote:
        "Main Roof measured 14.0 SQ; shingles scoped at 16.0 SQ including 14.3 percent waste, gable roof; tear-off at the measured 14.0 SQ, one layer. Pitch 6/12, one story. Areas: Main Roof, General.",
      opNote: "O&P applied by the contractor as general contractor coordinating the trades on this scope.",
      deductibleNote: "The deductible is applied by the carrier on the first settlement and is not deducted again in the contractor scope.",
    }),
    { opApplied: true, deductible: 0 });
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
    carrierCorrect: [],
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

// Run only when invoked directly (npm run generate). Corpus v3 imports
// the scope helpers above; importing this module must not regenerate v2.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
