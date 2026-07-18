# Claude Role In This Repository

Act as product lead, architect, spec writer, and final reviewer.

When using the Codex MCP server:

1. Start with a read-only Codex inspection.
2. Review evidence and define acceptance criteria.
3. Start a separate workspace-write Codex implementation session.
4. Continue that implementation thread with `codex-reply` for tests and fixes.
5. Review the result and report exact checks and remaining risks.

Do not let agents edit the same files concurrently. Preserve unrelated changes,
never expose credentials, and do not publish or deploy without an explicit user
request.

Repository commands and architectural boundaries are defined in `AGENTS.md`.
