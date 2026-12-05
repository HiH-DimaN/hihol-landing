// Sequential Reviewer — implement-then-review loop
//
// This template drives a two-phase workflow per issue:
//   Phase 1 (Implement): A sonnet agent picks an open issue, works on it
//                        on a dedicated branch, commits the changes, and signals
//                        completion.
//   Phase 2 (Review):    A second sonnet agent reviews the branch diff and either
//                        approves it or makes corrections directly on the branch.
//
// Both phases share a single sandbox created via createSandbox(), so the
// implementer and reviewer work on the same explicit branch.
//
// The outer loop repeats up to MAX_ITERATIONS times, processing one issue per
// iteration and stopping early once the backlog is exhausted (an implement
// phase that produces no commits). This is a middle-complexity option between
// the simple-loop (no review gate) and the parallel-planner (concurrent
// execution with a planning phase).
//
// Usage:
//   npx tsx .sandcastle/main.mts
// Or add to package.json:
//   "scripts": { "sandcastle": "npx tsx .sandcastle/main.mts" }

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism, homedir, loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import * as sandcastle from "@ai-hero/sandcastle";
import { bwrap } from "@ai-hero/sandcastle/sandboxes/bwrap";
import { afterNoCommits } from "./queue.mts";
import { reportPathFrom } from "./xreview-report.mts";

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

// Maximum number of implement→review cycles to run before stopping.
// Each cycle works on one issue. Raise this to process more issues per run.
const MAX_ITERATIONS = 10;

// Hooks run inside the sandbox before the agent starts each iteration.
// npm install ensures the sandbox always has fresh dependencies.
const hooks = {
  sandbox: { onSandboxReady: [{ command: "npm install" }] },
};

// Copy node_modules from the host into the worktree before each sandbox
// starts. Avoids a full npm install from scratch; the hook above handles
// platform-specific binaries and any packages added since the last copy.
const copyToWorktree = ["node_modules"];

// The sandbox has its own home, so browsers downloaded on the host (~/.cache/ms-playwright) are invisible there.
// Mount them read-only so agents can check UI changes in a real browser (see CODING_STANDARDS.md).
const PLAYWRIGHT_BROWSERS = join(homedir(), ".cache/ms-playwright");
const sandboxOptions = existsSync(PLAYWRIGHT_BROWSERS)
  ? {
      mounts: [{ hostPath: PLAYWRIGHT_BROWSERS, sandboxPath: PLAYWRIGHT_BROWSERS, readonly: true }],
      env: { PLAYWRIGHT_BROWSERS_PATH: PLAYWRIGHT_BROWSERS },
    }
  : {};

// The branch the run started from: every iteration forks from it and its PR targets it.
const BASE = execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { encoding: "utf8" }).trim();

// Run from a current checkout: this file, the prompts and every branch's starting point all come from it, so a
// checkout left behind origin (commits pushed from worktrees never reach it) would run stale tooling on stale code.
// Fast-forward it; when that changed .sandcastle/ itself, stop so the next start runs the new loop.
{
  execFileSync("git", ["fetch", "-q", "origin", BASE], { stdio: "inherit" });
  const before = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  try {
    execFileSync("git", ["merge", "-q", "--ff-only", `origin/${BASE}`], { stdio: "inherit" });
  } catch {
    console.error(`${BASE} cannot fast-forward to origin/${BASE} (local commits or changes): sync it, then start again.`);
    process.exit(1);
  }
  const changed = execFileSync("git", ["diff", "--name-only", before, "HEAD", "--", ".sandcastle"], { encoding: "utf8" }).trim();
  if (changed) {
    console.error(`Fast-forwarded ${BASE}; .sandcastle/ changed (${changed.split("\n").join(", ")}). Start the run again.`);
    process.exit(1);
  }
}

// Push the reviewed branch and open a draft PR that closes its issue on merge.
// Runs on the host, so it uses the host's git and gh logins.
function openDraftPr(branch: string, review: string): void {
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
  const log = git("log", "--reverse", "--format=%B%n----", `${BASE}..${branch}`);
  const issues = [...new Set([...log.matchAll(/Refs #(\d+)/g)].map((m) => m[1]))];
  const title = git("log", "--reverse", "--format=%s", `${BASE}..${branch}`).split("\n")[0];
  const body = [
    ...issues.map((n) => `Closes #${n}`),
    "",
    "Opened by Sandcastle after implement, review and xreview triage.",
    "",
    log,
    "",
    "## Independent review (xreview)",
    "",
    review,
  ].join("\n");
  git("push", "-u", "origin", branch);
  execFileSync("gh", ["pr", "create", "--draft", "--base", BASE, "--head", branch, "--title", title, "--body", body], { stdio: "inherit" });
}

// Each iteration builds and tests inside the sandbox. On a host other sessions already saturate,
// that stalls the agent into an idle timeout, so wait until the 1-minute load drops below this.
const MAX_LOAD = Number(process.env.SANDCASTLE_MAX_LOAD ?? availableParallelism() * 2);

async function waitForQuietHost(): Promise<void> {
  for (let minutes = 0; loadavg()[0] >= MAX_LOAD; minutes += 0.5) {
    if (minutes % 10 === 0) console.log(`Host load ${loadavg()[0].toFixed(1)} >= ${MAX_LOAD}: waiting before the next issue...`);
    await new Promise((resolve) => setTimeout(resolve, 30_000));
  }
}

// Independent review by another model family (xreview: Codex, read-only) of the branch against
// its issues. Runs on the host in a detached checkout; returns the report, or null when it failed.
const XREVIEW = join(homedir(), ".claude/skills/xreview/xreview.sh");
// xreview.sh makes up to 3 attempts of XREVIEW_TIMEOUT seconds each, sleeping 10, 20 and 30 s after failed ones.
// The outer limit covers all of them plus 2 minutes for fetch and setup, so it never cuts the last attempt.
const XREVIEW_ATTEMPT_S = Number(process.env.XREVIEW_TIMEOUT ?? 1200);
const XREVIEW_TOTAL_MS = (3 * XREVIEW_ATTEMPT_S + 60 + 120) * 1000;

function runXreview(branch: string): string | null {
  if (!existsSync(XREVIEW)) return null;
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
  const issues = [...new Set([...git("log", "--format=%B", `${BASE}..${branch}`).matchAll(/Refs #(\d+)/g)].map((m) => m[1]))];
  const dir = mkdtempSync(join(tmpdir(), "sandcastle-xreview-"));
  const spec = join(dir, "spec.md");
  writeFileSync(spec, issues.map((n) => execFileSync("gh", ["issue", "view", n, "--json", "number,title,body", "-q", '"# #" + (.number|tostring) + " " + .title + "\n\n" + .body'], { encoding: "utf8" })).join("\n\n"));
  const checkout = join(dir, "checkout");
  git("worktree", "add", "--detach", checkout, branch);
  try {
    const out = execFileSync("bash", [XREVIEW, BASE, ...(issues.length ? [spec] : [])], {
      cwd: checkout,
      encoding: "utf8",
      timeout: XREVIEW_TOTAL_MS,
      env: { ...process.env, XREVIEW_TIMEOUT: String(XREVIEW_ATTEMPT_S) },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const path = reportPathFrom(out, existsSync);
    if (!path) throw new Error("xreview printed no report path");
    return readFileSync(path, "utf8");
  } catch (error) {
    console.log(`xreview did not run: ${String(error).split("\n")[0]}`);
    return null;
  } finally {
    git("worktree", "remove", "--force", checkout);
    rmSync(dir, { recursive: true, force: true });
  }
}

// Token usage per phase, by billing class, so cost per completed issue can be measured.
// Sandcastle reports the last call's snapshot; the session file holds every call for a full count.
function logUsage(phase: string, result: sandcastle.SandboxRunResult): void {
  for (const it of result.iterations) {
    const u = it.usage;
    const tokens = u
      ? `input=${u.inputTokens} cache_write=${u.cacheCreationInputTokens} cache_read=${u.cacheReadInputTokens} output=${u.outputTokens}`
      : "not reported";
    const session = it.sessionFilePath ? ` session=${it.sessionFilePath}` : "";
    console.log(`usage ${phase}: ${tokens}${session}`);
  }
}

// Numbers of the open issues with this label, or null when gh cannot tell. Numbers, not a count: other
// people add and close issues while an agent works, so only a specific issue's move proves a hand-off.
function openIssues(label: string): Set<number> | null {
  try {
    const out = execFileSync("gh", ["issue", "list", "--label", label, "--state", "open", "--limit", "1000", "--json", "number", "-q", ".[].number"], { encoding: "utf8" });
    return new Set(out.split("\n").filter(Boolean).map(Number));
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------

for (let iteration = 1; iteration <= MAX_ITERATIONS; iteration++) {
  console.log(`\n=== Iteration ${iteration}/${MAX_ITERATIONS} ===\n`);

  await waitForQuietHost();

  // Generate a unique branch name for this iteration.
  const branch = `sandcastle/sequential-reviewer/${Date.now()}`;

  let sandbox: Awaited<ReturnType<typeof sandcastle.createSandbox>> | undefined;
  try {
    // Create a single sandbox that both the implementer and reviewer share.
    // This gives both agents a real, named branch that persists across phases.
    sandbox = await sandcastle.createSandbox({
      branch,
      sandbox: bwrap(sandboxOptions),
      hooks,
      copyToWorktree,
      // Other repos' test suites can load the host; a cold copy of node_modules then takes minutes.
      timeouts: { copyToWorktreeMs: 600_000 },
    });

    // -----------------------------------------------------------------------
    // Phase 1: Implement
    //
    // A sonnet agent picks the next open issue, writes the
    // implementation (using RGR: Red → Green → Repeat → Refactor), and
    // commits the result.
    //
    // The agent signals completion via <promise>COMPLETE</promise> when done.
    // -----------------------------------------------------------------------
    // One iteration so each outer pass implements a single issue on its own
    // branch, then hands it to the reviewer. A higher value lets the agent
    // drain the whole backlog onto this one branch in a single pass, which
    // defeats the per-issue review.
    const queueBefore = openIssues("Sandcastle");
    const implement = await sandbox.run({
      name: "implementer",
      maxIterations: 1,
      agent: sandcastle.claudeCode("claude-opus-5-5"),
      promptFile: "./.sandcastle/implement-prompt.md",
      promptArgs: { BRANCH: branch },
    });
    logUsage("implementer", implement);

    if (implement.commits.length === 0) {
      // No commits: the implementer either moved a blocked issue to needs-info (then the next iteration takes
      // the next issue), or found nothing it could start (empty queue, or every issue waits on another open
      // one), and another pass would find the same, so the run ends.
      const decision = afterNoCommits(queueBefore, openIssues("Sandcastle"), openIssues("needs-info"));
      if (decision.action === "next") {
        console.log(`Implementation agent moved #${decision.handedOff.join(", #")} to needs-info; ${decision.left} left in the queue. Next issue.`);
        continue;
      }
      if (decision.action === "fail") {
        // Exit non-zero so the nightly summary shows the run as failed rather than finished.
        console.error("Implementation agent made no commits and gh could not read the issue queue. Stopping.");
        process.exitCode = 1;
        break;
      }
      console.log("Implementation agent made no commits. Stopping.");
      break;
    }

    console.log(`\nImplementation complete on branch: ${branch}`);
    console.log(`Commits: ${implement.commits.length}`);

    // -----------------------------------------------------------------------
    // Phase 2: Review
    //
    // A second sonnet agent reviews the diff of the branch produced by
    // Phase 1. It uses the {{BRANCH}} prompt argument to inspect the right
    // branch, and either approves or makes corrections directly on the branch.
    // -----------------------------------------------------------------------
    const review = await sandbox.run({
      name: "reviewer",
      maxIterations: 1,
      agent: sandcastle.claudeCode("claude-opus-5-5"),
      promptFile: "./.sandcastle/review-prompt.md",
      promptArgs: {
        BRANCH: branch,
      },
    });

    logUsage("reviewer", review);
    console.log("\nReview complete.");

    // -----------------------------------------------------------------------
    // Phase 3: Independent review (xreview) and triage
    //
    // Another model family reviews the branch against its issue; a third agent
    // accepts and fixes, or rejects with a reason, every finding.
    // -----------------------------------------------------------------------
    const report = runXreview(branch);
    if (report) {
      const fix = await sandbox.run({
        name: "xreview-fixer",
        maxIterations: 1,
        agent: sandcastle.claudeCode("claude-opus-5-5"),
        promptFile: "./.sandcastle/xreview-fix-prompt.md",
        // The report is untrusted text: defuse the prompt's shell-expansion syntax.
        promptArgs: { BRANCH: branch, REPORT: report.replaceAll("!`", "! `") },
      });
      logUsage("xreview-fixer", fix);
    }
    openDraftPr(branch, report ?? "xreview did not run (see the Sandcastle log); review this PR with xreview by hand.");
  } finally {
    await sandbox?.close();
    // Drop the branch when it holds no work: an empty backlog, or a run that failed before committing.
    // A missing branch (sandbox setup failed first) has nothing to drop.
    try {
      const ahead = execFileSync("git", ["rev-list", "--count", `${BASE}..${branch}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
      if (ahead === "0") execFileSync("git", ["branch", "-D", branch], { stdio: "ignore" });
    } catch {}
  }
}

console.log("\nAll done.");
