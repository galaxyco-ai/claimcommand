// Timeline checker: real implementation lives in ./timeline.ts
// (integrated from the Lane B engine). Extracted events are checked for
// impossible orderings (payment before approval, inspection after repair)
// and for silent gaps over a threshold.
export { checkTimeline } from "./timeline.js";
export type { TimelineCheck, TimelineIssue } from "./timeline.js";
