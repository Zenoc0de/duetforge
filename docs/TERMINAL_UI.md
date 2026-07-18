# Terminal UI

Run `duetforge` without arguments in an interactive terminal.

## Navigation

- `Up` / `Down` or `j` / `k`: move through the menu
- `Enter`: select or start
- `Esc`: return to the previous screen
- `Tab`: toggle Git worktree isolation on the goal screen
- `Ctrl+C`: cancel an active run or exit an idle screen
- `q`: exit from the home or result screen

## Screens

### Home

Shows project initialization, connection health, available workflows, recovery,
system diagnostics, and recent runs.

### Goal

Collects one concrete outcome and shows the active isolation mode. When the
source checkout is dirty, it explains whether those changes will be visible or
excluded.

### Running

Displays a bounded live event stream. Tool calls, warnings, failures, and agent
updates use distinct terminal colors while preserving a stable layout.

### Result

Shows completion status, run ID, summary, errors, and isolated worktree details.
Full event history remains available through `duetforge logs`.

## Non-Interactive Environments

The TUI requires stdin and stdout TTYs. Scripts, CI jobs, and editor tasks
should use subcommands with `--json` where appropriate.
