import {copyFile, realpath} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execa} from 'execa';
import {ensureDirectory, pathExists} from './files.js';
import {resolveProjectPaths} from './paths.js';
import {assertValidRunId} from './state.js';
import type {WorkflowId} from './types.js';

export interface GitInfo {
  isRepository: boolean;
  root?: string;
  branch?: string;
  dirty: boolean;
  hasCommit: boolean;
}

export interface WorktreeInfo {
  path: string;
  projectPath: string;
  branch: string;
}

export class WorktreeSetupError extends Error {
  public constructor(worktree: WorktreeInfo, cause: unknown) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    super(
      `Worktree ${worktree.path} was created, but setup failed: ${detail}`,
      {cause},
    );
    this.name = 'WorktreeSetupError';
  }
}

export interface GitWorktree {
  path: string;
  head?: string;
  branch?: string;
  bare: boolean;
  detached: boolean;
}

async function git(
  cwd: string,
  args: string[],
): Promise<{exitCode: number; stdout: string; stderr: string}> {
  try {
    const result = await execa('git', args, {
      cwd,
      reject: false,
      timeout: 30_000,
    });
    return {
      exitCode: result.exitCode ?? 1,
      stdout: result.stdout,
      stderr: result.stderr,
    };
  } catch (error) {
    return {
      exitCode: 1,
      stdout: '',
      stderr: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function inspectGit(projectRoot: string): Promise<GitInfo> {
  const rootResult = await git(projectRoot, ['rev-parse', '--show-toplevel']);
  if (rootResult.exitCode !== 0) {
    return {isRepository: false, dirty: false, hasCommit: false};
  }

  const root = rootResult.stdout.trim();
  const [branchResult, statusResult, commitResult] = await Promise.all([
    git(root, ['branch', '--show-current']),
    git(root, ['status', '--porcelain']),
    git(root, ['rev-parse', '--verify', 'HEAD']),
  ]);

  return {
    isRepository: true,
    root,
    branch: branchResult.stdout.trim() || 'detached HEAD',
    dirty: Boolean(statusResult.stdout.trim()),
    hasCommit: commitResult.exitCode === 0,
  };
}

function safeSegment(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

async function copyDuetForgeState(
  sourceProject: string,
  targetProject: string,
): Promise<void> {
  const source = resolveProjectPaths(sourceProject);
  const target = resolveProjectPaths(targetProject);
  await ensureDirectory(target.duetforge);
  await ensureDirectory(target.runs);

  const names = [
    'config.json',
    'automations.json',
    'automations.example.json',
    'PROJECT_BRIEF.md',
    'TASKS.md',
    'ACCEPTANCE_CRITERIA.md',
    'BUILD_LOG.md',
    '.gitignore',
  ];
  for (const name of names) {
    const from = path.join(source.duetforge, name);
    if (await pathExists(from)) {
      await copyFile(from, path.join(target.duetforge, name));
    }
  }
}

export async function createIsolatedWorktree(
  projectRoot: string,
  runId: string,
  workflowId: WorkflowId,
  options: {
    baseDirectory?: string;
    onCreated?: (worktree: WorktreeInfo) => void | Promise<void>;
  } = {},
): Promise<WorktreeInfo> {
  assertValidRunId(runId);
  const info = await inspectGit(projectRoot);
  if (!info.isRepository || !info.root) {
    throw new Error('Worktree isolation requires a Git repository.');
  }
  if (!info.hasCommit) {
    throw new Error(
      'Worktree isolation requires at least one Git commit. Commit the project foundation first.',
    );
  }

  const [repositoryRoot, resolvedProjectRoot] = await Promise.all([
    realpath(info.root),
    realpath(projectRoot),
  ]);
  const relativeProjectPath = path.relative(
    repositoryRoot,
    resolvedProjectRoot,
  );
  if (relativeProjectPath.startsWith('..')) {
    throw new Error('The project path is outside its Git repository root.');
  }

  const suffix = safeSegment(runId).slice(-20);
  const repositoryName = safeSegment(path.basename(repositoryRoot)) || 'project';
  const branch = `duetforge/${safeSegment(workflowId)}-${suffix}`;
  const worktreePath = path.join(
    options.baseDirectory ?? path.join(os.homedir(), '.duetforge'),
    'worktrees',
    repositoryName,
    runId,
  );
  await ensureDirectory(path.dirname(worktreePath));

  const result = await git(repositoryRoot, [
    'worktree',
    'add',
    '-b',
    branch,
    worktreePath,
    'HEAD',
  ]);
  if (result.exitCode !== 0) {
    throw new Error(
      result.stderr.trim() || 'Git could not create the isolated worktree.',
    );
  }

  const worktree = {
    path: worktreePath,
    projectPath: path.join(worktreePath, relativeProjectPath),
    branch,
  };
  try {
    await options.onCreated?.(worktree);
    await copyDuetForgeState(projectRoot, worktree.projectPath);
  } catch (error) {
    throw new WorktreeSetupError(worktree, error);
  }

  return worktree;
}

export async function listGitWorktrees(
  projectRoot: string,
): Promise<GitWorktree[]> {
  const info = await inspectGit(projectRoot);
  if (!info.isRepository || !info.root) {
    return [];
  }

  const result = await git(info.root, ['worktree', 'list', '--porcelain']);
  if (result.exitCode !== 0) {
    throw new Error(result.stderr.trim() || 'Could not list Git worktrees.');
  }

  const records: GitWorktree[] = [];
  let current: Partial<GitWorktree> = {};
  const finish = (): void => {
    if (current.path) {
      records.push({
        path: current.path,
        bare: current.bare ?? false,
        detached: current.detached ?? false,
        ...(current.head ? {head: current.head} : {}),
        ...(current.branch ? {branch: current.branch} : {}),
      });
    }
    current = {};
  };

  for (const line of `${result.stdout}\n`.split('\n')) {
    if (!line) {
      finish();
    } else if (line.startsWith('worktree ')) {
      current.path = line.slice('worktree '.length);
    } else if (line.startsWith('HEAD ')) {
      current.head = line.slice('HEAD '.length);
    } else if (line.startsWith('branch ')) {
      current.branch = line.slice('branch '.length);
    } else if (line === 'bare') {
      current.bare = true;
    } else if (line === 'detached') {
      current.detached = true;
    }
  }

  return records;
}

export async function removeIsolatedWorktree(
  projectRoot: string,
  worktreePath: string,
): Promise<void> {
  const info = await inspectGit(projectRoot);
  if (!info.isRepository || !info.root) {
    throw new Error('Worktree cleanup requires a Git repository.');
  }

  const managedRoot = path.resolve(
    os.homedir(),
    '.duetforge',
    'worktrees',
  );
  const target = path.resolve(worktreePath);
  const relative = path.relative(managedRoot, target);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('Refusing to remove a worktree outside DuetForge storage.');
  }

  const result = await git(info.root, ['worktree', 'remove', target]);
  if (result.exitCode !== 0) {
    throw new Error(
      result.stderr.trim() ||
        'Git refused to remove the worktree. Commit or clean its changes first.',
    );
  }
}
