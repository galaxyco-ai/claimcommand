// BM25 lexical retrieval, implemented in-repo (no external services, no
// embeddings). Standard Okapi BM25 with k1 = 1.5, b = 0.75.

import type { Chunk } from "./chunk.js";

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "of", "to", "in", "on", "for", "is", "are",
  "was", "were", "be", "been", "it", "its", "this", "that", "with", "as",
  "at", "by", "from", "we", "you", "your", "our", "will", "would", "can",
]);

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9][a-z0-9\-]*/g) ?? []).filter(
    (t) => t.length > 1 && !STOPWORDS.has(t),
  );
}

export class BM25Index {
  private readonly chunks: Chunk[];
  private readonly docFreq = new Map<string, number>();
  private readonly termFreq: Map<string, number>[];
  private readonly docLen: number[];
  private readonly avgLen: number;

  constructor(chunks: Chunk[]) {
    this.chunks = chunks;
    this.termFreq = chunks.map((c) => {
      const tf = new Map<string, number>();
      for (const t of tokenize(c.text)) tf.set(t, (tf.get(t) ?? 0) + 1);
      return tf;
    });
    this.docLen = this.termFreq.map((tf) => {
      let n = 0;
      for (const v of tf.values()) n += v;
      return n;
    });
    this.avgLen = this.docLen.reduce((a, b) => a + b, 0) / Math.max(1, chunks.length);
    for (const tf of this.termFreq) {
      for (const term of tf.keys()) this.docFreq.set(term, (this.docFreq.get(term) ?? 0) + 1);
    }
  }

  search(query: string, k: number): { chunk: Chunk; score: number }[] {
    const terms = [...new Set(tokenize(query))];
    const n = this.chunks.length;
    const scored: { chunk: Chunk; score: number }[] = [];
    for (let i = 0; i < n; i++) {
      let score = 0;
      const tf = this.termFreq[i];
      for (const term of terms) {
        const f = tf.get(term);
        if (!f) continue;
        const df = this.docFreq.get(term) ?? 0;
        const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
        score += (idf * (f * 2.5)) / (f + 1.5 * (1 - 0.75 + (0.75 * this.docLen[i]) / this.avgLen));
      }
      if (score > 0) scored.push({ chunk: this.chunks[i], score });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, k);
  }
}
