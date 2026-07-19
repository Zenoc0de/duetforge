import {
  access,
  appendFile,
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {afterEach, describe, expect, it} from 'vitest';
import {initializeProject, loadProjectState} from '../src/core/config.js';
import {
  buildClaudeEnvironment,
  DEFAULT_MCP_TOOL_IDLE_TIMEOUT_MS,
  prepareWorkflow,
  runWorkflow,
} from '../src/core/orchestrator.js';
import {resolveProjectPaths} from '../src/core/paths.js';
import {createRunRecord} from '../src/core/state.js';
import type {RunEvent} from '../src/core/types.js';

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, {recursive: true, force: true})),
  );
});

async function fakeClaude(
  root: string,
  options: {failed?: boolean} = {},
): Promise<string> {
  const target = path.join(root, 'fake-claude');
  const script = `#!/usr/bin/env node
console.log(JSON.stringify({type:"system",subtype:"init",session_id:"fake-session"}));
console.log(JSON.stringify({type:"assistant",message:{content:[{type:"tool_use",id:"codex-call",name:"mcp__codex__codex",input:{sandbox:"read-only",prompt:"Inspect the tiny notes app."}}]}}));
console.log(JSON.stringify({type:"user",message:{content:[{type:"tool_result",tool_use_id:"codex-call",content:"{\\"threadId\\":\\"codex-thread\\",\\"content\\":\\"The repository is ready.\\"}"}]}}));
console.log(JSON.stringify({type:"result",subtype:${JSON.stringify(
    options.failed ? 'error' : 'success',
  )},is_error:${options.failed ? 'true' : 'false'},result:${JSON.stringify(
    options.failed ? 'Fake workflow failed.' : 'Fake workflow passed.',
  )}}));
`;
  await writeFile(target, script, 'utf8');
  await chmod(target, 0o755);
  return target;
}

async function markerClaude(
  root: string,
  marker: string,
  options: {
    waitForSignal?: boolean;
    settlementLog?: string;
    settlementDelayMs?: number;
  } = {},
): Promise<string> {
  const target = path.join(root, `fake-claude-${path.basename(marker)}`);
  const lock = path.join(root, '.duetforge', 'run.lock');
  const script = `#!/usr/bin/env node
import {appendFileSync, existsSync, writeFileSync} from "node:fs";
const marker = ${JSON.stringify(marker)};
const lock = ${JSON.stringify(lock)};
const settlementLog = ${JSON.stringify(options.settlementLog)};
if (${options.waitForSignal ? 'true' : 'false'}) {
  process.on("SIGTERM", () => {
    if (settlementLog) {
      setTimeout(() => {
        appendFileSync(settlementLog, "child-exited\\n");
        process.exit(0);
      }, ${options.settlementDelayMs ?? 0});
    } else {
      writeFileSync(marker, existsSync(lock) ? "lock-present" : "lock-missing");
      process.exit(0);
    }
  });
  console.log(JSON.stringify({
    type: "system",
    subtype: "init",
    session_id: "waiting-session"
  }));
  setInterval(() => {}, 1000);
} else {
  writeFileSync(marker, "spawned");
  console.log(JSON.stringify({
    type: "result",
    subtype: "success",
    is_error: false,
    result: "finished"
  }));
}
`;
  await writeFile(target, script, 'utf8');
  await chmod(target, 0o755);
  return target;
}

async function stdinAwareClaude(root: string): Promise<string> {
  const target = path.join(root, 'fake-claude-stdin');
  const script = `#!/usr/bin/env node
const timeout = setTimeout(() => {
  console.error("stdin remained open");
  process.exit(2);
}, 500);
process.stdin.resume();
process.stdin.on("end", () => {
  clearTimeout(timeout);
  console.log(JSON.stringify({
    type: "result",
    subtype: "success",
    is_error: false,
    result: "stdin closed"
  }));
});
`;
  await writeFile(target, script, 'utf8');
  await chmod(target, 0o755);
  return target;
}

describe('workflow runner', () => {
  it('bounds silent MCP calls while preserving an explicit override', () => {
    expect(
      buildClaudeEnvironment({PATH: '/usr/bin'}),
    ).toMatchObject({
      CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT: String(
        DEFAULT_MCP_TOOL_IDLE_TIMEOUT_MS,
      ),
      FORCE_COLOR: '0',
      NO_COLOR: '1',
      PATH: '/usr/bin',
    });
    expect(
      buildClaudeEnvironment({
        CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT: '0',
      }).CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT,
    ).toBe('0');
  });

  it('rejects a blank goal during shared workflow preparation', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-goal-'));
    roots.push(root);
    await initializeProject(root);

    await expect(
      prepareWorkflow({
        projectRoot: root,
        workflowId: 'bug-fix',
        goal: '   ',
      }),
    ).rejects.toThrow('A non-empty goal is required.');
  });

  it('streams, persists, and completes a Claude workflow', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-runner-'));
    roots.push(root);
    await initializeProject(root);
    const claudePath = await fakeClaude(root);
    const events: RunEvent[] = [];

    const {run} = await runWorkflow({
      projectRoot: root,
      workflowId: 'new-app',
      goal: 'Build a tiny notes app',
      claudePath,
      onEvent: (runEvent) => {
        events.push(runEvent);
      },
    });

    expect(run.status).toBe('completed');
    expect(run.claudeSessionId).toBe('fake-session');
    expect(run.summary).toBe('Fake workflow passed.');
    expect(events.some((event) => event.message === 'New Codex session')).toBe(
      true,
    );
    expect(
      events.some(
        (event) => event.message === 'MCP idle timeout guard configured',
      ),
    ).toBe(true);
    expect(
      events.filter((event) => event.kind === 'conversation'),
    ).toMatchObject([
      {
        speaker: 'claude',
        recipient: 'codex',
        detail: 'Inspect the tiny notes app.',
      },
      {
        speaker: 'codex',
        recipient: 'claude',
        detail: 'The repository is ready.',
      },
    ]);

    const state = await loadProjectState(root);
    expect(state.currentRunId).toBeUndefined();
    expect(state.recentRunIds[0]).toBe(run.id);

    const eventLog = await readFile(
      path.join(resolveProjectPaths(root).runs, `${run.id}.jsonl`),
      'utf8',
    );
    expect(eventLog).toContain('Fake workflow passed.');
    expect(eventLog).toContain('Inspect the tiny notes app.');
    expect(eventLog).toContain('The repository is ready.');
  });

  it('does not mark an error result as completed when the process exits zero', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-failed-'));
    roots.push(root);
    await initializeProject(root);
    const claudePath = await fakeClaude(root, {failed: true});

    const {run} = await runWorkflow({
      projectRoot: root,
      workflowId: 'bug-fix',
      goal: 'Exercise error handling',
      claudePath,
    });

    expect(run.status).toBe('failed');
    expect(run.summary).toBe('Fake workflow failed.');
  });

  it(
    'closes Claude stdin so print mode cannot wait for piped input',
    async () => {
      const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-stdin-'));
      roots.push(root);
      await initializeProject(root);
      const claudePath = await stdinAwareClaude(root);

      const {run} = await runWorkflow({
        projectRoot: root,
        workflowId: 'bug-fix',
        goal: 'Close the child input stream',
        claudePath,
      });

      expect(run.status).toBe('completed');
      expect(run.summary).toBe('stdin closed');
    },
    20_000,
  );

  it('does not spawn Claude when the signal is already aborted', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-aborted-'));
    roots.push(root);
    await initializeProject(root);
    const marker = path.join(root, 'spawned');
    const claudePath = await markerClaude(root, marker);
    const controller = new AbortController();
    controller.abort();

    const {run} = await runWorkflow({
      projectRoot: root,
      workflowId: 'bug-fix',
      goal: 'Do not start this run',
      claudePath,
      signal: controller.signal,
    });

    expect(run.status).toBe('cancelled');
    await expect(access(marker)).rejects.toThrow();
    await expect(
      access(resolveProjectPaths(root).lock),
    ).rejects.toThrow();
  });

  it('kills an aborted subprocess before releasing the lock', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-cancel-'));
    roots.push(root);
    await initializeProject(root);
    const marker = path.join(root, 'terminated');
    const claudePath = await markerClaude(root, marker, {
      waitForSignal: true,
    });
    const controller = new AbortController();

    const {run} = await runWorkflow({
      projectRoot: root,
      workflowId: 'bug-fix',
      goal: 'Cancel a running child',
      claudePath,
      signal: controller.signal,
      onEvent: (runEvent) => {
        if (runEvent.message === 'Claude lead session started') {
          controller.abort();
        }
      },
    });

    expect(run.status).toBe('cancelled');
    expect(await readFile(marker, 'utf8')).toBe('lock-present');
    await expect(
      access(resolveProjectPaths(root).lock),
    ).rejects.toThrow();
  });

  it('waits for callback-failed child settlement before unlocking', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-callback-'));
    roots.push(root);
    await initializeProject(root);
    const orderingLog = path.join(root, 'settlement-order');
    const claudePath = await markerClaude(root, orderingLog, {
      waitForSignal: true,
      settlementLog: orderingLog,
      settlementDelayMs: 300,
    });

    const {run} = await runWorkflow({
      projectRoot: root,
      workflowId: 'bug-fix',
      goal: 'Fail event delivery',
      claudePath,
      onEvent: (runEvent) => {
        if (runEvent.message === 'Claude lead session started') {
          throw new Error('callback exploded');
        }
      },
    });

    expect(run.status).toBe('failed');
    expect(run.error).toBe('callback exploded');
    await appendFile(orderingLog, 'lock-released\n');
    await delay(400);
    expect((await readFile(orderingLog, 'utf8')).trim().split('\n')).toEqual([
      'child-exited',
      'lock-released',
    ]);
    await expect(
      access(resolveProjectPaths(root).lock),
    ).rejects.toThrow();
  });

  it('refuses recovery roots outside the project and managed worktrees', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-recovery-'));
    const outside = await mkdtemp(path.join(os.tmpdir(), 'duetforge-outside-'));
    roots.push(root, outside);
    await initializeProject(root);
    await mkdir(path.join(outside, 'project'));
    const marker = path.join(root, 'spawned');
    const claudePath = await markerClaude(root, marker);
    const previous = createRunRecord(root, 'bug-fix', 'Original run');
    previous.status = 'failed';
    previous.executionRoot = path.join(outside, 'project');
    previous.worktree = {
      path: outside,
      branch: 'tampered',
    };

    const {run} = await runWorkflow({
      projectRoot: root,
      workflowId: previous.workflowId,
      goal: previous.goal,
      recoveryFrom: previous,
      claudePath,
    });

    expect(run.status).toBe('failed');
    expect(run.error).toContain('outside the project');
    await expect(access(marker)).rejects.toThrow();
  });
});
