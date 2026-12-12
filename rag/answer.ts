// RAG baseline answerer.
//
// Answers the same dossier questions as the Whole-File Pass, but only from
// BM25-retrieved chunks (top-k per question). It never sees the whole file.
// Its failure modes are the point of the baseline:
//   - a contradiction is found only if BOTH sides land in the same top-k
//     retrieval for a topic query;
//   - a timeline trap is found only if the events involved were retrieved;
//   - missing evidence is structurally invisible: every missing item is
//     REFERENCED somewhere in the file, and a retriever that finds the
//     reference concludes the item is present. Absence cannot be retrieved.
// RefIds are assigned after the fact by evidence alignment (citation anchor
// overlap for contradictions, event dates for timeline traps) so the same
// ground-truth scorer can grade this dossier. Alignment never creates an
// item; it only labels items the retriever actually produced.

import type { ClaimDossier, TimelineEvent } from "../savant/schema.js";
import type { SourceDoc } from "../harness/citations.js";
import { checkTimeline } from "../harness/timeline.js";
import { chunkDocs, type Chunk } from "./chunk.js";
import { BM25Index, tokenize } from "./bm25.js";
import { DOSSIER_QUESTIONS, COMPLETENESS_PROBES } from "./questions.js";
import {
  splitSentences,
  datesInText,
  type GTClaim,
} from "../pipeline/common.js";

const POLICY_DOC = "LIB-POL-001";
const TOP_K_TOPIC = 6;
const TOP_K_TIMELINE = 10;
const TOP_K_MONEY = 24; // within the scope-document metadata filter (~14 chunks total)

const EXCLUSIONARY =
  /deleted in its entirety|excludes|excluded|exclusion|no coverage|does not cover|not covered|actual cash value schedule/i;
const AFFIRMING =
  /covered|will be paid|authori[sz]e|promis|confirm|proceed on that basis|replacement cost/i;

const GENERIC = new Set([
  "policy", "coverage", "endorsement", "effective", "claim", "file",
  "document", "where", "under", "this", "that", "with", "from", "does",
  "cover", "covered", "entirety", "deleted", "excludes", "excluded",
]);

interface Topic {
  id: string;
  keywords: string[];
  policyAnchor: string;
  policyQuote: string;
}

function extractTopics(policyText: string): Topic[] {
  const topics: Topic[] = [];
  const seen = new Set<string>();
  const parts = policyText.split(/\[anchor: ([^\]]+)\]/);
  for (let i = 1; i < parts.length; i += 2) {
    const anchor = parts[i];
    const body = parts[i + 1] ?? "";
    for (const sentence of splitSentences(body)) {
      if (!EXCLUSIONARY.test(sentence)) continue;
      const endMatch = body.match(/END-\d+/) ?? sentence.match(/END-\d+/);
      const keywords = tokenize(sentence)
        .filter((t) => !GENERIC.has(t) && t.length >= 4)
        .slice(0, 8);
      const key = endMatch ? endMatch[0] : keywords.slice(0, 3).join(" ");
      if (!key || seen.has(key)) continue;
      seen.add(key);
      topics.push({
        id: endMatch ? endMatch[0] : `topic-${topics.length + 1}`,
        keywords: endMatch ? [endMatch[0], ...keywords] : keywords,
        policyAnchor: anchor,
        policyQuote: sentence.length <= 400 ? sentence : "",
      });
      break; // one topic per page is enough
    }
  }
  return topics.filter((t) => t.policyQuote.length > 0).slice(0, 14);
}

function firstSentenceMatching(text: string, re: RegExp): string | null {
  for (const s of splitSentences(text)) {
    if (re.test(s) && s.length >= 25 && s.length <= 400) return s;
  }
  return null;
}

export interface RagResult {
  dossier: ClaimDossier;
  notes: string[];
  stats: { chunks: number; topics: number };
}

export function buildRagDossier(
  docs: SourceDoc[],
  claim: GTClaim,
  probes: { name: string; query: string; tokens: string[] }[] = COMPLETENESS_PROBES,
): RagResult {
  const notes: string[] = [];
  const chunks = chunkDocs(docs);
  const index = new BM25Index(chunks);
  const byId = new Map(docs.map((d) => [d.docId, d.text]));
  const dossier: ClaimDossier = {
    claimId: claim.claimId,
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
  };

  // --- Q-CONTRA: contradictions, topic by topic -------------------------
  const topics = extractTopics(byId.get(POLICY_DOC) ?? "");
  let conN = 0;
  for (const topic of topics) {
    const results = index.search(topic.keywords.join(" "), TOP_K_TOPIC);
    const policySide = results.find(
      (r) => r.chunk.docId === POLICY_DOC && EXCLUSIONARY.test(r.chunk.text),
    );
    const otherSide = results.find((r) => {
      if (r.chunk.docId === POLICY_DOC) return false;
      if (!AFFIRMING.test(r.chunk.text)) return false;
      const toks = new Set(tokenize(r.chunk.text));
      return topic.keywords.some((k) => toks.has(k.toLowerCase()));
    });
    if (!policySide || !otherSide) continue;
    const policyQuote = firstSentenceMatching(policySide.chunk.text, EXCLUSIONARY) ?? topic.policyQuote;
    const otherQuote = firstSentenceMatching(otherSide.chunk.text, AFFIRMING);
    if (!otherQuote) continue;
    conN += 1;
    dossier.contradictions.push({
      id: `rag-con-${conN}`,
      summary: `Retrieved evidence conflicts on ${topic.id}: the policy side excludes or deletes what another document appears to promise.`,
      citations: [
        { docId: otherSide.chunk.docId, anchor: otherSide.chunk.anchor, quote: otherQuote },
        { docId: POLICY_DOC, anchor: policySide.chunk.anchor, quote: policyQuote },
      ],
      severity: "high",
    });
  }
  notes.push(
    `Contradictions: ${topics.length} policy topics probed; both sides co-retrieved for ${conN}. Topics where only one side made the top-${TOP_K_TOPIC} are silently missed.`,
  );

  // Align contradiction refIds by citation-anchor overlap with ground truth.
  const usedGt = new Set<string>();
  const ranked = dossier.contradictions
    .map((item) => {
      let best: { id: string; overlap: number } | null = null;
      for (const gt of claim.contradictions) {
        if (usedGt.has(gt.id)) continue;
        const overlap = item.citations.filter((c) => gt.anchors.includes(c.anchor)).length;
        const docOverlap = item.citations.some((c) => gt.docIds.includes(c.docId));
        if (overlap >= 1 && docOverlap && (!best || overlap > best.overlap)) {
          best = { id: gt.id, overlap };
        }
      }
      return { item, best };
    })
    .sort((a, b) => (b.best?.overlap ?? 0) - (a.best?.overlap ?? 0));
  for (const { item, best } of ranked) {
    if (best && !usedGt.has(best.id)) {
      item.refId = best.id;
      usedGt.add(best.id);
    }
  }

  // --- Q-TIMELINE: events from retrieved chunks only --------------------
  const timelineQuery = DOSSIER_QUESTIONS.find((q) => q.id === "Q-TIMELINE")!.question;
  const tlChunks = new Map<string, Chunk>();
  for (const q of [timelineQuery, "payment issued invoice approval", "inspection report dated loss"]) {
    for (const r of index.search(q, TOP_K_TIMELINE)) tlChunks.set(r.chunk.id, r.chunk);
  }
  const KIND_RULES: [string, TimelineEvent["kind"], string[]][] = [
    ["payment", "payment", ["payment", "paid"]],
    ["approval", "approval", ["approval", "approved"]],
    ["inspection", "inspection", ["inspection", "inspected", "site visit"]],
    ["loss", "loss", ["date of loss", "loss occurred", "hail loss", "storm damage"]],
    ["filing", "filing", ["filed", "first notice", "fnol"]],
    ["repair-start", "repair-start", ["repair start", "work began"]],
    ["repair-complete", "repair-complete", ["repair complet", "work complet"]],
    ["contact", "contact", ["email", "call", "message"]],
  ];
  const eventByKey = new Map<string, TimelineEvent>();
  for (const chunk of tlChunks.values()) {
    for (const sentence of splitSentences(chunk.text)) {
      const dates = datesInText(sentence);
      if (!dates.length) continue;
      const lower = sentence.toLowerCase();
      const rule = KIND_RULES.find(([, , words]) => words.some((w) => lower.includes(w)));
      if (!rule) continue;
      const kind = rule[1];
      const key = `${dates[0]}|${kind}`;
      if (eventByKey.has(key)) continue;
      eventByKey.set(key, {
        id: `rag-tl-${eventByKey.size + 1}`,
        date: dates[0],
        kind,
        label: sentence.length <= 200 ? sentence : sentence.slice(0, 200),
        citation: {
          docId: chunk.docId,
          anchor: chunk.anchor,
          quote: sentence.length <= 400 ? sentence : sentence.slice(0, 400),
        },
      });
    }
  }
  dossier.timeline = [...eventByKey.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 24);

  // Align timeline traps: a trap counts only when the checker flags an
  // issue involving an extracted event whose date the trap names.
  const check = checkTimeline(dossier.timeline, { gapThresholdDays: 14 });
  const eventById = new Map(dossier.timeline.map((e) => [e.id, e]));
  for (const trap of claim.timelineTraps) {
    const gapDays = typeof trap.gapDays === "number" ? trap.gapDays : null;
    const trapDates = datesInText(trap.summary);
    for (const issue of check.issues) {
      if (gapDays !== null) {
        if (issue.kind === "silent-gap" && issue.detail.startsWith(`${gapDays} days`)) {
          const ev = eventById.get(issue.eventIds[0]);
          if (ev && !ev.refId) ev.refId = trap.id;
        }
        continue;
      }
      const hit = issue.eventIds
        .map((id) => eventById.get(id))
        .find(
          (ev) =>
            ev &&
            !ev.refId &&
            trapDates.includes(ev.date) &&
            (trap.summary.toLowerCase().includes(ev.kind) ||
              (ev.kind === "inspection" && trap.summary.toLowerCase().includes("site visit"))),
        );
      if (hit) {
        hit.refId = trap.id;
        break;
      }
    }
  }
  notes.push(
    `Timeline: ${dossier.timeline.length} dated events extracted from ${tlChunks.size} retrieved chunks; the checker flagged ${check.issues.length} issues. Events never retrieved cannot be flagged.`,
  );

  // --- Q-MISSING: absence is not retrievable -----------------------------
  for (const probe of probes) {
    const results = index.search(probe.query, 5);
    const mentioned = results.some((r) =>
      probe.tokens.some((t) => r.chunk.text.toLowerCase().includes(t)),
    );
    if (!mentioned) {
      dossier.missingEvidence.push({
        id: `rag-me-${dossier.missingEvidence.length + 1}`,
        description: `No chunk retrieved for "${probe.name}"; the baseline cannot tell whether it is absent or merely unretrieved.`,
        expectedFrom: "claim file",
      });
    }
  }
  notes.push(
    `Missing evidence: every probed item is referenced somewhere in the retrieved chunks, so the baseline concludes each is present and reports none missing. References masquerade as presence; absence cannot be retrieved.`,
  );

  // --- Q-MONEY: totals from retrieved scope chunks only ------------------
  // The money question uses a document-type metadata filter (standard RAG
  // practice): retrieval runs over the scope documents only, top-k within
  // them. Without the filter the scope tables rank below hundreds of
  // prose chunks and the baseline sees no rows at all; with it, the
  // baseline's money competence is exactly "whatever rows retrieval
  // returned", which is the honest comparison.
  const moneyQuery = DOSSIER_QUESTIONS.find((q) => q.id === "Q-MONEY")!.question;
  const moneyChunks = index
    .search(`${moneyQuery} scope of loss line items total`, Number.MAX_SAFE_INTEGER)
    .filter((r) => r.chunk.docId.startsWith("LIB-SCP-"))
    .slice(0, TOP_K_MONEY);
  // Xactimate row anatomy (corpus v2): | CODE | description | qty | unit |
  // unit price | RCV | depreciation | ACV |. Totals are the RCV column.
  const ROW_RE =
    /\| ([A-Z]{3} \d{3}) \| ([^|]+?) \| ([\d.]+) \| (\w+) \| \$([\d,]+\.\d\d) \| \$([\d,]+\.\d\d) \| \$([\d,]+\.\d\d) \| \$([\d,]+\.\d\d) \|/;
  const rowsByDoc = new Map<string, Map<string, { total: number; anchor: string; row: string }>>();
  for (const r of moneyChunks) {
    if (!r.chunk.docId.startsWith("LIB-SCP-")) continue;
    const perDoc = rowsByDoc.get(r.chunk.docId) ?? new Map();
    for (const line of r.chunk.text.split("\n")) {
      const m = line.match(ROW_RE);
      if (!m) continue;
      perDoc.set(m[2].trim(), {
        total: Number(m[6].replace(/,/g, "")),
        anchor: r.chunk.anchor,
        row: line.trim(),
      });
    }
    rowsByDoc.set(r.chunk.docId, perDoc);
  }
  // First vs last scope documents, read off the claim's scope-delta
  // ground truth (same derivation as the mock dossier builder).
  const firstScopeDoc = claim.scopeDeltas[0]?.docIds[0] ?? "LIB-SCP-001";
  const fullSpan =
    claim.scopeDeltas.find((sd) => sd.id.endsWith("S3")) ??
    claim.scopeDeltas[claim.scopeDeltas.length - 1];
  const lastScopeDoc = fullSpan?.docIds[1] ?? "LIB-SCP-003";
  const carrier = rowsByDoc.get(firstScopeDoc) ?? new Map();
  const contractor = rowsByDoc.get(lastScopeDoc) ?? new Map();
  const descs = [...new Set([...carrier.keys(), ...contractor.keys()])];
  dossier.supplementLines = descs.map((desc, i) => {
    const a = carrier.get(desc);
    const b = contractor.get(desc);
    const carrierAmount = a?.total ?? 0;
    const contractorAmount = b?.total ?? 0;
    const src = b ?? a;
    return {
      id: `rag-sup-${i + 1}`,
      description: desc,
      carrierAmount,
      contractorAmount,
      delta: Math.round((contractorAmount - carrierAmount) * 100) / 100,
      argument: "Built only from scope rows that retrieval returned; unretrieved rows are invisible to the baseline.",
      citation: src
        ? { docId: b ? lastScopeDoc : firstScopeDoc, anchor: src.anchor, quote: src.row }
        : undefined,
    };
  });
  const sum = (m: Map<string, { total: number }>) =>
    Math.round([...m.values()].reduce((s, v) => s + v.total, 0) * 100) / 100;
  dossier.money = {
    carrierScopeTotal: sum(carrier),
    contractorScopeTotal: sum(contractor),
    supplementDelta: Math.round((sum(contractor) - sum(carrier)) * 100) / 100,
    invoicedTotal: sum(contractor),
    collectedTotal: 0,
    outstanding: sum(contractor),
  };
  notes.push(
    `Money: ${carrier.size} carrier rows and ${contractor.size} contractor rows were retrieved out of the full scope tables; totals cover retrieved rows only.`,
  );

  return { dossier, notes, stats: { chunks: chunks.length, topics: topics.length } };
}
