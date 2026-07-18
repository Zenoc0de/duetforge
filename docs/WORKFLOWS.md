# Workflow Contracts

Every workflow follows the same high-level contract:

1. Codex inspects in a read-only session.
2. Claude reviews the evidence and writes a narrow specification.
3. A new Codex session implements with workspace-write access.
4. `codex-reply` handles tests, failures, and corrections in that session.
5. Claude performs the final acceptance review.

## New Application

Use for a new local application or service. It prioritizes one complete user
journey, conservative stack choices, setup documentation, and runnable tests.

## Web Application

Use for browser-facing work. It requires responsive behavior, keyboard access,
loading/empty/error/success states, real-browser verification, and design-system
consistency.

## Test Suite

Use to increase regression confidence. It begins with a risk map, matches
existing test patterns, and asks for failure-sensitivity evidence instead of
coverage padding.

## Bug Fix

Use for reproducible defects. The workflow requires a root-cause explanation,
a narrow fix, a regression test, and the nearest broader verification suite.

## Review and Refactor

Use for evidence-led maintenance. Findings lead, correctness and security take
priority, and refactoring is limited to demonstrated complexity or duplication.

## Adding A Workflow

Add a definition to `src/workflows/catalog.ts` and tests that establish:

- A unique stable ID
- A concrete outcome
- Five or more ordered phases
- Domain-specific quality constraints
- Prompt compatibility with the shared safety contract

Avoid creating workflow-specific process runners. The catalog and prompt
builder are the intended extension points.
