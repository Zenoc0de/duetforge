# Acceptance Criteria

- [x] The default command opens an interactive terminal UI.
- [x] The terminal UI presents a readable branded ASCII wordmark that fits an
  80-column terminal.
- [x] Every TUI action has a scriptable core command or API.
- [x] Reusable automations can be saved and run from both the CLI and TUI.
- [x] Automation storage is validated, atomic, and compatible with old projects.
- [x] Saved automation goals are ignored by Git and only sanitized examples
  are intended for publication.
- [x] Setup is idempotent and doctor reports actionable failures.
- [x] Claude leads and delegates repository work to Codex through MCP.
- [x] The workflow contract explicitly keeps additional reviewer sessions
  read-only.
- [x] Direct Claude and Codex turns are visible live and saved as a redacted
  transcript.
- [x] Non-Codex tool results are excluded from the agent conversation.
- [x] Interrupted work recovers from durable state with fresh agent sessions.
- [x] Concurrent project runs are blocked.
- [x] Cancellation settles the subprocess and finalizes state before unlocking.
- [x] CLI `SIGINT` and `SIGTERM` settle the child before releasing the lock.
- [x] Failed event delivery cannot leave a subprocess running past the lock.
- [x] Run paths and recovery execution roots are validated before use.
- [x] A clone without runtime `state.json` operates as empty project state.
- [x] TUI async failures surface without replacing a completed run result.
- [x] Common secret forms are redacted from event logs.
- [x] Git worktree isolation is available and cleanup is non-forcing.
- [x] Type-check, unit, integration, and TUI tests pass.
- [x] A live run with the installed Claude and Codex CLIs completes.
- [x] A failed post-write agent response recovers idempotently in a fresh run.
- [x] Silent MCP calls have a bounded default and visible activity notices.
- [x] The packed artifact installs and passes the scriptable CLI smoke matrix.
- [x] The npm package dry run contains 80 reviewed release files.
