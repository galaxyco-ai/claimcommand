// Deterministic filler generation: realistic claim correspondence built from
// templates and a seeded PRNG. No lorem ipsum anywhere.

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick<T>(rng: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

export function int(rng: () => number, lo: number, hi: number): number {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

export function fmtDate(d: Date): string {
  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  return `${months[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(d: Date, n: number): Date {
  const out = new Date(d.getTime());
  out.setUTCDate(out.getUTCDate() + n);
  return out;
}

const SUBJECTS = [
  "the north-facing slope", "the ridge cap along the main roof plane",
  "the valley where the garage roof meets the house", "the shingle field above the primary bedroom",
  "the flashing around the chimney", "the vent stack on the rear slope",
  "the gutter run along the front elevation", "the drip edge on the east slope",
  "the underlayment beneath the damaged section", "the decking near the eave",
  "the ceiling drywall in the upstairs hallway", "the insulation in the attic bay",
  "the fascia board behind the front gutter", "the soffit panels near the porch",
  "the counter flashing at the side wall", "the pipe boot on the front slope",
  "the step flashing along the dormer cheek", "the exhaust cap above the kitchen",
  "the decking at the ridge line", "the ice and water shield at the eave",
  "the starter course along the rake", "the hip shingles on the east plane",
];

const OBSERVATIONS = [
  "shows creasing consistent with wind uplift",
  "has granule loss across roughly a third of its surface",
  "tested brittle when a test square was lifted",
  "shows exposed fasteners where tabs have torn away",
  "has staining that predates the reported date of loss",
  "shows fresh scarring consistent with hail impact",
  "has sealant strip failure along multiple courses",
  "shows moisture readings above the surrounding material",
  "appears to have been patched at least once before",
  "shows displacement of several tabs along the rake edge",
  "has impact marks that do not penetrate the mat",
  "shows curling at the tab corners on the sun-facing plane",
  "has a torn keyway exposing the course below",
  "shows granule accumulation in the gutter below it",
  "tested soft underfoot, consistent with deteriorated decking beneath",
];

const ACTIONS = [
  "Photographs were taken from the ladder and from the roof surface and uploaded to the claim file",
  "The area was measured twice and the measurements were reconciled against the EagleView totals of record",
  "Hits inside the test square were circled in chalk and blistering was squared, per the file convention",
  "The homeowner was present for this portion of the inspection and confirmed the history",
  "Temporary covering was checked and found secure for the time being",
  "The ladder assist uploaded the photo set, and the desk adjuster is writing the estimate of record from the report",
  "Samples were not removed at this visit, pending the carrier's direction",
  "The contractor representative walked the slope with the inspector, meet on site",
  "Moisture readings were taken at three points and recorded in the visit notes",
  "The slope was photographed from the ground because the pitch made walking it unsafe",
  "A brittle test was performed on a sample tab and the result was photographed",
  "The measurement was checked against the aerial measurement report and agreed to the square",
];

const CORRESPONDENCE = [
  "Thank you for sending the documentation over. I have added it to the claim file and flagged the open items for the adjuster of record.",
  "Following up on our call, this note confirms the items we discussed and the documents each side still owes the file.",
  "The file has been reviewed again this week. Nothing about the coverage position has changed, and the open items below remain outstanding.",
  "Please treat this message as the current status summary. Earlier summaries in this thread are superseded where they conflict with this one.",
  "The estimate of record will issue from the desk adjuster once the ladder assist report is uploaded. The field visit alone does not set the scope.",
  "Your supplement has been assigned for review at the supplement desk. Each line will be answered in the order it appears in the contractor's estimate.",
  "For the record, the homeowner asked that all scheduling go through the contractor's office until the interior work is complete.",
  "The payment ledger was reconciled against the invoices on file. Any difference is called out in the scope comparison, not in this thread.",
  "The reinspection was rescheduled once. The new date is reflected in the call notes and in the task list, and the contractor is invited to meet on site.",
  "This claim remains open. The next step belongs to the party named in the most recent task entry, and the file will note when it is done.",
  "The desk review compared the revised estimate against the prior version line by line. The differences are itemized in the scope documents, not in this thread.",
  "A second reviewer looked at the coverage questions this week and concurred with the positions already stated in this thread.",
  "The homeowner reported that the temporary covering is holding through the recent rain, and no new interior damage was reported on this call.",
  "Production scheduling is waiting on material availability. The supplier confirmed the shingle order is placed but has not confirmed a delivery date.",
  "The mortgage company's loss draft department asked for the standard documentation packet again. It was sent from the ledger documents already on file.",
  "The direction to pay signed by the homeowner is noted; it does not change the loss draft checklist the servicer is working from.",
  "Recoverable depreciation stays withheld until the completion documents are in. That release is a paperwork step, not a new coverage decision.",
];

const ADMIN = [
  "File note entered by the claim support unit after the weekly review.",
  "Document received, indexed, and assigned a Library identifier on receipt.",
  "This page is part of the continuous claim record and is retained in full.",
  "Cross-reference: see the scope versions and the inspection notes for the same period.",
  "No coverage determination is made on this page; determinations appear in the correspondence record.",
];

export interface FillerContext {
  homeowner: string;
  adjuster: string;
  contractor: string;
  claimNumber: string;
  carrier: string;
}

const DETAILS = [
  (u: string, a: number, b: number) => `Detail logged under ${u}: the moisture probe read ${a} percent at the marked point, against ${b} percent in the dry reference area.`,
  (u: string, a: number, b: number) => `Logged as ${u}: photograph ${a} of ${b} in this visit set covers the area described above.`,
  (u: string, a: number, b: number) => `Measurement note ${u}: the damaged run measured ${a} feet ${b} inches along the eave, checked twice.`,
  (u: string, a: number, b: number) => `Under ${u} the inspector recorded ${a} damaged shingles in the test square, ${b} of them creased through the mat.`,
  (u: string, a: number, b: number) => `File detail ${u}: granule loss in the sample area was estimated at ${a} percent, with ${b} exposed fasteners counted.`,
];

// One paragraph of realistic claim prose, roughly 90 to 140 words. When a
// unique entry reference is supplied, a detail sentence carrying that
// reference and seeded measurements is appended, so no two generated
// paragraphs in the corpus are ever identical.
export function fillerParagraph(rng: () => number, ctx: FillerContext, uniq?: string): string {
  const kind = rng();
  let body: string;
  if (kind < 0.45) {
    const s1 = `${cap(pick(rng, SUBJECTS))} ${pick(rng, OBSERVATIONS)}.`;
    const s2 = pick(rng, ACTIONS) + ".";
    const s3 = `${cap(pick(rng, SUBJECTS))} ${pick(rng, OBSERVATIONS)}, and the inspector's notes record the condition in the same terms used in the photo captions.`;
    const s4 = pick(rng, ACTIONS) + ".";
    body = [s1, s2, s3, s4].join(" ");
  } else if (kind < 0.85) {
    const c1 = pick(rng, CORRESPONDENCE);
    const c2 = pick(rng, CORRESPONDENCE);
    const c3 = pick(rng, [
      `Questions on this claim can be directed to ${ctx.adjuster} at ${ctx.carrier}, referencing claim ${ctx.claimNumber}, or to ${ctx.contractor} on the contractor side.`,
      `Correspondence on claim ${ctx.claimNumber} goes to ${ctx.adjuster} at ${ctx.carrier}; the contractor of record is ${ctx.contractor}.`,
      `The file contact for the carrier is ${ctx.adjuster}; ${ctx.contractor} handles scheduling and production questions for the homeowner.`,
      `Reference claim ${ctx.claimNumber} in any reply so the message is filed against the correct loss.`,
    ]);
    body = [c1, c2, c3].join(" ");
  } else {
    const a1 = pick(rng, ADMIN);
    const a2 = pick(rng, CORRESPONDENCE);
    const a3 = pick(rng, [
      `${ctx.homeowner}'s property file, claim ${ctx.claimNumber}, remains the controlling record for this loss.`,
      `This entry belongs to claim ${ctx.claimNumber} and is retained with the rest of the claim record.`,
      `Entered for the ${ctx.carrier} claim file on the ${ctx.homeowner} loss, claim ${ctx.claimNumber}.`,
      `The claim support unit maintains this record for claim ${ctx.claimNumber} until the claim is closed.`,
    ]);
    body = [a1, a2, a3].join(" ");
  }
  if (uniq) {
    const detail = pick(rng, DETAILS);
    body = `${body} ${detail(uniq, int(rng, 3, 48), int(rng, 1, 11))}`;
  }
  return body;
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// One page of filler: heading is added by the caller; this returns body text
// of roughly 2,800 to 3,200 characters. When a file reference is supplied
// it is stamped at the head of the page, the way a continuously paginated
// claim record carries a Bates-style entry number on every page, so no two
// pages in a document are ever identical.
export function fillerPage(rng: () => number, ctx: FillerContext, ref?: string): string {
  const paras: string[] = [];
  if (ref) {
    paras.push(
      pick(rng, [
        `Claim file entry ${ref}. Continuous claim record, retained in full.`,
        `File reference ${ref}, claim ${ctx.claimNumber}. Page of the continuous claim record.`,
        `Record entry ${ref}. Indexed to claim ${ctx.claimNumber} on receipt.`,
      ]),
    );
  }
  let len = paras.join("").length;
  let j = 0;
  while (len < 2700) {
    j += 1;
    const p = fillerParagraph(rng, ctx, ref ? `${ref}-${j}` : undefined);
    paras.push(p);
    len += p.length + 2;
  }
  return paras.join("\n\n");
}
