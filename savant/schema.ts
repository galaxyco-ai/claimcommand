// Claim Dossier schema: TypeScript types + a runtime validator.
//
// Every assertion Savant makes must be citable back to a Library document:
// docId + anchor + a verbatim quote. The deterministic harness (not the
// model) decides whether those citations are real.

export interface Citation {
  docId: string;
  anchor: string;
  quote: string;
}

export type Confidence = "agreed" | "model-only" | "rules-only";

export interface CoverageFinding {
  id: string;
  kind: string; // e.g. "exclusion", "limit", "window", "endorsement"
  summary: string;
  citation: Citation;
  confidence?: Confidence;
  refId?: string; // ground-truth id when scoring an eval run
}

export interface Contradiction {
  id: string;
  summary: string;
  // A contradiction lives BETWEEN documents, so it carries >= 1 citation
  // and normally 2: one for each side of the conflict.
  citations: Citation[];
  severity: "high" | "medium" | "low";
  confidence?: Confidence;
  refId?: string;
}

export type TimelineKind =
  | "loss"
  | "filing"
  | "inspection"
  | "approval"
  | "denial"
  | "repair-start"
  | "repair-complete"
  | "payment"
  | "contact"
  | "other";

export interface TimelineEvent {
  id: string;
  date: string; // ISO date, YYYY-MM-DD
  kind: TimelineKind;
  label: string;
  citation?: Citation;
  refId?: string;
}

export interface MissingEvidence {
  id: string;
  description: string;
  expectedFrom?: string; // who should have produced it
  citation?: Citation; // where the file references the missing item, if anywhere
  refId?: string;
}

export interface SupplementLine {
  id: string;
  description: string;
  carrierAmount: number; // what the carrier scope allows, dollars
  contractorAmount: number; // what the contractor scope requires, dollars
  delta: number; // model-claimed delta; the harness recomputes it
  argument: string; // the supplement argument for this line
  citation?: Citation;
  refId?: string;
}

export interface MoneyState {
  carrierScopeTotal: number;
  contractorScopeTotal: number;
  supplementDelta: number;
  invoicedTotal: number;
  collectedTotal: number;
  outstanding: number;
}

export interface NextTask {
  id: string;
  title: string;
  owner: "human" | "agent";
  dueHint?: string;
}

export interface ClaimDossier {
  claimId: string;
  coverageFindings: CoverageFinding[];
  contradictions: Contradiction[];
  timeline: TimelineEvent[];
  missingEvidence: MissingEvidence[];
  supplementLines: SupplementLine[];
  money: MoneyState;
  nextTasks: NextTask[];
}

// ---------------------------------------------------------------------------
// Runtime validator
// ---------------------------------------------------------------------------

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function isNum(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x);
}

function isStr(x: unknown): x is string {
  return typeof x === "string" && x.length > 0;
}

function checkCitation(x: unknown, path: string, errors: string[]): void {
  if (!isRecord(x)) {
    errors.push(`${path}: citation must be an object`);
    return;
  }
  if (!isStr(x.docId)) errors.push(`${path}.docId: must be a non-empty string`);
  if (!isStr(x.anchor)) errors.push(`${path}.anchor: must be a non-empty string`);
  if (!isStr(x.quote)) errors.push(`${path}.quote: must be a non-empty string`);
}

function checkOptionalCitation(
  x: Record<string, unknown>,
  key: string,
  path: string,
  errors: string[],
): void {
  if (x[key] !== undefined) checkCitation(x[key], `${path}.${key}`, errors);
}

function checkOptionalRefId(
  x: Record<string, unknown>,
  path: string,
  errors: string[],
): void {
  if (x.refId !== undefined && !isStr(x.refId)) {
    errors.push(`${path}.refId: must be a non-empty string when present`);
  }
}

const SEVERITIES = ["high", "medium", "low"];
const TIMELINE_KINDS = [
  "loss",
  "filing",
  "inspection",
  "approval",
  "denial",
  "repair-start",
  "repair-complete",
  "payment",
  "contact",
  "other",
];

export function validateDossier(x: unknown): ValidationResult {
  const errors: string[] = [];
  if (!isRecord(x)) {
    return { ok: false, errors: ["dossier: must be an object"] };
  }
  if (!isStr(x.claimId)) errors.push("claimId: must be a non-empty string");

  const arrays: Array<[string, (item: Record<string, unknown>, path: string) => void]> = [
    [
      "coverageFindings",
      (it, p) => {
        if (!isStr(it.id)) errors.push(`${p}.id: must be a non-empty string`);
        if (!isStr(it.kind)) errors.push(`${p}.kind: must be a non-empty string`);
        if (!isStr(it.summary)) errors.push(`${p}.summary: must be a non-empty string`);
        checkCitation(it.citation, `${p}.citation`, errors);
        checkOptionalRefId(it, p, errors);
      },
    ],
    [
      "contradictions",
      (it, p) => {
        if (!isStr(it.id)) errors.push(`${p}.id: must be a non-empty string`);
        if (!isStr(it.summary)) errors.push(`${p}.summary: must be a non-empty string`);
        if (!Array.isArray(it.citations) || it.citations.length === 0) {
          errors.push(`${p}.citations: must be a non-empty array`);
        } else {
          it.citations.forEach((c, i) => checkCitation(c, `${p}.citations[${i}]`, errors));
        }
        if (!SEVERITIES.includes(it.severity as string)) {
          errors.push(`${p}.severity: must be one of ${SEVERITIES.join("/")}`);
        }
        checkOptionalRefId(it, p, errors);
      },
    ],
    [
      "timeline",
      (it, p) => {
        if (!isStr(it.id)) errors.push(`${p}.id: must be a non-empty string`);
        if (!isStr(it.date) || !/^\d{4}-\d{2}-\d{2}$/.test(it.date as string)) {
          errors.push(`${p}.date: must be an ISO date (YYYY-MM-DD)`);
        }
        if (!TIMELINE_KINDS.includes(it.kind as string)) {
          errors.push(`${p}.kind: must be one of ${TIMELINE_KINDS.join("/")}`);
        }
        if (!isStr(it.label)) errors.push(`${p}.label: must be a non-empty string`);
        checkOptionalCitation(it, "citation", p, errors);
        checkOptionalRefId(it, p, errors);
      },
    ],
    [
      "missingEvidence",
      (it, p) => {
        if (!isStr(it.id)) errors.push(`${p}.id: must be a non-empty string`);
        if (!isStr(it.description)) {
          errors.push(`${p}.description: must be a non-empty string`);
        }
        checkOptionalCitation(it, "citation", p, errors);
        checkOptionalRefId(it, p, errors);
      },
    ],
    [
      "supplementLines",
      (it, p) => {
        if (!isStr(it.id)) errors.push(`${p}.id: must be a non-empty string`);
        if (!isStr(it.description)) {
          errors.push(`${p}.description: must be a non-empty string`);
        }
        for (const k of ["carrierAmount", "contractorAmount", "delta"]) {
          if (!isNum(it[k])) errors.push(`${p}.${k}: must be a finite number`);
        }
        if (!isStr(it.argument)) errors.push(`${p}.argument: must be a non-empty string`);
        checkOptionalCitation(it, "citation", p, errors);
        checkOptionalRefId(it, p, errors);
      },
    ],
    [
      "nextTasks",
      (it, p) => {
        if (!isStr(it.id)) errors.push(`${p}.id: must be a non-empty string`);
        if (!isStr(it.title)) errors.push(`${p}.title: must be a non-empty string`);
        if (it.owner !== "human" && it.owner !== "agent") {
          errors.push(`${p}.owner: must be "human" or "agent"`);
        }
      },
    ],
  ];

  for (const [key, checkItem] of arrays) {
    const v = x[key];
    if (!Array.isArray(v)) {
      errors.push(`${key}: must be an array`);
      continue;
    }
    v.forEach((item, i) => {
      if (!isRecord(item)) {
        errors.push(`${key}[${i}]: must be an object`);
        return;
      }
      checkItem(item, `${key}[${i}]`);
    });
  }

  if (!isRecord(x.money)) {
    errors.push("money: must be an object");
  } else {
    for (const k of [
      "carrierScopeTotal",
      "contractorScopeTotal",
      "supplementDelta",
      "invoicedTotal",
      "collectedTotal",
      "outstanding",
    ]) {
      if (!isNum(x.money[k])) errors.push(`money.${k}: must be a finite number`);
    }
  }

  return { ok: errors.length === 0, errors };
}
