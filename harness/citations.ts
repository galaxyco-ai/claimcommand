// (a) Citation verifier.
//
// Every citable assertion in the dossier carries docId + anchor + a verbatim
// quote. This verifier checks each quote against the source document text.
// An assertion with ANY citation that does not appear verbatim in its cited
// source is STRUCK from the returned dossier and counted. The dossier's
// trust number is computed here, never by the model.

import type { Citation, ClaimDossier } from "../savant/schema.js";

export interface SourceDoc {
  docId: string;
  text: string;
}

export interface StruckAssertion {
  section: string;
  id: string;
  reason: string;
}

export interface CitationVerification {
  dossier: ClaimDossier; // copy with struck assertions removed
  total: number; // citable assertions checked
  verified: number;
  verifiedRate: number; // verified / total, 1 when total is 0
  struck: StruckAssertion[];
}

function quoteOk(c: Citation, byId: Map<string, string>): string | null {
  const text = byId.get(c.docId);
  if (text === undefined) return `cited docId "${c.docId}" not in source set`;
  if (!text.includes(c.quote)) return `quote not verbatim in doc "${c.docId}" at ${c.anchor}`;
  return null;
}

export function verifyCitations(
  dossier: ClaimDossier,
  docs: SourceDoc[],
): CitationVerification {
  const byId = new Map(docs.map((d) => [d.docId, d.text]));
  const struck: StruckAssertion[] = [];
  let total = 0;
  let verified = 0;

  const checkOne = (section: string, id: string, citations: Citation[]): boolean => {
    total += 1;
    for (const c of citations) {
      const problem = quoteOk(c, byId);
      if (problem) {
        struck.push({ section, id, reason: problem });
        return false;
      }
    }
    verified += 1;
    return true;
  };

  const out: ClaimDossier = structuredClone(dossier);

  out.coverageFindings = out.coverageFindings.filter((f) =>
    checkOne("coverageFindings", f.id, [f.citation]),
  );
  out.contradictions = out.contradictions.filter((c) =>
    checkOne("contradictions", c.id, c.citations),
  );
  // Timeline events and missing-evidence items are only checked when they
  // carry a citation; an uncited absence claim cannot be struck by quote.
  out.timeline = out.timeline.filter(
    (e) => !e.citation || checkOne("timeline", e.id, [e.citation]),
  );
  out.missingEvidence = out.missingEvidence.filter(
    (m) => !m.citation || checkOne("missingEvidence", m.id, [m.citation]),
  );
  out.supplementLines = out.supplementLines.filter(
    (s) => !s.citation || checkOne("supplementLines", s.id, [s.citation]),
  );

  return {
    dossier: out,
    total,
    verified,
    verifiedRate: total === 0 ? 1 : verified / total,
    struck,
  };
}
