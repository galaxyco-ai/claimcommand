// Comparison table generator.
// npm run compare
//
// Reads the newest report.json per pipeline kind under runs/ and writes
// comparison.md at the repo root. Every number comes from a real scored
// run report; nothing is hand-entered. Mock results are labeled mock.

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { REPO, latestReports, type RunReport } from "../pipeline/common.js";

function row(label: string, pick: (r: RunReport) => string, reports: RunReport[]): string {
  return `| ${label} | ${reports.map(pick).join(" | ")} |`;
}

export function buildComparison(): string | null {
  const byKind = latestReports();
  const savant = byKind.get("savant-mock") ?? byKind.get("savant-live");
  const rag = byKind.get("rag-baseline");
  if (!savant || !rag) return null;
  const reports = [savant, rag];
  const pct = (r: RunReport) =>
    r.score.planted === 0 ? "n/a" : `${r.score.found}/${r.score.planted} (${Math.round((100 * r.score.found) / r.score.planted)}%)`;
  const lines: string[] = [];
  lines.push(`# Savant vs RAG baseline: identical questions, identical scorer`);
  lines.push("");
  lines.push(
    `Both pipelines answer the same dossier question set over the identical synthetic hero claim file and are graded by the same ground-truth scorer (harness/scorer.ts) against the same planted ground truth. Generated from the run reports under runs/; no hand-entered numbers.`,
  );
  lines.push("");
  lines.push(`| Metric | ${savant.label} | ${rag.label} |`);
  lines.push(`|---|---|---|`);
  lines.push(row("Planted items found", pct, reports));
  lines.push(row("Missed", (r) => String(r.score.missed), reports));
  lines.push(row("Hallucinated (unmatched)", (r) => String(r.score.hallucinated), reports));
  lines.push(
    row(
      "Citation-verified rate",
      (r) => (r.score.citationVerifiedRate === null ? "n/a" : r.score.citationVerifiedRate.toFixed(3)),
      reports,
    ),
  );
  lines.push(row("Citations struck by verifier", (r) => String(r.citations.struck.length), reports));
  lines.push(row("Money recompute clean", (r) => (r.money.ok ? "yes" : "NO"), reports));
  lines.push(row("Scope dollars correct", (r) => (r.dollars.allCorrect ? "yes" : "NO"), reports));
  lines.push(row("Timeline issues flagged", (r) => String(r.timeline.issues.length), reports));
  lines.push("");
  lines.push(
    `Savant result is ${savant.mock ? "MOCK (simulated strong run; live numbers pending an API key)" : "live"}. RAG result is a real run of the in-repo BM25 baseline. The comparison machinery, not the mock score, is the deliverable at this stage.`,
  );
  lines.push("");
  return lines.join("\n");
}

function main(): void {
  const md = buildComparison();
  if (!md) {
    console.log("Need both a savant and a rag-baseline report under runs/ first.");
    process.exit(1);
  }
  const out = join(REPO, "comparison.md");
  writeFileSync(out, md, "utf8");
  console.log(`Comparison written to ${out}`);
}

import { fileURLToPath } from "node:url";
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
