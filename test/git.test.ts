import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execa} from 'execa';
import {describe, expect, it} from 'vitest';
import {saveAutomation} from '../src/core/automations.js';
import {initializeProject} from '../src/core/config.js';
import {
  createIsolatedWorktree,
  inspectGit,
  WorktreeSetupError,
  type WorktreeInfo,
} from '../src/core/git.js';

describe('Git isolation', () => {
  it('rejects an unsafe run ID before it reaches the worktree path', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-run-path-'));
    try {
      await expect(
        createIsolatedWorktree(root, '../../escape', 'bug-fix'),
      ).rejects.toThrow('Invalid run ID');
    } finally {
      await rm(root, {recursive: true, force: true});
    }
  });

  it('creates a dedicated branch and copies DuetForge state', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-git-'));
    const isolationHome = path.join(root, 'isolation');
    const repository = path.join(root, 'repository');
    await execa('git', ['init', repository]);
    await execa('git', ['-C', repository, 'config', 'user.email', 'test@example.com']);
    await execa('git', ['-C', repository, 'config', 'user.name', 'DuetForge Test']);
    await writeFile(path.join(repository, 'README.md'), '# Fixture\n', 'utf8');
    await execa('git', ['-C', repository, 'add', 'README.md']);
    await execa('git', ['-C', repository, 'commit', '-m', 'Initial fixture']);
    await initializeProject(repository);
    await saveAutomation(repository, {
      name: 'Fixture Review',
      workflowId: 'review-refactor',
      goal: 'Review the isolated fixture',
    });

    let worktreePath: string | undefined;
    try {
      const info = await inspectGit(repository);
      expect(info.isRepository).toBe(true);
      expect(info.hasCommit).toBe(true);

      const worktree = await createIsolatedWorktree(
        repository,
        '2026-07-18-test-run',
        'bug-fix',
        {baseDirectory: isolationHome},
      );
      worktreePath = worktree.path;

      expect(worktree.branch).toContain('duetforge/bug-fix');
      expect(
        await readFile(
          path.join(worktree.projectPath, '.duetforge', 'config.json'),
          'utf8',
        ),
      ).toContain('"leader": "claude"');
      expect(
        await readFile(
          path.join(worktree.projectPath, '.duetforge', 'automations.json'),
          'utf8',
        ),
      ).toContain('"id": "fixture-review"');
      expect(
        await readFile(
          path.join(
            worktree.projectPath,
            '.duetforge',
            'automations.example.json',
          ),
          'utf8',
        ),
      ).toContain('"automations": []');

      const privateAutomationIgnore = await execa(
        'git',
        [
          '-C',
          worktree.projectPath,
          'check-ignore',
          '-q',
          '.duetforge/automations.json',
        ],
        {reject: false},
      );
      const exampleIgnore = await execa(
        'git',
        [
          '-C',
          worktree.projectPath,
          'check-ignore',
          '-q',
          '.duetforge/automations.example.json',
        ],
        {reject: false},
      );
      expect(privateAutomationIgnore.exitCode).toBe(0);
      expect(exampleIgnore.exitCode).toBe(1);
    } finally {
      if (worktreePath) {
        await execa(
          'git',
          ['-C', repository, 'worktree', 'remove', '--force', worktreePath],
          {reject: false},
        );
      }
      await rm(root, {recursive: true, force: true});
    }
  });

  it('reports created worktree metadata when state copying fails', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-git-fail-'));
    const isolationHome = path.join(root, 'isolation');
    const repository = path.join(root, 'repository');
    await execa('git', ['init', repository]);
    await execa(
      'git',
      ['-C', repository, 'config', 'user.email', 'test@example.com'],
    );
    await execa(
      'git',
      ['-C', repository, 'config', 'user.name', 'DuetForge Test'],
    );
    await writeFile(path.join(repository, 'README.md'), '# Fixture\n', 'utf8');
    await execa('git', ['-C', repository, 'add', 'README.md']);
    await execa('git', [
      '-C',
      repository,
      'commit',
      '-m',
      'Initial fixture',
    ]);
    await initializeProject(repository);
    await rm(path.join(repository, '.duetforge', 'config.json'));
    await mkdir(path.join(repository, '.duetforge', 'config.json'));

    let created: WorktreeInfo | undefined;
    try {
      await expect(
        createIsolatedWorktree(
          repository,
          'copy-failure-run',
          'bug-fix',
          {
            baseDirectory: isolationHome,
            onCreated: (worktree) => {
              created = worktree;
            },
          },
        ),
      ).rejects.toBeInstanceOf(WorktreeSetupError);
      expect(created).toBeDefined();
      await expect(access(created!.path)).resolves.toBeUndefined();
    } finally {
      if (created) {
        await execa(
          'git',
          ['-C', repository, 'worktree', 'remove', '--force', created.path],
          {reject: false},
        );
      }
      await rm(root, {recursive: true, force: true});
    }
  });
});
