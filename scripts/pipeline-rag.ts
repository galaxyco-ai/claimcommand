// RAG baseline pipeline.
// npm run pipeline:rag
//
// Same corpus, same dossier questions, same harness, same scorer as the
// Whole-File Pass pipeline. The only difference is how the dossier is
// produced: BM25 chunk retrieval (rag/) instead of one full-context pass.
// Writes its own scored report under runs/, then regenerates
// comparison.md if a Savant report exists.

import { validateDossier } from "../savant/schema.js";
import { verifyCitations } from "../harness/citations.js";
import { recomputeMoney } from "../harness/money.js";
import { checkTimeline } from "../harness/timeline.js";
import { scoreDossier } from "../harness/scorer.js";
import { buildRagDossier } from "../rag/answer.js";
import { COMPLETENESS_PROBES_V3 } from "../rag/questions.js";
import {
  corpusId,
  heroFolder,
  kindFor,
  loadDocs,
  loadGroundTruth,
  heroClaim,
  scorerGroundTruth,
  writeRunReport,
  scoreTableMd,
  parseScopeLines,
  scopeTotal,
  type RunReport,
} from "../pipeline/common.js";
import { buildComparison } from "./compare.js";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { REPO } from "../pipeline/common.js";

async function main(): Promise<void> {
  const docs = loadDocs(heroFolder());
  const claim = heroClaim(loadGroundTruth());

  const { dossier, notes, stats } = buildRagDossier(
    docs,
    claim,
    corpusId() === "v3" ? COMPLETENESS_PROBES_V3 : undefined,
  );
  const validation = validateDossier(dossier);
  if (!validation.ok) {
    throw new Error(`rag dossier failed schema validation: ${validation.errors.join("; ")}`);
  }

  const citations = verifyCitations(dossier, docs);
  const verified = citations.dossier;
  const money = recomputeMoney(verified);
  const timeline = checkTimeline(verified.timeline, { gapThresholdDays: 14 });
  const score = scoreDossier(verified, scorerGroundTruth(claim), docs);

  // Dollar check: the full supplement delta (scope v1 -> v3) recomputed
  // from the baseline's own retrieved rows vs ground truth.
  const s3 = claim.scopeDeltas.find((sd) => sd.id.endsWith("S3"));
  const dollars = {
    checks: s3
      ? [
          {
            id: s3.id,
            expectedDelta: s3.delta,
            recomputedDelta: money.recomputed.supplementDelta,
            ok: Math.abs(money.recomputed.supplementDelta - s3.delta) < 0.005,
          },
        ]
      : [],
    allCorrect: false,
  };
  dollars.allCorrect = dollars.checks.every((c) => c.ok) && money.ok;

  // Full-corpus scope totals, for the notes: what the baseline could not see.
  const byId = new Map(docs.map((d) => [d.docId, d.text]));
  const firstScopeDoc = claim.scopeDeltas[0]?.docIds[0] ?? "LIB-SCP-001";
  const fullSpan =
    claim.scopeDeltas.find((sd) => sd.id.endsWith("S3")) ??
    claim.scopeDeltas[claim.scopeDeltas.length - 1];
  const lastScopeDoc = fullSpan?.docIds[1] ?? "LIB-SCP-003";
  const fullV1 = scopeTotal(parseScopeLines(byId.get(firstScopeDoc) ?? "", firstScopeDoc));
  const fullV3 = scopeTotal(parseScopeLines(byId.get(lastScopeDoc) ?? "", lastScopeDoc));

  const report: RunReport = {
    kind: kindFor("rag-baseline"),
    mock: false,
    label:
      corpusId() === "v3"
        ? "RAG baseline, corpus v3 (BM25 chunks, top-k retrieval)"
        : "RAG baseline (BM25 chunks, top-k retrieval)",
    generatedAt: new Date().toISOString(),
    claimId: claim.claimId,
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
      `Corpus chunked into ${stats.chunks} chunks; ${stats.topics} policy topics probed.`,
      `Full scope totals in the corpus are v1 $${fullV1.toFixed(2)} and v3 $${fullV3.toFixed(2)}; the baseline's totals cover retrieved rows only.`,
      ...notes,
    ],
  };

  const dir = writeRunReport(report);
  console.log(`Report written to ${dir}`);
  console.log("");
  console.log(scoreTableMd(report));

  const comparison = buildComparison();
  if (comparison) {
    writeFileSync(join(REPO, "comparison.md"), comparison, "utf8");
    console.log("\ncomparison.md regenerated from the two run reports.");
  } else {
    console.log("\nNo Savant report under runs/ yet; run npm run pipeline:mock, then npm run compare.");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
