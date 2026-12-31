// node --test .sandcastle/handoff.test.mts   (Node 22.18+ runs TypeScript directly)
import assert from "node:assert/strict";
import { test } from "node:test";
import { nextStep, parseHandoff, refsInCommits } from "./handoff.mts";

const queue = new Set([1, 2, 3]);
const tag = (o: unknown) => `work log...\n<handoff>${JSON.stringify(o)}</handoff>\n<promise>COMPLETE</promise>`;
const ok = (issue: number, status: "done" | "blocked") => parseHandoff(tag({ issue, status, comment: "note" }), queue);

test("parses a valid hand-off", () => {
  assert.deepEqual(ok(2, "done"), { kind: "ok", handoff: { issue: 2, status: "done", comment: "note", report: "note" } });
});

test("takes the last tag and tolerates a code fence", () => {
  const out = `<handoff>{"issue":1,"status":"done","comment":"old"}</handoff>\n<handoff>\n\`\`\`json\n{"issue":3,"status":"blocked","comment":"needs the API URL"}\n\`\`\`\n</handoff>`;
  assert.deepEqual(parseHandoff(out, queue), { kind: "ok", handoff: { issue: 3, status: "blocked", comment: "needs the API URL", report: "needs the API URL" } });
});

test("no tag is 'none'; a broken or untrusted tag is 'invalid', never 'none'", () => {
  assert.equal(parseHandoff("no tag at all", queue).kind, "none");
  assert.equal(parseHandoff("<handoff>{issue: 1}</handoff>", queue).kind, "invalid");
  assert.equal(parseHandoff(tag({ issue: 99, status: "done", comment: "x" }), queue).kind, "invalid");
  assert.equal(parseHandoff(tag({ issue: 1, status: "merged", comment: "x" }), queue).kind, "invalid");
  assert.equal(parseHandoff(tag({ issue: 1, status: "done", comment: " " }), queue).kind, "invalid");
});

test("caps a long comment, while the review gets the whole report", () => {
  const p = parseHandoff(tag({ issue: 1, status: "done", comment: "a".repeat(9000) }), queue);
  assert.equal(p.kind === "ok" && p.handoff.comment.length, 5000);
  assert.equal(p.kind === "ok" && p.handoff.report.length, 9000);
  const step = nextStep(p, 1, "Refs #1", queue);
  assert.equal(step.action === "review" && step.report.length, 9000);
});

test("Refs lines: only whole 'Refs #N' lines, deduplicated", () => {
  assert.deepEqual(refsInCommits("RALPH: x\n\nsee #7 and Refs #8 inline\nRefs #2\n----\nRefs #2\n"), [2]);
});

test("done and committed with matching Refs: review that issue", () => {
  assert.deepEqual(nextStep(ok(2, "done"), 1, "RALPH: x\n\nRefs #2", queue), { action: "review", issue: 2, comment: "note", report: "note" });
});

test("done for one issue, commits reference another: fail before touching GitHub", () => {
  assert.equal(nextStep(ok(2, "done"), 1, "Refs #1", queue).action, "fail");
  assert.equal(nextStep(ok(2, "done"), 1, "no refs line", queue).action, "fail");
});

test("blocked but committed: fail", () => {
  assert.equal(nextStep(ok(2, "blocked"), 1, "Refs #2", queue).action, "fail");
});

test("committed, no hand-off: exactly one queued Refs is reviewed; several or none fail", () => {
  assert.deepEqual(nextStep({ kind: "none" }, 1, "Refs #3", queue), { action: "review", issue: 3, comment: "Implemented (the agent left no hand-off note; see the commits).", report: "Implemented (the agent left no hand-off note; see the commits)." });
  assert.equal(nextStep({ kind: "none" }, 1, "Refs #1\n----\nRefs #3", queue).action, "fail");
  assert.equal(nextStep({ kind: "none" }, 1, "Refs #42", queue).action, "fail");
});

test("blocked without commits: blocked", () => {
  assert.deepEqual(nextStep(ok(1, "blocked"), 0, "", queue), { action: "blocked", issue: 1, comment: "note" });
});

test("no commits: no block means stop; a broken block or 'done' fails", () => {
  assert.deepEqual(nextStep({ kind: "none" }, 0, "", queue), { action: "stop" });
  assert.equal(nextStep({ kind: "invalid", reason: "x" }, 0, "", queue).action, "fail");
  assert.equal(nextStep(ok(1, "done"), 0, "", queue).action, "fail");
});
