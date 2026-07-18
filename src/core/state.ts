import {appendFile, open, readFile, unlink} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {
  ensureDirectory,
  pathExists,
  readJsonFile,
  writeJsonAtomic,
  writeTextAtomic,
} from './files.js';
import {resolveProjectPaths} from './paths.js';
import {
  loadProjectState,
  saveProjectState,
} from './config.js';
import type {
  ProjectState,
  RunEvent,
  RunRecord,
  RunStatus,
  WorkflowId,
} from './types.js';

interface LockData {
  pid: number;
  runId: string;
  createdAt: string;
}

export class RunLockedError extends Error {
  public constructor(public readonly lock: LockData) {
    super(
      `Another DuetForge run (${lock.runId}) is active with PID ${lock.pid}.`,
    );
    this.name = 'RunLockedError';
  }
}

function runRecordPath(root: string, runId: string): string {
  return path.join(resolveProjectPaths(root).runs, `${runId}.json`);
}

function runEventsPath(root: string, runId: string): string {
  return path.join(resolveProjectPaths(root).runs, `${runId}.jsonl`);
}

function processIsAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (
      error instanceof Error &&
      'code' in error &&
      (error as NodeJS.ErrnoException).code === 'EPERM'
    );
  }
}

async function readLock(target: string): Promise<LockData | undefined> {
  try {
    return JSON.parse(await readFile(target, 'utf8')) as LockData;
  } catch {
    return undefined;
  }
}

export function createRunRecord(
  projectRoot: string,
  workflowId: WorkflowId,
  goal: string,
): RunRecord {
  const timestamp = new Date().toISOString();
  const safeTimestamp = timestamp.replace(/[:.]/g, '-');
  return {
    schemaVersion: 1,
    id: `${safeTimestamp}-${randomUUID().slice(0, 8)}`,
    workflowId,
    goal,
    status: 'pending',
    projectRoot: path.resolve(projectRoot),
    startedAt: timestamp,
    updatedAt: timestamp,
  };
}

export async function saveRunRecord(record: RunRecord): Promise<void> {
  record.updatedAt = new Date().toISOString();
  await writeJsonAtomic(runRecordPath(record.projectRoot, record.id), record);
}

export async function loadRunRecord(
  root: string,
  runId: string,
): Promise<RunRecord> {
  return readJsonFile<RunRecord>(runRecordPath(root, runId));
}

export async function appendRunEvent(
  root: string,
  runId: string,
  runEvent: RunEvent,
): Promise<void> {
  const target = runEventsPath(root, runId);
  await ensureDirectory(path.dirname(target));
  await appendFile(target, `${JSON.stringify(runEvent)}\n`, {
    encoding: 'utf8',
    mode: 0o600,
  });
}

export async function updateProjectRunState(
  root: string,
  runId: string,
  status: RunStatus,
): Promise<ProjectState> {
  const state = await loadProjectState(root);
  const recentRunIds = [
    runId,
    ...state.recentRunIds.filter((candidate) => candidate !== runId),
  ].slice(0, 20);
  const next: ProjectState = {
    schemaVersion: 1,
    recentRunIds,
    updatedAt: new Date().toISOString(),
    ...(status === 'running' ? {currentRunId: runId} : {}),
  };
  await saveProjectState(root, next);
  return next;
}

export async function acquireRunLock(
  root: string,
  runId: string,
): Promise<() => Promise<void>> {
  const target = resolveProjectPaths(root).lock;
  await ensureDirectory(path.dirname(target));

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const handle = await open(target, 'wx', 0o600);
      const lock: LockData = {
        pid: process.pid,
        runId,
        createdAt: new Date().toISOString(),
      };
      await handle.writeFile(`${JSON.stringify(lock, null, 2)}\n`);
      await handle.close();

      return async () => {
        const current = await readLock(target);
        if (current?.runId === runId) {
          await unlink(target).catch(() => undefined);
        }
      };
    } catch (error) {
      const code =
        error instanceof Error && 'code' in error
          ? (error as NodeJS.ErrnoException).code
          : undefined;
      if (code !== 'EEXIST') {
        throw error;
      }

      const existing = await readLock(target);
      if (existing && processIsAlive(existing.pid)) {
        throw new RunLockedError(existing);
      }

      await unlink(target).catch(() => undefined);
    }
  }

  throw new Error('Could not acquire the DuetForge run lock.');
}

export async function latestRun(
  root: string,
): Promise<RunRecord | undefined> {
  const state = await loadProjectState(root);
  const runId = state.recentRunIds[0];
  return runId ? loadRunRecord(root, runId) : undefined;
}

export async function recentRuns(
  root: string,
  limit = 10,
): Promise<RunRecord[]> {
  const state = await loadProjectState(root);
  const records = await Promise.all(
    state.recentRunIds
      .slice(0, Math.max(0, limit))
      .map((runId) => loadRunRecord(root, runId).catch(() => undefined)),
  );
  return records.filter((record): record is RunRecord => Boolean(record));
}

export async function loadRunEvents(
  root: string,
  runId: string,
): Promise<RunEvent[]> {
  const target = runEventsPath(root, runId);
  if (!(await pathExists(target))) {
    return [];
  }

  const content = await readFile(target, 'utf8');
  return content
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as RunEvent);
}
