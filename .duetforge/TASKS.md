# Tasks

## Ready

- [ ] Record the chosen GitHub owner and repository URL before publication.
- [ ] Add process-level tests for CLI SIGINT and SIGTERM handling.
- [ ] Test abort timing during preparation, lock acquisition, and executable
  discovery.
- [ ] Render `App` in a TUI regression test for post-run refresh failure.
- [ ] Test at the orchestrator level that worktree-copy failure leaves durable
  cleanup metadata.
- [ ] Test non-`ENOENT` project-state I/O failures such as `EACCES`.
- [ ] Decide and test whether nested run-record objects must reject unknown
  fields recursively.

## In Progress

## Done

- [x] Complete a live installed Claude-to-Codex workflow with implementation,
  two independent review rounds, and corrections.
- [x] Review all 76 npm package entries and verify the executable mode.
- [x] Close Claude subprocess stdin explicitly and cover it with a regression
  that fails when child input remains open.
- [x] Pass focused regressions for already-aborted and mid-run cancellation,
  subprocess settlement ordering, run and worktree path validation, recovery
  containment, missing and corrupt state, and `finishRun` result preservation.
- [x] Pass type-check, 30 automated tests, and the production build.
- [x] Choose the DuetForge name and Apache-2.0 license.
- [x] Build the terminal UI and scriptable CLI.
- [x] Add setup, doctor, init, run, resume, status, logs, and worktree commands.
- [x] Add five workflow contracts.
- [x] Add durable state, redaction, locking, recovery, and Git isolation.
- [x] Add automated tests and GitHub CI configuration.
- [x] Add open-source documentation and contribution guidance.
