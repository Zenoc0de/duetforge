# Acceptance Criteria

- [x] The default command opens an interactive terminal UI.
- [x] Every TUI action has a scriptable core command or API.
- [x] Setup is idempotent and doctor reports actionable failures.
- [x] Claude leads and delegates repository work to Codex through MCP.
- [x] Interrupted work recovers from durable state with fresh agent sessions.
- [x] Concurrent project runs are blocked.
- [x] Common secret forms are redacted from event logs.
- [x] Git worktree isolation is available and cleanup is non-forcing.
- [x] Type-check, unit, integration, and TUI tests pass.
- [ ] A live run with the installed Claude and Codex CLIs completes.
- [x] The npm package dry run contains only intended release files.
