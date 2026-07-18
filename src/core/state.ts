import {appendFile, open, readFile, unlink} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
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
import {WORKFLOW_IDS} from './types.js';

interface LockData {
  pid: number;
  runId: string;
  createdAt: string;
}

const RUN_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/;

const runIdSchema = z
  .string()
  .regex(
    RUN_ID_PATTERN,
    'must contain only letters, numbers, dots, underscores, and hyphens',
  )
  .refine((value) => !value.includes('..'), {
    message: 'must not contain ".."',
  });

const runRecordSchema = z.object({
  schemaVersion: z.literal(1),
  id: runIdSchema,
  workflowId: z.enum(WORKFLOW_IDS),
  goal: z.string(),
  status: z.enum([
    'pending',
    'running',
    'completed',
    'failed',
    'cancelled',
  ]),
  projectRoot: z.string().min(1),
  executionRoot: z.string().min(1).optional(),
  worktree: z
    .object({
      path: z.string().min(1),
      branch: z.string().min(1),
    })
    .optional(),
  startedAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  completedAt: z.iso.datetime().optional(),
  claudeSessionId: z.string().min(1).optional(),
  summary: z.string().optional(),
  error: z.string().optional(),
}).strict();

export class RunLockedError extends Error {
  public constructor(public readonly lock: LockData) {
    super(
      `Another DuetForge run (${lock.runId}) is active with PID ${lock.pid}.`,
    );
    this.name = 'RunLockedError';
  }
}

export function assertValidRunId(runId: string): void {
  const result = runIdSchema.safeParse(runId);
  if (!result.success) {
    throw new Error(
      `Invalid run ID "${runId}". Run IDs ${result.error.issues[0]?.message}.`,
    );
  }
}

function runRecordPath(root: string, runId: string): string {
  assertValidRunId(runId);
  return path.join(resolveProjectPaths(root).runs, `${runId}.json`);
}

function runEventsPath(root: string, runId: string): string {
  assertValidRunId(runId);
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
  const value = await readJsonFile<unknown>(runRecordPath(root, runId));
  const result = runRecordSchema.safeParse(value);
  if (!result.success) {
    throw new Error(
      `Run record "${runId}" is invalid: ${result.error.message}`,
    );
  }
  if (result.data.id !== runId) {
    throw new Error(
      `Run record "${runId}" has mismatched ID "${result.data.id}".`,
    );
  }
  return result.data as RunRecord;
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
