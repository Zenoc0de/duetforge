# Tasks

## Ready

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

- [x] Record `Zenoc0de/duetforge` as the public repository and update source
  installation and package metadata.
- [x] Keep saved automation goals private by default and publish only
  sanitized automation examples.
- [x] Replace the compact terminal mark with a readable five-row ASCII
  wordmark that remains clear without color.
- [x] Capture paired Claude-to-Codex prompts and Codex-to-Claude responses as
  typed, redacted run events.
- [x] Add a live TUI conversation browser, activity toggle, and durable
  `conversation` / `transcript` command.
- [x] Keep unrelated tool calls out of the direct agent transcript.
- [x] Add private project-local reusable automations with create, list,
  inspect, run, replace, and remove operations.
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
- [x] Pass type-check, 44 automated tests across 12 files, and the production
  build.
- [x] Bound silent MCP tool calls to 10 minutes by default, preserve explicit
  Claude timeout overrides, and emit one-minute waiting notices.
- [x] Choose the DuetForge name and Apache-2.0 license.
- [x] Build the terminal UI and scriptable CLI.
- [x] Add setup, doctor, init, run, resume, status, logs, and worktree commands.
- [x] Add five workflow contracts.
- [x] Add durable state, redaction, locking, recovery, and Git isolation.
- [x] Add automated tests and GitHub CI configuration.
- [x] Add open-source documentation and contribution guidance.
