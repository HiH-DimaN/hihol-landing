# Coding Standards

This repo's standards live in `CLAUDE.md` (and `AGENTS.md` where present). Enforce them on the diff.

Also check the change against the domain docs described in `docs/agents/domain.md`: names follow `GLOSSARY.md`, and the change respects any ADR in `docs/adr/` for the area it touches.

## Tests

A test asserts observable behaviour through the code's interface: rendered output, built files, return values, responses. A test that reads a source file and matches its text proves nothing about behaviour; send it back to be rewritten against the behaviour it means to pin.

For each new test, name the break that turns it red: remove the behaviour it pins (empty the answers, drop the nav, delete the row) and the test must fail. A check that searches the whole page or file passes on any match elsewhere; scope it to the element it pins.

## UI changes

A change to what a page shows (layout, styles, components, copy that can wrap) is verified in a real browser, not by reading markup: open the built or running page with Playwright (Chromium works on this machine and in CI) at a phone width (360px) and a desktop width, check there is no horizontal overflow and no console error, and look at the screenshot. Where the repo has browser checks, they pass; a new page or component gets one. The PR says which widths were checked. "Looks right in the code" is not evidence.
