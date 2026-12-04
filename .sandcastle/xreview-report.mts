// Find the report path in xreview.sh's stdout. The script prints the path on its own line, but other lines
// may follow it (a triage reminder was added after it on 2026-12-03, and every run since lost its review),
// so take the last line that names an existing Markdown file, not simply the last line.
export function reportPathFrom(stdout: string, exists: (path: string) => boolean): string | null {
  const lines = stdout.split("\n").map((l) => l.trim());
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].endsWith(".md") && exists(lines[i])) return lines[i];
  }
  return null;
}
