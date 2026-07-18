# Roadmap

## 0.1 - Local Foundation

- Terminal UI and scriptable CLI
- MCP setup and doctor
- Five built-in workflows
- Durable project state and redacted logs
- Run locking and restart recovery
- Optional Git worktree isolation
- Reusable project automations
- Automated tests and CI

## 0.2 - Extensibility

- User-defined workflow files with schema validation
- Configurable role and provider adapters
- Prompt preview and policy linting in the TUI
- Run cost and duration budgets where provider CLIs expose them
- Windows integration coverage

## 0.3 - Team Workflows

- Shareable workflow packs
- Signed run manifests
- Pull-request handoff without automatic publication
- Evaluation fixtures for workflow quality
- Policy hooks for organization-specific checks

## Non-Goals

- Hosting or proxying model traffic
- Storing provider credentials
- Replacing Git, CI, or code review
- Hiding which agent made a decision or change
