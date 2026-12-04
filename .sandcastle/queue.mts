// What the loop does after an implementer run that made no commits. Pure, so queue.test.mts can pin it.
//
// Issue numbers, not counts: other people add and close issues while an agent works, and gh lists
// at most --limit issues, so only a specific issue's move from the queue to needs-info proves a hand-off.

export type NoCommitDecision =
  | { action: "next"; handedOff: number[]; left: number } // a blocked issue went to needs-info; take the next one
  | { action: "stop" } // nothing the implementer could start: another pass would find the same
  | { action: "fail" }; // gh could not read the queue, so a hand-off cannot be told from an empty backlog

export function afterNoCommits(
  queueBefore: ReadonlySet<number> | null,
  queueAfter: ReadonlySet<number> | null,
  needsInfo: ReadonlySet<number> | null,
): NoCommitDecision {
  if (queueBefore === null || queueAfter === null || needsInfo === null) return { action: "fail" };
  const handedOff = [...queueBefore].filter((n) => !queueAfter.has(n) && needsInfo.has(n));
  if (handedOff.length > 0 && queueAfter.size > 0) return { action: "next", handedOff, left: queueAfter.size };
  return { action: "stop" };
}
