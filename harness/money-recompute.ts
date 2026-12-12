// Money recompute: real implementation lives in ./money.ts (integrated
// from the Lane B engine). All scope deltas, invoice totals, and aging are
// recomputed from line items. Savant's finance benchmark is weak, so money
// math is never the model's job.
export { recomputeMoney } from "./money.js";
export type {
  MoneyCheck,
  MoneyDiscrepancy,
  RecomputedMoney,
} from "./money.js";

import { recomputeMoney } from "./money.js";
import type { ClaimDossier } from "../savant/schema.js";

// Compatibility helper from the Lane A stub era: sum qty * unitPrice.
export function recomputeScopeTotal(
  items: { qty: number; unitPrice: number }[],
): number {
  return items.reduce((sum, i) => sum + i.qty * i.unitPrice, 0);
}

export function recomputeDossierMoney(dossier: ClaimDossier) {
  return recomputeMoney(dossier);
}
