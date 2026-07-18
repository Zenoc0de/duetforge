# Build Log

## 2026-07-18 - Product foundation

- Chose the name DuetForge and tagline "Two agents. One build."
- Chose TypeScript, Node.js 20+, Commander, Ink, React, Zod, Execa, and Vitest.
- Kept the core independent of the TUI so scripts and interactive use share one
  execution path.
- Defined Claude as lead/reviewer and Codex as inspector/implementer/tester.
- Split read-only inspection and workspace-write implementation into separate
  Codex sessions.
- Made recovery state-based because Codex reply threads belong to one live MCP
  server process.
- Added optional Git worktree isolation and non-forcing cleanup.
- Selected Apache-2.0 for the open-source license.

## Verification

- A dependency audit previously reported zero known vulnerabilities after
  installation; it was not re-verified during these safety-review sessions.
- Strict TypeScript compilation passes.
- Twenty-nine automated tests pass across nine test files.
- Production build succeeds.
- npm package dry run reproduced 76 entries and a 48.0 kB compressed size.
  Human review of whether every entry is intended remains open.

## 2026-07-18 - Release-blocking safety review

- Made cancellation observable from workflow entry through subprocess
  settlement, with CLI signal handling and guaranteed listener cleanup.
- Required failed or cancelled subprocesses to settle before final run state is
  written and the project lock is released.
- Added run ID and run-record validation for state paths plus realpath-based
  recovery root containment.
- Treated an absent ignored `state.json` as empty recoverable runtime state
  while preserving explicit errors for corrupt state.
- Routed TUI promise failures to notices, preserved completed results when a
  refresh fails, and aborted an in-flight run during cleanup.
- Could not inspect Claude CLI flags because `claude` was not available on
  `PATH`; orchestration flags were intentionally unchanged.

### Verification

- `npm run typecheck` passes.
- `npm test` passes: 29 tests across 9 test files.
- `npm run build` passes.
- No live Claude-to-Codex run was performed.

## 2026-07-18 - Adversarial safety follow-up

- An independent review found that the first pass overclaimed complete run-path
  validation: the Git worktree boundary still accepted a raw run ID.
- Added run ID validation before worktree path construction. The repository
  name was already derived from a realpath basename and sanitized.
- Made the orchestrator persist worktree cleanup metadata as soon as Git
  creates the worktree, before cancellation checks or state copying can fail.
- Limited missing-state recovery to `ENOENT`; unreadable state now propagates
  its I/O error, while invalid JSON or schema data reports corrupt state.
- Made run-record validation strict and required the stored ID to match the
  requested record ID.
- Replaced the subprocess signal-delivery assertion with a settlement-order
  assertion. Temporarily removing the settlement await made the test fail with
  `lock-released` before `child-exited`; restoring it made the test pass.

### Verification

- `npm run typecheck` passes.
- `npm test` passes: 29 tests across 9 test files.
- `npm run build` passes.
- `npm pack --dry-run` passes with a temporary writable npm cache: 76 entries,
  48.0 kB compressed, and 201.6 kB unpacked. Package-content intent still
  requires human review.

## 2026-07-18 - Live self-hosted release verification

- Ran DuetForge's `review-refactor` workflow with the installed Claude Code and
  Codex CLIs in an isolated Git worktree.
- Claude led an initial Codex inspection, a separate implementation session,
  two independent adversarial review rounds, and corrections through
  `codex-reply`.
- Merged the reviewed lifecycle and recovery hardening onto `main`.
- Closed Claude subprocess stdin explicitly after the live run exposed a
  three-second empty-input warning, then added a regression whose fake child
  fails if stdin remains open.
- Manually reviewed all 76 package entries. They are limited to the license,
  notice, README, package metadata, and compiled runtime files.
- No repository was created, pushed, published, or deployed.

### Verification

- `npm run check` passes: strict typecheck, 30 tests across 9 test files, and
  the production build.
- `npm audit --audit-level=high` reports zero vulnerabilities.
- `npm pack --dry-run --json` reports 76 entries, 47,995 bytes compressed,
  201,485 bytes unpacked, and executable mode `0755` for `dist/cli.js`.
- The installed-agent workflow completed with run ID
  `2026-07-18T10-20-25-865Z-9fa04a63`.
