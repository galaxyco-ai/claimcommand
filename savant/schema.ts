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
// Strict wire schema (SubQ structured outputs, json_schema + strict: true)
//
// SubQ's documented schema rules (docs.subq.ai/using-the-api/structured-
// outputs, verified 2026-12-12, R1 research): root type object; EVERY
// property listed in required; additionalProperties: false on every object;
// types limited to string, number, boolean, integer, enum, array, object.
// The runtime types above have optional fields, which strict mode forbids,
// so this wire variant expresses each optional field with a sentinel the
// client strips on the way back in (see normalizeWireDossier):
//   - refId / expectedFrom / dueHint: "" means absent
//   - confidence: "unspecified" means absent
//   - optional citation: an all-empty citation object means absent
// The runtime validator below stays the source of truth after parsing.
// ---------------------------------------------------------------------------

const STRING = { type: "string" } as const;
const NUMBER = { type: "number" } as const;

function strictObject(
  properties: Record<string, unknown>,
): Record<string, unknown> {
  return {
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
}

const CITATION_SCHEMA = strictObject({
  docId: STRING,
  anchor: STRING,
  quote: STRING,
});

const CONFIDENCE_SCHEMA = {
  type: "string",
  enum: ["agreed", "model-only", "rules-only", "unspecified"],
};

export const DOSSIER_JSON_SCHEMA: Record<string, unknown> = strictObject({
  claimId: STRING,
  coverageFindings: {
    type: "array",
    items: strictObject({
      id: STRING,
      kind: STRING,
      summary: STRING,
      citation: CITATION_SCHEMA,
      confidence: CONFIDENCE_SCHEMA,
      refId: STRING,
    }),
  },
  contradictions: {
    type: "array",
    items: strictObject({
      id: STRING,
      summary: STRING,
      citations: { type: "array", items: CITATION_SCHEMA },
      severity: { type: "string", enum: ["high", "medium", "low"] },
      confidence: CONFIDENCE_SCHEMA,
      refId: STRING,
    }),
  },
  timeline: {
    type: "array",
    items: strictObject({
      id: STRING,
      date: STRING, // ISO date, YYYY-MM-DD (no native datetime type)
      kind: {
        type: "string",
        enum: [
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
        ],
      },
      label: STRING,
      citation: CITATION_SCHEMA,
      refId: STRING,
    }),
  },
  missingEvidence: {
    type: "array",
    items: strictObject({
      id: STRING,
      description: STRING,
      expectedFrom: STRING,
      citation: CITATION_SCHEMA,
      refId: STRING,
    }),
  },
  supplementLines: {
    type: "array",
    items: strictObject({
      id: STRING,
      description: STRING,
      carrierAmount: NUMBER,
      contractorAmount: NUMBER,
      delta: NUMBER,
      argument: STRING,
      citation: CITATION_SCHEMA,
      refId: STRING,
    }),
  },
  money: strictObject({
    carrierScopeTotal: NUMBER,
    contractorScopeTotal: NUMBER,
    supplementDelta: NUMBER,
    invoicedTotal: NUMBER,
    collectedTotal: NUMBER,
    outstanding: NUMBER,
  }),
  nextTasks: {
    type: "array",
    items: strictObject({
      id: STRING,
      title: STRING,
      owner: { type: "string", enum: ["human", "agent"] },
      dueHint: STRING,
    }),
  },
});

export const DOSSIER_SCHEMA_NAME = "claim_dossier";

/**
 * Strip the strict-wire sentinels (see DOSSIER_JSON_SCHEMA) so a dossier
 * that came off the wire matches the runtime types: empty-string optionals
 * are removed, "unspecified" confidence is removed, and an all-empty
 * citation object on a field whose citation is optional is removed.
 * Mutates and returns its argument.
 */
const MONTH_NUM: Record<string, string> = {
  january: "01", february: "02", march: "03", april: "04", may: "05",
  june: "06", july: "07", august: "08", september: "09", october: "10",
  november: "11", december: "12",
};

export function normalizeDate(s: string): string {
  const t = s.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const long = t.match(/^([A-Z][a-z]+) (\d{1,2}), (\d{4})$/);
  if (long && MONTH_NUM[long[1].toLowerCase()]) {
    return `${long[3]}-${MONTH_NUM[long[1].toLowerCase()]}-${long[2].padStart(2, "0")}`;
  }
  const slash = t.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (slash) return `${slash[1]}-${slash[2].padStart(2, "0")}-${slash[3].padStart(2, "0")}`;
  const us = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (us) return `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
  return t;
}

export function normalizeWireDossier(x: unknown): unknown {
  if (!isRecord(x)) return x;
  const stripCommon = (it: Record<string, unknown>): void => {
    if (it.refId === "") delete it.refId;
    if (it.confidence === "unspecified") delete it.confidence;
  };
  const stripOptionalCitation = (it: Record<string, unknown>): void => {
    const c = it.citation;
    if (isRecord(c) && c.docId === "" && c.anchor === "" && c.quote === "") {
      delete it.citation;
    }
  };
  const each = (key: string, fn: (it: Record<string, unknown>) => void): void => {
    const v = x[key];
    if (Array.isArray(v)) {
      for (const item of v) if (isRecord(item)) fn(item);
    }
  };
  each("coverageFindings", stripCommon);
  each("contradictions", stripCommon);
  each("timeline", (it) => {
    stripCommon(it);
    stripOptionalCitation(it);
    // Live runs return human date formats ("April 2, 2026") despite the
    // schema comment. Normalize deterministically to ISO where the format
    // is unambiguous; anything else is left for the validator to reject.
    if (typeof it.date === "string") it.date = normalizeDate(it.date);
  });
  each("missingEvidence", (it) => {
    stripCommon(it);
    stripOptionalCitation(it);
    if (it.expectedFrom === "") delete it.expectedFrom;
  });
  each("supplementLines", (it) => {
    stripCommon(it);
    stripOptionalCitation(it);
  });
  each("nextTasks", (it) => {
    if (it.dueHint === "") delete it.dueHint;
  });
  return x;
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
