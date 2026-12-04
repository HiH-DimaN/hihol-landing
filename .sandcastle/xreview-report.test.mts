// node --test .sandcastle/xreview-report.test.mts   (Node 22.18+ runs TypeScript directly)
import assert from "node:assert/strict";
import { test } from "node:test";
import { reportPathFrom } from "./xreview-report.mts";

const report = "/repo/.git/xreview/20261204-221056-branch-1.md";
const exists = (p: string) => p === report;

test("current xreview.sh output: a reminder line follows the path", () => {
  const out = `xreview: base=origin/main model=gpt-6.2-astra report=${report}\nxreview: done (attempt 1)\n${report}\nxreview: next: triage every finding (accept/reject).\n`;
  assert.equal(reportPathFrom(out, exists), report);
});

test("older output: the path is the last line", () => {
  assert.equal(reportPathFrom(`xreview: done (attempt 1)\n${report}\n`, exists), report);
});

test("no report file printed: null", () => {
  assert.equal(reportPathFrom("xreview: done (attempt 1)\n/missing.md\n", exists), null);
});
