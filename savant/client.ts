// Savant client (real implementation, integrated from the Lane B engine).
//
// Hard rules baked in from measured Savant behavior:
// - Pin the model ID subq-savant-1.4. The "latest" alias does not inherit
//   the dedicated contest rate pool.
// - max_tokens must be omitted or >= 64,000. Reasoning is always on and is
//   billed as output; a low cap returns empty responses after the whole
//   budget is burned on reasoning. The client hard-fails below the floor.
// - Temperature is fixed at 1 by the provider; determinism comes from the
//   harness (fixed pack order, schemas, verifiers), never from the model.
// - Tools and structured outputs never combine in one call.
// - The API key comes from env SUBQ_API_KEY only. SAVANT_MOCK=1 (or the
//   mock option) runs the whole pipeline with no key and no network.

export {
  SavantClient,
  SavantConfigError,
  SavantResponseError,
  PINNED_MODEL,
  MIN_MAX_TOKENS,
  API_BASE,
  PRICE_PER_M,
  estimateCostUsd,
  packHash,
} from "./savant.js";
export type {
  Effort,
  Usage,
  LedgerEntry,
  SavantClientOptions,
  DossierRunOptions,
  DossierRunResult,
} from "./savant.js";
export { validateDossier } from "./schema.js";
export type {
  Citation,
  ClaimDossier,
  Contradiction,
  CoverageFinding,
  MissingEvidence,
  MoneyState,
  NextTask,
  SupplementLine,
  TimelineEvent,
} from "./schema.js";

// Backwards-compatible names from the Lane A stub.
import { PINNED_MODEL, MIN_MAX_TOKENS, SavantConfigError } from "./savant.js";
export const SAVANT_MODEL_ID = PINNED_MODEL;
export const MAX_TOKENS_FLOOR = MIN_MAX_TOKENS;

export function assertMaxTokensFloor(req: { maxTokens?: number }): void {
  if (req.maxTokens !== undefined && req.maxTokens < MAX_TOKENS_FLOOR) {
    throw new SavantConfigError(
      `max_tokens ${req.maxTokens} is below the ${MAX_TOKENS_FLOOR} floor: ` +
        "reasoning would consume the budget and the response would come back empty.",
    );
  }
}
