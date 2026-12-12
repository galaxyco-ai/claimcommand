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
  const mock = byKind.get("savant-mock");
  const live = byKind.get("savant-live");
  const rag = byKind.get("rag-baseline");
  const savant = live ?? mock;
  if (!savant || !rag) return null;
  const reports = [mock, live, rag].filter((r): r is RunReport => !!r);
  const pct = (r: RunReport) =>
    r.score.planted === 0 ? "n/a" : `${r.score.found}/${r.score.planted} (${Math.round((100 * r.score.found) / r.score.planted)}%)`;
  const lines: string[] = [];
  lines.push(`# Savant vs RAG baseline: identical questions, identical scorer`);
  lines.push("");
  lines.push(
    `Both pipelines answer the same dossier question set over the identical synthetic hero claim file and are graded by the same ground-truth scorer (harness/scorer.ts) against the same planted ground truth. Generated from the run reports under runs/; no hand-entered numbers.`,
  );
  lines.push("");
  lines.push(`| Metric | ${reports.map((r) => r.label).join(" | ")} |`);
  lines.push(`|---|${reports.map(() => "---").join("|")}|`);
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
    live
      ? `The LIVE column is a real subq-savant-1.4 Whole-File Pass over the hero pack (see the newest runs/ savant-live report for latency, usage, and cost). The MOCK column is the simulated strong run, kept for regression comparison and labeled mock everywhere it appears. RAG is a real run of the in-repo BM25 baseline.`
      : `Savant result is MOCK (simulated strong run; live numbers pending). RAG result is a real run of the in-repo BM25 baseline.`,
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
