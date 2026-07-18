import {mkdtemp, rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {initializeProject} from '../src/core/config.js';
import {
  RunLockedError,
  acquireRunLock,
  createRunRecord,
  latestRun,
  saveRunRecord,
  updateProjectRunState,
} from '../src/core/state.js';

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, {recursive: true, force: true})),
  );
});

describe('run state', () => {
  it('prevents concurrent project runs and releases its lock', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-lock-'));
    roots.push(root);
    await initializeProject(root);

    const release = await acquireRunLock(root, 'run-one');
    await expect(acquireRunLock(root, 'run-two')).rejects.toBeInstanceOf(
      RunLockedError,
    );
    await release();

    const releaseAgain = await acquireRunLock(root, 'run-two');
    await releaseAgain();
  });

  it('tracks the latest run durably', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-state-'));
    roots.push(root);
    await initializeProject(root);
    const run = createRunRecord(root, 'test-suite', 'Protect checkout');
    run.status = 'failed';
    await saveRunRecord(run);
    await updateProjectRunState(root, run.id, run.status);

    expect((await latestRun(root))?.id).toBe(run.id);
  });
});
