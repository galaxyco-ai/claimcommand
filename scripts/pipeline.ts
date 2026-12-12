// End-to-end Whole-File Pass pipeline, MOCK mode.
// npm run pipeline:mock
//
// pack -> Savant dossier (mock) -> schema validation -> citation verifier
// -> money recompute -> timeline checker -> ground-truth scorer -> report.
// Runs clean with no API key: the client is constructed with mock: true and
// a hero-claim mock dossier built from the corpus (see savant/hero-mock.ts).
// Every number in the report is produced by the deterministic harness.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SavantClient } from "../savant/savant.js";
import { validateDossier } from "../savant/schema.js";
import { buildHeroMockDossier } from "../savant/hero-mock.js";
import { verifyCitations } from "../harness/citations.js";
import { recomputeMoney } from "../harness/money.js";
import { checkTimeline } from "../harness/timeline.js";
import { scoreDossier } from "../harness/scorer.js";
import {
  REPO,
  corpusId,
  heroFolder,
  packDirAbs,
  kindFor,
  loadDocs,
  scorerGroundTruth,
  writeRunReport,
  scoreTableMd,
  parseScopeLines,
  scopeTotal,
  type RunReport,
} from "../pipeline/common.js";

async function main(): Promise<void> {
  const packPath = join(packDirAbs(), "context-pack.txt");
  const manifestPath = join(packDirAbs(), "pack-manifest.json");
  if (!existsSync(packPath) || !existsSync(manifestPath)) {
    console.log("Pack missing; running the packer first...");
    const packer = corpusId() === "v3" ? "packer/pack-v3.ts" : "packer/pack.ts";
    execFileSync("npx", ["tsx", packer], { cwd: REPO, stdio: "inherit" });
  }
  const packText = readFileSync(packPath, "utf8");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
    sha256: string;
    totalEstimatedTokens: number;
  };

  const docs = loadDocs(heroFolder());
  const { dossier: mockDossier, claim } = buildHeroMockDossier();

  const client = new SavantClient({ mock: true, mockDossier });
  const run = await client.runDossier(packText, { effort: "high", promptVersion: "dossier-v1" });

  const validation = validateDossier(run.dossier);
  if (!validation.ok) {
    throw new Error(`dossier failed schema validation: ${validation.errors.join("; ")}`);
  }

  const citations = verifyCitations(run.dossier, docs);
  const verified = citations.dossier;
  const money = recomputeMoney(verified);
  const timeline = checkTimeline(verified.timeline, { gapThresholdDays: 14 });
  const score = scoreDossier(verified, scorerGroundTruth(claim), docs);

  // Dollar ground truth: every scope delta recomputed from parsed line
  // items of the scope documents it spans (v1 -> v2, v2 -> v3, v1 -> v3).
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
        // Line-level delta: recompute the named line in each scope doc.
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
    kind: kindFor("savant-mock"),
    mock: true,
    label:
      corpusId() === "v3"
        ? "Savant Whole-File Pass, corpus v3 (MOCK mode, simulated strong run)"
        : "Savant Whole-File Pass (MOCK mode, simulated strong run)",
    generatedAt: new Date().toISOString(),
    claimId: claim.claimId,
    packHash: manifest.sha256,
    packEstimatedTokens: manifest.totalEstimatedTokens,
    ledger: run.ledger,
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
      "MOCK mode: no live Savant call was made. The dossier is a simulated strong run built from the corpus (savant/hero-mock.ts); the harness verification and scoring are real.",
      "A live run (SUBQ_API_KEY set, mock off) replaces the dossier source; every harness step is unchanged.",
      "Scorer semantics: the unmatched items are ordinary timeline events (the loss itself, approvals, thread-resume contacts after silent gaps) that carry no ground-truth id; the scorer counts any unscored-category item without a planted match as hallucinated.",
    ],
  };

  const dir = writeRunReport(report);
  console.log(`Report written to ${dir}`);
  console.log("");
  console.log(scoreTableMd(report));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
