// Reduced hero pack builder (Lane H, attempt 2).
// npm run pack:reduced
//
// Deterministic page-level trim of the hero claim file to a target band of
// 450K-550K estimated tokens. Rules:
//   - Every page referenced by a hero ground-truth anchor is kept, plus its
//     immediate neighbor pages (context across page breaks).
//   - Every document stays in the pack, in the canonical packer order, with
//     the same stable prefix and the same separators as packer/pack.ts.
//   - Small documents are kept whole. The five large documents are trimmed
//     by keeping the mandatory pages plus an evenly spaced, deterministic
//     stride sample of the remaining filler pages up to a per-doc cap.
//   - Trimmed documents are written to corpus/docs/hero-reduced/ so the
//     harness verifies citations against exactly the text the model saw.
//   - The pack and manifest are written to packer/pack-reduced/; the
//     canonical hero pack under packer/pack/ is untouched.
// Same inputs, same outputs, byte for byte: no randomness, no clock.

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIG } from "../corpus/config.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..");
const HERO_DIR = join(REPO, "corpus", "docs", "hero");
const OUT_DOCS = join(REPO, "corpus", "docs", "hero-reduced");
const OUT_PACK = join(REPO, "packer", "pack-reduced");

// Canonical order, identical to packer/pack.ts.
const ORDER: { id: string; role: string }[] = [
  { id: "LIB-POL-001", role: "policy" },
  { id: "LIB-DEC-001", role: "declarations" },
  { id: "LIB-SCH-001", role: "payment-schedule" },
  { id: "LIB-CAL-001", role: "call-notes" },
  { id: "LIB-LAD-001", role: "ladder-assist" },
  { id: "LIB-INS-001", role: "inspection" },
  { id: "LIB-MEA-001", role: "measurement" },
  { id: "LIB-ITL-001", role: "itel-report" },
  { id: "LIB-BRT-001", role: "brittle-test" },
  { id: "LIB-ENG-001", role: "engineer-report" },
  { id: "LIB-SCP-001", role: "scope-v1" },
  { id: "LIB-SCP-002", role: "scope-v2" },
  { id: "LIB-SCP-003", role: "scope-v3" },
  { id: "LIB-SUP-001", role: "supplement-package" },
  { id: "LIB-PAY-001", role: "settlement-letters" },
  { id: "LIB-LOS-001", role: "loss-draft" },
  { id: "LIB-INV-001", role: "invoices" },
  { id: "LIB-EML-001", role: "email-thread" },
];

// Per-document caps in estimated tokens for the large documents. Documents
// not listed here are kept whole.
const CAPS: Record<string, number> = {
  "LIB-EML-001": 190_000,
  "LIB-POL-001": 110_000,
  "LIB-CAL-001": 60_000,
  "LIB-INS-001": 55_000,
  // LIB-INV-001 (~38K) kept whole: invoices carry timeline + money evidence.
};

function estimateTokens(text: string): number {
  return Math.ceil(text.length / CONFIG.charsPerToken);
}

interface Page {
  num: number;
  anchor: string;
  text: string; // includes the "## Page N" header line
}

function splitPages(docText: string): { preamble: string; pages: Page[] } {
  const parts = docText.split(/^(?=## Page )/m);
  const preamble = parts[0].startsWith("## Page ") ? "" : parts[0];
  const pageParts = parts[0].startsWith("## Page ") ? parts : parts.slice(1);
  const pages: Page[] = pageParts.map((text) => {
    const anchorMatch = text.match(/\[anchor: ([^\]]+)\]/);
    const numMatch = text.match(/^## Page (\d+)/);
    if (!anchorMatch || !numMatch) throw new Error(`page chunk missing anchor/header: ${text.slice(0, 80)}`);
    return { num: Number(numMatch[1]), anchor: anchorMatch[1], text };
  });
  return { preamble, pages };
}

function mandatoryPages(): Map<string, Set<number>> {
  const gt = JSON.parse(readFileSync(join(REPO, "corpus", "ground-truth.json"), "utf8")) as {
    claims: { claimId: string; [k: string]: unknown }[];
  };
  const hero = gt.claims.find((c) => c.claimId === "MM-2026-04117");
  if (!hero) throw new Error("hero claim not in ground truth");
  const out = new Map<string, Set<number>>();
  for (const key of ["contradictions", "timelineTraps", "missingEvidence", "scopeDeltas", "carrierCorrect"]) {
    for (const e of hero[key] as { anchors: string[] }[]) {
      for (const a of e.anchors) {
        const m = a.match(/^(LIB-[A-Z]+-\d+)-p(\d+)$/);
        if (!m) throw new Error(`unparsable anchor ${a}`);
        if (!out.has(m[1])) out.set(m[1], new Set());
        out.get(m[1])!.add(Number(m[2]));
      }
    }
  }
  return out;
}

function trimDoc(
  docId: string,
  docText: string,
  anchored: Set<number>,
): { text: string; keptPages: number; totalPages: number } {
  const { preamble, pages } = splitPages(docText);
  const cap = CAPS[docId];
  if (cap === undefined) return { text: docText, keptPages: pages.length, totalPages: pages.length };

  const capChars = cap * CONFIG.charsPerToken;
  // Mandatory: anchored pages plus immediate neighbors.
  const mandatory = new Set<number>();
  for (const p of pages) {
    if (anchored.has(p.num) || anchored.has(p.num - 1) || anchored.has(p.num + 1)) mandatory.add(p.num);
  }
  const mandatoryChars = pages.filter((p) => mandatory.has(p.num)).reduce((s, p) => s + p.text.length, 0);
  const filler = pages.filter((p) => !mandatory.has(p.num));
  const fillerChars = filler.reduce((s, p) => s + p.text.length, 0);
  const budget = capChars - preamble.length - mandatoryChars;

  let chosen: Page[] = [];
  if (budget >= fillerChars) {
    chosen = filler;
  } else if (budget > 0 && filler.length > 0) {
    const avg = fillerChars / filler.length;
    const n = Math.max(0, Math.floor(budget / avg));
    const idx = new Set<number>();
    for (let i = 0; i < n; i++) idx.add(Math.floor((i * filler.length) / n));
    chosen = filler.filter((_, i) => idx.has(i));
    // Variance guard: drop from the end of the selection until under cap.
    let total = preamble.length + mandatoryChars + chosen.reduce((s, p) => s + p.text.length, 0);
    while (total > capChars && chosen.length > 0) {
      total -= chosen[chosen.length - 1].text.length;
      chosen = chosen.slice(0, -1);
    }
  }
  const keepNums = new Set([...mandatory, ...chosen.map((p) => p.num)]);
  const kept = pages.filter((p) => keepNums.has(p.num));
  const text = preamble + kept.map((p) => p.text).join("");
  return { text, keptPages: kept.length, totalPages: pages.length };
}

function main(): void {
  const anchored = mandatoryPages();
  const prefix = readFileSync(join(REPO, "packer", "prefix.txt"), "utf8");
  mkdirSync(OUT_DOCS, { recursive: true });
  mkdirSync(OUT_PACK, { recursive: true });

  const parts: string[] = [prefix];
  const documents: unknown[] = [];
  let totalChars = prefix.length;
  let totalTokens = estimateTokens(prefix);

  for (const entry of ORDER) {
    const original = readFileSync(join(HERO_DIR, `${entry.id}.md`), "utf8");
    const { text, keptPages, totalPages } = trimDoc(entry.id, original, anchored.get(entry.id) ?? new Set());
    writeFileSync(join(OUT_DOCS, `${entry.id}.md`), text, "utf8");
    const separator = `\n\n===== DOCUMENT ${entry.id} (${entry.role}) =====\n\n`;
    parts.push(separator + text);
    const docChars = separator.length + text.length;
    totalChars += docChars;
    totalTokens += estimateTokens(separator + text);
    documents.push({
      libraryId: entry.id,
      role: entry.role,
      chars: docChars,
      estimatedTokens: estimateTokens(separator + text),
      keptPages,
      totalPages,
      sha256: createHash("sha256").update(separator + text, "utf8").digest("hex"),
    });
    console.log(`${entry.id}: kept ${keptPages}/${totalPages} pages, ${estimateTokens(separator + text)} est tokens`);
  }

  const pack = parts.join("");
  const packHash = createHash("sha256").update(pack, "utf8").digest("hex");
  writeFileSync(join(OUT_PACK, "context-pack.txt"), pack, "utf8");
  const manifest = {
    packFile: "pack-reduced/context-pack.txt",
    claimId: "MM-2026-04117",
    variant: "reduced: ground-truth-anchored pages + neighbors kept in full; filler pages stride-sampled to per-doc caps; all 18 documents present",
    prefixTokens: estimateTokens(prefix),
    documents,
    totalChars,
    totalEstimatedTokens: totalTokens,
    tokenEstimateMethod: `chars / ${CONFIG.charsPerToken}, rounded up per document`,
    sha256: packHash,
  };
  writeFileSync(join(OUT_PACK, "pack-manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");
  console.log(`Reduced pack assembled: ${totalTokens} estimated tokens, sha256 ${packHash}`);
}

main();
