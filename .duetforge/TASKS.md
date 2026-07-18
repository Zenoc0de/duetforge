# Tasks

## Ready

- [ ] Record the chosen GitHub owner and repository URL before publication.
- [ ] Test abort timing during preparation, lock acquisition, and executable
  discovery.
- [ ] Render `App` in a TUI regression test for post-run refresh failure.
- [ ] Test at the orchestrator level that worktree-copy failure leaves durable
  cleanup metadata.
- [ ] Test non-`ENOENT` project-state I/O failures such as `EACCES`.
- [ ] Decide and test whether nested run-record objects must reject unknown
  fields recursively.
- [ ] Investigate long silent Codex MCP calls and surface timeout progress more
  clearly in the TUI.

## In Progress

## Done

- [x] Add project-local reusable automations with create, list, inspect, run,
  replace, and remove operations.
- [x] Add TUI flows to save prepared goals and launch saved automations.
- [x] Copy automation state into isolated worktrees and preserve normal run
  locking, logging, cancellation, and recovery behavior.
- [x] Install the packed artifact into an empty prefix and smoke-test version,
  help, non-TTY handling, init idempotency, setup, doctor, workflows, status,
  dry-run, resume errors, and unsafe run ID rejection.
- [x] Reject blank goals from both live and dry-run workflow entry points.
- [x] Add process-level `SIGINT` and `SIGTERM` regressions that verify child
  settlement, lock ordering, and durable cancellation state.
- [x] Exercise packaged TUI navigation and real installed-Claude cancellation
  in PTYs.
- [x] Recover a real post-write Claude API failure in a fresh run without
  duplicating the completed write.
- [x] Complete a live installed Claude-to-Codex workflow with implementation,
  two independent review rounds, and corrections.
- [x] Review all 76 npm package entries and verify the executable mode.
- [x] Close Claude subprocess stdin explicitly and cover it with a regression
  that fails when child input remains open.
- [x] Pass focused regressions for already-aborted and mid-run cancellation,
  subprocess settlement ordering, run and worktree path validation, recovery
  containment, missing and corrupt state, and `finishRun` result preservation.
- [x] Pass type-check, 41 automated tests across 12 files, and the production
  build.
- [x] Choose the DuetForge name and Apache-2.0 license.
- [x] Build the terminal UI and scriptable CLI.
- [x] Add setup, doctor, init, run, resume, status, logs, and worktree commands.
- [x] Add five workflow contracts.
- [x] Add durable state, redaction, locking, recovery, and Git isolation.
- [x] Add automated tests and GitHub CI configuration.
- [x] Add open-source documentation and contribution guidance.
