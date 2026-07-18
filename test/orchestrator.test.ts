import {chmod, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {initializeProject, loadProjectState} from '../src/core/config.js';
import {runWorkflow} from '../src/core/orchestrator.js';
import {resolveProjectPaths} from '../src/core/paths.js';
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
console.log(JSON.stringify({type:"assistant",message:{content:[{type:"tool_use",name:"mcp__codex__codex"}]}}));
console.log(JSON.stringify({type:"user",message:{content:[{type:"tool_result",content:"{\\"threadId\\":\\"codex-thread\\"}"}]}}));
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

describe('workflow runner', () => {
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

    const state = await loadProjectState(root);
    expect(state.currentRunId).toBeUndefined();
    expect(state.recentRunIds[0]).toBe(run.id);

    const eventLog = await readFile(
      path.join(resolveProjectPaths(root).runs, `${run.id}.jsonl`),
      'utf8',
    );
    expect(eventLog).toContain('Fake workflow passed.');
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
});
