// Packer: deterministic assembler for the hero claim Context Pack.
// Fixed order: stable prefix first (byte-identical across runs, cache-warm),
// then the policy, then the remaining documents in claim chronology order.
// Same inputs, same pack, byte for byte. Emits pack/context-pack.txt and
// pack/pack-manifest.json with per-document token estimates and the pack
// SHA-256. Run: npm run pack

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIG } from "../corpus/config.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..");
const HERO_DIR = join(REPO, "corpus", "docs", "hero");
const OUT_DIR = join(HERE, "pack");

// Fixed document order. Policy first (after the prefix), then the
// declarations page and the payment schedule endorsement, then documents
// in claim chronology: call notes (FNOL first), the ladder assist first
// visit, inspection, measurement, ITEL, brittle test, engineer report,
// scopes in version order, the supplement package, the carrier settlement
// letters, the loss draft packet, invoices, then the full email thread.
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

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / CONFIG.charsPerToken);
}

function main(): void {
  const prefix = readFileSync(join(HERE, "prefix.txt"), "utf8");
  const parts: string[] = [prefix];
  const documents: {
    libraryId: string;
    role: string;
    chars: number;
    estimatedTokens: number;
    sha256: string;
  }[] = [];

  let totalChars = prefix.length;
  let totalTokens = estimateTokens(prefix);

  for (const entry of ORDER) {
    const text = readFileSync(join(HERO_DIR, `${entry.id}.md`), "utf8");
    const separator = `\n\n===== DOCUMENT ${entry.id} (${entry.role}) =====\n\n`;
    parts.push(separator + text);
    const docChars = separator.length + text.length;
    const docTokens = estimateTokens(separator + text);
    totalChars += docChars;
    totalTokens += docTokens;
    documents.push({
      libraryId: entry.id,
      role: entry.role,
      chars: docChars,
      estimatedTokens: docTokens,
      sha256: createHash("sha256").update(separator + text, "utf8").digest("hex"),
    });
  }

  const pack = parts.join("");
  const packHash = createHash("sha256").update(pack, "utf8").digest("hex");

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, "context-pack.txt"), pack, "utf8");
  const manifest = {
    packFile: "pack/context-pack.txt",
    claimId: "MM-2026-04117",
    prefixTokens: estimateTokens(prefix),
    documents,
    totalChars,
    totalEstimatedTokens: totalTokens,
    tokenEstimateMethod: `chars / ${CONFIG.charsPerToken}, rounded up per document`,
    sha256: packHash,
  };
  writeFileSync(join(OUT_DIR, "pack-manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");
  console.log(`Pack assembled: ${totalTokens} estimated tokens, sha256 ${packHash}`);
}

main();
