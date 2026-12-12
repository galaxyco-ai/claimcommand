// Canned dossier returned in MOCK mode (SAVANT_MOCK=1). Synthetic only.
// Lets the whole pipeline and test suite run with no API key and no network.
import type { ClaimDossier } from "./schema.js";

export const MOCK_DOSSIER: ClaimDossier = {
  claimId: "MOCK-CLM-0001",
  coverageFindings: [
    {
      id: "cov-1",
      kind: "exclusion",
      summary: "Policy excludes cosmetic damage to metal roofing panels.",
      citation: {
        docId: "POL-001",
        anchor: "p.40",
        quote: "This policy does not cover cosmetic damage to metal roofing panels.",
      },
    },
  ],
  contradictions: [
    {
      id: "con-1",
      summary:
        "Adjuster email states the full slope is covered, but endorsement END-7 removes that coverage.",
      citations: [
        {
          docId: "EML-014",
          anchor: "msg-14",
          quote: "The full north slope is covered under your policy.",
        },
        {
          docId: "POL-001",
          anchor: "p.52",
          quote: "Endorsement END-7 deletes coverage for pre-existing metal panel damage.",
        },
      ],
      severity: "high",
    },
  ],
  timeline: [
    {
      id: "tl-1",
      date: "2026-03-04",
      kind: "loss",
      label: "Hail loss reported at the property.",
    },
    {
      id: "tl-2",
      date: "2026-03-11",
      kind: "inspection",
      label: "Carrier inspection completed.",
    },
  ],
  missingEvidence: [
    {
      id: "me-1",
      description: "Photo set for the south slope is referenced in the inspection report but absent from the file.",
      expectedFrom: "carrier adjuster",
    },
  ],
  supplementLines: [
    {
      id: "sup-1",
      description: "Steep-slope charge, north slope",
      carrierAmount: 0,
      contractorAmount: 450,
      delta: 450,
      argument: "Carrier scope omits the steep-slope charge required by the slope measurement in the inspection report.",
    },
  ],
  money: {
    carrierScopeTotal: 0,
    contractorScopeTotal: 450,
    supplementDelta: 450,
    invoicedTotal: 450,
    collectedTotal: 0,
    outstanding: 450,
  },
  nextTasks: [
    { id: "task-1", title: "Send supplement argument to adjuster", owner: "human" },
    { id: "task-2", title: "Request the missing south-slope photo set", owner: "agent" },
  ],
};
