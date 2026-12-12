// End-to-end Whole-File Pass pipeline, LIVE mode (Lane G).
// npm run pipeline:live -- --claim hero|fleet-002 [--effort high|low]
// Lane H variant options (hero only):
//   --pack-dir pack-reduced   read pack + manifest from packer/<dir>/
//   --docs hero-reduced       load source docs from corpus/docs/<dir>/
//   --variant "<label>"       disclosed in the report label and notes
//
// pack -> LIVE Savant dossier (subq-savant-1.4, SUBQ_API_KEY from env only)
// -> schema validation -> citation verifier -> money recompute -> timeline
// checker -> ground-truth scorer -> report under runs/, labeled LIVE.
// The raw dossier and the citation-verified dossier are saved into the run
// directory as the demo replay artifacts. Harness steps are identical to
// the mock pipeline; only the dossier source changes.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SavantClient } from "../savant/savant.js";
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
  writeRunReport,
  scoreTableMd,
  parseScopeLines,
  scopeTotal,
  type GTClaim,
  type RunReport,
} from "../pipeline/common.js";

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

async function main(): Promise<void> {
  const claimArg = arg("claim", "hero");
  const effort = (arg("effort", "high") === "low" ? "low" : "high") as "high" | "low";
  const gt = loadGroundTruth();
  const FLEET_IDS: Record<string, string> = {
    "fleet-002": "MM-2026-05231",
    "fleet-003": "MM-2026-06388",
  };
  const claim: GTClaim =
    claimArg === "hero"
      ? heroClaim(gt)
      : (() => {
          const found = gt.claims.find((x) => x.claimId === FLEET_IDS[claimArg]);
          if (!found) throw new Error(`claim ${claimArg} not in ground truth`);
          return found;
        })();
  const folder = arg("docs", claimArg === "hero" ? "hero" : claimArg);
  const variant = arg("variant", "");
  const docs = loadDocs(folder);

  // ---- Pack -------------------------------------------------------------
  let packText: string;
  let packHashExpected: string | undefined;
  let packTokens: number;
  if (claimArg === "hero") {
    const packDir = arg("pack-dir", "pack");
    const packPath = join(REPO, "packer", packDir, "context-pack.txt");
    const manifestPath = join(REPO, "packer", packDir, "pack-manifest.json");
    if (!existsSync(packPath) || !existsSync(manifestPath)) {
      if (packDir !== "pack") {
        throw new Error(`variant pack missing under packer/${packDir}/; build it first (npm run pack:reduced)`);
      }
      console.log("Pack missing; running the packer first...");
      execFileSync("npx", ["tsx", "packer/pack.ts"], { cwd: REPO, stdio: "inherit" });
    }
    packText = readFileSync(packPath, "utf8");
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
      sha256: string;
      totalEstimatedTokens: number;
    };
    packHashExpected = manifest.sha256;
    packTokens = manifest.totalEstimatedTokens;
  } else {
    // Fleet pack: same prefix + separator discipline as the hero packer,
    // documents in the claim's ground-truth order.
    const prefix = readFileSync(join(REPO, "packer", "prefix.txt"), "utf8");
    const byId = new Map(docs.map((d) => [d.docId, d.text]));
    const parts: string[] = [prefix];
    for (const docId of claim.documents) {
      const text = byId.get(docId);
      if (!text) throw new Error(`fleet doc ${docId} missing from ${folder}`);
      parts.push(`\n\n===== DOCUMENT ${docId} =====\n\n` + text);
    }
    packText = parts.join("");
    packTokens = Math.ceil(packText.length / 4);
  }

  // ---- Live run -----------------------------------------------------------
  const ledgerPath = join(REPO, "runs", "live-ledger.jsonl");
  const client = new SavantClient({ mock: false, ledgerPath });
  console.log(
    `LIVE run: claim ${claim.claimId}, pack ~${packTokens} est tokens, effort ${effort}. Calling subq-savant-1.4...`,
  );
  const run = await client.runDossier(packText, { effort, promptVersion: "dossier-v1.1" });
  console.log(
    `LIVE run returned in ${run.latencyMs} ms. usage: in=${run.usage.promptTokens} out=${run.usage.completionTokens} cached=${run.usage.cachedTokens} reasoning=${run.usage.reasoningTokens ?? 0}`,
  );
  if (packHashExpected && run.ledger.packHash !== packHashExpected) {
    throw new Error(`pack hash mismatch: ledger ${run.ledger.packHash} vs manifest ${packHashExpected}`);
  }

  // ---- Harness ------------------------------------------------------------
  const validation = validateDossier(run.dossier);
  if (!validation.ok) {
    throw new Error(`dossier failed schema validation: ${validation.errors.join("; ")}`);
  }
  const citations = verifyCitations(run.dossier, docs);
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

  const isHero = claimArg === "hero";
  const report: RunReport = {
    kind: isHero ? "savant-live" : "savant-live-fleet",
    mock: false,
    label: isHero
      ? `Savant Whole-File Pass (LIVE, subq-savant-1.4)${variant ? ` [${variant}]` : ""}`
      : `Savant Whole-File Pass (LIVE pilot, fleet claim ${claim.claimId})`,
    generatedAt: new Date().toISOString(),
    claimId: claim.claimId,
    packHash: run.ledger.packHash,
    packEstimatedTokens: packTokens,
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
      ...(variant
        ? [`VARIANT DISCLOSURE: this run used the ${variant}. It is NOT the canonical single full-pack configuration; it is labeled as a variant here, in the README, and in comparison.md wherever its numbers appear.`]
        : []),
      "LIVE run: real subq-savant-1.4 call via the SubQ API. Dossier source is the model; every verification and scoring step is the deterministic harness, unchanged from mock mode.",
      `Latency ${run.latencyMs} ms; usage in=${run.usage.promptTokens}, out=${run.usage.completionTokens}, cached=${run.usage.cachedTokens}, reasoning=${run.usage.reasoningTokens ?? 0}; estimated cost $${run.ledger.estimatedCostUsd.toFixed(4)} at list prices.`,
      "dossier.json (raw model output) and dossier-verified.json (after the citation verifier struck unverifiable assertions) are saved in this run directory as the demo replay artifacts.",
      "No separate low-effort extraction pass exists in the pipeline: the dossier call is the single structured pass, so there was no extraction step to run.",
    ],
  };

  const dir = writeRunReport(report);
  writeFileSync(join(dir, "dossier.json"), JSON.stringify(run.dossier, null, 2) + "\n", "utf8");
  writeFileSync(join(dir, "dossier-verified.json"), JSON.stringify(verified, null, 2) + "\n", "utf8");
  console.log(`Report written to ${dir}`);
  console.log("");
  console.log(scoreTableMd(report));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
