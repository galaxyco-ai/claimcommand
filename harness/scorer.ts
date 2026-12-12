// (d) Ground-truth scorer.
//
// The synthetic corpus ships with published ground truth: every planted
// contradiction, coverage item, timeline trap, and missing-evidence item,
// with an id and a kind. This scorer grades a dossier against it:
//   found        planted items the dossier surfaced (matched by id or refId,
//                within the matching kind)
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
  | "timeline-trap";

export interface PlantedItem {
  id: string;
  kind: PlantedKind;
  description?: string;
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
  }
}

const SCORED_KINDS: PlantedKind[] = [
  "contradiction",
  "coverage",
  "missing-evidence",
  "timeline-trap",
];

export function scoreDossier(
  dossier: ClaimDossier,
  groundTruth: GroundTruth,
  docs?: SourceDoc[],
): ScoreReport {
  const found: string[] = [];
  const missed: string[] = [];
  const matchedDossierIds = new Set<string>();

  for (const p of groundTruth.planted) {
    const hit = candidates(dossier, p.kind).find(
      (c) => c.id === p.id || c.refId === p.id,
    );
    if (hit) {
      found.push(p.id);
      matchedDossierIds.add(`${p.kind}:${hit.id}`);
    } else {
      missed.push(p.id);
    }
  }

  const hallucinated: string[] = [];
  for (const kind of SCORED_KINDS) {
    for (const c of candidates(dossier, kind)) {
      if (!matchedDossierIds.has(`${kind}:${c.id}`)) hallucinated.push(c.id);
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
