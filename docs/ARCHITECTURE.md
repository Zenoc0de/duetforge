# Architecture

## System Shape

```text
Developer
   |
   v
DuetForge CLI / Ink TUI
   |
   +-- project config, saved automations, durable Markdown, run state
   +-- redacted logs
   |
   v
Claude Code process
   |
   +-- Codex read-only inspection session
   |
   +-- Codex workspace-write implementation session
           |
           +-- codex-reply for tests, corrections, and focused review
```

DuetForge is an orchestrator, not a model gateway. It launches the locally
installed Claude Code CLI, which owns the stdio MCP server process for Codex.
Provider authentication and model selection remain with those tools.

## Packages

### `src/core`

Owns local state, executable discovery, setup diagnostics, event parsing,
secret redaction, run locking, Git isolation, and process execution. Core
modules do not depend on React or Ink.

### `src/workflows`

Contains the workflow catalog and deterministic orchestration prompt builder.
Workflow definitions describe outcomes, phases, and domain-specific quality
rules. The prompt builder owns agent roles and handoff contracts.

### `src/tui`

Provides the interactive Ink interface. It calls the same core functions used
by scripted commands; it does not implement a second orchestration path.

### `src/cli.tsx`

Defines the executable command surface through Commander. No-argument
invocation starts the TUI. Subcommands support scripts and CI.

## Process Lifetime

`codex-reply` can continue a Codex thread only while the same Codex MCP server
process remains alive. DuetForge therefore performs inspection, implementation,
testing, correction, and review inside one Claude invocation.

When a run is interrupted, `duetforge resume` creates fresh agent sessions.
Continuity comes from Git and `.duetforge` files, not an expired thread ID.

## State Model

Each run has:

- A JSON summary in `.duetforge/runs/<run-id>.json`
- A JSON Lines event log in `.duetforge/runs/<run-id>.jsonl`
- A status entry in `.duetforge/state.json`
- Durable human-readable decisions in the tracked Markdown files

Reusable launches are stored in tracked `.duetforge/automations.json`. They
resolve into the same workflow runner as direct CLI and TUI launches.

Only one run may hold `.duetforge/run.lock`. Dead-process locks are cleared on
the next run.

## Git Isolation

`--worktree` creates a branch under `duetforge/` and a checkout beneath
`~/.duetforge/worktrees`. The worktree starts from committed `HEAD`, so
uncommitted changes in the source checkout are deliberately excluded.

DuetForge copies its durable project state into the isolated checkout. The
worktree remains after the run so a human can inspect, test, commit, merge, or
discard it. Cleanup never uses Git's force option.
