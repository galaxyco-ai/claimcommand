// Lane A verification: regenerate corpus + pack twice, prove the pack hash
// is stable, prove every ground-truth entry cites documents and anchors that
// exist in the corpus, and print token totals.
// Run: npm run verify:lane-a

import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..");

function run(script: string): void {
  execFileSync("npx", ["tsx", script], { cwd: REPO, stdio: "pipe" });
}

interface Manifest {
  totalEstimatedTokens: number;
  sha256: string;
  documents: { libraryId: string; estimatedTokens: number }[];
}

function readManifest(): Manifest {
  return JSON.parse(readFileSync(join(REPO, "packer", "pack", "pack-manifest.json"), "utf8"));
}

function loadCorpus(): Map<string, string> {
  const docs = new Map<string, string>();
  const base = join(REPO, "corpus", "docs");
  for (const folder of readdirSync(base)) {
    for (const file of readdirSync(join(base, folder))) {
      if (!file.endsWith(".md")) continue;
      const text = readFileSync(join(base, folder, file), "utf8");
      const m = text.match(/^Library ID: (\S+)$/m);
      if (!m) throw new Error(`No Library ID header in ${folder}/${file}`);
      docs.set(m[1], text);
    }
  }
  return docs;
}

interface GTEntry {
  id: string;
  docIds: string[];
  anchors: string[];
}
interface GTClaim {
  claimId: string;
  documents: string[];
  contradictions: GTEntry[];
  timelineTraps: GTEntry[];
  missingEvidence: GTEntry[];
  scopeDeltas: GTEntry[];
  carrierCorrect: GTEntry[];
}

function main(): void {
  const failures: string[] = [];

  // Pass 1
  run("corpus/generate.ts");
  run("packer/pack.ts");
  const first = readManifest();

  // Pass 2: full regeneration from scratch
  run("corpus/generate.ts");
  run("packer/pack.ts");
  const second = readManifest();

  if (first.sha256 !== second.sha256) {
    failures.push(`Pack hash unstable: ${first.sha256} vs ${second.sha256}`);
  }
  if (first.totalEstimatedTokens !== second.totalEstimatedTokens) {
    failures.push("Pack token totals differ across runs");
  }
  if (second.totalEstimatedTokens < 900000 || second.totalEstimatedTokens > 1300000) {
    failures.push(
      `Hero pack out of band: ${second.totalEstimatedTokens} estimated tokens (target 900000 to 1300000)`,
    );
  }

  // Ground truth integrity
  const gt = JSON.parse(readFileSync(join(REPO, "corpus", "ground-truth.json"), "utf8")) as {
    claims: GTClaim[];
  };
  const corpus = loadCorpus();
  let entryCount = 0;
  const counts = { contradictions: 0, timelineTraps: 0, missingEvidence: 0, scopeDeltas: 0, carrierCorrect: 0 };
  for (const claim of gt.claims) {
    for (const docId of claim.documents) {
      if (!corpus.has(docId)) failures.push(`${claim.claimId}: document ${docId} missing from corpus`);
    }
    const groups: [keyof typeof counts, GTEntry[]][] = [
      ["contradictions", claim.contradictions],
      ["timelineTraps", claim.timelineTraps],
      ["missingEvidence", claim.missingEvidence],
      ["scopeDeltas", claim.scopeDeltas],
      ["carrierCorrect", claim.carrierCorrect ?? []],
    ];
    for (const [name, entries] of groups) {
      counts[name] += entries.length;
      for (const entry of entries) {
        entryCount++;
        for (const docId of entry.docIds) {
          if (!corpus.has(docId)) {
            failures.push(`${entry.id}: cited doc ${docId} not in corpus`);
          }
        }
        for (const a of entry.anchors) {
          const docId = a.replace(/-p\d+$/, "");
          const text = corpus.get(docId);
          if (!text) {
            failures.push(`${entry.id}: anchor ${a} has no document`);
          } else if (!text.includes(`[anchor: ${a}]`)) {
            failures.push(`${entry.id}: anchor ${a} not found in ${docId}`);
          }
        }
      }
    }
  }

  const hero = gt.claims[0];
  if (hero.contradictions.length < 22) failures.push("Hero claim has fewer than 22 contradictions (16 v1 + N1, N2, N3, N4, N6, N7)");
  if (hero.timelineTraps.length < 13) failures.push("Hero claim has fewer than 13 timeline traps (12 v1 + N5)");
  if (hero.missingEvidence.length < 18) failures.push("Hero claim has fewer than 18 missing-evidence items (16 v1 + N8 pair)");
  if (hero.scopeDeltas.length < 4) failures.push("Hero claim has fewer than 4 scope deltas");
  if ((hero.carrierCorrect ?? []).length < 2) failures.push("Hero claim has fewer than 2 carrier-correct calibration items");
  if (gt.claims.length < 3) failures.push("Fewer than 3 claims generated (hero + 2 fleet)");

  console.log("=== Lane A verification ===");
  console.log(`Pack sha256 (run 1): ${first.sha256}`);
  console.log(`Pack sha256 (run 2): ${second.sha256}`);
  console.log(`Hash stable: ${first.sha256 === second.sha256 ? "YES" : "NO"}`);
  console.log("Per-document estimated tokens:");
  for (const d of second.documents) {
    console.log(`  ${d.libraryId}: ${d.estimatedTokens}`);
  }
  console.log(`Hero pack total estimated tokens: ${second.totalEstimatedTokens}`);
  console.log(`Corpus documents loaded: ${corpus.size}`);
  console.log(
    `Ground truth: ${counts.contradictions} contradictions, ${counts.timelineTraps} timeline traps, ` +
      `${counts.missingEvidence} missing-evidence, ${counts.scopeDeltas} scope deltas, ` +
      `${counts.carrierCorrect} carrier-correct ` +
      `(${entryCount} entries across ${gt.claims.length} claims)`,
  );

  if (failures.length > 0) {
    console.error("FAILURES:");
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log("Lane A verification PASSED");
}

main();
