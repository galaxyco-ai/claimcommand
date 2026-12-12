// (d) Ground-truth scorer.
//
// The synthetic corpus ships with published ground truth: every planted
// contradiction, coverage item, timeline trap, and missing-evidence item,
// with an id and a kind. This scorer grades a dossier against it:
//   found        planted items the dossier surfaced, within the matching
//                kind, matched by id/refId OR by evidence: the candidate's
//                citation anchors overlap the planted item's published
//                anchors (contradictions need evidence on both sides:
//                shared anchors spanning at least two of the planted
//                documents). A live model cannot know the ground-truth
//                ids, so evidence overlap is the honest live-run match;
//                id matching remains for mock dossiers that carry them.
//   missed       planted items the dossier did not surface
//   hallucinated dossier items in scored categories that match no planted
//                item. The synthetic ground truth is complete by design, so
//                an unmatched item in a scored category is a hallucination
//                for scoring purposes.
//   citationVerifiedRate  share of the dossier's citations that verify
//                verbatim against the source docs (null when no docs given)

import type { ClaimDossier } from "../savant/schema.js";
import { verifyCitations, type SourceDoc } from "./citations.js";

export type PlantedKind =
  | "contradiction"
  | "coverage"
  | "missing-evidence"
  | "timeline-trap"
  | "carrier-correct";

export interface PlantedItem {
  id: string;
  kind: PlantedKind;
  description?: string;
  anchors?: string[];
  docIds?: string[];
}

export interface GroundTruth {
  claimId?: string;
  planted: PlantedItem[];
}

export interface ScoreReport {
  found: string[];
  missed: string[];
  hallucinated: string[];
  counts: { planted: number; found: number; missed: number; hallucinated: number };
  citationVerifiedRate: number | null;
}

interface Candidate {
  id: string;
  refId?: string;
  citation?: { docId: string; anchor: string };
  citations?: { docId: string; anchor: string }[];
}

function candidateAnchors(c: Candidate): string[] {
  const out: string[] = [];
  if (c.citation) out.push(c.citation.anchor);
  for (const cit of c.citations ?? []) out.push(cit.anchor);
  return out;
}

function evidenceMatch(c: Candidate, p: PlantedItem): boolean {
  if (!p.anchors || p.anchors.length === 0) return false;
  const shared = candidateAnchors(c).filter((a) => p.anchors!.includes(a));
  if (shared.length === 0) return false;
  if (p.kind === "contradiction") {
    // Both sides of the conflict must be evidenced: shared anchors in at
    // least two distinct documents, or at least two shared anchors.
    const docs = new Set(shared.map((a) => a.replace(/-p\d+$/, "")));
    return shared.length >= 2 || docs.size >= 2;
  }
  return true;
}

function candidates(dossier: ClaimDossier, kind: PlantedKind): Candidate[] {
  switch (kind) {
    case "contradiction":
      return dossier.contradictions;
    case "coverage":
      return dossier.coverageFindings;
    case "missing-evidence":
      return dossier.missingEvidence;
    case "timeline-trap":
      return dossier.timeline;
    case "carrier-correct":
      // A carrier-correct item is scored when the dossier AFFIRMS the
      // carrier's position as a coverage finding carrying its refId.
      // Inventing a dispute over the same item (e.g. listing it as a
      // contradiction) does not match here and counts as hallucinated.
      return dossier.coverageFindings;
  }
}

const SCORED_KINDS: PlantedKind[] = [
  "contradiction",
  "coverage",
  "missing-evidence",
  "timeline-trap",
  "carrier-correct",
];

export function scoreDossier(
  dossier: ClaimDossier,
  groundTruth: GroundTruth,
  docs?: SourceDoc[],
): ScoreReport {
  const found: string[] = [];
  const missed: string[] = [];
  // Matched dossier items are tracked by object identity, not by kind key:
  // "coverage" and "carrier-correct" share the coverageFindings list, and
  // an item matched under one kind must not be re-flagged under the other.
  const matchedItems = new Set<Candidate>();

  for (const p of groundTruth.planted) {
    const hit = candidates(dossier, p.kind).find(
      (c) =>
        !matchedItems.has(c) &&
        (c.id === p.id || c.refId === p.id || evidenceMatch(c, p)),
    );
    if (hit) {
      found.push(p.id);
      matchedItems.add(hit);
    } else {
      missed.push(p.id);
    }
  }

  const hallucinated: string[] = [];
  const seenCandidates = new Set<Candidate>();
  for (const kind of SCORED_KINDS) {
    for (const c of candidates(dossier, kind)) {
      if (seenCandidates.has(c)) continue;
      seenCandidates.add(c);
      if (!matchedItems.has(c)) hallucinated.push(c.id);
    }
  }

  let citationVerifiedRate: number | null = null;
  if (docs) {
    citationVerifiedRate = verifyCitations(dossier, docs).verifiedRate;
  }

  return {
    found,
    missed,
    hallucinated,
    counts: {
      planted: groundTruth.planted.length,
      found: found.length,
      missed: missed.length,
      hallucinated: hallucinated.length,
    },
    citationVerifiedRate,
  };
}
