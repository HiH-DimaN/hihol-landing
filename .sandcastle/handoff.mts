// The implementer cannot reach GitHub (the sandbox gets no token), so it reports its outcome in a
// <handoff> tag and the host applies the labels and comment. Pure, so handoff.test.mts can pin it.

export type Handoff = { issue: number; status: "done" | "blocked"; comment: string; report: string };

// "none": the agent printed no block, which is how it says there was nothing to start.
// "invalid": it printed one the host cannot trust, which must never pass for "nothing to start".
export type Parsed = { kind: "none" } | { kind: "invalid"; reason: string } | { kind: "ok"; handoff: Handoff };

const MAX_COMMENT = 5000;
// The independent review compares every check the implementer names with the session log, so it gets the
// report beyond what GitHub is shown.
const MAX_REPORT = 50_000;

// The last <handoff>{json}</handoff> in the agent's output, checked against the queue it was given:
// a number outside the queue (a typo, or an issue body talking the agent into it) is rejected.
export function parseHandoff(stdout: string, queue: ReadonlySet<number>): Parsed {
  const last = [...stdout.matchAll(/<handoff>([\s\S]*?)<\/handoff>/g)].at(-1)?.[1];
  if (last === undefined) return { kind: "none" };
  let raw: unknown;
  try {
    raw = JSON.parse(last.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    return { kind: "invalid", reason: "the hand-off block is not JSON" };
  }
  if (typeof raw !== "object" || raw === null) return { kind: "invalid", reason: "the hand-off block is not an object" };
  const { issue, status, comment } = raw as Record<string, unknown>;
  if (typeof issue !== "number" || !queue.has(issue)) return { kind: "invalid", reason: `issue ${String(issue)} is not in the queue` };
  if (status !== "done" && status !== "blocked") return { kind: "invalid", reason: `unknown status ${String(status)}` };
  if (typeof comment !== "string" || comment.trim() === "") return { kind: "invalid", reason: "the comment is empty" };
  return { kind: "ok", handoff: { issue, status, comment: comment.slice(0, MAX_COMMENT), report: comment.slice(0, MAX_REPORT) } };
}

// Distinct issue numbers on "Refs #N" lines of the branch's commit messages.
export function refsInCommits(commitLog: string): number[] {
  return [...new Set([...commitLog.matchAll(/^Refs #(\d+)\s*$/gm)].map((m) => Number(m[1])))];
}

export type Step =
  | { action: "review"; issue: number; comment: string; report: string } // mark ready-for-human, then review and one PR for this issue
  | { action: "blocked"; issue: number; comment: string } // mark needs-info, then the next issue
  | { action: "stop" } // nothing the implementer could start
  | { action: "fail"; reason: string }; // the outcome cannot be trusted: touch nothing on GitHub, exit non-zero

const NO_NOTE = "Implemented (the agent left no hand-off note; see the commits).";

// One issue per branch: the hand-off, the commits' Refs lines and the labels must all name the same one.
export function nextStep(parsed: Parsed, commits: number, commitLog: string, queue: ReadonlySet<number>): Step {
  const refs = refsInCommits(commitLog);
  if (commits > 0) {
    if (parsed.kind === "ok") {
      const { issue, status, comment, report } = parsed.handoff;
      if (status === "blocked") return { action: "fail", reason: `#${issue} is reported blocked, but work was committed` };
      if (refs.length !== 1 || refs[0] !== issue) return { action: "fail", reason: `the hand-off names #${issue}, the commits reference ${refs.length ? refs.map((n) => `#${n}`).join(", ") : "no issue"}` };
      return { action: "review", issue, comment, report };
    }
    if (refs.length === 1 && queue.has(refs[0])) return { action: "review", issue: refs[0], comment: NO_NOTE, report: NO_NOTE };
    const why = parsed.kind === "invalid" ? parsed.reason : "no hand-off block";
    return { action: "fail", reason: `${why}, and the commits reference ${refs.length ? refs.map((n) => `#${n}`).join(", ") : "no queued issue"}` };
  }
  if (parsed.kind === "none") return { action: "stop" };
  if (parsed.kind === "invalid") return { action: "fail", reason: parsed.reason };
  const { issue, status, comment } = parsed.handoff;
  if (status === "done") return { action: "fail", reason: `#${issue} is reported done, but nothing was committed` };
  return { action: "blocked", issue, comment };
}
