# Architecture

## System Shape

```text
Developer
   |
   v
DuetForge CLI / Ink TUI
   |
   +-- project config, saved automations, durable Markdown, run state
   +-- redacted activity logs and collaboration transcript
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

The Claude stream parser correlates each Codex MCP tool call with its tool
result. It emits explicit Claude-to-Codex and Codex-to-Claude conversation
events while keeping unrelated tools such as `ToolSearch` in the activity
feed.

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

Spawned Claude processes receive a 10-minute global MCP tool idle timeout when
the user has not configured one. During streamed silence, DuetForge records a
one-minute activity heartbeat so the CLI and TUI distinguish a long agent call
from a frozen interface. Users can override the guard through
`CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT`; Claude per-server timeouts take precedence.

## State Model

Each run has:

- A JSON summary in `.duetforge/runs/<run-id>.json`
- A JSON Lines event log in `.duetforge/runs/<run-id>.jsonl`
- A status entry in `.duetforge/state.json`
- Durable human-readable decisions in the tracked Markdown files

Conversation turns are typed events in the same protected JSON Lines log. This
keeps ordering exact and lets the TUI, live CLI output, `logs`, and
`conversation` commands use one source of truth.

Reusable launches are stored in the ignored
`.duetforge/automations.json`. Sanitized shareable templates may be committed
as `.duetforge/automations.example.json`. Saved launches resolve into the same
workflow runner as direct CLI and TUI launches.

Only one run may hold `.duetforge/run.lock`. Dead-process locks are cleared on
the next run.

## Git Isolation

`--worktree` creates a branch under `duetforge/` and a checkout beneath
`~/.duetforge/worktrees`. The worktree starts from committed `HEAD`, so
uncommitted changes in the source checkout are deliberately excluded.

DuetForge copies its durable project state, including private local
automations, into the isolated checkout. Ignore rules keep that automation
state untracked. The worktree remains after the run so a human can inspect,
test, commit, merge, or discard it. Cleanup never uses Git's force option.
