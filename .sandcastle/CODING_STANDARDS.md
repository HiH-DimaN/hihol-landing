# Coding Standards

This repo's standards live in `CLAUDE.md` (and `AGENTS.md` where present). Enforce them on the diff.

Also check the change against the domain docs described in `docs/agents/domain.md`: names follow `GLOSSARY.md`, and the change respects any ADR in `docs/adr/` for the area it touches.

## Tests

A test asserts observable behaviour through the code's interface: rendered output, built files, return values, responses. A test that reads a source file and matches its text proves nothing about behaviour; send it back to be rewritten against the behaviour it means to pin.

For each new test, name the break that turns it red: remove the behaviour it pins (empty the answers, drop the nav, delete the row) and the test must fail. A check that searches the whole page or file passes on any match elsewhere; scope it to the element it pins.

## UI changes

A change to what a page shows (layout, styles, components, copy that can wrap) is verified in a real browser, not by reading markup: open the built or running page with Playwright (Chromium works on this machine and in CI) at a phone width (360px) and a desktop width, check there is no horizontal overflow and no console error, and look at the screenshot. Where the repo has browser checks, they pass; a new page or component gets one. The PR says which widths were checked. "Looks right in the code" is not evidence.

## Comments

A comment says why, where the code cannot: a constraint from outside the code, a non-obvious decision, a link to the issue behind it. It does not narrate what the next line does, and it is not a note from the session that wrote it. A comment that explains a workaround is a flag: fix the cause instead, or leave the workaround with a link to an open issue for it.

## One-way doors

A change that is hard to undo (a data or schema migration, a call to an external service that sends or charges something, auth, permissions or secrets) is a one-way door. Keep it in its own commit with no unrelated changes, and open its commit message body with a line `One-way door: <what cannot be undone>` (Sandcastle copies the message into the PR body), so a human reviews it in person. Everything else is a two-way door: it can be reverted, and the automated reviews cover it.
