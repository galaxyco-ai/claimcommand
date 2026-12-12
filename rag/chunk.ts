// Chunker for the RAG baseline: fixed-size character chunks with overlap,
// each carrying its source docId and page anchor. Pages (the [anchor: X]
// sections the corpus generator emits) are never merged across anchors, so
// every chunk's metadata is exact.

import type { SourceDoc } from "../harness/citations.js";

export interface Chunk {
  id: string;
  docId: string;
  anchor: string;
  text: string;
}

export const CHUNK_CHARS = 1200;
export const CHUNK_OVERLAP = 150;

export function chunkDocs(docs: SourceDoc[]): Chunk[] {
  const chunks: Chunk[] = [];
  for (const doc of docs) {
    const parts = doc.text.split(/\[anchor: ([^\]]+)\]/);
    // parts: [pre, anchor1, body1, anchor2, body2, ...]
    for (let i = 1; i < parts.length; i += 2) {
      const anchor = parts[i];
      const body = (parts[i + 1] ?? "").trim();
      if (!body) continue;
      let start = 0;
      let n = 0;
      while (start < body.length) {
        const slice = body.slice(start, start + CHUNK_CHARS);
        chunks.push({ id: `${doc.docId}#${anchor}#${n}`, docId: doc.docId, anchor, text: slice });
        if (start + CHUNK_CHARS >= body.length) break;
        start += CHUNK_CHARS - CHUNK_OVERLAP;
        n += 1;
      }
    }
  }
  return chunks;
}
