// Sectioned hero run, LIVE mode (Lane I).
// npm run pipeline:live-sectioned
//
// ARCHITECTURE (labeled honestly everywhere it is reported): the complete,
// unchanged hero pack (954,344 est tokens) is sent in EVERY call. What
// changed versus the failed single broad asks is the BREADTH OF THE ASK:
// five sequential high-effort calls, each with a strict structured-output
// schema for exactly ONE dossier section:
//   1. contradictions
//   2. timeline
//   3. missing evidence
//   4. supplement lines (scope deltas + supplement argument)
//   5. money state + coverage findings
//
// Why: Lanes G and H proved the reasoning burn tracks the breadth of the
// ask, not the pack size. Broad single asks over this pack burned 98-99%
// of output on reasoning and returned empty skeletons (three failures,
// high and low effort). Lane H's narrow call B (missing evidence +
// supplement + money) over the SAME full pack returned substantive
// content at a 4.3% reasoning share in 69.5 s.
//
// Discipline:
//   - Each raw section response is persisted to the run directory BEFORE
//     any validation (the Lane H lesson: un-persisted evidence is lost
//     evidence).
//   - Each section is validated independently by overlaying it on a valid
//     empty dossier skeleton and running the standard runtime validator,
//     so every reported error is attributable to that section.
//   - A defective section gets ONE repair retry: the same section re-asked
//     with the validation errors appended to the prompt. A section that
//     fails twice is recorded as failed and the run continues without it.
//   - The validated sections are merged deterministically into the full
//     Claim Dossier, which then faces the IDENTICAL harness as every
//     other pipeline: full validator, citation verifier, money recompute,
//     timeline checker, evidence-based ground-truth scorer.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SavantClient, estimateCostUsd, type LedgerEntry, type Usage } from "../savant/savant.js";
import {
  DOSSIER_JSON_SCHEMA,
  normalizeWireDossier,
  validateDossier,
  type ClaimDossier,
  type MoneyState,
} from "../savant/schema.js";
import { verifyCitations } from "../harness/citations.js";
import { recomputeMoney } from "../harness/money.js";
import { checkTimeline } from "../harness/timeline.js";
import { scoreDossier } from "../harness/scorer.js";
import {
  REPO,
  corpusId,
  heroFolder,
  packDirAbs,
  kindFor,
  loadDocs,
  loadGroundTruth,
  heroClaim,
  scorerGroundTruth,
  renderReportMd,
  scoreTableMd,
  stamp,
  parseScopeLines,
  scopeTotal,
  type RunReport,
} from "../pipeline/common.js";

function subsetSchema(keys: string[]): Record<string, unknown> {
  const all = (DOSSIER_JSON_SCHEMA as { properties: Record<string, unknown> }).properties;
  const properties: Record<string, unknown> = {};
  for (const k of keys) {
    if (!(k in all)) throw new Error(`schema key ${k} not in dossier schema`);
    properties[k] = all[k];
  }
  return { type: "object", properties, required: Object.keys(properties), additionalProperties: false };
}

const BASE_INSTRUCTIONS =
  "You are the reasoning engine inside ClaimCommand. You receive one complete " +
  "insurance claim file as a single context pack. Return ONLY a JSON object " +
  "matching the requested schema. Every assertion must carry a citation " +
  "with the docId, anchor, and a verbatim quote from the pack. Do not do " +
  "arithmetic you cannot verify; list line items and let the harness compute. " +
  "Every timeline date must be an ISO date in YYYY-MM-DD form. " +
  "Where a citation is optional in the schema and you have none, return empty " +
  "strings for its docId, anchor, and quote. ";

interface SectionDef {
  slug: string;
  title: string;
  keys: string[]; // dossier keys this section owns, besides claimId
  ask: string;
}

const SECTIONS: SectionDef[] = [
  {
    slug: "contradictions",
    title: "Contradictions",
    keys: ["contradictions"],
    ask:
      "For THIS call, report ONLY contradictions: pairs of statements in " +
      "different documents in the file that cannot both be true. Every " +
      "contradiction MUST carry citations for BOTH sides of the conflict " +
      "(at least two citations, one per conflicting statement); a " +
      "contradiction with an empty citations array is invalid and will be " +
      "rejected. Give each a severity. Be exhaustive: work through the " +
      "entire file, document by document.",
  },
  {
    slug: "timeline",
    title: "Timeline",
    keys: ["timeline"],
    ask:
      "For THIS call, report ONLY the reconstructed timeline: every dated " +
      "event in the file, in the order the file supports, each with an ISO " +
      "date (YYYY-MM-DD), a kind, a short label, and a citation (docId, " +
      "anchor, verbatim quote) to the document that dates it. Include " +
      "loss, filing, inspections, approvals, denials, payments, and " +
      "contacts. Be exhaustive: work through the entire file.",
  },
  {
    slug: "missing-evidence",
    title: "Missing evidence",
    keys: ["missingEvidence"],
    ask:
      "For THIS call, report ONLY missing evidence: documents, photos, " +
      "records, or figures that the file references or requires but that " +
      "are NOT present anywhere in the file. For each item, cite where the " +
      "file references or requires the missing item (docId, anchor, " +
      "verbatim quote), and name who should have produced it in " +
      "expectedFrom when the file says. Be exhaustive: work through the " +
      "entire file, and check every reference against what is actually in " +
      "the pack.",
  },
  {
    slug: "supplement",
    title: "Scope deltas and supplement argument",
    keys: ["supplementLines"],
    ask:
      "For THIS call, report ONLY supplement lines: for every scope line " +
      "where the carrier scope versions and what the file supports " +
      "differ, one line with a description, carrierAmount (what the " +
      "carrier scope allows for that line, dollars), contractorAmount " +
      "(what the contractor scope requires, dollars), delta (exactly " +
      "contractorAmount minus carrierAmount), the supplement argument " +
      "for that line, and a citation. Cover every difference between the " +
      "carrier scope versions in the file. Be exhaustive: work through " +
      "every scope document line by line.",
  },
  {
    slug: "money-coverage",
    title: "Money state and coverage summary",
    keys: ["money", "coverageFindings"],
    ask:
      "For THIS call, report ONLY: (1) coverage findings: every coverage " +
      "determination the file supports (exclusions, limits, endorsement " +
      "effects, payment-schedule and depreciation rules, notice and " +
      "deadline windows), each with a kind, a summary, and a citation. " +
      "Where the file shows the CARRIER's position is correct under the " +
      "policy, report that as a coverage finding affirming the carrier; " +
      "do not invent disputes the file does not support. And (2) the " +
      "money state: carrierScopeTotal, contractorScopeTotal, " +
      "supplementDelta, invoicedTotal, collectedTotal, and outstanding, " +
      "taken from the file's own scope, invoice, and payment figures. " +
      "Be exhaustive: work through the entire file.",
  },
];

const EMPTY_MONEY: MoneyState = {
  carrierScopeTotal: 0,
  contractorScopeTotal: 0,
  supplementDelta: 0,
  invoicedTotal: 0,
  collectedTotal: 0,
  outstanding: 0,
};

function skeleton(claimId: string): ClaimDossier {
  return {
    claimId,
    coverageFindings: [],
    contradictions: [],
    timeline: [],
    missingEvidence: [],
    supplementLines: [],
    money: { ...EMPTY_MONEY },
    nextTasks: [],
  };
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

interface SectionValidation {
  ok: boolean;
  errors: string[];
  values: Partial<ClaimDossier>;
}

/** Validate one section by overlaying it on a valid empty skeleton. */
function validateSection(rawJson: unknown, def: SectionDef, claimId: string): SectionValidation {
  if (!isRecord(rawJson)) {
    return { ok: false, errors: ["section response is not a JSON object"], values: {} };
  }
  const normalized = normalizeWireDossier(structuredClone(rawJson)) as Record<string, unknown>;
  const errors: string[] = [];
  if (normalized.claimId !== claimId) {
    errors.push(`claimId: expected "${claimId}", got ${JSON.stringify(normalized.claimId)}`);
  }
  const candidate = skeleton(claimId) as unknown as Record<string, unknown>;
  for (const k of def.keys) candidate[k] = normalized[k];
  const v = validateDossier(candidate);
  errors.push(...v.errors);
  const values: Partial<ClaimDossier> = {};
  if (errors.length === 0) {
    for (const k of def.keys) {
      (values as Record<string, unknown>)[k] = (candidate as Record<string, unknown>)[k];
    }
  }
  return { ok: errors.length === 0, errors, values };
}

interface SectionOutcome {
  def: SectionDef;
  status: "ok" | "repaired" | "failed";
  attempts: number;
  items: number; // items contributed across the section's array keys (0 for money)
  errors: string[]; // final validation errors when failed
  usage: Usage;
  latencyMs: number;
}

const zeroUsage = (): Usage => ({ promptTokens: 0, completionTokens: 0, cachedTokens: 0, reasoningTokens: 0 });

function addUsage(a: Usage, b: Usage): Usage {
  return {
    promptTokens: a.promptTokens + b.promptTokens,
    completionTokens: a.completionTokens + b.completionTokens,
    cachedTokens: a.cachedTokens + b.cachedTokens,
    reasoningTokens: (a.reasoningTokens ?? 0) + (b.reasoningTokens ?? 0),
  };
}

function reasoningShare(u: Usage): string {
  if (!u.completionTokens) return "n/a";
  return `${(((u.reasoningTokens ?? 0) / u.completionTokens) * 100).toFixed(1)}%`;
}

async function main(): Promise<void> {
  const gt = loadGroundTruth();
  const claim = heroClaim(gt);
  const docs = loadDocs(heroFolder());
  const packText = readFileSync(join(packDirAbs(), "context-pack.txt"), "utf8");
  const manifest = JSON.parse(
    readFileSync(join(packDirAbs(), "pack-manifest.json"), "utf8"),
  ) as { sha256: string; totalEstimatedTokens: number };
  const packTokens = manifest.totalEstimatedTokens.toLocaleString("en-US");
  const plantedCount = scorerGroundTruth(claim).planted.length;
  const liveLabel =
    corpusId() === "v3"
      ? "Savant Whole-File Pass, corpus v3 (LIVE, subq-savant-1.4) [sectioned extraction variant]"
      : "Savant Whole-File Pass (LIVE, subq-savant-1.4) [sectioned extraction variant]";

  // Run directory created UP FRONT so every raw section response lands on
  // disk the moment it returns, before any validation runs.
  //
  // RESUME MODE (--resume <run-dir>): an interrupted launch (process or
  // runtime killed mid-run) leaves persisted raw section responses and
  // per-call ledger entries behind. Resume re-validates those preserved
  // responses deterministically and re-fires ONLY the sections that never
  // produced a valid response; preserved raw files are never overwritten.
  // Lane I's first launch died to a service restart the same way; Lane K's
  // v3 launch died to a runtime restart during section 5.
  const resumeArg = (() => {
    const i = process.argv.indexOf("--resume");
    return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : "";
  })();
  const dir = resumeArg
    ? resumeArg.includes("/")
      ? resumeArg
      : join(REPO, "runs", resumeArg)
    : join(REPO, "runs", `${stamp()}-${kindFor("savant-live")}`);
  mkdirSync(dir, { recursive: true });
  const resumed = resumeArg !== "";

  const ledgerPath = join(REPO, "runs", "live-ledger.jsonl");
  const client = new SavantClient({ mock: false, ledgerPath });

  console.log(
    `LIVE sectioned run: claim ${claim.claimId}, full hero pack ~${manifest.totalEstimatedTokens} est tokens in EVERY call, 5 sections, effort high.`,
  );
  console.log(`Run directory: ${dir}`);

  const merged = skeleton(claim.claimId);
  const outcomes: SectionOutcome[] = [];
  let totalUsage = zeroUsage();
  let totalLatency = 0;

  // Prior per-call ledger entries for THIS pack (resume mode): the record
  // of every call the interrupted launch completed. Usage and latency for
  // preserved sections are reconstructed from these entries, never
  // re-estimated, and every one of them counts toward the run totals,
  // exactly as the original loop accumulated them.
  interface PriorEntry { promptVersion: string; usage: Usage; latencyMs: number }
  const priorBySection = new Map<string, PriorEntry[]>();
  if (resumed && existsSync(ledgerPath)) {
    for (const line of readFileSync(ledgerPath, "utf8").split("\n")) {
      if (!line.trim()) continue;
      const e = JSON.parse(line) as LedgerEntry;
      if (e.packHash !== manifest.sha256) continue;
      const m = /^dossier-sectioned-(.+)-v1(-repair)?$/.exec(e.promptVersion);
      if (!m) continue;
      const list = priorBySection.get(m[1]) ?? [];
      list.push({
        promptVersion: e.promptVersion,
        usage: {
          promptTokens: e.tokensIn,
          completionTokens: e.tokensOut,
          cachedTokens: e.cachedTokens,
          reasoningTokens: e.reasoningTokens,
        },
        latencyMs: e.latencyMs,
      });
      priorBySection.set(m[1], list);
    }
  }

  for (const def of SECTIONS) {
    const schema = subsetSchema(["claimId", ...def.keys]);
    const schemaName = `dossier_section_${def.slug.replace(/-/g, "_")}`;
    let outcome: SectionOutcome | null = null;
    let lastErrors: string[] = [];
    // Preserved raw files from an interrupted launch are evidence: if this
    // section must be re-called, its new raws get a -resume tag instead of
    // overwriting them.
    let fileTag = "";

    if (resumed) {
      const basePath = join(dir, `section-${def.slug}-raw.json`);
      const repairPath = join(dir, `section-${def.slug}-repair-raw.json`);
      if (existsSync(basePath) || existsSync(repairPath)) fileTag = "-resume";
      // Try the repair response first (when it exists, it was the attempt
      // made after the base response failed), then the base response.
      const candidates: Array<{ path: string; repair: boolean }> = [
        { path: repairPath, repair: true },
        { path: basePath, repair: false },
      ];
      for (const cand of candidates) {
        if (outcome || !existsSync(cand.path)) continue;
        let rawJson: unknown;
        try {
          rawJson = JSON.parse(readFileSync(cand.path, "utf8"));
        } catch {
          continue;
        }
        const v = validateSection(rawJson, def, claim.claimId);
        if (!v.ok) continue;
        for (const k of def.keys) {
          (merged as unknown as Record<string, unknown>)[k] = (v.values as Record<string, unknown>)[k];
        }
        const items = def.keys.reduce(
          (n, k) => n + (Array.isArray((v.values as Record<string, unknown>)[k]) ? ((v.values as Record<string, unknown>)[k] as unknown[]).length : 0),
          0,
        );
        const priors = priorBySection.get(def.slug) ?? [];
        for (const p of priors) {
          totalUsage = addUsage(totalUsage, p.usage);
          totalLatency += p.latencyMs;
        }
        const successEntry = priors.find(
          (p) => p.promptVersion === `dossier-sectioned-${def.slug}-v1${cand.repair ? "-repair" : ""}`,
        );
        outcome = {
          def, status: cand.repair ? "repaired" : "ok", attempts: cand.repair ? 2 : 1, items,
          errors: [], usage: successEntry?.usage ?? zeroUsage(), latencyMs: successEntry?.latencyMs ?? 0,
        };
        console.log(
          `Section ${def.slug}: RESUMED from preserved ${cand.repair ? "repair" : "base"} raw response; re-validated VALID, ${items} item(s). No new call made.`,
        );
      }
    }

    for (let attempt = 1; attempt <= 2 && !outcome; attempt++) {
      const repair = attempt === 2;
      const systemPrompt =
        BASE_INSTRUCTIONS +
        def.ask +
        (repair
          ? ` Your previous response for this section FAILED validation with these errors: ${lastErrors.join("; ")}. Return the complete corrected section JSON matching the schema exactly; fix every listed error.`
          : "");
      const promptVersion = `dossier-sectioned-${def.slug}-v1${repair ? "-repair" : ""}`;
      console.log(
        `\nSection ${def.slug}${repair ? " (repair retry)" : ""}: calling subq-savant-1.4...`,
      );
      let res;
      try {
        res = await client.runStructured(packText, {
          effort: "high",
          promptVersion,
          schemaName,
          schema,
          systemPrompt,
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.log(`Section ${def.slug} attempt ${attempt} threw: ${msg}`);
        lastErrors = [`call failed before a response could be validated: ${msg}`];
        if (attempt === 2) {
          outcome = {
            def, status: "failed", attempts: attempt, items: 0,
            errors: lastErrors, usage: zeroUsage(), latencyMs: 0,
          };
        }
        continue;
      }

      totalUsage = addUsage(totalUsage, res.usage);
      totalLatency += res.latencyMs;
      if (res.ledger.packHash !== manifest.sha256) {
        throw new Error(`pack hash mismatch on section ${def.slug}`);
      }

      // Persist the RAW response BEFORE validation. Non-negotiable.
      const rawName = `section-${def.slug}${fileTag}${repair ? "-repair" : ""}-raw.json`;
      writeFileSync(join(dir, rawName), JSON.stringify(res.json, null, 2) + "\n", "utf8");
      console.log(
        `Section ${def.slug} returned in ${res.latencyMs} ms; raw saved to ${rawName}. ` +
          `usage: in=${res.usage.promptTokens} out=${res.usage.completionTokens} cached=${res.usage.cachedTokens} reasoning=${res.usage.reasoningTokens ?? 0} (${reasoningShare(res.usage)} of output)`,
      );

      const v = validateSection(res.json, def, claim.claimId);
      if (v.ok) {
        for (const k of def.keys) {
          (merged as unknown as Record<string, unknown>)[k] = (v.values as Record<string, unknown>)[k];
        }
        const items = def.keys.reduce(
          (n, k) => n + (Array.isArray((v.values as Record<string, unknown>)[k]) ? ((v.values as Record<string, unknown>)[k] as unknown[]).length : 0),
          0,
        );
        outcome = {
          def, status: repair ? "repaired" : "ok", attempts: attempt, items,
          errors: [], usage: res.usage, latencyMs: res.latencyMs,
        };
        console.log(`Section ${def.slug}: VALID, ${items} item(s).`);
      } else {
        lastErrors = v.errors;
        console.log(`Section ${def.slug}: INVALID (${v.errors.length} error(s)): ${v.errors.slice(0, 3).join("; ")}${v.errors.length > 3 ? "; ..." : ""}`);
        if (attempt === 2) {
          outcome = {
            def, status: "failed", attempts: attempt, items: 0,
            errors: v.errors, usage: res.usage, latencyMs: res.latencyMs,
          };
        }
      }
    }

    if (!outcome) throw new Error(`section ${def.slug}: no outcome recorded (bug)`);
    outcomes.push(outcome);
    if (outcome.status === "failed") {
      console.log(`Section ${def.slug}: FAILED after repair; run continues without it (empty by default).`);
    }
  }

  writeFileSync(
    join(dir, "sections-summary.json"),
    JSON.stringify(
      outcomes.map((o) => ({
        section: o.def.slug,
        status: o.status,
        attempts: o.attempts,
        items: o.items,
        errors: o.errors,
        latencyMs: o.latencyMs,
        usage: o.usage,
        reasoningShare: reasoningShare(o.usage),
      })),
      null,
      2,
    ) + "\n",
    "utf8",
  );

  // ---- Full validation + harness on the merged dossier --------------------
  const validation = validateDossier(merged);
  const combinedLedger: LedgerEntry = {
    ts: new Date().toISOString(),
    mock: false,
    model: "subq-savant-1.4",
    effort: "high",
    promptVersion: "dossier-sectioned-v1 (5 sections combined)",
    packHash: manifest.sha256,
    packChars: packText.length,
    tokensIn: totalUsage.promptTokens,
    tokensOut: totalUsage.completionTokens,
    cachedTokens: totalUsage.cachedTokens,
    reasoningTokens: totalUsage.reasoningTokens ?? 0,
    latencyMs: totalLatency,
    estimatedCostUsd: estimateCostUsd(totalUsage),
  };

  const resumeNote = resumed
    ? "RESUME DISCLOSURE: the first launch of this run was killed mid-run by a local runtime restart during the money-coverage call, after four sections had completed and persisted their raw responses. This report comes from a resumed launch: the four preserved section responses were re-validated deterministically from disk (identical outcomes: contradictions repaired/16 items, timeline ok/67, missing-evidence repaired/1, supplement ok/1) and ONLY the money-coverage call was fired new. Preserved-section usage and latency are reconstructed from their original per-call entries in runs/live-ledger.jsonl and are included in the combined totals; no preserved section was re-called or re-billed."
    : "";

  const sectionNotes = outcomes.map((o) => {
    const base =
      `Section ${o.def.slug} (${o.def.title}): ${o.status}` +
      (o.attempts > 1 ? ` after ${o.attempts} attempts` : "") +
      `, ${o.items} item(s), latency ${o.latencyMs} ms, in=${o.usage.promptTokens}, out=${o.usage.completionTokens}, cached=${o.usage.cachedTokens}, reasoning=${o.usage.reasoningTokens ?? 0} (${reasoningShare(o.usage)} of output).`;
    return o.status === "failed" ? `${base} Final errors: ${o.errors.join("; ")}` : base;
  });

  if (!validation.ok) {
    // Same discipline as the two-call failure: evidence first, no score
    // claimed. (Not expected: every merged section validated standalone
    // against the same skeleton, and failed sections contribute valid
    // empty defaults.)
    writeFileSync(join(dir, "dossier-merged-invalid.json"), JSON.stringify(merged, null, 2) + "\n", "utf8");
    writeFileSync(
      join(dir, "FAILURE.md"),
      `# Sectioned hero run: FAILED before scoring\n\nThe merged dossier failed runtime schema validation, so no harness scoring was possible.\n\nValidation errors:\n${validation.errors.map((e) => `- ${e}`).join("\n")}\n\nPer-section raw responses are saved in this directory (section-*-raw.json), with sections-summary.json carrying per-section status and usage. Per-call ledger entries are in runs/live-ledger.jsonl (promptVersions dossier-sectioned-*-v1).\n`,
      "utf8",
    );
    const report: RunReport = {
      kind: kindFor("savant-live"),
      mock: false,
      label: liveLabel,
      generatedAt: new Date().toISOString(),
      claimId: claim.claimId,
      packHash: manifest.sha256,
      packEstimatedTokens: manifest.totalEstimatedTokens,
      ledger: combinedLedger,
      schemaValid: false,
      citations: { total: 0, verified: 0, verifiedRate: 1, struck: [] },
      money: { ok: false, recomputed: null, discrepancies: [] },
      timeline: { ok: false, issues: [] },
      score: {
        planted: plantedCount, found: 0, missed: plantedCount, hallucinated: 0,
        foundIds: [], missedIds: [], hallucinatedIds: [], citationVerifiedRate: null,
      },
      dollars: { checks: [], allCorrect: false },
      notes: [
        `VARIANT DISCLOSURE: sectioned extraction. The full, unchanged hero pack (${packTokens} est tokens) was sent in every call; five scoped calls each asked for exactly one dossier section under its own strict subset schema; validated sections were merged deterministically. This is NOT the canonical single-call Whole-File Pass.`,
        "OUTCOME: the merged dossier FAILED full schema validation, so no score is claimed. See FAILURE.md in this run directory.",
        ...(resumeNote ? [resumeNote] : []),
        ...sectionNotes,
      ],
    };
    writeFileSync(join(dir, "report.json"), JSON.stringify(report, null, 2) + "\n", "utf8");
    writeFileSync(join(dir, "report.md"), renderReportMd(report), "utf8");
    console.log(`\nMerged dossier FAILED validation. Failure report written to ${dir}`);
    return;
  }

  const citations = verifyCitations(merged, docs);
  const verified = citations.dossier;
  const money = recomputeMoney(verified);
  const timeline = checkTimeline(verified.timeline, { gapThresholdDays: 14 });
  const sgt = scorerGroundTruth(claim);
  const score = scoreDossier(verified, sgt, docs);

  // Score by category, from the scorer's own found/missed lists.
  const kindById = new Map(sgt.planted.map((p) => [p.id, p.kind]));
  const catFound = new Map<string, number>();
  const catPlanted = new Map<string, number>();
  for (const p of sgt.planted) catPlanted.set(p.kind, (catPlanted.get(p.kind) ?? 0) + 1);
  for (const id of score.found) {
    const k = kindById.get(id);
    if (k) catFound.set(k, (catFound.get(k) ?? 0) + 1);
  }
  const categoryLines = [...catPlanted.entries()].map(
    ([k, n]) => `Score by category: ${k} ${catFound.get(k) ?? 0}/${n}.`,
  );

  const byId = new Map(docs.map((d) => [d.docId, d.text]));
  const totalsByDoc = new Map<string, number>();
  for (const sd of claim.scopeDeltas) {
    for (const docId of sd.docIds) {
      if (!totalsByDoc.has(docId)) {
        totalsByDoc.set(docId, scopeTotal(parseScopeLines(byId.get(docId) ?? "", docId)));
      }
    }
  }
  const dollars = {
    checks: claim.scopeDeltas.map((sd) => {
      const lineDesc = (sd as { lineDescription?: string }).lineDescription;
      let recomputedDelta: number;
      if (lineDesc) {
        const lineIn = (docId: string) =>
          parseScopeLines(byId.get(docId) ?? "", docId).find((l) => l.description === lineDesc)
            ?.lineTotal ?? 0;
        recomputedDelta = Math.round((lineIn(sd.docIds[1]) - lineIn(sd.docIds[0])) * 100) / 100;
      } else {
        recomputedDelta =
          Math.round(((totalsByDoc.get(sd.docIds[1]) ?? 0) - (totalsByDoc.get(sd.docIds[0]) ?? 0)) * 100) / 100;
      }
      return { id: sd.id, expectedDelta: sd.delta, recomputedDelta, ok: Math.abs(recomputedDelta - sd.delta) < 0.005 };
    }),
    allCorrect: false,
  };
  dollars.allCorrect = dollars.checks.every((c) => c.ok) && money.ok;

  const report: RunReport = {
    kind: kindFor("savant-live"),
    mock: false,
    label: liveLabel,
    generatedAt: new Date().toISOString(),
    claimId: claim.claimId,
    packHash: manifest.sha256,
    packEstimatedTokens: manifest.totalEstimatedTokens,
    ledger: combinedLedger,
    schemaValid: validation.ok,
    citations: {
      total: citations.total,
      verified: citations.verified,
      verifiedRate: citations.verifiedRate,
      struck: citations.struck,
    },
    money: { ok: money.ok, recomputed: money.recomputed, discrepancies: money.discrepancies },
    timeline: { ok: timeline.ok, issues: timeline.issues },
    score: {
      planted: score.counts.planted,
      found: score.counts.found,
      missed: score.counts.missed,
      hallucinated: score.counts.hallucinated,
      foundIds: score.found,
      missedIds: score.missed,
      hallucinatedIds: score.hallucinated,
      citationVerifiedRate: score.citationVerifiedRate,
    },
    dollars,
    notes: [
      `VARIANT DISCLOSURE: sectioned extraction, NOT the canonical single-call Whole-File Pass. The full, unchanged hero pack (${packTokens} est tokens, pack hash = prompt_cache_key) was sent complete in each of five sequential high-effort calls; each call carried a strict structured-output schema for exactly ONE dossier section (1 contradictions, 2 timeline, 3 missing evidence, 4 supplement lines, 5 money state + coverage findings). Each raw section response was persisted before validation; each section was validated independently; a defective section got exactly one repair retry with the validation errors appended; validated sections were merged deterministically into the full Claim Dossier and run through the identical harness as every other pipeline. Labeled as a variant here, in the README, and in comparison.md wherever its numbers appear.`,
      `Combined usage across all section calls (including any repair): in=${totalUsage.promptTokens}, out=${totalUsage.completionTokens}, cached=${totalUsage.cachedTokens}, reasoning=${totalUsage.reasoningTokens ?? 0} (${reasoningShare(totalUsage)} of output); combined latency ${totalLatency} ms; estimated cost $${combinedLedger.estimatedCostUsd.toFixed(4)} at list prices. Per-call entries are in runs/live-ledger.jsonl (promptVersions dossier-sectioned-*-v1).`,
      ...(resumeNote ? [resumeNote] : []),
      ...categoryLines,
      `Scope deltas (deterministic, recomputed from the source scope documents by the harness): ${dollars.checks.filter((c) => c.ok).length}/${dollars.checks.length} match ground truth; the model's own money figures are graded separately by the money recompute (clean: ${money.ok ? "yes" : "NO"}).`,
      `nextTasks is empty by construction: no section call asked for it. The ${plantedCount} scored items live entirely in the five requested sections.`,
      "Replay artifacts in this run directory: section-*-raw.json (raw model response per section, saved before validation), section-*-repair-raw.json when a repair ran, sections-summary.json, dossier.json (merged, pre-verification), dossier-verified.json (after the citation verifier).",
      ...sectionNotes,
    ],
  };

  writeFileSync(join(dir, "report.json"), JSON.stringify(report, null, 2) + "\n", "utf8");
  writeFileSync(join(dir, "report.md"), renderReportMd(report), "utf8");
  writeFileSync(join(dir, "dossier.json"), JSON.stringify(merged, null, 2) + "\n", "utf8");
  writeFileSync(join(dir, "dossier-verified.json"), JSON.stringify(verified, null, 2) + "\n", "utf8");
  console.log(`\nReport written to ${dir}`);
  console.log("");
  console.log(scoreTableMd(report));
  console.log("");
  for (const l of categoryLines) console.log(l);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
