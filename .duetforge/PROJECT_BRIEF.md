# Project Brief

## Problem

Developers can connect coding agents, but they still have to invent the roles,
handoffs, safeguards, recovery behavior, and verification process for every
project. Conversational context is also fragile across CLI and MCP restarts.

## Users

Developers and small teams who already use Claude Code and Codex locally and
want a repeatable, inspectable software delivery workflow.

## Outcome

A terminal-first open-source tool that configures the local MCP bridge, gives
each agent a focused role, persists important state in the repository, and
runs scoped workflows with clear verification.

## Constraints

- Local-first; no hosted model gateway or credential storage.
- Terminal UI plus scriptable commands and JSON output.
- Node.js 20 or newer on macOS and Linux for the first release.
- Read-only inspection before workspace-write implementation.
- Preserve unrelated work and never force-delete dirty worktrees.
- Recovery must not depend on expired MCP thread IDs.
- Independent branding with no implied provider endorsement.
