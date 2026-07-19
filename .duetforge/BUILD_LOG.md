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

## 2026-07-18 - Independent packaged-product QA

- Packed version `0.1.0` and installed the tarball into an empty temporary npm
  prefix, avoiding the repository and global development link.
- Verified version, help, non-TTY behavior, initialization and repeated
  initialization, setup idempotency, doctor, all five workflow definitions,
  status, dry-run output, missing recovery, unknown workflows, and unsafe run
  ID rejection.
- Found that a whitespace-only goal was accepted by `--dry-run` even though a
  live run rejected it. Moved validation into shared workflow preparation and
  added a focused regression.
- Added process-level `SIGINT` and `SIGTERM` tests. Both launch the actual CLI,
  wait for a child Claude process, deliver the OS signal, and verify that the
  child observes the lock before exit, the lock is then removed, and the run
  record is cancelled.
- Exercised the packed TUI in real PTYs: readiness refresh, menu navigation,
  goal editing, back navigation, doctor rendering, exit, and cancellation of
  an installed-Claude session.
- Confirmed no post-fix run log contains the former empty-stdin warning.

### Live recovery verification

- A packed-install run `2026-07-18T13-31-52-143Z-cb605953` completed its
  requested write but lost the final Claude API response and was correctly
  recorded as failed.
- `duetforge resume` created fresh run
  `2026-07-18T14-37-27-688Z-b4abc790`. Claude and separate Codex sessions
  detected the existing write, preserved it exactly once, independently
  verified it, and completed the recovery.
- The first run also exposed a long silent Codex MCP call before Claude
  recovered with a smaller probe. Better timeout progress remains an open task.

### Verification

- `npm run check` passes: strict typecheck, 33 tests across 10 test files, and
  the production build.
- Final package dry run reports 76 entries, 48,008 bytes compressed, 201,497
  bytes unpacked, and CLI mode `0755`.
- The recovered marker occurs exactly once and no run lock remains.
- No repository, commit, push, publication, deployment, or unrelated external
  action was performed by the temporary fixture runs.

## 2026-07-18 - Terminal logo

- Added a compact three-row ASCII wordmark to the TUI header.
- Colored `DUET` cyan and `FORGE` magenta while retaining the plain product
  name, version, tagline, and project path for readability.
- Kept the wordmark 35 columns wide so it fits common narrow terminals.

## 2026-07-18 - Reusable automations

- Added validated, atomic `.duetforge/automations.json` storage with safe IDs,
  explicit replacement, migration-safe missing-file behavior, and worktree
  copying.
- Added `automation add`, `list`, `show`, `run`, and `remove` commands plus the
  `automate` alias and JSON output.
- Added TUI creation through `Ctrl+S` and a Saved automations browser that runs
  through the standard guarded workflow path.
- Kept execution manually triggered; no unattended agent schedule is created.
- Added project-local Release Check and Test Sweep automations for repeated
  DuetForge maintenance.

### Verification

- `npm run check` passes: strict typecheck, 41 tests across 12 test files, and
  the production build.
- Core tests cover save, list, read, replacement, removal, old-project
  migration, corrupt state, unsafe IDs, and blank goals.
- Integration tests execute `automation add`, the `automate` alias,
  `automation run` through a fake Claude child, and `automation remove`.
- Real PTY verification covers goal entry, `Ctrl+S`, naming, immediate list
  refresh, browsing, and the saved workflow details.
- The actual tarball installs into an empty prefix and creates and reads
  automations through the packaged binary.
- Final package inspection reports 80 entries, 54,266 bytes compressed,
  241,596 bytes unpacked, and CLI mode `0755`.
- `npm audit --audit-level=high` reports zero vulnerabilities.

## 2026-07-18 - Live Claude and Codex transcript

- Correlated Codex MCP tool-use IDs with their matching tool results so direct
  prompts and replies retain their order and direction.
- Added typed `conversation` run events for Claude-to-Codex requests and
  Codex-to-Claude responses. Unrelated tools such as `ToolSearch` remain in the
  activity feed.
- Preserved readable line breaks, redacted common secret forms before display
  or persistence, and bounded each stored turn.
- Made the TUI open on the latest live conversation turn, with Up/Down turn
  browsing and a Tab-switched activity view.
- Added `conversation` with the `transcript` alias for reading a saved run
  transcript. Scripted runs print conversation turns live unless quiet or JSON
  output is selected.

### Verification

- `npm run check` passes: strict typecheck, 44 tests across 12 files, and the
  production build.
- Parser tests cover paired prompts and replies, role direction, phase labels,
  thread metadata, non-Codex tool filtering, and redaction on both sides.
- Orchestrator, CLI, and Ink tests cover durable transcript persistence, the
  transcript command, live conversation rendering, turn selection, and the
  separate activity view.
- A real PTY run showed the Claude request immediately, advanced to the Codex
  response when it arrived, and completed normally.
- The final tarball installed into an empty npm prefix. Its binary completed a
  fake streamed run and read the saved transcript through the `transcript`
  alias.
- Final package inspection reports 80 entries, 58,498 bytes compressed,
  262,901 bytes unpacked, and CLI mode `0755`.
- `npm audit --audit-level=high` reports zero vulnerabilities, and
  `git diff --check` passes.

## 2026-07-18 - Readable terminal wordmark

- Replaced the cramped three-row abbreviation with a five-row block wordmark
  where every letter in `DUET FORGE` has a distinct silhouette.
- Retained cyan for `DUET`, magenta for `FORGE`, and the literal product name
  beneath the mark.
- Added a three-column word gap so the identity remains readable when color is
  unavailable.
- Kept the full wordmark to 62 columns for comfortable use in an 80-column
  terminal.

### Verification

- The focused Ink rendering suite passes and asserts both word shapes and the
  monochrome word gap.
- A real PTY render confirms the complete wordmark fits without wrapping or
  overlapping the product metadata.

## 2026-07-18 - MCP idle timeout guard

- A live recovery verification exposed a silent `codex-reply` call that waited
  2,795 seconds before Claude Code aborted it. Claude recovered by opening a
  fresh, bounded verification session, but the default delay was too long for
  an interactive development workflow.
- Spawned Claude processes now default
  `CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT` to 600,000 milliseconds while preserving
  any explicit user value, including `0`.
- Runs emit the effective timeout policy once and add one-minute waiting events
  whenever neither Claude stdout nor stderr has streamed new activity.
- The monitor checks silence every five seconds so output arriving near a
  minute boundary cannot postpone the first notice until the second minute.
- Added regressions for timeout environment construction, explicit overrides,
  the guard event, and state-based recovery prompt instructions.
- Serialized test-file execution because the integration suite launches real
  Node, Git, and TSX subprocesses. Explicit subprocess deadlines remain in
  place, while unrelated test files no longer compete for process startup on a
  loaded developer machine or CI runner.
- Live transcripts showed that Claude gave some additional independent review
  sessions `workspace-write` even though their prompts said read-only. No
  reviewer edited files, but the orchestration prompt now explicitly requires
  `read-only` plus the configured approval policy for every extra reviewer or
  verifier session. A workflow-prompt regression preserves that rule.

## 2026-07-19 - Public repository preparation

- Chose `Zenoc0de/duetforge` as the public GitHub repository.
- Made `.duetforge/automations.json` private and Git-ignored by default because
  saved goals can contain user or project context.
- Added `.duetforge/automations.example.json` for reviewed, sanitized templates
  that are safe to share.
- Preserved private automation copying into managed worktrees while retaining
  the ignore rule there.
- Sanitized machine-specific paths from the release qualification report and
  added public repository metadata.

### Verification

- `npm run check` passes: strict typecheck, 47 tests across 13 files, and the
  production build.
- The same 47 tests pass under Node.js 20.20.2.
- Source and installed-package audits report zero vulnerabilities.
- The actual tarball installs into an empty prefix, initializes all nine files
  idempotently, keeps saved automation state ignored, and passes `doctor`.
- Package inspection reports 80 entries, 60,783 bytes compressed, 272,922
  bytes unpacked, and CLI mode `0755`.
