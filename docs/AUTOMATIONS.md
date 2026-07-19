# Automations

DuetForge automations are named, reusable workflow launches. Each automation
stores a workflow, a concrete goal, and whether execution should use a fresh
Git worktree.

Automations are manually triggered. DuetForge does not schedule background
agent runs, so every execution remains an explicit terminal action.

## Terminal UI

1. Choose a workflow and enter its goal.
2. Press `Ctrl+S` instead of starting the run.
3. Name the automation and press `Enter`.
4. Open **Saved automations** from the home screen.
5. Select an automation and press `Enter` to run it.

The saved automation uses the same locking, redaction, cancellation, worktree,
logging, and recovery paths as a normal workflow.

## CLI

Save a web application workflow:

```bash
duetforge automation add "Web App Sprint" \
  --workflow web-app \
  --goal "Build the next complete responsive and accessible user journey" \
  --worktree
```

List and inspect saved automations:

```bash
duetforge automation list
duetforge automation show web-app-sprint
```

Run it repeatedly:

```bash
duetforge automation run web-app-sprint
```

Replace or remove it:

```bash
duetforge automation add "Web App Sprint" \
  --workflow web-app \
  --goal "Build and browser-test the next authenticated user journey" \
  --worktree \
  --replace

duetforge automation remove web-app-sprint
```

`duetforge automate` is an alias for `duetforge automation`. Management
commands support `--json`, and `automation run` supports `--json` and `--quiet`.

## Storage

Saved automations live in `.duetforge/automations.json`. The file is ignored by
Git because workflow goals can contain private project context.

`duetforge init` also creates a tracked
`.duetforge/automations.example.json`. Teams can place reviewed, sanitized
templates there and copy selected entries into their local automation file.
DuetForge never loads the example file automatically.

Projects initialized before this privacy default may still track
`.duetforge/automations.json`. After reviewing its contents, stop tracking it
while retaining the local file:

```bash
git rm --cached .duetforge/automations.json
```

DuetForge treats a missing local automation file as an empty collection and
creates it on the first save.

Automation IDs are stable lowercase slugs generated from names. Adding a name
whose ID already exists fails unless `--replace` is explicit.
