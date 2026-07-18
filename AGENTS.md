# DuetForge Contributor Guidance

## Commands

- Install: `npm install`
- Develop: `npm run dev -- --help`
- Type-check: `npm run typecheck`
- Test: `npm test`
- Build: `npm run build`
- Full verification: `npm run check`

## Architecture

- Keep provider and process logic in `src/core`.
- Keep workflow outcomes and prompt contracts in `src/workflows`.
- Keep Ink rendering and keyboard behavior in `src/tui`.
- Keep `src/cli.tsx` as a thin command adapter.
- Do not create a second orchestration path for the TUI.

## Behavioral Contracts

- `codex-reply` is valid only within one active MCP server process.
- Recovery starts fresh agent sessions from durable state.
- Never store or print credentials.
- Preserve unrelated uncommitted work.
- Worktree cleanup must never force-delete changes.
- Machine-readable command output must remain valid JSON.
- A run is successful only after a successful final Claude result event.

## Editing

- Use strict TypeScript and explicit domain types.
- Prefer standard Node APIs and existing dependencies.
- Add tests for public commands, safety boundaries, and parsing behavior.
- Keep terminal output compact and readable at 80 columns.
- Update README and docs when behavior changes.
