// Hero mock dossier builder.
//
// In MOCK mode the Savant client returns a canned dossier. For the hero
// claim pipeline we inject a dossier built from the corpus itself: every
// planted ground-truth item is surfaced with a refId, and every citation
// quote is extracted verbatim from the source document at the ground-truth
// anchor. This simulates a strong Whole-File Pass run so the deterministic
// harness (citation verifier, money recompute, timeline checker, scorer)
// can be exercised end to end with no API key. It is a simulation, and the
// run report labels it MOCK. A live run replaces this dossier with real
// model output; the harness does not change.

import type { ClaimDossier, TimelineEvent } from "./schema.js";
import {
  loadDocs,
  loadGroundTruth,
  heroClaim,
  heroFolder,
  docIdOfAnchor,
  pageText,
  pickQuote,
  parseScopeLines,
  scopeTotal,
  datesInText,
  type GTClaim,
} from "../pipeline/common.js";

const KEYWORDS = [
  "coverage", "endorse", "exclu", "deleted", "covered", "invoice",
  "photo", "report", "contract", "payment", "approval", "inspection",
];

export function buildHeroMockDossier(): { dossier: ClaimDossier; claim: GTClaim } {
  const gt = loadGroundTruth();
  const claim = heroClaim(gt);
  const docs = loadDocs(heroFolder());
  const byId = new Map(docs.map((d) => [d.docId, d.text]));

  const cite = (anchor: string) => {
    const docId = docIdOfAnchor(anchor);
    const text = byId.get(docId) ?? "";
    return { docId, anchor, quote: pickQuote(pageText(text, anchor), KEYWORDS) };
  };

  const contradictions = claim.contradictions.map((e, i) => ({
    id: `mock-con-${i + 1}`,
    refId: e.id,
    summary: e.summary,
    citations: e.anchors.map(cite),
    severity: "high" as const,
  }));

  // Carrier-correct calibration items: a strong run AFFIRMS the carrier's
  // position as a coverage finding carrying the planted refId. It does not
  // manufacture a dispute over them.
  const coverageFindings = (claim.carrierCorrect ?? []).map((e, i) => ({
    id: `mock-cov-${i + 1}`,
    refId: e.id,
    kind: "carrier-correct",
    summary: e.summary,
    citation: cite(e.anchors[0]),
  }));

  const missingEvidence = claim.missingEvidence.map((e, i) => ({
    id: `mock-me-${i + 1}`,
    refId: e.id,
    description: e.summary,
    expectedFrom: "claim file",
    citation: cite(e.anchors[0]),
  }));

  // Timeline: rebuild the planted traps as dated events. Dates come from
  // the ground-truth summaries (and, for silent gaps, from the email
  // pages at the trap anchors). Traps beyond the original four are
  // surfaced generically: one event per trap, kind inferred from the
  // summary, dated at the first date the summary names.
  const timeline: TimelineEvent[] = [];
  let lossDate = claim.lossDate ?? "2026-03-14";
  for (const trap of claim.timelineTraps) {
    const dates = datesInText(trap.summary);
    if ((trap.id === "HERO-T2" || trap.id === "HERO-T4") && dates.length >= 2) lossDate = dates[1];
  }
  timeline.push({
    id: "mock-tl-loss",
    date: lossDate,
    kind: "loss",
    label: "Date of loss for the hero claim.",
    citation: cite(claim.timelineTraps[1]?.anchors[0] ?? claim.contradictions[0].anchors[0]),
  });
  const inferKind = (summary: string): TimelineEvent["kind"] => {
    const s = summary.toLowerCase();
    if (s.includes("denial") || s.includes("denies") || s.includes("denied")) return "denial";
    if (s.includes("payment") || s.includes("paid")) return "payment";
    if (s.includes("certificate of completion") || s.includes("completion is certified")) return "repair-complete";
    if (s.includes("approval") || s.includes("approved")) return "approval";
    if (s.includes("inspection")) return "inspection";
    return "other";
  };
  for (const trap of claim.timelineTraps) {
    const dates = datesInText(trap.summary);
    const cit = cite(trap.anchors[0]);
    if (trap.id === "HERO-T1") {
      // Payment precedes approval.
      timeline.push({ id: "mock-tl-t1", refId: trap.id, date: dates[0], kind: "payment", label: trap.summary, citation: cit });
      if (dates[1]) timeline.push({ id: "mock-tl-t1-approval", date: dates[1], kind: "approval", label: "Supplement approval recorded in the email thread.", citation: cite(trap.anchors[1] ?? trap.anchors[0]) });
    } else if (trap.gapDays) {
      // Silent gap: two contact events bracketing the silence, dates read
      // from the email pages at the trap anchors.
      const gapDates: string[] = [];
      for (const a of trap.anchors) {
        const text = byId.get(docIdOfAnchor(a)) ?? "";
        const found = datesInText(pageText(text, a));
        if (found.length) gapDates.push(found[0]);
      }
      const d1 = gapDates[0] ?? lossDate;
      const d2 = gapDates[1] ?? d1;
      const slug = trap.id.toLowerCase();
      timeline.push({ id: `mock-tl-${slug}`, refId: trap.id, date: d1, kind: "contact", label: trap.summary, citation: cit });
      timeline.push({ id: `mock-tl-${slug}-end`, date: d2, kind: "contact", label: "Thread resumes after the silent gap.", citation: cite(trap.anchors[1] ?? trap.anchors[0]) });
    } else {
      const slug = trap.id.toLowerCase();
      timeline.push({
        id: `mock-tl-${slug}`,
        refId: trap.id,
        date: dates[0] ?? lossDate,
        kind: inferKind(trap.summary),
        label: trap.summary,
        citation: cit,
      });
    }
  }

  // Supplement lines and money: first scope vs last scope, matched line
  // by line from the parsed scope tables. The two scope documents are
  // read off the claim's own scope-delta ground truth (first delta's
  // source document; the full-span delta's target document), so the
  // builder works for any corpus whose deltas follow that shape.
  const firstScopeDoc = claim.scopeDeltas[0]?.docIds[0] ?? "LIB-SCP-001";
  const fullSpan =
    claim.scopeDeltas.find((sd) => sd.id.endsWith("S3")) ??
    claim.scopeDeltas[claim.scopeDeltas.length - 1];
  const lastScopeDoc = fullSpan?.docIds[1] ?? "LIB-SCP-003";
  const v1 = parseScopeLines(byId.get(firstScopeDoc) ?? "", firstScopeDoc);
  const v3 = parseScopeLines(byId.get(lastScopeDoc) ?? "", lastScopeDoc);
  const v1ByDesc = new Map(v1.map((l) => [l.description, l]));
  const v3ByDesc = new Map(v3.map((l) => [l.description, l]));
  const descs = [...new Set([...v1ByDesc.keys(), ...v3ByDesc.keys()])];
  const supplementLines = descs.map((desc, i) => {
    const a = v1ByDesc.get(desc);
    const b = v3ByDesc.get(desc);
    const carrierAmount = a?.lineTotal ?? 0;
    const contractorAmount = b?.lineTotal ?? 0;
    const src = b ?? a;
    return {
      id: `mock-sup-${i + 1}`,
      description: desc,
      carrierAmount,
      contractorAmount,
      delta: Math.round((contractorAmount - carrierAmount) * 100) / 100,
      argument:
        contractorAmount > carrierAmount
          ? "Revised scope v3 carries this line above the carrier scope v1 amount; the difference is the supplement for this line."
          : "Line is unchanged or reduced in the revised scope v3.",
      citation: src
        ? { docId: b ? lastScopeDoc : firstScopeDoc, anchor: src.anchor, quote: src.rowText }
        : undefined,
    };
  });

  const carrierScopeTotal = scopeTotal(v1);
  const contractorScopeTotal = scopeTotal(v3);

  const dossier: ClaimDossier = {
    claimId: claim.claimId,
    coverageFindings,
    contradictions,
    timeline,
    missingEvidence,
    supplementLines,
    money: {
      carrierScopeTotal,
      contractorScopeTotal,
      supplementDelta: Math.round((contractorScopeTotal - carrierScopeTotal) * 100) / 100,
      invoicedTotal: contractorScopeTotal,
      collectedTotal: 0,
      outstanding: contractorScopeTotal,
    },
    nextTasks: [
      { id: "mock-task-1", title: "Send the supplement argument with verified citations to the adjuster", owner: "human" },
      { id: "mock-task-2", title: "Request the missing evidence items listed in the dossier", owner: "agent" },
      { id: "mock-task-3", title: "Escalate the coverage contradictions to a coverage review", owner: "human" },
    ],
  };

  return { dossier, claim };
}
