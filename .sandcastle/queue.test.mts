// node --test .sandcastle/queue.test.mts   (Node 22.18+ runs TypeScript directly)
import assert from "node:assert/strict";
import { test } from "node:test";
import { afterNoCommits } from "./queue.mts";

const s = (...n: number[]) => new Set(n);

test("a blocked issue moved to needs-info, others left: next issue", () => {
  assert.deepEqual(afterNoCommits(s(1, 2, 3), s(2, 3), s(1)), { action: "next", handedOff: [1], left: 2 });
});

test("an issue added while the agent worked does not hide the hand-off", () => {
  assert.deepEqual(afterNoCommits(s(1, 2, 3), s(2, 3, 4), s(1)), { action: "next", handedOff: [1], left: 3 });
});

test("more issues than one gh page: the hand-off is still seen", () => {
  const before = new Set(Array.from({ length: 150 }, (_, i) => i + 1));
  const after = new Set([...before].filter((n) => n !== 7));
  assert.deepEqual(afterNoCommits(before, after, s(7)), { action: "next", handedOff: [7], left: 149 });
});

test("empty queue: stop", () => {
  assert.deepEqual(afterNoCommits(s(), s(), s()), { action: "stop" });
});

test("nothing startable (no issue moved): stop", () => {
  assert.deepEqual(afterNoCommits(s(1, 2), s(1, 2), s()), { action: "stop" });
});

test("the last issue went to needs-info: stop", () => {
  assert.deepEqual(afterNoCommits(s(1), s(), s(1)), { action: "stop" });
});

test("an issue someone else closed is not a hand-off", () => {
  assert.deepEqual(afterNoCommits(s(1, 2, 3), s(2, 3), s()), { action: "stop" });
});

test("gh failed on any read: fail", () => {
  assert.deepEqual(afterNoCommits(null, s(1), s()), { action: "fail" });
  assert.deepEqual(afterNoCommits(s(1), null, s()), { action: "fail" });
  assert.deepEqual(afterNoCommits(s(1), s(1), null), { action: "fail" });
});
