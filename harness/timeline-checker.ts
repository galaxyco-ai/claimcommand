// Stub (Lane C): sort extracted events, flag impossible orderings and gaps.
export interface ClaimEvent {
  date: string; // ISO
  event: string;
  anchor: string;
}
export function checkTimeline(_events: ClaimEvent[]): string[] {
  throw new Error("Not implemented yet (Lane C).");
}
