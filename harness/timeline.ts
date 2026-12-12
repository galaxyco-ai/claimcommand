// (c) Timeline checker.
//
// The model narrates the timeline; this script validates it. It flags:
//   - impossible orderings, via kind precedence rules (a payment cannot
//     precede the first approval, an inspection cannot follow repair start)
//   - events dated before the loss itself
//   - silent gaps: consecutive events farther apart than the threshold
//     with no contact in between

import type { TimelineEvent } from "../savant/schema.js";

export interface TimelineIssue {
  kind: "impossible-order" | "before-loss" | "silent-gap";
  eventIds: string[];
  detail: string;
}

export interface TimelineCheck {
  ok: boolean;
  issues: TimelineIssue[];
}

// [earlierKind, laterKind]: a laterKind event dated before the FIRST
// earlierKind event is impossible.
const PRECEDENCE: Array<[string, string]> = [
  ["loss", "filing"],
  ["loss", "inspection"],
  ["filing", "approval"],
  ["filing", "denial"],
  ["inspection", "approval"],
  ["approval", "repair-start"],
  ["approval", "payment"],
  ["inspection", "repair-start"],
  ["repair-start", "repair-complete"],
  ["repair-start", "payment"],
];

const DAY_MS = 86_400_000;

function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);
}

export function checkTimeline(
  events: TimelineEvent[],
  opts: { gapThresholdDays?: number } = {},
): TimelineCheck {
  const gapThreshold = opts.gapThresholdDays ?? 14;
  const issues: TimelineIssue[] = [];
  const sorted = [...events].sort((a, b) => a.date.localeCompare(b.date));

  const firstOfKind = new Map<string, TimelineEvent>();
  for (const e of sorted) {
    if (!firstOfKind.has(e.kind)) firstOfKind.set(e.kind, e);
  }

  for (const [earlier, later] of PRECEDENCE) {
    const anchor = firstOfKind.get(earlier);
    if (!anchor) continue;
    for (const e of sorted) {
      if (e.kind === later && e.date < anchor.date) {
        issues.push({
          kind: "impossible-order",
          eventIds: [e.id, anchor.id],
          detail: `${later} event ${e.id} (${e.date}) predates first ${earlier} event ${anchor.id} (${anchor.date})`,
        });
      }
    }
  }

  const loss = firstOfKind.get("loss");
  if (loss) {
    for (const e of sorted) {
      if (e.id !== loss.id && e.date < loss.date) {
        issues.push({
          kind: "before-loss",
          eventIds: [e.id, loss.id],
          detail: `event ${e.id} (${e.date}) predates the loss (${loss.date})`,
        });
      }
    }
  }

  for (let i = 1; i < sorted.length; i++) {
    const gap = dayDiff(sorted[i - 1].date, sorted[i].date);
    if (gap > gapThreshold) {
      issues.push({
        kind: "silent-gap",
        eventIds: [sorted[i - 1].id, sorted[i].id],
        detail: `${gap} days with no recorded event between ${sorted[i - 1].date} and ${sorted[i].date} (threshold ${gapThreshold})`,
      });
    }
  }

  return { ok: issues.length === 0, issues };
}
