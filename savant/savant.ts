// Savant client for ClaimCommand.
//
// Hard rules, enforced in code (learned from measured Savant behavior, see
// PLAN.md "How Savant actually behaves"):
//   - Model is pinned to subq-savant-1.4. Any other model string is rejected.
//     The "latest" alias does NOT inherit the dedicated rate pool.
//   - max_tokens is omitted or >= 64000. Reasoning is always on and billed
//     as output; a smaller cap makes passes return empty after burning the
//     whole budget on reasoning. Smaller values throw.
//   - Tools and structured outputs never combine in one call. This client
//     only issues structured-output calls (response_format json_schema with
//     strict: true, the mode SubQ documents for Chat Completions) and never
//     sends tools.
//   - prompt_cache_key is set to the pack hash on every request: it is the
//     one documented cache lever, and cached_tokens in the ledger proves or
//     disproves the hit on each run.
//   - Non-streaming dossier passes can legitimately run for tens of
//     minutes, so the client timeout defaults to 30 minutes. Scored runs
//     stay non-streaming so the usage object is guaranteed in the response.
//   - The API key comes from env SUBQ_API_KEY only. Never hardcode a key.
//   - Every run appends a JSONL ledger line: pack hash, tokens in/out,
//     cached tokens if reported, latency, estimated cost.
//
// Pricing used for estimates: $0.10 / 1M input, $0.50 / 1M output,
// $0.01 / 1M cached input (cached tokens are a subset of input tokens).
//
// MOCK mode: SAVANT_MOCK=1 (or opts.mock) returns a canned dossier so the
// pipeline and tests run with no API key and no network.

import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import {
  DOSSIER_JSON_SCHEMA,
  DOSSIER_SCHEMA_NAME,
  normalizeWireDossier,
  validateDossier,
  type ClaimDossier,
} from "./schema.js";
import { MOCK_DOSSIER } from "./mock.js";

export const PINNED_MODEL = "subq-savant-1.4";
export const MIN_MAX_TOKENS = 64000;
export const API_BASE = "https://api.subq.ai/v1";
// SubQ documents no server timeout; independent measurement shows dossier
// passes can run tens of minutes, so default generously (R1, Q9).
export const DEFAULT_TIMEOUT_MS = 30 * 60 * 1000;

export const PRICE_PER_M = { input: 0.1, output: 0.5, cached: 0.01 };

export class SavantConfigError extends Error {}
export class SavantResponseError extends Error {}

export type Effort = "low" | "high";

export interface Usage {
  promptTokens: number;
  completionTokens: number;
  cachedTokens: number; // 0 when the API does not report it
  reasoningTokens?: number; // absent when the API does not report it
}

export function estimateCostUsd(u: Usage): number {
  const uncached = Math.max(0, u.promptTokens - u.cachedTokens);
  return (
    (uncached / 1_000_000) * PRICE_PER_M.input +
    (u.cachedTokens / 1_000_000) * PRICE_PER_M.cached +
    (u.completionTokens / 1_000_000) * PRICE_PER_M.output
  );
}

export function packHash(packText: string): string {
  return createHash("sha256").update(packText, "utf8").digest("hex");
}

export interface LedgerEntry {
  ts: string;
  mock: boolean;
  model: string;
  effort: Effort;
  promptVersion: string;
  packHash: string;
  packChars: number;
  tokensIn: number;
  tokensOut: number;
  cachedTokens: number;
  reasoningTokens: number;
  latencyMs: number;
  estimatedCostUsd: number;
}

export interface SavantClientOptions {
  apiKey?: string;
  // Optional dossier returned in MOCK mode instead of the canned fixture.
  // Lets a pipeline simulate a strong run against a specific claim file
  // (the canned MOCK_DOSSIER remains the default for unit tests).
  mockDossier?: ClaimDossier;
  model?: string;
  ledgerPath?: string;
  mock?: boolean;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
  maxRetries?: number;
  timeoutMs?: number; // per-request HTTP timeout; default DEFAULT_TIMEOUT_MS
}

export interface DossierRunOptions {
  effort?: Effort;
  maxTokens?: number; // omitted, or >= MIN_MAX_TOKENS
  promptVersion?: string;
  systemPrompt?: string;
  // Structured-output override for runStructured: a strict json_schema
  // other than the full dossier schema (e.g. a subset for a split pass).
  schema?: Record<string, unknown>;
  schemaName?: string;
  // Evidence hook (runDossier only): invoked with the RAW completion
  // content and the usage the moment a live response arrives, BEFORE any
  // parsing or validation runs. Callers persist it so a dossier that
  // later fails validation is never lost. The Lane I reduced-pack run is
  // the lesson: the pipeline validated first, the client threw, and the
  // only copy of a real model response was thrown away unrecoverable.
  onRawResponse?: (raw: { content: string | null; usage: Usage }) => void;
}

export interface StructuredRunResult {
  json: unknown; // parsed completion content, unvalidated
  usage: Usage;
  latencyMs: number;
  ledger: LedgerEntry;
}

export interface DossierRunResult {
  dossier: ClaimDossier;
  usage: Usage;
  latencyMs: number;
  ledger: LedgerEntry;
}

const DEFAULT_SYSTEM_PROMPT =
  "You are the reasoning engine inside ClaimCommand. You receive one complete " +
  "insurance claim file as a single context pack. Return ONLY a JSON object " +
  "matching the Claim Dossier schema. Every assertion must carry a citation " +
  "with the docId, anchor, and a verbatim quote from the pack. Do not do " +
  "arithmetic you cannot verify; list line items and let the harness compute. " +
  "Every timeline date must be an ISO date in YYYY-MM-DD form.";

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class SavantClient {
  readonly model: string;
  readonly mock: boolean;
  readonly timeoutMs: number;
  private readonly apiKey: string | undefined;
  private readonly ledgerPath: string | undefined;
  private readonly fetchImpl: typeof fetch;
  private readonly sleepImpl: (ms: number) => Promise<void>;
  private readonly maxRetries: number;
  private readonly mockDossier: ClaimDossier | undefined;

  constructor(opts: SavantClientOptions = {}) {
    const model = opts.model ?? PINNED_MODEL;
    if (model !== PINNED_MODEL) {
      throw new SavantConfigError(
        `model is pinned to ${PINNED_MODEL}; refusing "${model}"`,
      );
    }
    this.model = model;
    this.mock = opts.mock ?? process.env.SAVANT_MOCK === "1";
    this.apiKey = opts.apiKey ?? process.env.SUBQ_API_KEY;
    if (!this.mock && !this.apiKey) {
      throw new SavantConfigError(
        "SUBQ_API_KEY is not set (env only, never hardcoded). " +
          "Set SAVANT_MOCK=1 to run without a key.",
      );
    }
    this.ledgerPath = opts.ledgerPath;
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.sleepImpl = opts.sleepImpl ?? defaultSleep;
    this.maxRetries = opts.maxRetries ?? 3;
    this.timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    if (!(this.timeoutMs > 0)) {
      throw new SavantConfigError(`timeoutMs must be positive; got ${this.timeoutMs}`);
    }
    this.mockDossier = opts.mockDossier;
  }

  /** Build the request body. Exported for tests; enforces the hard rules. */
  buildRequestBody(packText: string, opts: DossierRunOptions = {}): Record<string, unknown> {
    if (opts.maxTokens !== undefined && opts.maxTokens < MIN_MAX_TOKENS) {
      throw new SavantConfigError(
        `max_tokens ${opts.maxTokens} is below the ${MIN_MAX_TOKENS} floor: ` +
          "Savant reasoning would burn the budget and return empty. " +
          "Omit max_tokens or set it >= 64000.",
      );
    }
    const body: Record<string, unknown> = {
      model: this.model,
      messages: [
        { role: "system", content: opts.systemPrompt ?? DEFAULT_SYSTEM_PROMPT },
        { role: "user", content: packText },
      ],
      // Structured output only, in the mode SubQ documents for Chat
      // Completions: json_schema with strict: true and the compliant strict
      // variant of the dossier schema. Tools are never sent in the same call.
      response_format: {
        type: "json_schema",
        json_schema: {
          name: opts.schemaName ?? DOSSIER_SCHEMA_NAME,
          strict: true,
          schema: opts.schema ?? DOSSIER_JSON_SCHEMA,
        },
      },
      // Documented cache lever: same key on every request for a given pack,
      // so the shared prefix is more likely served at the cached rate.
      prompt_cache_key: packHash(packText),
      reasoning_effort: opts.effort ?? "high",
    };
    if (opts.maxTokens !== undefined) body.max_tokens = opts.maxTokens;
    return body;
  }

  async runDossier(packText: string, opts: DossierRunOptions = {}): Promise<DossierRunResult> {
    const body = this.buildRequestBody(packText, opts); // throws before any I/O
    const effort: Effort = opts.effort ?? "high";
    const promptVersion = opts.promptVersion ?? "dossier-v1";
    const started = Date.now();

    let usage: Usage;
    let dossier: ClaimDossier;

    if (this.mock) {
      dossier = structuredClone(this.mockDossier ?? MOCK_DOSSIER);
      usage = {
        promptTokens: Math.ceil(packText.length / 4),
        completionTokens: 4096,
        cachedTokens: 0,
        reasoningTokens: 0,
      };
      opts.onRawResponse?.({ content: JSON.stringify(dossier), usage });
    } else {
      const data = await this.postWithRetry(body);
      usage = parseUsage(data);
      // Persist-first discipline: hand the caller the verbatim completion
      // BEFORE parseDossier can throw on it. A validation failure must
      // never destroy the only copy of the model's response.
      const rawContent = (data as { choices?: Array<{ message?: { content?: unknown } }> })
        ?.choices?.[0]?.message?.content;
      opts.onRawResponse?.({
        content: typeof rawContent === "string" ? rawContent : null,
        usage,
      });
      dossier = parseDossier(data);
    }

    const latencyMs = Date.now() - started;
    const ledger: LedgerEntry = {
      ts: new Date().toISOString(),
      mock: this.mock,
      model: this.model,
      effort,
      promptVersion,
      packHash: packHash(packText),
      packChars: packText.length,
      tokensIn: usage.promptTokens,
      tokensOut: usage.completionTokens,
      cachedTokens: usage.cachedTokens,
      reasoningTokens: usage.reasoningTokens ?? 0,
      latencyMs,
      estimatedCostUsd: estimateCostUsd(usage),
    };
    this.appendLedger(ledger);
    return { dossier, usage, latencyMs, ledger };
  }

  /**
   * One structured call against an arbitrary strict schema (used by the
   * Lane H two-call hero variant: two subset-schema passes over the same
   * pack, merged deterministically by the caller). Returns the parsed JSON
   * unvalidated; the caller owns merging and validation. Ledger discipline
   * is identical to runDossier: one entry per real call.
   */
  async runStructured(
    packText: string,
    opts: DossierRunOptions & { schema: Record<string, unknown>; schemaName: string },
  ): Promise<StructuredRunResult> {
    const body = this.buildRequestBody(packText, opts);
    const effort: Effort = opts.effort ?? "high";
    const promptVersion = opts.promptVersion ?? "structured-v1";
    const started = Date.now();

    let usage: Usage;
    let json: unknown;
    if (this.mock) {
      const full = structuredClone(this.mockDossier ?? MOCK_DOSSIER) as unknown as Record<string, unknown>;
      const props = (opts.schema.properties ?? {}) as Record<string, unknown>;
      json = {};
      for (const key of Object.keys(props)) {
        if (key in full) (json as Record<string, unknown>)[key] = full[key];
      }
      usage = {
        promptTokens: Math.ceil(packText.length / 4),
        completionTokens: 2048,
        cachedTokens: 0,
        reasoningTokens: 0,
      };
    } else {
      const data = await this.postWithRetry(body);
      usage = parseUsage(data);
      const content = (data as { choices?: Array<{ message?: { content?: string } }> })
        ?.choices?.[0]?.message?.content;
      if (typeof content !== "string" || content.length === 0) {
        throw new SavantResponseError(
          "empty completion from Savant (finish_reason may be length: " +
            "reasoning burned the output budget)",
        );
      }
      try {
        json = JSON.parse(content);
      } catch {
        throw new SavantResponseError("Savant returned non-JSON content");
      }
    }

    const latencyMs = Date.now() - started;
    const ledger: LedgerEntry = {
      ts: new Date().toISOString(),
      mock: this.mock,
      model: this.model,
      effort,
      promptVersion,
      packHash: packHash(packText),
      packChars: packText.length,
      tokensIn: usage.promptTokens,
      tokensOut: usage.completionTokens,
      cachedTokens: usage.cachedTokens,
      reasoningTokens: usage.reasoningTokens ?? 0,
      latencyMs,
      estimatedCostUsd: estimateCostUsd(usage),
    };
    this.appendLedger(ledger);
    return { json, usage, latencyMs, ledger };
  }

  private appendLedger(entry: LedgerEntry): void {
    if (!this.ledgerPath) return;
    mkdirSync(dirname(this.ledgerPath), { recursive: true });
    appendFileSync(this.ledgerPath, JSON.stringify(entry) + "\n", "utf8");
  }

  private async postWithRetry(body: Record<string, unknown>): Promise<unknown> {
    let lastErr: unknown;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      // Per-attempt timeout: a dossier pass may run for tens of minutes,
      // but a hung connection must not hang forever (default 30 min).
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const res = await this.fetchImpl(`${API_BASE}/chat/completions`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${this.apiKey}`,
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        if (res.ok) return await res.json();
        const text = await res.text().catch(() => "");
        const err = new Error(`SubQ API HTTP ${res.status}: ${text.slice(0, 200)}`);
        // Retry on 429 (rate limit; SubQ sends no Retry-After header, so
        // retries are client-timed) and on server errors, explicitly
        // including 504 model_backend_timeout, 502, 503, and 529, all of
        // which SubQ documents as "retry with backoff". Fail fast on other
        // 4xx.
        if (res.status !== 429 && res.status < 500) throw err;
        lastErr = err;
      } catch (e) {
        lastErr = e;
        if (e instanceof Error && /^SubQ API HTTP 4/.test(e.message)) throw e;
      } finally {
        clearTimeout(timer);
      }
      if (attempt < this.maxRetries) {
        const backoff = Math.min(30000, 500 * 2 ** attempt) + Math.floor(Math.random() * 250);
        await this.sleepImpl(backoff);
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error("SubQ API request failed");
  }
}

function parseUsage(data: unknown): Usage {
  const u = (data as { usage?: Record<string, unknown> })?.usage ?? {};
  const details = (u.prompt_tokens_details ?? {}) as Record<string, unknown>;
  const cached =
    typeof details.cached_tokens === "number"
      ? details.cached_tokens
      : typeof u.cached_tokens === "number"
        ? (u.cached_tokens as number)
        : 0;
  const outDetails = (u.completion_tokens_details ?? u.output_tokens_details ?? {}) as Record<
    string,
    unknown
  >;
  const reasoning =
    typeof outDetails.reasoning_tokens === "number" ? outDetails.reasoning_tokens : 0;
  return {
    promptTokens:
      typeof u.prompt_tokens === "number"
        ? u.prompt_tokens
        : typeof u.input_tokens === "number"
          ? (u.input_tokens as number)
          : 0,
    completionTokens:
      typeof u.completion_tokens === "number"
        ? u.completion_tokens
        : typeof u.output_tokens === "number"
          ? (u.output_tokens as number)
          : 0,
    cachedTokens: cached,
    reasoningTokens: reasoning,
  };
}

function parseDossier(data: unknown): ClaimDossier {
  const content = (
    data as { choices?: Array<{ message?: { content?: string } }> }
  )?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || content.length === 0) {
    throw new SavantResponseError(
      "empty completion from Savant (finish_reason may be length: " +
        "reasoning burned the output budget)",
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new SavantResponseError("Savant returned non-JSON content");
  }
  // The strict wire schema forces sentinel values for optional fields;
  // strip them so the runtime types and validator see the real shape.
  parsed = normalizeWireDossier(parsed);
  const v = validateDossier(parsed);
  if (!v.ok) {
    throw new SavantResponseError(`dossier failed schema validation: ${v.errors.join("; ")}`);
  }
  return parsed as ClaimDossier;
}
