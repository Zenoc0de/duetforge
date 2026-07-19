import {
  mkdtemp,
  readFile,
  rm,
  unlink,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {
  initializeProject,
  isProjectInitialized,
  loadProjectConfig,
  loadProjectState,
} from '../src/core/config.js';
import {resolveProjectPaths} from '../src/core/paths.js';
import {updateProjectRunState} from '../src/core/state.js';

const temporaryDirectories: string[] = [];

async function temporaryProject(): Promise<string> {
  const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-config-'));
  temporaryDirectories.push(root);
  return root;
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((root) =>
      rm(root, {recursive: true, force: true}),
    ),
  );
});

describe('project initialization', () => {
  it('creates durable project state without replacing existing files', async () => {
    const root = await temporaryProject();
    const first = await initializeProject(root);
    const second = await initializeProject(root);

    expect(first.created).toContain('.duetforge/config.json');
    expect(first.created).toContain('.duetforge/automations.json');
    expect(first.created).toContain(
      '.duetforge/automations.example.json',
    );
    expect(first.created).toContain('.duetforge/PROJECT_BRIEF.md');
    expect(second.created).toEqual([]);
    expect(second.skipped).toContain('.duetforge/config.json');
    expect(await isProjectInitialized(root)).toBe(true);

    const config = await loadProjectConfig(root);
    const state = await loadProjectState(root);
    expect(config.projectName).toBe(path.basename(root));
    expect(config.defaults).toEqual({
      sandbox: 'workspace-write',
      approvalPolicy: 'never',
    });
    expect(state.recentRunIds).toEqual([]);
  });

  it('keeps private state out of version control', async () => {
    const root = await temporaryProject();
    await initializeProject(root);

    const ignore = await readFile(
      path.join(root, '.duetforge', '.gitignore'),
      'utf8',
    );
    expect(ignore).toContain('runs/');
    expect(ignore).toContain('run.lock');
    expect(ignore).toContain('state.json');
    expect(ignore).toContain('automations.json');

    const examples = JSON.parse(
      await readFile(
        path.join(
          root,
          '.duetforge',
          'automations.example.json',
        ),
        'utf8',
      ),
    ) as {automations: unknown[]};
    expect(examples.automations).toEqual([]);
  });

  it('treats an absent runtime state file as empty recoverable state', async () => {
    const root = await temporaryProject();
    await initializeProject(root);
    await unlink(resolveProjectPaths(root).state);

    expect(await isProjectInitialized(root)).toBe(true);
    await expect(loadProjectState(root)).resolves.toMatchObject({
      schemaVersion: 1,
      recentRunIds: [],
    });

    await updateProjectRunState(root, 'recovered-run', 'failed');
    expect((await loadProjectState(root)).recentRunIds).toEqual([
      'recovered-run',
    ]);
  });

  it('still rejects a corrupt runtime state file', async () => {
    const root = await temporaryProject();
    await initializeProject(root);
    await writeFile(resolveProjectPaths(root).state, '{not-json}\n');

    await expect(loadProjectState(root)).rejects.toThrow(
      /^Project state is corrupt:/,
    );
  });
});
