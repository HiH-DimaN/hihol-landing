# Coding Standards

This repo's standards live in `CLAUDE.md` (and `AGENTS.md` where present). Enforce them on the diff.

Also check the change against the domain docs described in `docs/agents/domain.md`: names follow `GLOSSARY.md`, and the change respects any ADR in `docs/adr/` for the area it touches.

## Tests

A test asserts observable behaviour through the code's interface: rendered output, built files, return values, responses. A test that reads a source file and matches its text proves nothing about behaviour; send it back to be rewritten against the behaviour it means to pin.

For each new test, name the break that turns it red: remove the behaviour it pins (empty the answers, drop the nav, delete the row) and the test must fail. A check that searches the whole page or file passes on any match elsewhere; scope it to the element it pins.
