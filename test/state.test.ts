import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {initializeProject} from '../src/core/config.js';
import {resolveProjectPaths} from '../src/core/paths.js';
import {
  RunLockedError,
  acquireRunLock,
  createRunRecord,
  latestRun,
  loadRunRecord,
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

  it('rejects traversal-style run IDs before resolving a run path', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-run-id-'));
    roots.push(root);
    await initializeProject(root);

    await expect(loadRunRecord(root, '../escape')).rejects.toThrow(
      'Invalid run ID',
    );
    await expect(loadRunRecord(root, 'nested/run')).rejects.toThrow(
      'Invalid run ID',
    );
  });

  it('rejects a run record that does not match the durable schema', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-schema-'));
    roots.push(root);
    await initializeProject(root);
    const runId = 'invalid-record';
    await writeFile(
      path.join(resolveProjectPaths(root).runs, `${runId}.json`),
      '{"schemaVersion":1,"id":"invalid-record","status":"completed"}\n',
    );

    await expect(loadRunRecord(root, runId)).rejects.toThrow(
      'Run record "invalid-record" is invalid',
    );
  });

  it('rejects unknown fields and mismatched run-record identities', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-identity-'));
    roots.push(root);
    await initializeProject(root);
    const paths = resolveProjectPaths(root);
    const strictRecord = createRunRecord(root, 'bug-fix', 'Strict record');
    await writeFile(
      path.join(paths.runs, `${strictRecord.id}.json`),
      `${JSON.stringify({...strictRecord, unexpected: true})}\n`,
    );

    await expect(loadRunRecord(root, strictRecord.id)).rejects.toThrow(
      `Run record "${strictRecord.id}" is invalid`,
    );

    const requestedId = 'requested-run';
    const mismatched = createRunRecord(root, 'bug-fix', 'Mismatched record');
    mismatched.id = 'different-run';
    await writeFile(
      path.join(paths.runs, `${requestedId}.json`),
      `${JSON.stringify(mismatched)}\n`,
    );

    await expect(loadRunRecord(root, requestedId)).rejects.toThrow(
      `Run record "${requestedId}" has mismatched ID "different-run"`,
    );
  });
});
