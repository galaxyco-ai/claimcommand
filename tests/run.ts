// Self-contained test runner: npm test
// Exercises the Savant client rules and every harness module against tiny
// synthetic fixtures, including a deliberately wrong citation and a
// deliberately wrong dollar figure that MUST be caught.

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  PINNED_MODEL,
  SavantClient,
  SavantConfigError,
  estimateCostUsd,
} from "../savant/savant.js";
import { validateDossier, type ClaimDossier } from "../savant/schema.js";
import { MOCK_DOSSIER } from "../savant/mock.js";
import { verifyCitations, type SourceDoc } from "../harness/citations.js";
import { recomputeMoney } from "../harness/money.js";
import { checkTimeline } from "../harness/timeline.js";
import { scoreDossier, type GroundTruth } from "../harness/scorer.js";

type TestFn = () => void | Promise<void>;
const tests: Array<[string, TestFn]> = [];
function test(name: string, fn: TestFn): void {
  tests.push([name, fn]);
}

function baseDossier(overrides: Partial<ClaimDossier> = {}): ClaimDossier {
  return {
    claimId: "TEST-1",
    coverageFindings: [],
    contradictions: [],
    timeline: [],
    missingEvidence: [],
    supplementLines: [],
    money: {
      carrierScopeTotal: 0,
      contractorScopeTotal: 0,
      supplementDelta: 0,
      invoicedTotal: 0,
      collectedTotal: 0,
      outstanding: 0,
    },
    nextTasks: [],
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Client rules
// ---------------------------------------------------------------------------

test("client: model pin rejects any other model string", () => {
  assert.throws(
    () => new SavantClient({ model: "subq-savant-latest", mock: true }),
    SavantConfigError,
  );
  assert.throws(() => new SavantClient({ model: "gpt-5", mock: true }), SavantConfigError);
  const ok = new SavantClient({ model: PINNED_MODEL, mock: true });
  assert.equal(ok.model, "subq-savant-1.4");
});

test("client: non-mock without SUBQ_API_KEY throws", () => {
  const saved = process.env.SUBQ_API_KEY;
  delete process.env.SUBQ_API_KEY;
  try {
    assert.throws(() => new SavantClient({}), SavantConfigError);
  } finally {
    if (saved !== undefined) process.env.SUBQ_API_KEY = saved;
  }
});

test("client: max_tokens floor of 64000 is enforced", () => {
  const c = new SavantClient({ mock: true });
  assert.throws(() => c.buildRequestBody("pack", { maxTokens: 32000 }), SavantConfigError);
  assert.throws(() => c.buildRequestBody("pack", { maxTokens: 63999 }), SavantConfigError);
  const at = c.buildRequestBody("pack", { maxTokens: 64000 });
  assert.equal(at.max_tokens, 64000);
  const omitted = c.buildRequestBody("pack", {});
  assert.ok(!("max_tokens" in omitted), "max_tokens must be omitted, not defaulted low");
});

test("client: structured output only, tools never sent with it", () => {
  const c = new SavantClient({ mock: true });
  const body = c.buildRequestBody("pack", { effort: "low" });
  assert.deepEqual(body.response_format, { type: "json_object" });
  assert.ok(!("tools" in body), "tools must never be combined with structured output");
  assert.equal(body.reasoning_effort, "low");
});

test("client: cost estimate math (input, output, cached)", () => {
  const plain = estimateCostUsd({ promptTokens: 1_000_000, completionTokens: 1_000_000, cachedTokens: 0 });
  assert.ok(Math.abs(plain - 0.6) < 1e-9, `expected 0.60, got ${plain}`);
  const cached = estimateCostUsd({ promptTokens: 1_000_000, completionTokens: 0, cachedTokens: 500_000 });
  assert.ok(Math.abs(cached - 0.055) < 1e-9, `expected 0.055, got ${cached}`);
});

test("client: mock mode returns a schema-valid dossier and writes a ledger line", async () => {
  const dir = mkdtempSync(join(tmpdir(), "cc-ledger-"));
  const ledgerPath = join(dir, "runs.jsonl");
  const c = new SavantClient({ mock: true, ledgerPath });
  const r = await c.runDossier("synthetic pack text", { effort: "high" });
  assert.equal(validateDossier(r.dossier).ok, true);
  assert.equal(r.dossier.claimId, MOCK_DOSSIER.claimId);
  assert.equal(r.usage.completionTokens, 4096);
  const lines = readFileSync(ledgerPath, "utf8").trim().split("\n");
  assert.equal(lines.length, 1);
  const entry = JSON.parse(lines[0]);
  assert.equal(entry.model, "subq-savant-1.4");
  assert.equal(entry.mock, true);
  assert.equal(entry.packHash.length, 64);
  assert.ok(entry.estimatedCostUsd > 0);
  assert.equal(entry.tokensIn, r.usage.promptTokens);
});

test("client: SAVANT_MOCK=1 env enables mock mode", async () => {
  process.env.SAVANT_MOCK = "1";
  try {
    const c = new SavantClient({});
    assert.equal(c.mock, true);
    const r = await c.runDossier("pack");
    assert.equal(r.dossier.claimId, MOCK_DOSSIER.claimId);
  } finally {
    delete process.env.SAVANT_MOCK;
  }
});

test("client: retries on 429, then parses usage incl. cached tokens", async () => {
  let calls = 0;
  const payload = {
    choices: [{ message: { content: JSON.stringify(MOCK_DOSSIER) } }],
    usage: {
      prompt_tokens: 1000,
      completion_tokens: 200,
      prompt_tokens_details: { cached_tokens: 400 },
    },
  };
  const fakeFetch = (async () => {
    calls += 1;
    if (calls === 1) {
      return { ok: false, status: 429, text: async () => "slow down", json: async () => ({}) };
    }
    return { ok: true, status: 200, text: async () => "", json: async () => payload };
  }) as unknown as typeof fetch;
  const c = new SavantClient({
    apiKey: "test-key-not-real",
    fetchImpl: fakeFetch,
    sleepImpl: async () => {},
  });
  const r = await c.runDossier("pack", {});
  assert.equal(calls, 2);
  assert.equal(r.usage.cachedTokens, 400);
  assert.equal(r.dossier.claimId, MOCK_DOSSIER.claimId);
});

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

test("schema: mock dossier validates; empty object does not", () => {
  assert.equal(validateDossier(MOCK_DOSSIER).ok, true);
  const bad = validateDossier({});
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.length > 0);
  const badDate = validateDossier(
    baseDossier({
      timeline: [{ id: "t", date: "March 4", kind: "loss", label: "x" }],
    }),
  );
  assert.equal(badDate.ok, false);
});

// ---------------------------------------------------------------------------
// Harness (a): citation verifier
// ---------------------------------------------------------------------------

const DOCS: SourceDoc[] = [
  { docId: "DOC-A", text: "The deductible is $1,000. The roof is steep-slope construction." },
  { docId: "DOC-B", text: "Payment issued on March 2 for the approved scope." },
];

test("citations: fabricated quote is struck, verbatim quote survives", () => {
  const d = baseDossier({
    coverageFindings: [
      {
        id: "good",
        kind: "limit",
        summary: "Deductible is $1,000.",
        citation: { docId: "DOC-A", anchor: "p.1", quote: "The deductible is $1,000." },
      },
      {
        id: "bad",
        kind: "exclusion",
        summary: "Fabricated finding.",
        citation: { docId: "DOC-A", anchor: "p.9", quote: "This sentence was never written." },
      },
    ],
    contradictions: [
      {
        id: "con-bad",
        summary: "Claims a promise that does not exist in the source.",
        citations: [{ docId: "DOC-B", anchor: "p.1", quote: "We promise to pay for everything." }],
        severity: "high",
      },
    ],
  });
  const r = verifyCitations(d, DOCS);
  assert.equal(r.total, 3);
  assert.equal(r.verified, 1);
  assert.ok(Math.abs(r.verifiedRate - 1 / 3) < 1e-9);
  assert.deepEqual(
    r.dossier.coverageFindings.map((f) => f.id),
    ["good"],
  );
  assert.equal(r.dossier.contradictions.length, 0);
  assert.equal(r.struck.length, 2);
});

test("citations: citation to an unknown docId is struck", () => {
  const d = baseDossier({
    coverageFindings: [
      {
        id: "ghost",
        kind: "limit",
        summary: "Cites a document that is not in the pack.",
        citation: { docId: "DOC-Z", anchor: "p.1", quote: "anything" },
      },
    ],
  });
  const r = verifyCitations(d, DOCS);
  assert.equal(r.verified, 0);
  assert.equal(r.dossier.coverageFindings.length, 0);
});

// ---------------------------------------------------------------------------
// Harness (b): money recompute
// ---------------------------------------------------------------------------

test("money: wrong line delta and wrong total are flagged", () => {
  const d = baseDossier({
    supplementLines: [
      {
        id: "L1",
        description: "Ridge cap",
        carrierAmount: 100,
        contractorAmount: 250,
        delta: 999, // WRONG on purpose: must be 150
        argument: "Carrier omitted ridge cap.",
      },
      {
        id: "L2",
        description: "Steep charge",
        carrierAmount: 0,
        contractorAmount: 100,
        delta: 100,
        argument: "Slope requires the charge.",
      },
    ],
    money: {
      carrierScopeTotal: 100,
      contractorScopeTotal: 350,
      supplementDelta: 250,
      invoicedTotal: 350,
      collectedTotal: 100,
      outstanding: 200, // WRONG on purpose: 350 - 100 = 250
    },
  });
  const r = recomputeMoney(d);
  assert.equal(r.ok, false);
  const fields = r.discrepancies.map((x) => x.field).sort();
  assert.deepEqual(fields, ["money.outstanding", "supplementLines.L1.delta"]);
  assert.equal(r.recomputed.supplementDelta, 250);
  assert.equal(r.recomputed.outstanding, 250);
});

test("money: consistent figures pass clean", () => {
  const r = recomputeMoney(MOCK_DOSSIER);
  assert.equal(r.ok, true);
  assert.equal(r.discrepancies.length, 0);
});

// ---------------------------------------------------------------------------
// Harness (c): timeline checker
// ---------------------------------------------------------------------------

test("timeline: payment before approval and a silent gap are flagged", () => {
  const d = baseDossier({
    timeline: [
      { id: "e1", date: "2026-03-01", kind: "loss", label: "Loss" },
      { id: "e2", date: "2026-03-02", kind: "filing", label: "Filed" },
      { id: "e3", date: "2026-03-03", kind: "inspection", label: "Inspection" },
      { id: "e4", date: "2026-03-05", kind: "payment", label: "Payment before approval" },
      { id: "e5", date: "2026-03-20", kind: "approval", label: "Approval" },
      { id: "e6", date: "2026-04-15", kind: "repair-start", label: "Repair starts after long silence" },
    ],
  });
  const r = checkTimeline(d.timeline, { gapThresholdDays: 14 });
  assert.equal(r.ok, false);
  const kinds = r.issues.map((i) => i.kind);
  assert.ok(kinds.includes("impossible-order"), "payment before approval must be flagged");
  assert.ok(kinds.includes("silent-gap"), "26-day gap must be flagged");
});

test("timeline: a clean ordered timeline passes", () => {
  const r = checkTimeline(MOCK_DOSSIER.timeline, { gapThresholdDays: 14 });
  assert.equal(r.ok, true);
});

// ---------------------------------------------------------------------------
// Harness (d): ground-truth scorer
// ---------------------------------------------------------------------------

test("scorer: found, missed, hallucinated, and citation rate", () => {
  const gt: GroundTruth = {
    claimId: "TEST-1",
    planted: [
      { id: "GT-C1", kind: "contradiction" },
      { id: "GT-V1", kind: "coverage" },
      { id: "GT-M1", kind: "missing-evidence" },
    ],
  };
  const d = baseDossier({
    contradictions: [
      {
        id: "found-1",
        refId: "GT-C1",
        summary: "Planted contradiction, found.",
        citations: [{ docId: "DOC-A", anchor: "p.1", quote: "The deductible is $1,000." }],
        severity: "high",
      },
      {
        id: "hall-1",
        summary: "Not planted anywhere: hallucinated.",
        citations: [{ docId: "DOC-A", anchor: "p.1", quote: "The deductible is $1,000." }],
        severity: "low",
      },
    ],
    coverageFindings: [
      {
        id: "found-2",
        refId: "GT-V1",
        kind: "limit",
        summary: "Planted coverage item, found.",
        citation: { docId: "DOC-A", anchor: "p.1", quote: "The deductible is $1,000." },
      },
    ],
    // GT-M1 deliberately absent: must be reported missed.
  });
  const r = scoreDossier(d, gt, DOCS);
  assert.deepEqual(r.found.sort(), ["GT-C1", "GT-V1"]);
  assert.deepEqual(r.missed, ["GT-M1"]);
  assert.deepEqual(r.hallucinated, ["hall-1"]);
  assert.equal(r.counts.planted, 3);
  assert.equal(r.citationVerifiedRate, 1);
});

// ---------------------------------------------------------------------------

let failed = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (e) {
    failed += 1;
    console.error(`FAIL ${name}`);
    console.error(e);
  }
}
console.log(`\n${tests.length - failed}/${tests.length} tests passed`);
if (failed > 0) process.exit(1);
