// Packer v3: deterministic assembler for the corpus v3 hero claim
// Context Pack. Run: npm run pack:v3
//
// Same discipline and manifest shape as pack.ts: the stable instruction
// prefix first (byte-identical to the v2 pack's prefix), then the
// documents. The v3 order follows the anatomy of a real production file:
// the pack opens mid-stream with the contractor CRM referral and the
// carrier's EXISTING first scope, then the notes layer (the file's
// center of gravity), the email thread, the later scope versions, the
// invoices and payment ledger, the photo log, the measurement report,
// and the policy excerpts last: the policy is a minor document in a real
// file, not the pack's foundation.

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIG } from "../corpus/config.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..");
const HERO_DIR = join(REPO, "corpus", "docs", "hero-v3");
const OUT_DIR = join(HERE, "pack-v3");

const ORDER: { id: string; role: string }[] = [
  { id: "LIB-CRM-001", role: "crm-referral" },
  { id: "LIB-SCP-001", role: "scope-v1-existing" },
  { id: "LIB-NOT-001", role: "claim-notes" },
  { id: "LIB-EML-001", role: "email-thread" },
  { id: "LIB-SCP-002", role: "scope-v2-supplement" },
  { id: "LIB-SCP-003", role: "scope-v3-revised" },
  { id: "LIB-INV-001", role: "invoices" },
  { id: "LIB-PHO-001", role: "photo-log" },
  { id: "LIB-MEA-001", role: "measurement" },
  { id: "LIB-POL-001", role: "policy-excerpts" },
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
    packFile: "pack-v3/context-pack.txt",
    claimId: "PA-2026-31148",
    corpus: "v3",
    prefixTokens: estimateTokens(prefix),
    documents,
    totalChars,
    totalEstimatedTokens: totalTokens,
    tokenEstimateMethod: `chars / ${CONFIG.charsPerToken}, rounded up per document`,
    sha256: packHash,
  };
  writeFileSync(join(OUT_DIR, "pack-manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");
  console.log(`Pack v3 assembled: ${totalTokens} estimated tokens, sha256 ${packHash}`);
}

main();
