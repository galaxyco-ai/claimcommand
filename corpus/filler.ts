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
];

const ACTIONS = [
  "Photographs were taken from the ladder and from the roof surface and added to the file",
  "The area was measured twice and the measurements were reconciled against the sketch",
  "A chalk outline was drawn so the damage pattern can be compared against the photo set",
  "The homeowner was present for this portion of the inspection and confirmed the history",
  "Temporary covering was checked and found secure for the time being",
  "The findings were noted for the scope writer before the estimate was drafted",
  "Samples were not removed at this visit, pending the carrier's direction",
  "The contractor representative walked the slope with the inspector",
];

const CORRESPONDENCE = [
  "Thank you for sending the documentation over. I have added it to the claim file and flagged the open items for the adjuster of record.",
  "Following up on our call, this note confirms the items we discussed and the documents each side still owes the file.",
  "The file has been reviewed again this week. Nothing about the coverage position has changed, and the open items below remain outstanding.",
  "Please treat this message as the current status summary. Earlier summaries in this thread are superseded where they conflict with this one.",
  "We are still waiting on the field notes before the next version of the estimate can be finalized. Once they arrive the scope will be reissued.",
  "The supplement package was received and logged. Each line will be answered in the order it appears in the contractor's estimate.",
  "For the record, the homeowner asked that all scheduling go through the contractor's office until the interior work is complete.",
  "The payment ledger was reconciled against the invoices on file. Any difference is called out in the scope comparison, not in this thread.",
  "Weather delayed the scheduled inspection once. The rescheduled date is reflected in the call notes and in the task list.",
  "This claim remains open. The next step belongs to the party named in the most recent task entry, and the file will note when it is done.",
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

// One paragraph of realistic claim prose, roughly 90 to 140 words.
export function fillerParagraph(rng: () => number, ctx: FillerContext): string {
  const kind = rng();
  if (kind < 0.45) {
    const s1 = `${cap(pick(rng, SUBJECTS))} ${pick(rng, OBSERVATIONS)}.`;
    const s2 = pick(rng, ACTIONS) + ".";
    const s3 = `${cap(pick(rng, SUBJECTS))} ${pick(rng, OBSERVATIONS)}, and the inspector's notes record the condition in the same terms used in the photo captions.`;
    const s4 = pick(rng, ACTIONS) + ".";
    return [s1, s2, s3, s4].join(" ");
  }
  if (kind < 0.85) {
    const c1 = pick(rng, CORRESPONDENCE);
    const c2 = pick(rng, CORRESPONDENCE);
    const c3 = `Questions on this claim can be directed to ${ctx.adjuster} at ${ctx.carrier}, referencing claim ${ctx.claimNumber}, or to ${ctx.contractor} on the contractor side.`;
    return [c1, c2, c3].join(" ");
  }
  const a1 = pick(rng, ADMIN);
  const a2 = pick(rng, CORRESPONDENCE);
  const a3 = `${ctx.homeowner}'s property file, claim ${ctx.claimNumber}, remains the controlling record for this loss.`;
  return [a1, a2, a3].join(" ");
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// One page of filler: heading is added by the caller; this returns body text
// of roughly 2,800 to 3,200 characters.
export function fillerPage(rng: () => number, ctx: FillerContext): string {
  const paras: string[] = [];
  let len = 0;
  while (len < 2700) {
    const p = fillerParagraph(rng, ctx);
    paras.push(p);
    len += p.length + 2;
  }
  return paras.join("\n\n");
}
