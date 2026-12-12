// Two-call hero variant, LIVE mode (Lane H, attempt 3).
// npm run pipeline:live-twocall
//
// HONEST LABEL: this is a VARIANT, not the canonical Whole-File Pass. The
// canonical single-call pass over the full 954K hero pack returned an empty
// skeleton three times (high effort x2, low effort x1). This variant sends
// the SAME complete hero pack in each of two sequential calls with subset
// structured-output schemas: call A asks only for contradictions + the
// timeline; call B asks only for missing evidence + supplement lines +
// money state. The two wire results are merged deterministically into one
// Claim Dossier, then run through the identical harness (schema validator,
// citation verifier, money recompute, timeline checker, ground-truth
// scorer). Every artifact and report labels this as the two-call variant.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SavantClient, estimateCostUsd, type LedgerEntry } from "../savant/savant.js";
import { DOSSIER_JSON_SCHEMA, normalizeWireDossier, validateDossier, type ClaimDossier } from "../savant/schema.js";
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
  writeRunReport,
  scoreTableMd,
  parseScopeLines,
  scopeTotal,
  type RunReport,
} from "../pipeline/common.js";

function subsetSchema(keys: string[]): Record<string, unknown> {
  const all = (DOSSIER_JSON_SCHEMA as { properties: Record<string, unknown> }).properties;
  const properties: Record<string, unknown> = {};
  for (const k of keys) {
    if (!(k in all)) throw new Error(`schema key ${k} not in dossier schema`);
    properties[k] = all[k];
  }
  return { type: "object", properties, required: Object.keys(properties), additionalProperties: false };
}

const BASE_INSTRUCTIONS =
  "You are the reasoning engine inside ClaimCommand. You receive one complete " +
  "insurance claim file as a single context pack. Return ONLY a JSON object " +
  "matching the requested schema. Every assertion must carry a citation " +
  "with the docId, anchor, and a verbatim quote from the pack. Do not do " +
  "arithmetic you cannot verify; list line items and let the harness compute. " +
  "Every timeline date must be an ISO date in YYYY-MM-DD form. ";

async function main(): Promise<void> {
  const gt = loadGroundTruth();
  const claim = heroClaim(gt);
  const docs = loadDocs("hero");
  const packText = readFileSync(join(REPO, "packer", "pack", "context-pack.txt"), "utf8");
  const manifest = JSON.parse(
    readFileSync(join(REPO, "packer", "pack", "pack-manifest.json"), "utf8"),
  ) as { sha256: string; totalEstimatedTokens: number };

  const ledgerPath = join(REPO, "runs", "live-ledger.jsonl");
  const client = new SavantClient({ mock: false, ledgerPath });

  console.log(`LIVE two-call variant: claim ${claim.claimId}, pack ~${manifest.totalEstimatedTokens} est tokens, effort high.`);
  console.log("Call A: contradictions + timeline...");
  const a = await client.runStructured(packText, {
    effort: "high",
    promptVersion: "dossier-twocall-a-v1",
    schemaName: "dossier_part_a",
    schema: subsetSchema(["claimId", "contradictions", "timeline"]),
    systemPrompt:
      BASE_INSTRUCTIONS +
      "For THIS call, report ONLY: (1) contradictions, meaning pairs of statements in different documents that cannot both be true, each with citations for BOTH sides; and (2) the reconstructed timeline of dated events, each with a citation. Be exhaustive: work through the entire file.",
  });
  console.log(
    `Call A returned in ${a.latencyMs} ms. usage: in=${a.usage.promptTokens} out=${a.usage.completionTokens} cached=${a.usage.cachedTokens} reasoning=${a.usage.reasoningTokens ?? 0}`,
  );

  console.log("Call B: missing evidence + supplement lines + money state...");
  const b = await client.runStructured(packText, {
    effort: "high",
    promptVersion: "dossier-twocall-b-v1",
    schemaName: "dossier_part_b",
    schema: subsetSchema(["claimId", "missingEvidence", "supplementLines", "money"]),
    systemPrompt:
      BASE_INSTRUCTIONS +
      "For THIS call, report ONLY: (1) missing evidence, meaning documents, photos, or records the file references or requires but that are not present in the file, each citing where the file references the missing item; (2) supplement lines, the per-line differences between the carrier scope versions and what the file supports, with citations; and (3) the money state totals taken from the file's own scope and invoice figures. Be exhaustive: work through the entire file.",
  });
  console.log(
    `Call B returned in ${b.latencyMs} ms. usage: in=${b.usage.promptTokens} out=${b.usage.completionTokens} cached=${b.usage.cachedTokens} reasoning=${b.usage.reasoningTokens ?? 0}`,
  );

  const partA = normalizeWireDossier(a.json) as Partial<ClaimDossier>;
  const partB = normalizeWireDossier(b.json) as Partial<ClaimDossier>;
  const dossier: ClaimDossier = {
    claimId: claim.claimId,
    coverageFindings: [],
    contradictions: partA.contradictions ?? [],
    timeline: partA.timeline ?? [],
    missingEvidence: partB.missingEvidence ?? [],
    supplementLines: partB.supplementLines ?? [],
    money: partB.money ?? {
      carrierScopeTotal: 0,
      contractorScopeTotal: 0,
      supplementDelta: 0,
      invoicedTotal: 0,
      collectedTotal: 0,
      outstanding: 0,
    },
    nextTasks: [],
  };

  // ---- Harness (identical to the single-call live pipeline) --------------
  const validation = validateDossier(dossier);
  if (!validation.ok) {
    // Preserve the raw evidence before dying: the two part responses are
    // otherwise unrecoverable (this exact loss happened on the first
    // two-call run, 2026-12-12). The directory deliberately has NO
    // report.json, so comparison generation ignores it; FAILURE.md states
    // why. This is a failed run and is published as one.
    const failDir = join(REPO, "runs", `${new Date().toISOString().replace(/[:.]/g, "-")}-savant-live-twocall-failed`);
    mkdirSync(failDir, { recursive: true });
    writeFileSync(join(failDir, "dossier-part-a.json"), JSON.stringify(partA, null, 2) + "\n", "utf8");
    writeFileSync(join(failDir, "dossier-part-b.json"), JSON.stringify(partB, null, 2) + "\n", "utf8");
    writeFileSync(join(failDir, "dossier-merged-invalid.json"), JSON.stringify(dossier, null, 2) + "\n", "utf8");
    writeFileSync(
      join(failDir, "FAILURE.md"),
      `# Two-call variant: FAILED before scoring\n\nThe merged dossier failed runtime schema validation, so no harness scoring was possible.\n\nValidation errors:\n${validation.errors.map((e) => `- ${e}`).join("\n")}\n\nCall A usage: in=${a.usage.promptTokens} out=${a.usage.completionTokens} reasoning=${a.usage.reasoningTokens ?? 0} latency=${a.latencyMs} ms.\nCall B usage: in=${b.usage.promptTokens} out=${b.usage.completionTokens} reasoning=${b.usage.reasoningTokens ?? 0} latency=${b.latencyMs} ms.\nPer-call ledger entries are in runs/live-ledger.jsonl (promptVersions dossier-twocall-a-v1 / dossier-twocall-b-v1).\n`,
      "utf8",
    );
    console.log(`Failure evidence written to ${failDir}`);
    throw new Error(`merged dossier failed schema validation: ${validation.errors.join("; ")}`);
  }
  const citations = verifyCitations(dossier, docs);
  const verified = citations.dossier;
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

  const totalUsage = {
    promptTokens: a.usage.promptTokens + b.usage.promptTokens,
    completionTokens: a.usage.completionTokens + b.usage.completionTokens,
    cachedTokens: a.usage.cachedTokens + b.usage.cachedTokens,
    reasoningTokens: (a.usage.reasoningTokens ?? 0) + (b.usage.reasoningTokens ?? 0),
  };
  const combinedLedger: LedgerEntry = {
    ts: new Date().toISOString(),
    mock: false,
    model: "subq-savant-1.4",
    effort: "high",
    promptVersion: "dossier-twocall-v1 (a+b combined)",
    packHash: manifest.sha256,
    packChars: packText.length,
    tokensIn: totalUsage.promptTokens,
    tokensOut: totalUsage.completionTokens,
    cachedTokens: totalUsage.cachedTokens,
    reasoningTokens: totalUsage.reasoningTokens,
    latencyMs: a.latencyMs + b.latencyMs,
    estimatedCostUsd: estimateCostUsd(totalUsage),
  };
  if (a.ledger.packHash !== manifest.sha256 || b.ledger.packHash !== manifest.sha256) {
    throw new Error("pack hash mismatch between calls and manifest");
  }

  const report: RunReport = {
    kind: "savant-live",
    mock: false,
    label: "Savant Whole-File Pass (LIVE, subq-savant-1.4) [two-call variant]",
    generatedAt: new Date().toISOString(),
    claimId: claim.claimId,
    packHash: manifest.sha256,
    packEstimatedTokens: manifest.totalEstimatedTokens,
    ledger: combinedLedger,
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
      "VARIANT DISCLOSURE: this is the TWO-CALL variant, not the canonical single-call Whole-File Pass. The full hero pack (954,344 est tokens) was sent complete in each of two sequential high-effort calls with subset schemas (A: contradictions + timeline; B: missing evidence + supplement lines + money), and the two results were merged deterministically before validation. It is labeled as a variant here, in the README, and in comparison.md wherever its numbers appear.",
      `Call A: latency ${a.latencyMs} ms; in=${a.usage.promptTokens}, out=${a.usage.completionTokens}, cached=${a.usage.cachedTokens}, reasoning=${a.usage.reasoningTokens ?? 0}. Call B: latency ${b.latencyMs} ms; in=${b.usage.promptTokens}, out=${b.usage.completionTokens}, cached=${b.usage.cachedTokens}, reasoning=${b.usage.reasoningTokens ?? 0}. Combined estimated cost $${combinedLedger.estimatedCostUsd.toFixed(4)} at list prices. Per-call entries are in runs/live-ledger.jsonl.`,
      "dossier.json (merged raw model output), dossier-part-a.json, dossier-part-b.json, and dossier-verified.json (after the citation verifier) are saved in this run directory as the demo replay artifacts.",
      "coverageFindings and nextTasks are empty by construction: the two subset schemas did not ask for them. The 55 scored items live entirely in the sections the two calls did request.",
    ],
  };

  const dir = writeRunReport(report);
  writeFileSync(join(dir, "dossier.json"), JSON.stringify(dossier, null, 2) + "\n", "utf8");
  writeFileSync(join(dir, "dossier-part-a.json"), JSON.stringify(partA, null, 2) + "\n", "utf8");
  writeFileSync(join(dir, "dossier-part-b.json"), JSON.stringify(partB, null, 2) + "\n", "utf8");
  writeFileSync(join(dir, "dossier-verified.json"), JSON.stringify(verified, null, 2) + "\n", "utf8");
  console.log(`Report written to ${dir}`);
  console.log("");
  console.log(scoreTableMd(report));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
