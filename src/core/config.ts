import path from 'node:path';
import {z} from 'zod';
import {
  ensureDirectory,
  pathExists,
  readJsonFile,
  writeJsonAtomic,
  writeTextAtomic,
} from './files.js';
import {resolveProjectPaths} from './paths.js';
import type {InitResult, ProjectConfig, ProjectState} from './types.js';

const projectConfigSchema = z.object({
  schemaVersion: z.literal(1),
  projectName: z.string().min(1),
  leader: z.literal('claude'),
  implementer: z.literal('codex'),
  defaults: z.object({
    sandbox: z.enum(['read-only', 'workspace-write']),
    approvalPolicy: z.enum(['untrusted', 'on-request', 'never']),
  }),
  createdAt: z.iso.datetime(),
});

const projectStateSchema = z.object({
  schemaVersion: z.literal(1),
  currentRunId: z.string().optional(),
  recentRunIds: z.array(z.string()),
  updatedAt: z.iso.datetime(),
});

const INITIAL_FILES = {
  'PROJECT_BRIEF.md': `# Project Brief

## Problem

Describe the user problem this project solves.

## Users

Describe the primary users and their context.

## Outcome

Describe the smallest valuable outcome.

## Constraints

- Add technical, product, security, and delivery constraints here.
`,
  'TASKS.md': `# Tasks

## Ready

- [ ] Define the first vertical slice.

## In Progress

## Done
`,
  'ACCEPTANCE_CRITERIA.md': `# Acceptance Criteria

- [ ] The requested behavior is implemented.
- [ ] Relevant tests pass.
- [ ] Existing behavior is not unintentionally changed.
- [ ] Risks and limitations are documented.
`,
  'BUILD_LOG.md': `# Build Log

DuetForge records durable decisions and verified outcomes here.
`,
  '.gitignore': `runs/
state.json
run.lock
automations.json
*.tmp
`,
} as const;

export async function initializeProject(
  root: string,
  options: {force?: boolean} = {},
): Promise<InitResult> {
  const paths = resolveProjectPaths(root);
  await ensureDirectory(paths.root);
  await ensureDirectory(paths.duetforge);
  await ensureDirectory(paths.runs);

  const now = new Date().toISOString();
  const config: ProjectConfig = {
    schemaVersion: 1,
    projectName: path.basename(paths.root),
    leader: 'claude',
    implementer: 'codex',
    defaults: {
      sandbox: 'workspace-write',
      approvalPolicy: 'never',
    },
    createdAt: now,
  };
  const state: ProjectState = {
    schemaVersion: 1,
    recentRunIds: [],
    updatedAt: now,
  };
  const automations = {
    schemaVersion: 1,
    automations: [],
    updatedAt: now,
  };

  const entries: Array<[string, string]> = [
    [paths.config, `${JSON.stringify(config, null, 2)}\n`],
    [paths.automations, `${JSON.stringify(automations, null, 2)}\n`],
    [
      paths.automationExamples,
      `${JSON.stringify(automations, null, 2)}\n`,
    ],
    [paths.state, `${JSON.stringify(state, null, 2)}\n`],
    ...Object.entries(INITIAL_FILES).map(([name, content]) => [
      path.join(paths.duetforge, name),
      content,
    ] as [string, string]),
  ];

  const created: string[] = [];
  const skipped: string[] = [];

  for (const [target, content] of entries) {
    const relative = path.relative(paths.root, target);
    if (!options.force && (await pathExists(target))) {
      skipped.push(relative);
      continue;
    }

    await writeTextAtomic(target, content);
    created.push(relative);
  }

  return {root: paths.root, created, skipped};
}

export async function loadProjectConfig(
  root: string,
): Promise<ProjectConfig> {
  const paths = resolveProjectPaths(root);
  const value = await readJsonFile<unknown>(paths.config);
  return projectConfigSchema.parse(value);
}

export async function loadProjectState(root: string): Promise<ProjectState> {
  const paths = resolveProjectPaths(root);
  let value: unknown;
  try {
    value = await readJsonFile<unknown>(paths.state);
  } catch (error) {
    const code =
      error instanceof Error && 'code' in error
        ? (error as NodeJS.ErrnoException).code
        : undefined;
    if (code === 'ENOENT') {
      return {
        schemaVersion: 1,
        recentRunIds: [],
        updatedAt: new Date().toISOString(),
      };
    }
    if (error instanceof SyntaxError) {
      throw new Error(`Project state is corrupt: ${error.message}`, {
        cause: error,
      });
    }
    throw error;
  }

  try {
    return projectStateSchema.parse(value) as ProjectState;
  } catch (error) {
    throw new Error(
      `Project state is corrupt: ${
        error instanceof Error ? error.message : String(error)
      }`,
      {cause: error},
    );
  }
}

export async function saveProjectState(
  root: string,
  state: ProjectState,
): Promise<void> {
  projectStateSchema.parse(state);
  await writeJsonAtomic(resolveProjectPaths(root).state, state);
}

export async function isProjectInitialized(root: string): Promise<boolean> {
  return pathExists(resolveProjectPaths(root).config);
}
