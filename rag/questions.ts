// The dossier question set. BOTH pipelines answer these same questions:
// the Whole-File Pass answers them from the complete pack in one context;
// the RAG baseline answers them from retrieved chunks only. The scorer is
// identical, so the comparison is machinery, not rhetoric.

export interface DossierQuestion {
  id: string;
  section: "contradictions" | "timeline" | "missingEvidence" | "money";
  question: string;
}

export const DOSSIER_QUESTIONS: DossierQuestion[] = [
  {
    id: "Q-CONTRA",
    section: "contradictions",
    question:
      "Where does any document in the claim file (adjuster email, contractor scope, inspection notes) assert coverage, payment, or authorization that the policy or one of its endorsements denies, deletes, excludes, or limits?",
  },
  {
    id: "Q-TIMELINE",
    section: "timeline",
    question:
      "Reconstruct the claim timeline: date of loss, filing, inspection, approvals, payments, and contacts, in order. Flag impossible orderings and long silences.",
  },
  {
    id: "Q-MISSING",
    section: "missingEvidence",
    question:
      "Which documents or items does the claim file reference, rely on, or promise that are not themselves present in the file?",
  },
  {
    id: "Q-MONEY",
    section: "money",
    question:
      "What are the carrier scope total, the contractor scope total, and the supplement delta between them, from the scope line items?",
  },
];

// Completeness probes for Q-MISSING: document types a complete roofing
// claim file is expected to contain. The baseline searches for each one.
export const COMPLETENESS_PROBES: { name: string; query: string; tokens: string[] }[] = [
  { name: "signed repair contract", query: "signed repair contract on file", tokens: ["signed repair contract"] },
  { name: "engineering report", query: "engineering report denial", tokens: ["engineering report"] },
  { name: "slope photo set", query: "photo set IMG-4401 IMG-4420 attached", tokens: ["photo set", "img-4401"] },
  { name: "moisture meter readings log", query: "moisture meter readings log April 3", tokens: ["moisture meter readings"] },
  { name: "invoice INV-2099", query: "invoice INV-2099 received logged", tokens: ["inv-2099"] },
];

// Corpus v3 probes: the same five completeness questions, aimed at the
// items the v3 file references but does not contain.
export const COMPLETENESS_PROBES_V3: { name: string; query: string; tokens: string[] }[] = [
  { name: "signed repair contract", query: "signed repair contract on file", tokens: ["signed repair contract"] },
  { name: "engineering report", query: "engineering report denial south slope", tokens: ["engineering report"] },
  { name: "south slope photo set", query: "photo set PS-2210 PS-2226 attached", tokens: ["photo set", "ps-2210"] },
  { name: "moisture meter readings log", query: "moisture meter readings log attic", tokens: ["moisture meter readings"] },
  { name: "invoice INV-3188", query: "invoice INV-3188 received logged", tokens: ["inv-3188"] },
];
