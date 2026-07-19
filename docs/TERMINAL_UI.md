# Terminal UI

Run `duetforge` without arguments in an interactive terminal.

## Navigation

- `Up` / `Down` or `j` / `k`: move through the menu
- `Enter`: select or start
- `Esc`: return to the previous screen
- `Tab`: toggle Git worktree isolation on the goal screen
- `Tab`: switch between conversation and activity during a run
- `Up` / `Down` or `j` / `k`: browse captured conversation turns during a run
- `Ctrl+S`: save the current workflow, goal, and isolation as an automation
- `Ctrl+C`: cancel an active run or exit an idle screen
- `q`: exit from the home or result screen

## Screens

### Home

Shows project initialization, connection health, available workflows, saved
automations, recovery, system diagnostics, and recent runs.

### Goal

Collects one concrete outcome and shows the active isolation mode. When the
source checkout is dirty, it explains whether those changes will be visible or
excluded.

### Save Automation

Names the current workflow launch for repeated use. Saving does not start agent
work.

### Saved Automations

Lists project automations with their workflow, isolation mode, and goal.
`Enter` launches the selected automation through the normal workflow runner.

### Running

Opens on the direct live conversation. Claude-to-Codex prompts and
Codex-to-Claude responses show their direction, collaboration phase, and
redacted content. The view follows the newest turn; `Up` / `Down` browses
earlier turns.

`Tab` switches to the bounded activity feed for tool calls, warnings, failures,
and Claude status updates. Switching views does not affect the active agents.

### Result

Shows completion status, run ID, summary, errors, and isolated worktree details.
Full event history remains available through `duetforge logs`. The direct
agent transcript is available through `duetforge conversation [run-id]`.

## Non-Interactive Environments

The TUI requires stdin and stdout TTYs. Scripts, CI jobs, and editor tasks
should use subcommands with `--json` where appropriate.
