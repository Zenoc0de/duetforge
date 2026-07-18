import {mkdtemp, rm, unlink, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {
  getAutomation,
  listAutomations,
  removeAutomation,
  saveAutomation,
} from '../src/core/automations.js';
import {initializeProject} from '../src/core/config.js';
import {resolveProjectPaths} from '../src/core/paths.js';

const roots: string[] = [];

async function temporaryProject(): Promise<string> {
  const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-automation-'));
  roots.push(root);
  await initializeProject(root);
  return root;
}

afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, {recursive: true, force: true})),
  );
});

describe('saved automations', () => {
  it('saves, lists, reads, and removes a reusable workflow', async () => {
    const root = await temporaryProject();

    const saved = await saveAutomation(root, {
      name: 'Release Check',
      workflowId: 'review-refactor',
      goal: '  Review the release candidate  ',
      useWorktree: true,
    });

    expect(saved).toMatchObject({
      id: 'release-check',
      name: 'Release Check',
      workflowId: 'review-refactor',
      goal: 'Review the release candidate',
      useWorktree: true,
    });
    await expect(listAutomations(root)).resolves.toEqual([saved]);
    await expect(getAutomation(root, saved.id)).resolves.toEqual(saved);
    await expect(removeAutomation(root, saved.id)).resolves.toEqual(saved);
    await expect(listAutomations(root)).resolves.toEqual([]);
  });

  it('requires explicit replacement for duplicate generated IDs', async () => {
    const root = await temporaryProject();
    const first = await saveAutomation(root, {
      name: 'Daily Tests',
      workflowId: 'test-suite',
      goal: 'Strengthen regression coverage',
    });

    await expect(
      saveAutomation(root, {
        name: 'Daily Tests',
        workflowId: 'bug-fix',
        goal: 'This must not silently replace the saved workflow',
      }),
    ).rejects.toThrow('Use --replace');

    const replaced = await saveAutomation(root, {
      name: 'Daily Tests',
      workflowId: 'bug-fix',
      goal: 'Reproduce and fix the current regression',
      replace: true,
    });
    expect(replaced.createdAt).toBe(first.createdAt);
    expect(replaced.workflowId).toBe('bug-fix');
    expect(await listAutomations(root)).toHaveLength(1);
  });

  it('creates missing automation state for an older initialized project', async () => {
    const root = await temporaryProject();
    await unlink(resolveProjectPaths(root).automations);

    await expect(listAutomations(root)).resolves.toEqual([]);
    await saveAutomation(root, {
      name: 'Web Slice',
      workflowId: 'web-app',
      goal: 'Build the next complete web workflow',
    });
    await expect(listAutomations(root)).resolves.toHaveLength(1);
  });

  it('rejects blank goals and unsafe automation references', async () => {
    const root = await temporaryProject();

    await expect(
      saveAutomation(root, {
        name: 'Blank Goal',
        workflowId: 'bug-fix',
        goal: '   ',
      }),
    ).rejects.toThrow('non-empty automation goal');
    await expect(getAutomation(root, '../../escape')).rejects.toThrow(
      'Invalid automation ID',
    );
  });

  it('reports corrupt automation state instead of discarding it', async () => {
    const root = await temporaryProject();
    await writeFile(resolveProjectPaths(root).automations, '{not-json}\n');

    await expect(listAutomations(root)).rejects.toThrow(
      /^Automation state is corrupt:/,
    );
  });

  it('rejects duplicate IDs in hand-edited automation state', async () => {
    const root = await temporaryProject();
    const timestamp = '2026-07-18T00:00:00.000Z';
    const duplicate = {
      id: 'duplicate',
      name: 'Duplicate',
      workflowId: 'bug-fix',
      goal: 'Verify duplicate handling',
      useWorktree: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await writeFile(
      resolveProjectPaths(root).automations,
      `${JSON.stringify(
        {
          schemaVersion: 1,
          automations: [duplicate, duplicate],
          updatedAt: timestamp,
        },
        null,
        2,
      )}\n`,
    );

    await expect(listAutomations(root)).rejects.toThrow(
      /duplicate automation ID/,
    );
  });
});
