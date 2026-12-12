// Shared plumbing for the scored pipelines (Savant mock + RAG baseline).
// Loads the synthetic corpus and ground truth, adapts the repo ground-truth
// shape to the harness scorer, parses scope line items, and writes run
// reports. Everything here is deterministic.

import { readFileSync, readdirSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { GroundTruth } from "../harness/scorer.js";
import type { SourceDoc } from "../harness/citations.js";

export const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
export const HERO_CLAIM_ID = "MM-2026-04117";

// ---------------------------------------------------------------------------
// Corpus selection (v2 default; v3 = the anatomy-driven rebuild, Lane J)
//
// CORPUS=v3 in the environment points every pipeline at the v3 hero
// corpus: corpus/docs/hero-v3, corpus/ground-truth-v3.json, and
// packer/pack-v3. With CORPUS unset (or "v2") every path and report kind
// is exactly what it was before v3 existed, so v2 runs are unchanged.
// ---------------------------------------------------------------------------

export type CorpusId = "v2" | "v3";

export function corpusId(): CorpusId {
  return (process.env.CORPUS ?? "v2").toLowerCase() === "v3" ? "v3" : "v2";
}

export function heroFolder(): string {
  return corpusId() === "v3" ? "hero-v3" : "hero";
}

/** Absolute path of the active corpus's pack directory. */
export function packDirAbs(): string {
  return corpusId() === "v3" ? join(REPO, "packer", "pack-v3") : join(REPO, "packer", "pack");
}

/** Run-report kind for the active corpus (v2 kinds are the bare names). */
export function kindFor(base: string): string {
  return corpusId() === "v3" ? `${base}-v3` : base;
}

// ---------------------------------------------------------------------------
// Corpus loading
// ---------------------------------------------------------------------------

export function loadDocs(claimFolder: string): SourceDoc[] {
  const base = join(REPO, "corpus", "docs", claimFolder);
  const docs: SourceDoc[] = [];
  for (const file of readdirSync(base).sort()) {
    if (!file.endsWith(".md")) continue;
    docs.push({ docId: file.replace(/\.md$/, ""), text: readFileSync(join(base, file), "utf8") });
  }
  return docs;
}

export function docIdOfAnchor(anchor: string): string {
  return anchor.replace(/-p\d+$/, "");
}

/** Text of one anchored page: from its [anchor: X] marker to the next page. */
export function pageText(docText: string, anchor: string): string {
  const marker = `[anchor: ${anchor}]`;
  const start = docText.indexOf(marker);
  if (start < 0) return "";
  const rest = docText.slice(start + marker.length);
  const next = rest.indexOf("\n## Page ");
  return (next < 0 ? rest : rest.slice(0, next)).trim();
}

export function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * Pick a verbatim quote from a page: the first sentence (30-400 chars) that
 * contains one of the keywords, else the first sentence in range. The quote
 * is always an exact substring of the source page.
 */
export function pickQuote(text: string, keywords: string[] = []): string {
  const sentences = splitSentences(text).filter((s) => s.length >= 30 && s.length <= 400);
  for (const kw of keywords) {
    const hit = sentences.find((s) => s.toLowerCase().includes(kw.toLowerCase()));
    if (hit) return hit;
  }
  if (sentences.length > 0) return sentences[0];
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.slice(0, 200);
}

// ---------------------------------------------------------------------------
// Ground truth
// ---------------------------------------------------------------------------

export interface GTEntry {
  id: string;
  kind: string;
  summary: string;
  docIds: string[];
  anchors: string[];
  [k: string]: unknown;
}

export interface GTClaim {
  claimId: string;
  /** ISO date of loss, when the corpus records it at claim level (v3). */
  lossDate?: string;
  documents: string[];
  contradictions: GTEntry[];
  timelineTraps: GTEntry[];
  missingEvidence: GTEntry[];
  scopeDeltas: (GTEntry & { fromTotal: number; toTotal: number; delta: number })[];
  carrierCorrect: GTEntry[];
}

interface GTFile {
  /** Hero claim id for this file, when it differs from HERO_CLAIM_ID (v3). */
  heroClaimId?: string;
  claims: GTClaim[];
}

export function loadGroundTruth(): GTFile {
  const file = corpusId() === "v3" ? "ground-truth-v3.json" : "ground-truth.json";
  return JSON.parse(readFileSync(join(REPO, "corpus", file), "utf8")) as GTFile;
}

export function heroClaim(gt: GTFile): GTClaim {
  const want = gt.heroClaimId ?? HERO_CLAIM_ID;
  const claim = gt.claims.find((c) => c.claimId === want);
  if (!claim) throw new Error(`hero claim ${want} not in ground truth`);
  return claim;
}

/** Adapt the repo ground truth to the harness scorer's shape (hero claim). */
export function scorerGroundTruth(claim: GTClaim): GroundTruth {
  return {
    claimId: claim.claimId,
    planted: [
      ...claim.contradictions.map((e) => ({ id: e.id, kind: "contradiction" as const, description: e.summary, anchors: e.anchors, docIds: e.docIds })),
      ...claim.timelineTraps.map((e) => ({ id: e.id, kind: "timeline-trap" as const, description: e.summary, anchors: e.anchors, docIds: e.docIds })),
      ...claim.missingEvidence.map((e) => ({ id: e.id, kind: "missing-evidence" as const, description: e.summary, anchors: e.anchors, docIds: e.docIds })),
      ...(claim.carrierCorrect ?? []).map((e) => ({ id: e.id, kind: "carrier-correct" as const, description: e.summary, anchors: e.anchors, docIds: e.docIds })),
    ],
  };
}

// ---------------------------------------------------------------------------
// Scope parsing (money ground truth comes from line items, never prose)
// ---------------------------------------------------------------------------

export interface ScopeLine {
  code: string; // Xactimate category + selector, e.g. "RFG 300"
  description: string;
  qty: number;
  unit: string;
  unitPrice: number;
  lineTotal: number; // the line RCV column
  depreciation: number;
  acv: number;
  rowText: string; // the verbatim table row, usable as a citation quote
  anchor: string;
}

// Xactimate row anatomy (corpus v2): | CODE | description | qty | unit |
// unit price | RCV | depreciation | ACV |. Area subheader rows and summary
// lines do not match and are ignored. Line totals are the RCV column.
const ROW_RE =
  /\| ([A-Z]{3} \d{3}) \| ([^|]+?) \| ([\d.]+) \| (\w+) \| \$([\d,]+\.\d\d) \| \$([\d,]+\.\d\d) \| \$([\d,]+\.\d\d) \| \$([\d,]+\.\d\d) \|/;

export function parseScopeLines(docText: string, docId: string): ScopeLine[] {
  const lines: ScopeLine[] = [];
  // Walk page by page so each row carries its page anchor.
  const parts = docText.split(/\[anchor: ([^\]]+)\]/);
  // parts: [pre, anchor1, body1, anchor2, body2, ...]
  for (let i = 1; i + 1 < parts.length + 1 && i < parts.length; i += 2) {
    const anchor = parts[i];
    const body = parts[i + 1] ?? "";
    for (const raw of body.split("\n")) {
      const m = raw.match(ROW_RE);
      if (!m) continue;
      lines.push({
        code: m[1].trim(),
        description: m[2].trim(),
        qty: Number(m[3]),
        unit: m[4],
        unitPrice: Number(m[5].replace(/,/g, "")),
        lineTotal: Number(m[6].replace(/,/g, "")),
        depreciation: Number(m[7].replace(/,/g, "")),
        acv: Number(m[8].replace(/,/g, "")),
        rowText: raw.trim(),
        anchor: anchor || docId,
      });
    }
  }
  return lines;
}

export function scopeTotal(lines: ScopeLine[]): number {
  return Math.round(lines.reduce((s, l) => s + l.lineTotal, 0) * 100) / 100;
}

// ---------------------------------------------------------------------------
// Dates in ground-truth summaries ("April 2, 2026" -> "2026-04-02")
// ---------------------------------------------------------------------------

const MONTHS: Record<string, string> = {
  january: "01", february: "02", march: "03", april: "04", may: "05",
  june: "06", july: "07", august: "08", september: "09", october: "10",
  november: "11", december: "12",
};

export function datesInText(text: string): string[] {
  const out: string[] = [];
  const re = /([A-Z][a-z]+) (\d{1,2}), (\d{4})/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const mm = MONTHS[m[1].toLowerCase()];
    if (mm) out.push(`${m[3]}-${mm}-${m[2].padStart(2, "0")}`);
  }
  const iso = text.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [];
  return [...out, ...iso];
}

// ---------------------------------------------------------------------------
// Run reports
// ---------------------------------------------------------------------------

export function stamp(): string {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

export interface RunReport {
  kind: string;
  mock: boolean;
  label: string;
  generatedAt: string;
  claimId: string;
  packHash?: string;
  packEstimatedTokens?: number;
  ledger?: unknown;
  schemaValid?: boolean;
  citations: { total: number; verified: number; verifiedRate: number; struck: { section: string; id: string; reason: string }[] };
  money: { ok: boolean; recomputed: unknown; discrepancies: unknown[] };
  timeline: { ok: boolean; issues: unknown[] };
  score: {
    planted: number; found: number; missed: number; hallucinated: number;
    foundIds: string[]; missedIds: string[]; hallucinatedIds: string[];
    citationVerifiedRate: number | null;
  };
  dollars: { checks: { id: string; expectedDelta: number; recomputedDelta: number; ok: boolean }[]; allCorrect: boolean };
  notes: string[];
}

/** Write a run report into a caller-chosen directory (created if needed). */
export function writeRunReportTo(dir: string, report: RunReport): string {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "report.json"), JSON.stringify(report, null, 2) + "\n", "utf8");
  writeFileSync(join(dir, "report.md"), renderReportMd(report), "utf8");
  return dir;
}

export function writeRunReport(report: RunReport): string {
  return writeRunReportTo(join(REPO, "runs", `${stamp()}-${report.kind}`), report);
}

export function scoreTableMd(r: RunReport): string {
  const pct = r.score.planted === 0 ? "n/a" : `${Math.round((100 * r.score.found) / r.score.planted)}%`;
  const cit = r.score.citationVerifiedRate === null ? "n/a" : r.score.citationVerifiedRate.toFixed(3);
  return [
    `| Metric | Value |`,
    `|---|---|`,
    `| Planted ground-truth items | ${r.score.planted} |`,
    `| Found | ${r.score.found} (${pct}) |`,
    `| Missed | ${r.score.missed} |`,
    `| Hallucinated (unmatched) | ${r.score.hallucinated} |`,
    `| Citation-verified rate (scorer) | ${cit} |`,
    `| Citations checked / verified | ${r.citations.total} / ${r.citations.verified} |`,
    `| Citations struck | ${r.citations.struck.length} |`,
    `| Money recompute clean | ${r.money.ok ? "yes" : "NO"} |`,
    `| Scope dollars correct vs ground truth | ${r.dollars.allCorrect ? "yes" : "NO"} |`,
    `| Timeline issues flagged | ${r.timeline.issues.length} |`,
  ].join("\n");
}

export function renderReportMd(r: RunReport): string {
  const lines: string[] = [];
  lines.push(`# Run report: ${r.label}`);
  lines.push("");
  lines.push(`- Kind: ${r.kind}${r.mock ? " (MOCK: no live model call; numbers are a mock-mode simulation)" : ""}`);
  lines.push(`- Generated: ${r.generatedAt}`);
  lines.push(`- Claim: ${r.claimId}`);
  if (r.packHash) lines.push(`- Pack SHA-256: ${r.packHash}`);
  if (r.packEstimatedTokens) lines.push(`- Pack estimated tokens: ${r.packEstimatedTokens}`);
  lines.push("");
  lines.push(`## Score`);
  lines.push("");
  lines.push(scoreTableMd(r));
  lines.push("");
  lines.push(`## Found (${r.score.foundIds.length})`);
  lines.push("");
  lines.push(r.score.foundIds.length ? r.score.foundIds.map((id) => `- ${id}`).join("\n") : "- none");
  lines.push("");
  lines.push(`## Missed (${r.score.missedIds.length})`);
  lines.push("");
  lines.push(r.score.missedIds.length ? r.score.missedIds.map((id) => `- ${id}`).join("\n") : "- none");
  lines.push("");
  lines.push(`## Hallucinated / unmatched (${r.score.hallucinatedIds.length})`);
  lines.push("");
  lines.push(r.score.hallucinatedIds.length ? r.score.hallucinatedIds.map((id) => `- ${id}`).join("\n") : "- none");
  if (r.notes.length) {
    lines.push("");
    lines.push(`## Notes`);
    lines.push("");
    for (const n of r.notes) lines.push(`- ${n}`);
  }
  lines.push("");
  return lines.join("\n");
}

/** Newest report.json per kind under runs/, or null. */
export function latestReports(): Map<string, RunReport> {
  const out = new Map<string, RunReport>();
  const runsDir = join(REPO, "runs");
  if (!existsSync(runsDir)) return out;
  for (const dir of readdirSync(runsDir).sort()) {
    const p = join(runsDir, dir, "report.json");
    if (!existsSync(p)) continue;
    const r = JSON.parse(readFileSync(p, "utf8")) as RunReport;
    out.set(r.kind, r); // sorted dir names: later overwrites earlier
  }
  return out;
}
