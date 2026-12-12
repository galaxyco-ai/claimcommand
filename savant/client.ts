// Savant client stub (Lane B builds the real client).
// Hard rules baked in from measured Savant behavior:
// - Pin the model ID subq-savant-1.4. The "latest" alias does not inherit
//   the dedicated contest rate pool.
// - max_tokens must be omitted or >= 64,000. Reasoning is always on and is
//   billed as output; a low cap returns empty responses after the whole
//   budget is burned on reasoning. This wrapper hard-fails below the floor.
// - Temperature is fixed at 1 by the provider; determinism comes from the
//   harness (fixed pack order, schemas, verifiers), never from the model.

export const SAVANT_MODEL_ID = "subq-savant-1.4";
export const MAX_TOKENS_FLOOR = 64000;

export interface SavantRequest {
  packText: string;
  effort: "low" | "high" | "max";
  maxTokens?: number;
}

export function assertMaxTokensFloor(req: SavantRequest): void {
  if (req.maxTokens !== undefined && req.maxTokens < MAX_TOKENS_FLOOR) {
    throw new Error(
      `max_tokens ${req.maxTokens} is below the ${MAX_TOKENS_FLOOR} floor: ` +
        "reasoning would consume the budget and the response would come back empty.",
    );
  }
}

// Placeholder: Lane B implements the API call, retry/backoff inside the rate
// limits (250 req/min, 5.5M total tok/min, 10 concurrent), and the run ledger.
export async function runWholeFilePass(_req: SavantRequest): Promise<never> {
  throw new Error("Savant client not implemented yet (Lane B).");
}
