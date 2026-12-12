// Re-grade a saved dossier against ground truth with the current harness.
// npm run rescore -- --run-dir runs/<dir> --claim hero|fleet-002|fleet-003
//
// Used when scorer semantics change after a live run: the dossier (the
// expensive model output) is re-verified and re-scored deterministically,
// and report.json / report.md in the run directory are rewritten in place.
// The original ledger entry in the report is preserved untouched.

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ClaimDossier } from "../savant/schema.js";
import { validateDossier } from "../savant/schema.js";
import { verifyCitations } from "../harness/citations.js";
import { recomputeMoney } from "../harness/money.js";
import { checkTimeline } from "../harness/timeline.js";
import { scoreDossier } from "../harness/scorer.js";
import {
  REPO,
  loadDocs,
  loadGroundTruth,
  heroClaim,
  scorerGroundTruth,
  parseScopeLines,
  scopeTotal,
  renderReportMd,
  type RunReport,
} from "../pipeline/common.js";

function arg(name: string): string {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0 || !process.argv[i + 1]) throw new Error(`--${name} is required`);
  return process.argv[i + 1];
}

function main(): void {
  const runDir = join(REPO, arg("run-dir"));
  const claimArg = arg("claim");
  const gt = loadGroundTruth();
  const FLEET_IDS: Record<string, string> = {
    "fleet-002": "MM-2026-05231",
    "fleet-003": "MM-2026-06388",
  };
  const claim =
    claimArg === "hero"
      ? heroClaim(gt)
      : gt.claims.find((x) => x.claimId === FLEET_IDS[claimArg]);
  if (!claim) throw new Error(`claim ${claimArg} not in ground truth`);
  const docs = loadDocs(claimArg === "hero" ? "hero" : claimArg);

  const old = JSON.parse(readFileSync(join(runDir, "report.json"), "utf8")) as RunReport;
  const raw = JSON.parse(readFileSync(join(runDir, "dossier.json"), "utf8")) as ClaimDossier;
  const validation = validateDossier(raw);
  if (!validation.ok) throw new Error(`dossier failed schema validation: ${validation.errors.join("; ")}`);

  const citations = verifyCitations(raw, docs);
  const verified = citations.dossier;
  writeFileSync(join(runDir, "dossier-verified.json"), JSON.stringify(verified, null, 2) + "\n", "utf8");
  const money = recomputeMoney(verified);
  const timeline = checkTimeline(verified.timeline, { gapThresholdDays: 14 });
  const score = scoreDossier(verified, scorerGroundTruth(claim), docs);

  const byId = new Map(docs.map((d) => [d.docId, d.text]));
  const totalsByDoc = new Map<string, number>();
  for (const sd of claim.scopeDeltas) {
    for (const docId of sd.docIds) {
      if (!totalsByDoc.has(docId)) {
        totalsByDoc.set(docId, scopeTotal(parseScopeLines(byId.get(docId) ?? "", docId)));
      }
    }
  }
  const dollars = {
    checks: claim.scopeDeltas.map((sd) => {
      const lineDesc = (sd as { lineDescription?: string }).lineDescription;
      let recomputedDelta: number;
      if (lineDesc) {
        const lineIn = (docId: string) =>
          parseScopeLines(byId.get(docId) ?? "", docId).find((l) => l.description === lineDesc)
            ?.lineTotal ?? 0;
        recomputedDelta = Math.round((lineIn(sd.docIds[1]) - lineIn(sd.docIds[0])) * 100) / 100;
      } else {
        recomputedDelta =
          Math.round(((totalsByDoc.get(sd.docIds[1]) ?? 0) - (totalsByDoc.get(sd.docIds[0]) ?? 0)) * 100) / 100;
      }
      return { id: sd.id, expectedDelta: sd.delta, recomputedDelta, ok: Math.abs(recomputedDelta - sd.delta) < 0.005 };
    }),
    allCorrect: false,
  };
  dollars.allCorrect = dollars.checks.every((c) => c.ok) && money.ok;

  const report: RunReport = {
    ...old,
    schemaValid: validation.ok,
    citations: {
      total: citations.total,
      verified: citations.verified,
      verifiedRate: citations.verifiedRate,
      struck: citations.struck,
    },
    money: { ok: money.ok, recomputed: money.recomputed, discrepancies: money.discrepancies },
    timeline: { ok: timeline.ok, issues: timeline.issues },
    score: {
      planted: score.counts.planted,
      found: score.counts.found,
      missed: score.counts.missed,
      hallucinated: score.counts.hallucinated,
      foundIds: score.found,
      missedIds: score.missed,
      hallucinatedIds: score.hallucinated,
      citationVerifiedRate: score.citationVerifiedRate,
    },
    dollars,
    notes: [
      ...old.notes,
      "Re-scored in place by scripts/rescore.ts after the scorer gained evidence (citation-anchor) matching; the dossier and ledger are the original live run, unchanged.",
    ],
  };
  writeFileSync(join(runDir, "report.json"), JSON.stringify(report, null, 2) + "\n", "utf8");
  writeFileSync(join(runDir, "report.md"), renderReportMd(report), "utf8");
  console.log(
    `Rescored ${runDir}: found ${score.counts.found}/${score.counts.planted}, missed ${score.counts.missed}, hallucinated ${score.counts.hallucinated}, citations ${citations.verified}/${citations.total}, money ${money.ok ? "clean" : "NOT clean"}`,
  );
}

main();
