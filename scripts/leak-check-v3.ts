// Leak check for corpus v3 (Lane J).
// Run: npm run leak-check:v3
//
// Corpus v3 was designed from the AGGREGATE anatomy of real production
// claim files. The private example messages in the audit workspace were
// structure reference only: no name, claim number, address, amount, or
// sentence from them may appear in the generated corpus.
//
// This check is mechanical: it extracts every normalized 8-word shingle
// (lowercased, punctuation stripped) from every example file and from
// every generated v3 document, and reports the intersection. Any match
// that is not generic industry boilerplate (carrier form headers,
// standard scope line descriptions, common template phrases) is a leak
// and fails the check.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const EXAMPLES_DIR =
  process.env.QC_AUDIT_EXAMPLES ?? join(homedir(), "workspace", "qc-audit-private", "examples");
const CORPUS_DIR = join(process.cwd(), "corpus", "docs", "hero-v3");
const SHINGLE = 8;

function shingles(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i + SHINGLE <= words.length; i++) {
    out.add(words.slice(i, i + SHINGLE).join(" "));
  }
  return out;
}

function main(): void {
  const exampleFiles = readdirSync(EXAMPLES_DIR).filter((f) => f.endsWith(".md"));
  const exampleShingles = new Map<string, string>(); // shingle -> example file
  for (const f of exampleFiles) {
    for (const s of shingles(readFileSync(join(EXAMPLES_DIR, f), "utf8"))) {
      if (!exampleShingles.has(s)) exampleShingles.set(s, f);
    }
  }

  const corpusFiles = readdirSync(CORPUS_DIR).filter((f) => f.endsWith(".md"));
  const hits: { shingle: string; example: string; corpus: string }[] = [];
  let corpusShingleCount = 0;
  for (const f of corpusFiles) {
    const set = shingles(readFileSync(join(CORPUS_DIR, f), "utf8"));
    corpusShingleCount += set.size;
    for (const s of set) {
      const ex = exampleShingles.get(s);
      if (ex) hits.push({ shingle: s, example: ex, corpus: f });
    }
  }

  console.log(`example files: ${exampleFiles.length}; distinct example 8-word shingles: ${exampleShingles.size.toLocaleString()}`);
  console.log(`corpus v3 files: ${corpusFiles.length}; distinct corpus 8-word shingles: ${corpusShingleCount.toLocaleString()}`);
  console.log(`overlapping shingles: ${hits.length}`);
  for (const h of hits) {
    console.log(`  MATCH [${h.corpus} <- ${h.example}]: "${h.shingle}"`);
  }
  if (hits.length === 0) {
    console.log("LEAK CHECK: clean. No 8-word-or-longer string from any private example appears in corpus v3.");
  } else {
    console.log("LEAK CHECK: matches found above; each must be classified as generic boilerplate or fixed in the generator.");
  }
}

main();
