# DuetForge Release Qualification Report

Date: 2026-07-19

## Executive Verdict

PASS after corrective work.

The source tree, npm artifact, terminal UI, scriptable CLI, durable state,
Claude-to-Codex transcript, cancellation, recovery, worktree isolation, and two
real agent workflows were exercised. All final release gates pass.

At qualification time, nothing had been pushed, published, or deployed.

## Final Artifact

- Package: `duetforge@0.1.0`
- Tarball:
  `<temporary-qa-directory>/duetforge-0.1.0.tgz`
- Clean install:
  `<temporary-qa-directory>/install-final3`
- Entries: 80
- Compressed size: 60,783 bytes
- Unpacked size: 272,922 bytes
- CLI mode: `0755`
- SHA-1: `6c4a9bfde7a8c23da6d9a02a6244c13fcbfb67d4`
- SHA-512 integrity:
  `sha512-pWWJRKWfLC2k4lQykEqY4heNx86uerPVEAoCHEPBKKxspHlP/O5T0cXRByIlx3AqhlTx2T+Ls6ZBnW8Bor/WwQ==`

## Environment

- macOS 26.2, build 25C56, arm64
- Node.js 25.2.1
- Minimum-line verification: Node.js 20.20.2
- npm 11.6.2
- Git 2.50.1, Apple Git-155
- Claude Code 2.1.214
- Codex CLI 0.145.0-alpha.18
- Claude user-scoped `codex` MCP: connected

The host reached load averages above 50 while unrelated workloads were active.
No unrelated processes were stopped. The final test suite was made
deterministic under that contention by serializing test files while retaining
per-subprocess deadlines.

## Final Release Gates

| Gate | Result |
| --- | --- |
| TypeScript strict typecheck | PASS |
| Host test suite | PASS - 47/47, 13/13 files |
| Node 20.20.2 test suite | PASS - 47/47, 13/13 files |
| Production build | PASS |
| `git diff --check` | PASS |
| Source dependency audit | PASS - 0 vulnerabilities |
| Installed-package audit | PASS - 0 vulnerabilities |
| Dependency tree | PASS |
| Package dry run | PASS - 80 reviewed entries |
| Final installed `doctor --json` | PASS - every check passed |
| CLI executable mode | PASS - `0755` |
| Private automation isolation | PASS - local state ignored, example tracked |

The final host `npm run check` completed with 47 passing tests and no failures.
The final Node 20 run independently completed with the same 47 passing tests.

## Scriptable CLI Matrix

The packed artifact was installed into an empty npm prefix and exercised as an
installed command.

Passed:

- `--version` and complete `--help`
- Non-TTY no-argument rejection with an actionable message
- First `init --json` creating all nine project files
- Second `init --json` skipping all nine files without replacement
- `setup --json` against the connected Claude/Codex bridge
- `doctor --json`
- All five workflow definitions
- `status --json`
- `run new-app --dry-run`
- Automation add, list, show, replace, run, and remove
- `automate` alias
- `logs --json`
- `conversation` and `transcript` aliases
- Empty worktree list outside Git
- Real cancelled-run recovery through `resume`

Expected failures were also verified:

- Unknown workflow
- Whitespace-only goal
- Logs or transcript with no run
- Resume with no run
- Resume after an already completed latest run
- Traversal-style run ID
- Duplicate automation without `--replace`
- Dirty managed-worktree removal

The dirty generated-app worktree was preserved after cleanup correctly refused
to remove it.

## Stream, Transcript, and Redaction

A packaged fake Claude stream exercised:

- `ToolSearch` exclusion from the direct conversation
- Read-only inspection request and response
- Workspace-write implementation request and response
- `codex-reply` follow-up and response
- Live CLI formatting
- Durable JSONL persistence
- Transcript JSON output
- OpenAI-style and Anthropic-style synthetic key redaction

The synthetic key substrings were absent from all run files and replaced by
`[REDACTED]`. A later credential-pattern scan of both real live-run transcripts
and generated source found no provider keys, bearer tokens, GitHub tokens, AWS
access keys, or Slack tokens.

## Terminal UI and PTY Coverage

The installed TUI was exercised in real pseudo-terminals.

Passed:

- Five-row `DUET FORGE` wordmark at 62 columns without wrapping
- Project readiness refresh
- Goal entry and back navigation
- Worktree-isolation display
- `Ctrl+S` automation naming and save flow
- Immediate saved-automation listing
- Launching a saved automation
- Live Claude-to-Codex and Codex-to-Claude turns
- Conversation browsing
- `Tab` switch between conversation and activity
- Activity feed excluding direct transcript duplication
- Completed result rendering
- `Ctrl+C` cancellation
- Child `SIGTERM` observation
- Durable cancelled state and lock removal
- Clean `q` exit

A deliberately hanging fake `claude --version` exposed that local project data
was loaded only after the slower doctor check. The TUI now loads project state,
runs, Git information, and automations first, and it cancels doctor
subprocesses when the UI exits. The final installed TUI displayed saved
automations while connection health was still pending and exited in 0.27
seconds.

## Real Claude and Codex Build

Run: `2026-07-18T18-38-23-955Z-18efcdc8`

- Workflow: `new-app`
- Status: completed
- Source: clean temporary Git repository
- Isolation: managed Git worktree
- Branch: `duetforge/new-app--38-23-955z-18efcdc8`
- Output: `<managed-worktree>/live-app/<run-id>`

Claude led the run and Codex performed:

1. Read-only repository inspection.
2. Workspace-write implementation.
3. Independent skeptical review.
4. Focused correction through `codex-reply`.
5. Final independent verification.

The persisted transcript contains ten paired turns, five from each agent,
across four Codex threads. Claude rejected the first green implementation
report and found:

- A test discovery shim that could silently omit future tests
- Missing containing-directory `fsync` after atomic rename
- A Node engine floor below the lifecycle-hook API used by tests

Codex corrected all three and proved test discovery by changing the count
22 -> 23 -> 22 with a temporary test.

The generated Pocket Tasks application includes:

- `add`, `list`, `done`, and `remove`
- JSON persistence
- Same-directory atomic replacement
- File and best-effort directory `fsync`
- Corrupt-store preservation and recovery guidance
- Exit codes 0 through 4
- Zero dependencies
- README and durable DuetForge records
- 22 unit, persistence, direct CLI, and real subprocess tests

## Generated-App Independent Verification

The generated app was tested outside both agents.

| Runtime | Tests | Passed | Failed |
| --- | ---: | ---: | ---: |
| Node 18.20.8 | 22 | 22 | 0 |
| Node 20.20.2 | 22 | 22 | 0 |
| Node 25.2.1 | 22 | 22 | 0 |

Manual real-binary checks passed for:

- Help and version
- Two task additions
- Pending and completed filters
- Completion
- Already-completed reporting
- Removal
- Missing ID, exit 3
- Malformed ID, exit 2
- Corrupt store, exit 4
- Byte-for-byte corrupt-store preservation

No `node_modules` directory or temporary store file remained.

## Real Bug-Fix Workflow

Independent QA found that the generated package's quoted test glob passed on
Node 25 but failed on Node 18 and 20.

Run: `2026-07-18T18-54-07-094Z-30d1f401`

- Workflow: `bug-fix`
- Status: completed
- Existing dirty work preserved
- Fix: changed the test script to built-in default discovery
- Proof: 22 -> 23 -> 22 discovery test
- Final result: 22/22 on Node 18.20.8, 20.20.2, and 25.2.1
- No commit, dependency install, publication, deployment, or external action

This second run also proved that DuetForge can operate safely on an existing
dirty checkout and make a narrow correction without replacing earlier work.

## Findings and Corrections

### QA-01 - Local TUI data blocked behind doctor

Severity: medium

Saved automations temporarily appeared empty while a slow health check ran, and
an unmount could wait for the doctor child. Project-local data now loads first,
doctor calls accept cancellation, and a regression covers child cancellation.

Status: fixed and packaged.

### QA-02 - Generated test command incompatible with Node 18/20

Severity: high for the generated app

The quoted glob depended on Node 22+ internal glob expansion. A real DuetForge
bug-fix run changed it to `node --test` and verified all declared runtimes.

Status: fixed in the generated worktree.

### QA-03 - Silent MCP call waited 2,795 seconds

Severity: high for interactive use

A final `codex-reply` verification produced no progress and was aborted by
Claude Code after roughly 46 minutes. Claude recovered through a fresh,
bounded Codex session and completed honestly.

DuetForge now defaults `CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT` to 600,000 ms,
preserves explicit overrides including `0`, records the effective policy, and
emits waiting notices during streamed silence.

Packaged proof confirmed both `600000` and `0` environment propagation.

Status: fixed and packaged.

### QA-04 - Silence notice missed the first minute boundary

Severity: medium

The first installed 70-second silence test produced no warning because a
60-second polling tick occurred just before one full minute since the last
output. The monitor now checks every five seconds while emitting at most one
notice per silent minute.

The repeated installed test emitted the one-minute notice at 65 seconds and
completed normally at 70 seconds.

Status: fixed and packaged.

### QA-05 - Additional reviewers received workspace-write

Severity: medium

Some live sessions described as independent read-only reviewers were launched
with `workspace-write`; the transcript correctly labeled them as
Implementation. They made no edits, but prose inside the reviewer prompt was
not sufficient least privilege.

The workflow contract now explicitly requires `read-only`, the configured
approval policy, and the execution root for every additional reviewer or
verifier session. The final installed dry-run contains that rule.

Status: fixed in the orchestration contract and packaged.

### QA-06 - Integration test deadlines were load-sensitive

Severity: medium for CI reliability

Parallel test files competed to start Node, Git, and TSX subprocesses while the
machine load exceeded 50. Intermediate gates failed on harness deadlines
without product assertion failures.

Test files now run serially. Subprocess-heavy tests have command-level
deadlines and realistic aggregate deadlines. The final host and Node 20 suites
both pass 47/47.

Status: fixed.

## Security and State Checks

- Project runtime and run files: mode `0600`
- Generated application source: mode `0644`
- Generated application executable: mode `0755`
- Run lock absent after completion, cancellation, recovery, and timeout tests
- Traversal-style run IDs rejected
- Recovery roots constrained to the project or managed worktree root
- Concurrent project runs rejected
- Dirty worktree cleanup non-forcing
- Common secret forms redacted
- No real credential patterns found in tested artifacts
- No dependency vulnerabilities reported

## Remaining Risks

1. The full ten-minute expiration was not deliberately awaited after the fix.
   Environment propagation and one-minute silence reporting were tested from
   the final installed package.
2. The strengthened read-only reviewer rule was verified in unit tests and the
   final installed dry-run, but a third long live build was not run solely to
   observe Claude follow the new sentence.
3. Pocket Tasks has no cross-process write lock. Atomic replacement prevents a
   torn file, but simultaneous read-modify-write commands can overwrite one
   another.
4. Pocket Tasks default test discovery executes files directly under `test/`
   broadly, including helper files without a `.test.js` suffix.
5. Provider CLI behavior and model quality remain external dependencies.

## Release Decision

The release candidate is ready for open-source publication and further user
testing. npm publication remains a separate, explicit release action.
