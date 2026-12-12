// Stub (Lane C): grade a dossier run against corpus/ground-truth.json.
export interface RunScore {
  found: number;
  missed: number;
  hallucinated: number;
  citationVerifiedRate: number;
  dollarsCorrect: boolean;
}
export function scoreRun(_dossierPath: string, _groundTruthPath: string): RunScore {
  throw new Error("Not implemented yet (Lane C).");
}
