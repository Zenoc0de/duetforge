import {createInterface} from 'node:readline';
import {execa} from 'execa';
import {isProjectInitialized, loadProjectConfig} from './config.js';
import {findExecutable} from './executables.js';
import {createIsolatedWorktree} from './git.js';
import {compactText, redactSecrets} from './redact.js';
import {
  acquireRunLock,
  appendRunEvent,
  createRunRecord,
  saveRunRecord,
  updateProjectRunState,
} from './state.js';
import {getWorkflow} from '../workflows/catalog.js';
import {buildOrchestrationPrompt} from '../workflows/prompt.js';
import {parseClaudeStreamLine} from './claude-stream.js';
import type {
  RunEvent,
  RunRecord,
  WorkflowId,
} from './types.js';

export interface RunWorkflowOptions {
  projectRoot: string;
  workflowId: WorkflowId;
  goal: string;
  recoveryFrom?: RunRecord;
  useWorktree?: boolean;
  claudePath?: string;
  signal?: AbortSignal;
  onEvent?: (event: RunEvent) => void | Promise<void>;
}

export interface PreparedWorkflow {
  run: RunRecord;
  prompt: string;
}

export interface RunWorkflowResult {
  run: RunRecord;
  prompt: string;
}

export async function prepareWorkflow(
  options: Pick<
    RunWorkflowOptions,
    'projectRoot' | 'workflowId' | 'goal' | 'recoveryFrom'
  >,
): Promise<PreparedWorkflow> {
  if (!(await isProjectInitialized(options.projectRoot))) {
    throw new Error(
      'This project is not initialized. Run "duetforge init" first.',
    );
  }

  const config = await loadProjectConfig(options.projectRoot);
  const workflow = getWorkflow(options.workflowId);
  const run = createRunRecord(
    options.projectRoot,
    options.workflowId,
    options.goal.trim(),
  );
  const promptOptions = {
    workflow,
    config,
    run,
    ...(options.recoveryFrom ? {recoveryFrom: options.recoveryFrom} : {}),
  };

  return {
    run,
    prompt: buildOrchestrationPrompt(promptOptions),
  };
}

async function resolveClaude(explicit?: string): Promise<string> {
  const executable = explicit
    ? await findExecutable(explicit)
    : await findExecutable('claude');
  if (!executable) {
    throw new Error(
      'Claude Code was not found. Run "duetforge doctor" for setup help.',
    );
  }

  return executable;
}

export async function runWorkflow(
  options: RunWorkflowOptions,
): Promise<RunWorkflowResult> {
  if (!options.goal.trim()) {
    throw new Error('A non-empty goal is required.');
  }

  const prepared = await prepareWorkflow(options);
  const {run} = prepared;
  let prompt = prepared.prompt;
  const releaseLock = await acquireRunLock(run.projectRoot, run.id);
  let aborted = options.signal?.aborted ?? false;
  let sawFinalResult = false;
  let finalResultFailed = false;

  const emit = async (runEvent: RunEvent): Promise<void> => {
    await appendRunEvent(run.projectRoot, run.id, runEvent);
    await options.onEvent?.(runEvent);
  };

  try {
    run.status = 'running';
    await saveRunRecord(run);
    await updateProjectRunState(run.projectRoot, run.id, 'running');
    await emit({
      timestamp: new Date().toISOString(),
      kind: 'run',
      message: `Started ${run.workflowId}`,
      detail: run.goal,
    });

    if (options.useWorktree) {
      const worktree = await createIsolatedWorktree(
        run.projectRoot,
        run.id,
        run.workflowId,
      );
      run.executionRoot = worktree.projectPath;
      run.worktree = {
        path: worktree.path,
        branch: worktree.branch,
      };
      const config = await loadProjectConfig(run.projectRoot);
      prompt = buildOrchestrationPrompt({
        workflow: getWorkflow(run.workflowId),
        config,
        run,
        ...(options.recoveryFrom ? {recoveryFrom: options.recoveryFrom} : {}),
      });
      await saveRunRecord(run);
      await emit({
        timestamp: new Date().toISOString(),
        kind: 'run',
        message: 'Created isolated Git worktree',
        detail: `${worktree.branch} at ${worktree.path}`,
      });
    } else if (
      options.recoveryFrom?.executionRoot &&
      options.recoveryFrom.worktree
    ) {
      run.executionRoot = options.recoveryFrom.executionRoot;
      run.worktree = options.recoveryFrom.worktree;
      const config = await loadProjectConfig(run.projectRoot);
      prompt = buildOrchestrationPrompt({
        workflow: getWorkflow(run.workflowId),
        config,
        run,
        recoveryFrom: options.recoveryFrom,
      });
      await saveRunRecord(run);
    }

    const claude = await resolveClaude(options.claudePath);
    const subprocess = execa(
      claude,
      [
        '-p',
        '--permission-mode',
        'dontAsk',
        '--tools',
        'ToolSearch,mcp__codex__codex,mcp__codex__codex-reply',
        '--allowedTools',
        'mcp__codex__codex,mcp__codex__codex-reply',
        '--output-format',
        'stream-json',
        '--verbose',
        prompt,
      ],
      {
        cwd: run.executionRoot ?? run.projectRoot,
        reject: false,
        stdout: 'pipe',
        stderr: 'pipe',
        forceKillAfterDelay: 5_000,
        env: {
          ...process.env,
          NO_COLOR: '1',
          FORCE_COLOR: '0',
        },
      },
    );

    const abort = (): void => {
      aborted = true;
      subprocess.kill('SIGTERM');
    };
    options.signal?.addEventListener('abort', abort, {once: true});

    const consumeStdout = async (): Promise<void> => {
      if (!subprocess.stdout) {
        return;
      }

      const lines = createInterface({
        input: subprocess.stdout,
        crlfDelay: Number.POSITIVE_INFINITY,
      });
      for await (const line of lines) {
        const parsed = parseClaudeStreamLine(line);
        if (parsed.sessionId) {
          run.claudeSessionId = parsed.sessionId;
        }
        if (parsed.finalResult) {
          run.summary = parsed.finalResult;
          sawFinalResult = true;
        }
        if (parsed.failed === true) {
          finalResultFailed = true;
        }
        for (const runEvent of parsed.events) {
          await emit(runEvent);
        }
      }
    };

    const consumeStderr = async (): Promise<void> => {
      if (!subprocess.stderr) {
        return;
      }

      const lines = createInterface({
        input: subprocess.stderr,
        crlfDelay: Number.POSITIVE_INFINITY,
      });
      for await (const line of lines) {
        const detail = compactText(redactSecrets(line));
        if (detail) {
          await emit({
            timestamp: new Date().toISOString(),
            kind: 'warning',
            message: 'Claude diagnostic',
            detail,
          });
        }
      }
    };

    const [, , result] = await Promise.all([
      consumeStdout(),
      consumeStderr(),
      subprocess,
    ]);
    options.signal?.removeEventListener('abort', abort);

    if (aborted) {
      run.status = 'cancelled';
      run.error = 'Run cancelled by the user.';
    } else if (
      result.exitCode !== 0 ||
      !sawFinalResult ||
      finalResultFailed
    ) {
      run.status = 'failed';
      run.error =
        compactText(result.stderr || result.stdout || '') ||
        `Claude exited with code ${result.exitCode ?? 'unknown'}.`;
    } else {
      run.status = 'completed';
    }
  } catch (error) {
    run.status = aborted ? 'cancelled' : 'failed';
    run.error = redactSecrets(
      error instanceof Error ? error.message : String(error),
    );
    await emit({
      timestamp: new Date().toISOString(),
      kind: run.status === 'cancelled' ? 'warning' : 'error',
      message:
        run.status === 'cancelled' ? 'Run cancelled' : 'Run execution failed',
      detail: run.error,
    });
  } finally {
    run.completedAt = new Date().toISOString();
    try {
      await saveRunRecord(run);
      await updateProjectRunState(run.projectRoot, run.id, run.status);
    } finally {
      await releaseLock();
    }
  }

  return {run, prompt};
}
