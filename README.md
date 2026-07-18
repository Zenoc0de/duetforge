# DuetForge

**Two agents. One build.**

DuetForge is a terminal-first development orchestrator. It gives Claude Code
the lead role for specification, architecture, coordination, and review, then
delegates repository inspection, implementation, testing, and scoped
refactoring to Codex through MCP.

DuetForge is local-first. It uses the Claude Code and Codex installations
already authenticated on your machine, stores durable project state in the
repository, and does not collect telemetry.

> [!IMPORTANT]
> DuetForge is an independent open-source project. It is not affiliated with,
> endorsed by, or sponsored by Anthropic or OpenAI. Claude Code and Codex are
> separate products with their own terms and account requirements.

## What It Provides

- An interactive terminal UI for starting and monitoring workflows.
- One-command Claude-to-Codex MCP setup and diagnostics.
- Focused workflows for applications, web apps, tests, bug fixes, and
  review/refactoring.
- Durable briefs, tasks, acceptance criteria, build logs, and run records.
- Secret-redacted event logs and one-run-at-a-time project locking.
- Crash recovery that starts fresh agent sessions from durable state.
- Optional Git worktree isolation on a dedicated branch.
- Named automations for safely repeating project workflows.
- Scriptable commands and JSON output for automation.

## Requirements

- Node.js 20 or newer
- Git
- Claude Code, installed and authenticated
- Codex CLI or the Codex binary bundled with the ChatGPT desktop app

Users authenticate directly with the provider CLIs. DuetForge does not ask for,
copy, or store API keys.

## Install From Source

Until the first npm publication:

```bash
git clone <repository-url>
cd duetforge
npm install
npm run build
npm link
```

After publication:

```bash
npm install --global duetforge
```

## Quick Start

Configure and verify the local bridge:

```bash
duetforge setup
duetforge doctor
```

Initialize a project:

```bash
cd /path/to/your/project
duetforge init
```

Open the terminal UI:

```bash
duetforge
```

Choose a workflow, enter a concrete goal, and press `Tab` if you want the run
isolated in a Git worktree.

## Scripted Use

List the built-in workflows:

```bash
duetforge workflows
```

Run a bug-fix workflow in the current checkout:

```bash
duetforge run bug-fix \
  --goal "Reproduce and fix duplicate invoice creation"
```

Run in an isolated branch and worktree:

```bash
duetforge run web-app \
  --goal "Build the authenticated settings workflow" \
  --worktree
```

Inspect state and logs:

```bash
duetforge status
duetforge logs
duetforge worktree list
```

Recover the latest interrupted run:

```bash
duetforge resume
```

Recovery intentionally starts a new Claude process and new Codex sessions.
Durable `.duetforge` files provide continuity; old MCP thread IDs are never
reused after the server process ends.

## Reusable Automations

Save a workflow once and run it again without retyping the goal:

```bash
duetforge automation add "Regression Sweep" \
  --workflow test-suite \
  --goal "Map current risk and add the highest-value missing regression tests" \
  --worktree

duetforge automation run regression-sweep
```

In the TUI, prepare a workflow goal and press `Ctrl+S` to save it. Open
**Saved automations** from the home screen to run it later.

Automations are explicit manual launches, not background schedules. See
[docs/AUTOMATIONS.md](docs/AUTOMATIONS.md) for management commands and storage
details.

## Commands

| Command | Purpose |
| --- | --- |
| `duetforge` | Open the interactive terminal UI |
| `duetforge setup` | Configure the user-scoped Codex MCP server in Claude |
| `duetforge doctor` | Check Node, Git, Claude, Codex, MCP, and project state |
| `duetforge init [path]` | Create durable project state |
| `duetforge workflows` | List available workflows |
| `duetforge run <workflow>` | Execute a coordinated agent run |
| `duetforge automation add <name>` | Save a reusable workflow and goal |
| `duetforge automation list` | List saved automations |
| `duetforge automation show <id>` | Inspect one saved automation |
| `duetforge automation run <id>` | Run a saved automation |
| `duetforge automation remove <id>` | Remove a saved automation |
| `duetforge resume` | Recover the latest incomplete run |
| `duetforge status` | Show initialization and recent runs |
| `duetforge logs [run-id]` | Read a redacted run event log |
| `duetforge worktree list` | List project Git worktrees |
| `duetforge worktree remove <run-id>` | Remove a clean managed worktree |

Most read commands accept `--json`. Use `duetforge <command> --help` for exact
options.

## Durable Project State

`duetforge init` creates:

```text
.duetforge/
├── config.json
├── automations.json
├── PROJECT_BRIEF.md
├── TASKS.md
├── ACCEPTANCE_CRITERIA.md
├── BUILD_LOG.md
└── runs/                 # ignored by Git
```

The Markdown files are designed to be reviewed and committed. Runtime logs,
locks, and temporary data stay untracked.

## Safety Defaults

- Inspection begins in a read-only Codex session.
- Implementation uses a separate workspace-write Codex session.
- Codex continuation calls stay inside one active Claude process.
- Provider escalation is disabled by the default `never` approval policy.
- Concurrent DuetForge runs in the same project are blocked.
- Existing uncommitted changes must be preserved.
- Publishing, deployment, pushing, committing, and pull-request creation are
  excluded unless the user explicitly includes them in the goal.
- Common API keys, tokens, and password fields are redacted from event logs.
- Managed worktree cleanup refuses to remove a dirty worktree.

See [docs/SECURITY_MODEL.md](docs/SECURITY_MODEL.md) for boundaries and known
limitations.

## Development

```bash
npm install
npm run dev -- --help
npm run check
```

The test suite covers project initialization, workflow contracts, redaction,
stream parsing, run locks, setup idempotency, Git worktrees, the orchestrator,
saved automations, and TUI rendering.

## Project Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Workflow contracts](docs/WORKFLOWS.md)
- [Automations](docs/AUTOMATIONS.md)
- [Terminal UI](docs/TERMINAL_UI.md)
- [Security model](docs/SECURITY_MODEL.md)
- [Roadmap](ROADMAP.md)
- [Contributing](CONTRIBUTING.md)

## License

Licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE).
