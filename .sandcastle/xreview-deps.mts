import { lstatSync, readFileSync, readlinkSync, symlinkSync, unlinkSync } from "node:fs";
import { join } from "node:path";

function regular(path: string): string {
  if (!lstatSync(path).isFile()) throw new Error("not a regular file");
  return readFileSync(path, "utf8");
}

// A branch lock alone cannot establish what is actually installed. Limit reuse
// to ordinary npm registry installs with a matching hidden lock and versions.
// Do not install packages or run lifecycle scripts from a branch on the host.
function compatible(host: string, checkout: string): boolean {
  if (!lstatSync(join(host, "node_modules")).isDirectory()) return false;
  for (const root of [host, checkout]) {
    for (const file of ["npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock", "bun.lockb"]) {
      if (lstatSync(join(root, file), { throwIfNoEntry: false })) return false;
    }
  }
  const manifest = regular(join(host, "package.json"));
  const lock = regular(join(host, "package-lock.json"));
  if (manifest !== regular(join(checkout, "package.json")) || lock !== regular(join(checkout, "package-lock.json"))) return false;
  if (JSON.parse(manifest).workspaces) return false;
  const wanted = JSON.parse(lock).packages;
  const installed = JSON.parse(regular(join(host, "node_modules", ".package-lock.json"))).packages;
  if (!wanted?.[""] || !installed || !Object.keys(installed).length) return false;
  for (const key of Object.keys(wanted)) {
    if (key && !wanted[key].optional && !Object.hasOwn(installed, key)) return false;
  }
  for (const [key, pkg] of Object.entries(installed as Record<string, Record<string, unknown>>)) {
    const expected = wanted[key];
    if (!expected || !key.startsWith("node_modules/") || key.split("/").includes("..")) return false;
    if (pkg.link || expected.link || !pkg.version || !pkg.integrity ||
        pkg.version !== expected.version || pkg.integrity !== expected.integrity || pkg.resolved !== expected.resolved) return false;
    if (!lstatSync(join(host, key)).isDirectory()) return false;
    if (JSON.parse(regular(join(host, key, "package.json"))).version !== expected.version) return false;
  }
  return true;
}

export function linkReviewModules(host: string, checkout: string): () => void {
  const target = join(host, "node_modules");
  const link = join(checkout, "node_modules");
  const noop = () => {};
  try {
    if (lstatSync(link, { throwIfNoEntry: false })) return noop;
    if (!compatible(host, checkout)) {
      console.log("xreview: dependency mismatch; continuing without host node_modules");
      return noop;
    }
    symlinkSync(target, link, "dir");
  } catch {
    console.log("xreview: dependencies unavailable; continuing without host node_modules");
    return noop;
  }
  return () => {
    if (lstatSync(link, { throwIfNoEntry: false })?.isSymbolicLink() && readlinkSync(link) === target) unlinkSync(link);
  };
}
