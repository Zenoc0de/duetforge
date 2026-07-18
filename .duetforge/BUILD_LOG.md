# Build Log

## 2026-07-18 - Product foundation

- Chose the name DuetForge and tagline "Two agents. One build."
- Chose TypeScript, Node.js 20+, Commander, Ink, React, Zod, Execa, and Vitest.
- Kept the core independent of the TUI so scripts and interactive use share one
  execution path.
- Defined Claude as lead/reviewer and Codex as inspector/implementer/tester.
- Split read-only inspection and workspace-write implementation into separate
  Codex sessions.
- Made recovery state-based because Codex reply threads belong to one live MCP
  server process.
- Added optional Git worktree isolation and non-forcing cleanup.
- Selected Apache-2.0 for the open-source license.

## Verification

- Dependency audit reported zero known vulnerabilities after installation.
- Strict TypeScript compilation passes.
- Sixteen automated tests pass across nine test files.
- Production build succeeds.
- npm package dry run contains 76 intended entries, is about 44 KB compressed,
  and marks the CLI executable.
