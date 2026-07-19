#!/usr/bin/env node
import path from 'node:path';
import process from 'node:process';
import React from 'react';
import {Command} from 'commander';
import {render} from 'ink';
import {
  getAutomation,
  listAutomations,
  removeAutomation,
  saveAutomation,
} from './core/automations.js';
import {initializeProject, isProjectInitialized} from './core/config.js';
import {runDoctor} from './core/doctor.js';
import {
  listGitWorktrees,
  removeIsolatedWorktree,
} from './core/git.js';
import {prepareWorkflow, runWorkflow} from './core/orchestrator.js';
import {
  assertValidRunId,
  latestRun,
  loadRunEvents,
  loadRunRecord,
  recentRuns,
} from './core/state.js';
import {configureBridge} from './core/setup.js';
import {WORKFLOWS, isWorkflowId} from './workflows/catalog.js';
import {
  formatDoctor,
  formatRunEvent,
  formatRunSummary,
} from './terminal-output.js';
import {App} from './tui/App.js';
import {VERSION} from './version.js';

interface GlobalOptions {
  cwd: string;
}

function projectRoot(program: Command): string {
  const options = program.opts<GlobalOptions>();
  return path.resolve(options.cwd);
}

function printJson(value: unknown): void {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

function fail(error: unknown): never {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`duetforge: ${message}\n`);
  process.exit(1);
}

async function withRunSignals<T>(
  operation: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  let sawSigint = false;
  const onSigint = (): void => {
    if (sawSigint) {
      process.exit(130);
    }
    sawSigint = true;
    controller.abort();
  };
  const onSigterm = (): void => {
    controller.abort();
  };
  process.on('SIGINT', onSigint);
  process.on('SIGTERM', onSigterm);
  try {
    return await operation(controller.signal);
  } finally {
    process.removeListener('SIGINT', onSigint);
    process.removeListener('SIGTERM', onSigterm);
  }
}

const program = new Command()
  .name('duetforge')
  .description('Two agents. One build.')
  .version(VERSION)
  .option('-C, --cwd <path>', 'project directory', process.cwd())
  .showHelpAfterError()
  .showSuggestionAfterError();

program
  .command('setup')
  .description('Configure the user-scoped Claude to Codex MCP bridge')
  .option(
    '--replace',
    'replace an existing user-scoped codex MCP registration',
    false,
  )
  .option('--json', 'print machine-readable output', false)
  .action(async (options: {replace: boolean; json: boolean}) => {
    try {
      const result = await configureBridge({replace: options.replace});
      if (options.json) {
        printJson(result);
      } else {
        process.stdout.write(`${result.detail}\n`);
        if (result.remedy) {
          process.stdout.write(`${result.remedy}\n`);
        }
      }
      if (result.status === 'failed') {
        process.exitCode = 1;
      }
    } catch (error) {
      fail(error);
    }
  });

program
  .command('init')
  .description('Initialize durable DuetForge project state')
  .argument('[path]', 'project directory')
  .option('--force', 'replace existing DuetForge state files', false)
  .option('--json', 'print machine-readable output', false)
  .action(
    async (
      target: string | undefined,
      options: {force: boolean; json: boolean},
    ) => {
      try {
        const root = path.resolve(target ?? projectRoot(program));
        const result = await initializeProject(root, {force: options.force});
        if (options.json) {
          printJson(result);
          return;
        }
        process.stdout.write(`Initialized DuetForge in ${result.root}\n`);
        for (const file of result.created) {
          process.stdout.write(`  created ${file}\n`);
        }
        for (const file of result.skipped) {
          process.stdout.write(`  kept    ${file}\n`);
        }
      } catch (error) {
        fail(error);
      }
    },
  );

program
  .command('doctor')
  .description('Check local tools, MCP connectivity, and project state')
  .option('--json', 'print machine-readable output', false)
  .action(async (options: {json: boolean}) => {
    try {
      const report = await runDoctor(projectRoot(program));
      if (options.json) {
        printJson(report);
      } else {
        process.stdout.write(`${formatDoctor(report)}\n`);
      }
      if (report.status === 'fail') {
        process.exitCode = 1;
      }
    } catch (error) {
      fail(error);
    }
  });

program
  .command('workflows')
  .description('List available delivery workflows')
  .option('--json', 'print machine-readable output', false)
  .action((options: {json: boolean}) => {
    if (options.json) {
      printJson(WORKFLOWS);
      return;
    }
    for (const workflow of WORKFLOWS) {
      process.stdout.write(
        `${workflow.id.padEnd(16)} ${workflow.label}\n` +
          `${''.padEnd(17)}${workflow.summary}\n`,
      );
    }
  });

const automationCommand = program
  .command('automation')
  .alias('automate')
  .description('Save and run reusable project workflows');

automationCommand
  .command('list')
  .description('List saved project automations')
  .option('--json', 'print machine-readable output', false)
  .action(async (options: {json: boolean}) => {
    try {
      const automations = await listAutomations(projectRoot(program));
      if (options.json) {
        printJson(automations);
        return;
      }
      if (automations.length === 0) {
        process.stdout.write('No saved automations.\n');
        return;
      }
      for (const automation of automations) {
        process.stdout.write(
          `${automation.id.padEnd(24)} ${automation.workflowId.padEnd(16)} ${
            automation.useWorktree ? 'worktree' : 'checkout'
          }\n  ${automation.goal}\n`,
        );
      }
    } catch (error) {
      fail(error);
    }
  });

automationCommand
  .command('add')
  .description('Save a reusable project workflow')
  .argument('<name>', 'display name; a stable ID is generated from it')
  .requiredOption('-w, --workflow <id>', 'workflow ID')
  .requiredOption('-g, --goal <text>', 'concrete goal to repeat')
  .option('--worktree', 'use a fresh isolated Git worktree', false)
  .option('--replace', 'replace an automation with the same generated ID', false)
  .option('--json', 'print machine-readable output', false)
  .action(
    async (
      name: string,
      options: {
        workflow: string;
        goal: string;
        worktree: boolean;
        replace: boolean;
        json: boolean;
      },
    ) => {
      try {
        if (!isWorkflowId(options.workflow)) {
          throw new Error(
            `Unknown workflow "${options.workflow}". Run "duetforge workflows".`,
          );
        }
        const automation = await saveAutomation(projectRoot(program), {
          name,
          workflowId: options.workflow,
          goal: options.goal,
          useWorktree: options.worktree,
          replace: options.replace,
        });
        if (options.json) {
          printJson(automation);
        } else {
          process.stdout.write(
            `Saved automation ${automation.id} (${automation.name}).\n`,
          );
        }
      } catch (error) {
        fail(error);
      }
    },
  );

automationCommand
  .command('show')
  .description('Show one saved automation')
  .argument('<id>', 'automation ID')
  .option('--json', 'print machine-readable output', false)
  .action(async (id: string, options: {json: boolean}) => {
    try {
      const automation = await getAutomation(projectRoot(program), id);
      if (options.json) {
        printJson(automation);
        return;
      }
      process.stdout.write(
        `Automation: ${automation.name} (${automation.id})\n` +
          `Workflow: ${automation.workflowId}\n` +
          `Isolation: ${
            automation.useWorktree ? 'Git worktree' : 'current checkout'
          }\n` +
          `Goal: ${automation.goal}\n`,
      );
    } catch (error) {
      fail(error);
    }
  });

automationCommand
  .command('run')
  .description('Run a saved automation')
  .argument('<id>', 'automation ID')
  .option('--json', 'print the final run record as JSON', false)
  .option('--quiet', 'hide live event output', false)
  .action(async (id: string, options: {json: boolean; quiet: boolean}) => {
    try {
      const root = projectRoot(program);
      const automation = await getAutomation(root, id);
      const {run} = await withRunSignals((signal) =>
        runWorkflow({
          projectRoot: root,
          workflowId: automation.workflowId,
          goal: automation.goal,
          useWorktree: automation.useWorktree,
          signal,
          ...(!options.json && !options.quiet
            ? {
                onEvent: (runEvent) => {
                  process.stdout.write(`${formatRunEvent(runEvent)}\n`);
                },
              }
            : {}),
        }),
      );
      if (options.json) {
        printJson(run);
      } else {
        process.stdout.write(`\n${formatRunSummary(run)}\n`);
      }
      if (run.status !== 'completed') {
        process.exitCode = 1;
      }
    } catch (error) {
      fail(error);
    }
  });

automationCommand
  .command('remove')
  .description('Remove a saved automation')
  .argument('<id>', 'automation ID')
  .option('--json', 'print machine-readable output', false)
  .action(async (id: string, options: {json: boolean}) => {
    try {
      const automation = await removeAutomation(projectRoot(program), id);
      if (options.json) {
        printJson(automation);
      } else {
        process.stdout.write(`Removed automation ${automation.id}.\n`);
      }
    } catch (error) {
      fail(error);
    }
  });

program
  .command('status')
  .description('Show initialized state and recent runs')
  .option('--json', 'print machine-readable output', false)
  .action(async (options: {json: boolean}) => {
    try {
      const root = projectRoot(program);
      const initialized = await isProjectInitialized(root);
      const runs = initialized ? await recentRuns(root) : [];
      if (options.json) {
        printJson({root, initialized, runs});
        return;
      }
      process.stdout.write(
        `Project: ${root}\nState: ${initialized ? 'initialized' : 'not initialized'}\n`,
      );
      if (runs.length > 0) {
        process.stdout.write('\nRecent runs:\n');
        for (const run of runs) {
          process.stdout.write(
            `  ${run.status.padEnd(10)} ${run.workflowId.padEnd(16)} ${run.goal}\n`,
          );
        }
      }
    } catch (error) {
      fail(error);
    }
  });

program
  .command('logs')
  .description('Show the event log for a run')
  .argument('[run-id]', 'run ID; defaults to the latest run')
  .option('--json', 'print machine-readable output', false)
  .action(async (runId: string | undefined, options: {json: boolean}) => {
    try {
      const root = projectRoot(program);
      if (runId) {
        assertValidRunId(runId);
      }
      const selectedRun = runId
        ? await loadRunRecord(root, runId)
        : await latestRun(root);
      if (!selectedRun) {
        throw new Error('No matching run was found.');
      }
      const events = await loadRunEvents(root, selectedRun.id);
      if (options.json) {
        printJson({run: selectedRun, events});
        return;
      }
      process.stdout.write(`${formatRunSummary(selectedRun)}\n\n`);
      for (const runEvent of events) {
        process.stdout.write(`${formatRunEvent(runEvent)}\n`);
      }
    } catch (error) {
      fail(error);
    }
  });

program
  .command('conversation')
  .alias('transcript')
  .description('Show the Claude and Codex conversation for a run')
  .argument('[run-id]', 'run ID; defaults to the latest run')
  .option('--json', 'print machine-readable output', false)
  .action(async (runId: string | undefined, options: {json: boolean}) => {
    try {
      const root = projectRoot(program);
      if (runId) {
        assertValidRunId(runId);
      }
      const selectedRun = runId
        ? await loadRunRecord(root, runId)
        : await latestRun(root);
      if (!selectedRun) {
        throw new Error('No matching run was found.');
      }
      const events = await loadRunEvents(root, selectedRun.id);
      const conversation = events.filter(
        (runEvent) => runEvent.kind === 'conversation',
      );
      if (options.json) {
        printJson({run: selectedRun, conversation});
        return;
      }
      process.stdout.write(
        `Conversation: ${selectedRun.id}\n` +
          `Workflow: ${selectedRun.workflowId}\n` +
          `Status: ${selectedRun.status}\n\n`,
      );
      if (conversation.length === 0) {
        process.stdout.write(
          'No captured Claude and Codex turns were found for this run.\n',
        );
        return;
      }
      for (const runEvent of conversation) {
        process.stdout.write(`${formatRunEvent(runEvent)}\n\n`);
      }
    } catch (error) {
      fail(error);
    }
  });

const worktreeCommand = program
  .command('worktree')
  .description('Inspect and clean isolated DuetForge worktrees');

worktreeCommand
  .command('list')
  .description('List Git worktrees for this project')
  .option('--json', 'print machine-readable output', false)
  .action(async (options: {json: boolean}) => {
    try {
      const worktrees = await listGitWorktrees(projectRoot(program));
      if (options.json) {
        printJson(worktrees);
        return;
      }
      if (worktrees.length === 0) {
        process.stdout.write('No Git worktrees found.\n');
        return;
      }
      for (const worktree of worktrees) {
        process.stdout.write(
          `${worktree.path}\n  ${worktree.branch ?? 'detached'} ${worktree.head ?? ''}\n`,
        );
      }
    } catch (error) {
      fail(error);
    }
  });

worktreeCommand
  .command('remove')
  .description('Remove a clean DuetForge worktree for a recorded run')
  .argument('<run-id>', 'run ID')
  .action(async (runId: string) => {
    try {
      const root = projectRoot(program);
      const run = await loadRunRecord(root, runId);
      if (!run.worktree) {
        throw new Error(`Run ${runId} did not use a worktree.`);
      }
      await removeIsolatedWorktree(root, run.worktree.path);
      process.stdout.write(
        `Removed worktree ${run.worktree.path}\nBranch retained: ${run.worktree.branch}\n`,
      );
    } catch (error) {
      fail(error);
    }
  });

program
  .command('run')
  .description('Run a workflow through Claude and Codex')
  .argument('<workflow>', 'workflow ID')
  .requiredOption('-g, --goal <text>', 'the concrete project goal')
  .option('--dry-run', 'print the orchestration prompt without running agents')
  .option('--worktree', 'run on a new isolated Git branch and worktree', false)
  .option('--json', 'print the final run record as JSON', false)
  .option('--quiet', 'hide live event output', false)
  .action(
    async (
      workflowValue: string,
      options: {
        goal: string;
        dryRun?: boolean;
        worktree: boolean;
        json: boolean;
        quiet: boolean;
      },
    ) => {
      try {
        if (!isWorkflowId(workflowValue)) {
          throw new Error(
            `Unknown workflow "${workflowValue}". Run "duetforge workflows".`,
          );
        }
        const root = projectRoot(program);
        if (options.dryRun) {
          const prepared = await prepareWorkflow({
            projectRoot: root,
            workflowId: workflowValue,
            goal: options.goal,
          });
          process.stdout.write(`${prepared.prompt}\n`);
          return;
        }

        const {run} = await withRunSignals((signal) =>
          runWorkflow({
            projectRoot: root,
            workflowId: workflowValue,
            goal: options.goal,
            useWorktree: options.worktree,
            signal,
            ...(!options.json && !options.quiet
              ? {
                  onEvent: (runEvent) => {
                    process.stdout.write(`${formatRunEvent(runEvent)}\n`);
                  },
                }
              : {}),
          }),
        );
        if (options.json) {
          printJson(run);
        } else {
          process.stdout.write(`\n${formatRunSummary(run)}\n`);
        }
        if (run.status !== 'completed') {
          process.exitCode = 1;
        }
      } catch (error) {
        fail(error);
      }
    },
  );

program
  .command('resume')
  .description('Recover the latest incomplete run in a fresh agent session')
  .option('--json', 'print the final run record as JSON', false)
  .option('--quiet', 'hide live event output', false)
  .action(async (options: {json: boolean; quiet: boolean}) => {
    try {
      const root = projectRoot(program);
      const previous = await latestRun(root);
      if (!previous) {
        throw new Error('There is no previous run to recover.');
      }
      if (previous.status === 'completed') {
        throw new Error('The latest run already completed successfully.');
      }

      const {run} = await withRunSignals((signal) =>
        runWorkflow({
          projectRoot: root,
          workflowId: previous.workflowId,
          goal: previous.goal,
          recoveryFrom: previous,
          signal,
          ...(!options.json && !options.quiet
            ? {
                onEvent: (runEvent) => {
                  process.stdout.write(`${formatRunEvent(runEvent)}\n`);
                },
              }
            : {}),
        }),
      );
      if (options.json) {
        printJson(run);
      } else {
        process.stdout.write(`\n${formatRunSummary(run)}\n`);
      }
      if (run.status !== 'completed') {
        process.exitCode = 1;
      }
    } catch (error) {
      fail(error);
    }
  });

program.action(async () => {
  if (!process.stdout.isTTY || !process.stdin.isTTY) {
    process.stderr.write(
      'DuetForge TUI requires an interactive terminal. Run "duetforge --help" for commands.\n',
    );
    process.exitCode = 1;
    return;
  }

  const instance = render(<App projectRoot={projectRoot(program)} />, {
    exitOnCtrlC: false,
  });
  await instance.waitUntilExit();
});

await program.parseAsync(process.argv);
