import {chmod, mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execa} from 'execa';
import {afterEach, describe, expect, it} from 'vitest';
import {initializeProject} from '../src/core/config.js';
import type {Automation, RunRecord} from '../src/core/types.js';

const roots: string[] = [];
const cli = path.resolve('src/cli.tsx');

afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, {recursive: true, force: true})),
  );
});

async function runCli(
  root: string,
  args: string[],
  extraPath?: string,
): Promise<{exitCode: number; stdout: string; stderr: string}> {
  const result = await execa(
    process.execPath,
    ['--import', 'tsx', cli, '-C', root, ...args],
    {
      cwd: path.resolve('.'),
      reject: false,
      timeout: 45_000,
      forceKillAfterDelay: 2_000,
      env: {
        ...process.env,
        ...(extraPath
          ? {PATH: `${extraPath}${path.delimiter}${process.env.PATH ?? ''}`}
          : {}),
      },
    },
  );
  return {
    exitCode: result.exitCode ?? 1,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

async function createSuccessfulClaude(root: string): Promise<string> {
  const bin = path.join(root, 'bin');
  const target = path.join(bin, 'claude');
  await mkdir(bin);
  await writeFile(
    target,
    `#!/usr/bin/env node
console.log(JSON.stringify({
  type: "system",
  subtype: "init",
  session_id: "automation-test"
}));
console.log(JSON.stringify({
  type: "assistant",
  message: {
    content: [{
      type: "tool_use",
      id: "automation-codex-call",
      name: "mcp__codex__codex",
      input: {
        sandbox: "workspace-write",
        prompt: "Run the saved automation."
      }
    }]
  }
}));
console.log(JSON.stringify({
  type: "user",
  message: {
    content: [{
      type: "tool_result",
      tool_use_id: "automation-codex-call",
      content: JSON.stringify({
        threadId: "automation-thread",
        content: "The saved automation passed."
      })
    }]
  }
}));
console.log(JSON.stringify({
  type: "result",
  subtype: "success",
  is_error: false,
  result: "Saved automation completed."
}));
`,
    'utf8',
  );
  await chmod(target, 0o755);
  return bin;
}

describe('automation CLI', () => {
  it('adds, lists, runs, and removes a saved automation', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-cli-auto-'));
    roots.push(root);
    await initializeProject(root);

    const added = await runCli(root, [
      'automation',
      'add',
      'Smoke Check',
      '--workflow',
      'bug-fix',
      '--goal',
      'Verify the reusable workflow',
      '--json',
    ]);
    expect(added.exitCode).toBe(0);
    expect(JSON.parse(added.stdout) as Automation).toMatchObject({
      id: 'smoke-check',
      workflowId: 'bug-fix',
      goal: 'Verify the reusable workflow',
    });

    const listed = await runCli(root, ['automate', 'list', '--json']);
    expect(listed.exitCode).toBe(0);
    expect(JSON.parse(listed.stdout) as Automation[]).toHaveLength(1);

    const fakeBin = await createSuccessfulClaude(root);
    const executed = await runCli(
      root,
      ['automation', 'run', 'smoke-check', '--json', '--quiet'],
      fakeBin,
    );
    expect(executed.exitCode).toBe(0);
    const executedRun = JSON.parse(executed.stdout) as RunRecord;
    expect(executedRun).toMatchObject({
      workflowId: 'bug-fix',
      goal: 'Verify the reusable workflow',
      status: 'completed',
    });

    const transcript = await runCli(root, [
      'conversation',
      executedRun.id,
      '--json',
    ]);
    expect(transcript.exitCode).toBe(0);
    expect(
      (
        JSON.parse(transcript.stdout) as {
          conversation: Array<{speaker?: string; detail?: string}>;
        }
      ).conversation,
    ).toMatchObject([
      {
        speaker: 'claude',
        detail: 'Run the saved automation.',
      },
      {
        speaker: 'codex',
        detail: 'The saved automation passed.',
      },
    ]);

    const removed = await runCli(root, [
      'automation',
      'remove',
      'smoke-check',
      '--json',
    ]);
    expect(removed.exitCode).toBe(0);
    expect(JSON.parse(removed.stdout) as Automation).toMatchObject({
      id: 'smoke-check',
    });
    expect(
      JSON.parse((await runCli(root, ['automation', 'list', '--json'])).stdout),
    ).toEqual([]);
  }, 180_000);
});
