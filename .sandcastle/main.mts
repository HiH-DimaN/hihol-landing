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
import { nextStep, parseHandoff } from "./handoff.mts";
import { linkReviewModules } from "./xreview-deps.mts";
import { reportPathFrom } from "./xreview-report.mts";

// Silence a phase may keep before Sandcastle kills it. The default 600 s is shorter than one full test
// run on a shared host: Claude Code moves a command past 10 min to the background and the agent waits
// for it without output, so runs were killed mid-test with the work uncommitted (invoices 12.12.2026,
// Buying 07.12, hihol-landing 01.12).
const PHASE_IDLE_TIMEOUT_S = Number(process.env.SANDCASTLE_IDLE_TIMEOUT_S ?? 2400);
// Seconds, not ms: a value past ~24 days overflows the timer and silently disables the idle kill.
if (!Number.isInteger(PHASE_IDLE_TIMEOUT_S) || PHASE_IDLE_TIMEOUT_S < 60 || PHASE_IDLE_TIMEOUT_S > 86_400) {
  throw new Error(`SANDCASTLE_IDLE_TIMEOUT_S must be whole seconds from 60 to 86400, got ${process.env.SANDCASTLE_IDLE_TIMEOUT_S}`);
}

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

// Claude model of every phase (implementer, reviewer, xreview triage). The independent review is another
// family's model, set by XREVIEW_MODEL. An empty value counts as unset.
const MODEL = process.env.SANDCASTLE_MODEL || "claude-opus-5-5";
console.log(`Sandcastle model: ${MODEL}`);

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
// A pnpm repo's node_modules links into the host's pnpm store, which the sandbox's own home cannot see: without it
// `pnpm add` fails (ERR_PNPM_UNEXPECTED_STORE) and the fallback `pnpm install` downloads every package again into
// the worktree. Mount the host store read-write so a ticket that adds a dependency fetches only that package.
const PNPM_STORE = (() => {
  if (!existsSync("pnpm-lock.yaml")) return undefined;
  try {
    const path = execFileSync("pnpm", ["store", "path"], { encoding: "utf8" }).trim();
    return existsSync(path) ? path : undefined;
  } catch {
    return undefined;
  }
})();
const sandboxOptions = {
  mounts: [
    ...(existsSync(PLAYWRIGHT_BROWSERS)
      ? [{ hostPath: PLAYWRIGHT_BROWSERS, sandboxPath: PLAYWRIGHT_BROWSERS, readonly: true }]
      : []),
    ...(PNPM_STORE ? [{ hostPath: PNPM_STORE, sandboxPath: PNPM_STORE, readonly: false }] : []),
  ],
  env: {
    // No GitHub credentials in the sandbox: .sandcastle/.env holds the host's token, and the agent could push
    // to main or merge with it (no repo here can protect main on its plan). The host reads the queue and
    // applies every comment, label, push and PR; bwrap starts from --clearenv, so these empty values win.
    GH_TOKEN: "",
    GITHUB_TOKEN: "",
    GH_ENTERPRISE_TOKEN: "",
    GITHUB_ENTERPRISE_TOKEN: "",
    ...(existsSync(PLAYWRIGHT_BROWSERS) ? { PLAYWRIGHT_BROWSERS_PATH: PLAYWRIGHT_BROWSERS } : {}),
    ...(PNPM_STORE ? { npm_config_store_dir: PNPM_STORE } : {}),
  },
};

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

// Push the reviewed branch and open a draft PR that closes its one issue on merge.
// Runs on the host, so it uses the host's git and gh logins.
function openDraftPr(branch: string, issue: number, review: string): void {
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
  const log = git("log", "--reverse", "--format=%B%n----", `${BASE}..${branch}`);
  const title = git("log", "--reverse", "--format=%s", `${BASE}..${branch}`).split("\n")[0];
  const body = [
    `Closes #${issue}`,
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

function runXreview(branch: string, issue: number, handoff: string, sessions: string[]): string | null {
  if (!existsSync(XREVIEW)) return null;
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
  const dir = mkdtempSync(join(tmpdir(), "sandcastle-xreview-"));
  const spec = join(dir, "spec.md");
  writeFileSync(spec, execFileSync("gh", ["issue", "view", String(issue), "--json", "number,title,body", "-q", '"# #" + (.number|tostring) + " " + .title + "\n\n" + .body'], { encoding: "utf8", maxBuffer: GH_BUFFER }));
  // What the implementer says about its own work goes apart from the issue: claims to check, not requirements.
  const notes = join(dir, "notes.md");
  writeFileSync(notes, `${handoff}\n\n## Commit messages\n\n${git("log", "--reverse", "--format=%B", `${BASE}..${branch}`)}\n`);
  const checkout = join(dir, "checkout");
  git("worktree", "add", "--detach", checkout, branch);
  // The read-only reviewer can run tests when the branch and installed dependencies agree.
  const unlinkModules = linkReviewModules(process.cwd(), checkout);
  try {
    const out = execFileSync("bash", [XREVIEW, BASE, spec, notes], {
      cwd: checkout,
      encoding: "utf8",
      timeout: XREVIEW_TOTAL_MS,
      env: { ...process.env, XREVIEW_TIMEOUT: String(XREVIEW_ATTEMPT_S), XREVIEW_SESSION: sessions.join(":") },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const path = reportPathFrom(out, existsSync);
    if (!path) throw new Error("xreview printed no report path");
    return readFileSync(path, "utf8");
  } catch (error) {
    console.log(`xreview did not run: ${String(error).split("\n")[0]}`);
    return null;
  } finally {
    try {
      unlinkModules();
    } finally {
      git("worktree", "remove", "--force", checkout);
      rmSync(dir, { recursive: true, force: true });
    }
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

// gh output for a full queue (bodies and comments of up to 100 issues) can pass Node's 1 MiB default.
const GH_BUFFER = 256 * 1024 * 1024;
const REPO = execFileSync("gh", ["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"], { encoding: "utf8" }).trim();

// The open Sandcastle issues, read on the host (the sandbox has no token) and put into the prompt as JSON,
// each with its count of open native blockers ("unknown" when GitHub could not say). The prompt's !`...`
// expansion runs after argument substitution, so issue text is defused first.
type Queue = { json: string; numbers: Set<number> };

function readQueue(): Queue | null {
  try {
    const out = execFileSync("gh", ["issue", "list", "--state", "open", "--label", "Sandcastle", "--limit", "100", "--json", "number,title,body,labels,comments", "--jq", "[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]"], { encoding: "utf8", maxBuffer: GH_BUFFER });
    const issues = (JSON.parse(out) as { number: number }[]).map((i) => ({ ...i, open_blockers: openBlockers(i.number) }));
    return { json: defuse(JSON.stringify(issues, null, 1)), numbers: new Set(issues.map((i) => i.number)) };
  } catch {
    return null;
  }
}

function openBlockers(issue: number): number | "unknown" {
  try {
    const out = execFileSync("gh", ["api", `repos/${REPO}/issues/${issue}`, "--jq", ".issue_dependencies_summary.blocked_by // 0"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    return Number(out.trim());
  } catch {
    return "unknown";
  }
}

// Issues the queue mentions (#N, or a link to an issue of this repo) that are not in it, such as a parent PRD
// or a blocker named in the text: the agent used to look them up itself with gh. A lookup that fails is
// listed as UNKNOWN, so a blocker is never silently dropped.
const MAX_REFERENCED_BODY = 20_000;

function readReferenced(queue: Queue): string {
  const link = new RegExp(`github\\.com/${REPO.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/issues/(\\d+)`, "g");
  const mentioned = [...queue.json.matchAll(/(?<![\w/])#(\d+)/g), ...queue.json.matchAll(link)].map((m) => Number(m[1]));
  const wanted = [...new Set(mentioned)].filter((n) => !queue.numbers.has(n)).slice(0, 30);
  const sections = wanted.map((n) => {
    try {
      const out = execFileSync("gh", ["issue", "view", String(n), "--json", "number,title,state,body"], { encoding: "utf8", maxBuffer: GH_BUFFER, stdio: ["ignore", "pipe", "ignore"] });
      const i = JSON.parse(out) as { number: number; title: string; state: string; body: string };
      const body = i.body.length > MAX_REFERENCED_BODY ? `${i.body.slice(0, MAX_REFERENCED_BODY)}\n\n[truncated: ${i.body.length - MAX_REFERENCED_BODY} more characters on GitHub]` : i.body;
      return `## #${i.number} [${i.state}] ${i.title}\n\n${body}`;
    } catch {
      return `## #${n} [UNKNOWN: could not be read; if it may be a blocker, treat it as open]`;
    }
  });
  return defuse(sections.join("\n\n") || "(none)");
}

function defuse(text: string): string {
  return text.replaceAll("!`", "! `");
}

// Apply the implementer's outcome on GitHub: labels first, so a failure after them leaves the issue out of
// the queue rather than picked again. Throws when gh fails; the run must stop then.
function markIssue(issue: number, comment: string, label: "ready-for-human" | "needs-info"): void {
  execFileSync("gh", ["issue", "edit", String(issue), "--remove-label", "Sandcastle", "--remove-label", "ready-for-agent", "--add-label", label], { stdio: "inherit" });
  const dir = mkdtempSync(join(tmpdir(), "sandcastle-handoff-"));
  try {
    const body = join(dir, "comment.md");
    writeFileSync(body, comment);
    execFileSync("gh", ["issue", "comment", String(issue), "--body-file", body], { stdio: "inherit" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------

for (let iteration = 1; iteration <= MAX_ITERATIONS; iteration++) {
  console.log(`\n=== Iteration ${iteration}/${MAX_ITERATIONS} ===\n`);

  await waitForQuietHost();

  const queue = readQueue();
  if (queue === null) {
    console.error("gh could not read the issue queue. Stopping.");
    process.exitCode = 1;
    break;
  }
  if (queue.numbers.size === 0) {
    console.log("The queue is empty. Stopping.");
    break;
  }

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
    // The implementer picks the next open issue from the list the host gives it, writes the
    // implementation (using RGR: Red → Green → Repeat → Refactor), commits it, and reports the
    // outcome in a <handoff> block that the host applies on GitHub.
    // -----------------------------------------------------------------------
    // One iteration so each outer pass implements a single issue on its own
    // branch, then hands it to the reviewer. A higher value lets the agent
    // drain the whole backlog onto this one branch in a single pass, which
    // defeats the per-issue review.
    const implement = await sandbox.run({
      name: "implementer",
      maxIterations: 1,
      idleTimeoutSeconds: PHASE_IDLE_TIMEOUT_S,
      agent: sandcastle.claudeCode(MODEL),
      promptFile: "./.sandcastle/implement-prompt.md",
      promptArgs: { BRANCH: branch, ISSUES: queue.json, REFERENCED: readReferenced(queue) },
    });
    logUsage("implementer", implement);

    let commitLog = "";
    try {
      commitLog = execFileSync("git", ["log", "--format=%B", `${BASE}..${branch}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    } catch {} // no branch on the host: the implementer committed nothing
    const step = nextStep(parseHandoff(implement.stdout, queue.numbers), implement.commits.length, commitLog, queue.numbers);

    if (step.action === "stop") {
      console.log("Implementation agent found nothing to start. Stopping.");
      break;
    }
    if (step.action === "fail") {
      // Exit non-zero so the nightly summary shows the run as failed rather than finished.
      console.error(`Implementation outcome cannot be trusted: ${step.reason}. Nothing was changed on GitHub. Stopping.`);
      process.exitCode = 1;
      break;
    }
    try {
      if (step.action === "blocked") {
        markIssue(step.issue, step.comment, "needs-info");
        console.log(`Implementation agent is blocked on #${step.issue} (now needs-info). Next issue.`);
        continue;
      }
      markIssue(step.issue, `${step.comment}\n\nBranch \`${branch}\`; a draft PR follows after review.`, "ready-for-human");
    } catch (error) {
      console.error(`Could not update #${step.issue} on GitHub: ${String(error).split("\n")[0]}. Stopping.`);
      process.exitCode = 1;
      break;
    }

    console.log(`\nImplementation complete on branch: ${branch} (#${step.issue})`);
    console.log(`Commits: ${implement.commits.length}`);

    // -----------------------------------------------------------------------
    // Phase 2: Review
    //
    // A second agent reviews the diff of the branch produced by Phase 1. It uses
    // the {{BRANCH}} prompt argument to inspect the right branch, and either
    // approves or makes corrections directly on the branch.
    // -----------------------------------------------------------------------
    const review = await sandbox.run({
      name: "reviewer",
      maxIterations: 1,
      idleTimeoutSeconds: PHASE_IDLE_TIMEOUT_S,
      agent: sandcastle.claudeCode(MODEL),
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
    const sessions = [...implement.iterations, ...review.iterations].flatMap((it) => it.sessionFilePath ?? []);
    const report = runXreview(branch, step.issue, step.comment, sessions);
    if (report) {
      const fix = await sandbox.run({
        name: "xreview-fixer",
        maxIterations: 1,
        idleTimeoutSeconds: PHASE_IDLE_TIMEOUT_S,
        agent: sandcastle.claudeCode(MODEL),
        promptFile: "./.sandcastle/xreview-fix-prompt.md",
        // The report is untrusted text: defuse the prompt's shell-expansion syntax.
        promptArgs: { BRANCH: branch, REPORT: defuse(report) },
      });
      logUsage("xreview-fixer", fix);
    }
    openDraftPr(branch, step.issue, report ?? "xreview did not run (see the Sandcastle log); review this PR with xreview by hand.");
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
