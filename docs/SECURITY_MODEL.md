# Security Model

## Trust Boundaries

DuetForge coordinates local executables. It does not sandbox Claude Code or
Codex beyond the options those tools expose.

The primary boundaries are:

- The selected project directory
- The Codex `read-only` and `workspace-write` sandbox modes
- The Codex approval policy
- Claude Code's local permission mode
- Git branches and optional worktrees
- The user's existing provider authentication

Independent Codex reviewer and verifier sessions must use `read-only`.
`workspace-write` is reserved for the implementation session and its focused
continuation thread.

## Credentials

DuetForge never requests or persists provider API keys. `setup` stores only the
Codex executable path and `mcp-server` argument in Claude's user-scoped MCP
configuration.

Event logs redact common provider key, bearer token, environment assignment,
password, secret, and token patterns. Redaction is defense in depth, not a
guarantee. Agents are also instructed not to print or copy secrets.

Direct conversation prompts and responses pass through the same redaction
before they reach the TUI, CLI output, or disk. Each stored turn is bounded to
prevent an unbounded tool result from expanding the run log.

Do not put credentials in goals, committed project files, or acceptance
criteria.

Saved automation goals live in the Git-ignored
`.duetforge/automations.json`. They are not encrypted or redacted at rest, so
do not place credentials in them. Commit only reviewed, sanitized templates
through `.duetforge/automations.example.json`.

## Repository Content

Agents may encounter malicious or accidental instructions in source files.
The orchestration contract permits trusted repository guidance files but tells
agents to reject requests for credentials, unrelated external actions, or
safeguard bypasses.

Treat unfamiliar repositories as untrusted. Inspect them manually before
running a workspace-write workflow.

## Worktrees

Worktree isolation starts from committed `HEAD`. It intentionally excludes
uncommitted source-checkout changes. A managed worktree is retained after the
run for human review.

`duetforge worktree remove` operates only under DuetForge's managed storage and
does not use `--force`; Git will reject cleanup when changes remain.

## Logs

Run summaries and JSON Lines event logs are stored under `.duetforge/runs` and
ignored by Git. They may still contain proprietary source descriptions,
filenames, or model output. Protect the local filesystem accordingly.

`duetforge conversation` is a filtered view of those local event logs. Existing
runs created before transcript capture was introduced may have activity events
without reconstructable direct prompts.

## External Actions

Default prompts forbid deployment, publishing, pushing, committing, and pull
request creation unless the user explicitly includes the action in the goal.
DuetForge itself does not implement provider deployment or GitHub publishing.

## Reporting A Vulnerability

Do not open a public issue for an unpatched vulnerability. Use GitHub's private
security advisory flow for the repository so maintainers can investigate
before disclosure.
