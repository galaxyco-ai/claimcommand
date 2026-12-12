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
