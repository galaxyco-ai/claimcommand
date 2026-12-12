// (b) Money recompute.
//
// Savant's finance accuracy is its weakest measured area, so money math is
// never the model's job. This module recomputes every figure from the line
// items and flags any model figure that disagrees. Money is compared in
// cents to avoid float noise.

import type { ClaimDossier } from "../savant/schema.js";

export interface MoneyDiscrepancy {
  field: string;
  modelValue: number;
  recomputedValue: number;
}

export interface RecomputedMoney {
  carrierScopeTotal: number;
  contractorScopeTotal: number;
  supplementDelta: number;
  outstanding: number;
}

export interface MoneyCheck {
  ok: boolean;
  recomputed: RecomputedMoney;
  discrepancies: MoneyDiscrepancy[];
}

const cents = (n: number): number => Math.round(n * 100);

export function recomputeMoney(dossier: ClaimDossier): MoneyCheck {
  const discrepancies: MoneyDiscrepancy[] = [];

  let carrierC = 0;
  let contractorC = 0;
  for (const line of dossier.supplementLines) {
    carrierC += cents(line.carrierAmount);
    contractorC += cents(line.contractorAmount);
    const lineDeltaC = cents(line.contractorAmount) - cents(line.carrierAmount);
    if (cents(line.delta) !== lineDeltaC) {
      discrepancies.push({
        field: `supplementLines.${line.id}.delta`,
        modelValue: line.delta,
        recomputedValue: lineDeltaC / 100,
      });
    }
  }

  const recomputed: RecomputedMoney = {
    carrierScopeTotal: carrierC / 100,
    contractorScopeTotal: contractorC / 100,
    supplementDelta: (contractorC - carrierC) / 100,
    outstanding: (cents(dossier.money.invoicedTotal) - cents(dossier.money.collectedTotal)) / 100,
  };

  const compare = (field: string, modelValue: number, recomputedValue: number): void => {
    if (cents(modelValue) !== cents(recomputedValue)) {
      discrepancies.push({ field, modelValue, recomputedValue });
    }
  };

  compare("money.carrierScopeTotal", dossier.money.carrierScopeTotal, recomputed.carrierScopeTotal);
  compare(
    "money.contractorScopeTotal",
    dossier.money.contractorScopeTotal,
    recomputed.contractorScopeTotal,
  );
  compare("money.supplementDelta", dossier.money.supplementDelta, recomputed.supplementDelta);
  compare("money.outstanding", dossier.money.outstanding, recomputed.outstanding);

  return { ok: discrepancies.length === 0, recomputed, discrepancies };
}
