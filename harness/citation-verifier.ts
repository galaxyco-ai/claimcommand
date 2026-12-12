// Stub (Lane C): verify every citation quote verbatim against its source doc.
export interface Citation {
  libraryId: string;
  anchor: string;
  quote: string;
}
export function verifyCitation(_c: Citation, _sourceText: string): boolean {
  throw new Error("Not implemented yet (Lane C).");
}
