import {z} from 'zod';
import {isProjectInitialized} from './config.js';
import {readJsonFile, writeJsonAtomic} from './files.js';
import {resolveProjectPaths} from './paths.js';
import {
  WORKFLOW_IDS,
  type Automation,
  type AutomationStore,
  type WorkflowId,
} from './types.js';

const AUTOMATION_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,59}$/;

const automationIdSchema = z
  .string()
  .regex(
    AUTOMATION_ID_PATTERN,
    'must contain only lowercase letters, numbers, and hyphens',
  );

const automationSchema = z
  .object({
    id: automationIdSchema,
    name: z.string().trim().min(1).max(80),
    workflowId: z.enum(WORKFLOW_IDS),
    goal: z.string().trim().min(1).max(10_000),
    useWorktree: z.boolean(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .strict();

const automationStoreSchema = z
  .object({
    schemaVersion: z.literal(1),
    automations: z.array(automationSchema),
    updatedAt: z.iso.datetime(),
  })
  .strict()
  .superRefine((store, context) => {
    const ids = new Set<string>();
    store.automations.forEach((automation, index) => {
      if (ids.has(automation.id)) {
        context.addIssue({
          code: 'custom',
          message: `duplicate automation ID "${automation.id}"`,
          path: ['automations', index, 'id'],
        });
      }
      ids.add(automation.id);
    });
  });

export interface SaveAutomationInput {
  name: string;
  workflowId: WorkflowId;
  goal: string;
  useWorktree?: boolean;
  replace?: boolean;
}

function emptyAutomationStore(): AutomationStore {
  return {
    schemaVersion: 1,
    automations: [],
    updatedAt: new Date().toISOString(),
  };
}

async function requireInitializedProject(root: string): Promise<void> {
  if (!(await isProjectInitialized(root))) {
    throw new Error(
      'This project is not initialized. Run "duetforge init" first.',
    );
  }
}

async function loadAutomationStore(root: string): Promise<AutomationStore> {
  await requireInitializedProject(root);
  let value: unknown;
  try {
    value = await readJsonFile<unknown>(resolveProjectPaths(root).automations);
  } catch (error) {
    const code =
      error instanceof Error && 'code' in error
        ? (error as NodeJS.ErrnoException).code
        : undefined;
    if (code === 'ENOENT') {
      return emptyAutomationStore();
    }
    if (error instanceof SyntaxError) {
      throw new Error(`Automation state is corrupt: ${error.message}`, {
        cause: error,
      });
    }
    throw error;
  }

  try {
    return automationStoreSchema.parse(value) as AutomationStore;
  } catch (error) {
    throw new Error(
      `Automation state is corrupt: ${
        error instanceof Error ? error.message : String(error)
      }`,
      {cause: error},
    );
  }
}

async function saveAutomationStore(
  root: string,
  store: AutomationStore,
): Promise<void> {
  automationStoreSchema.parse(store);
  await writeJsonAtomic(resolveProjectPaths(root).automations, store);
}

export function automationIdFromName(name: string): string {
  const id = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  if (!id) {
    throw new Error(
      'Automation names must contain at least one ASCII letter or number.',
    );
  }
  return id;
}

export function assertValidAutomationId(id: string): void {
  const result = automationIdSchema.safeParse(id);
  if (!result.success) {
    throw new Error(
      `Invalid automation ID "${id}". Automation IDs ${
        result.error.issues[0]?.message
      }.`,
    );
  }
}

export async function listAutomations(root: string): Promise<Automation[]> {
  const store = await loadAutomationStore(root);
  return [...store.automations].sort((left, right) =>
    left.id < right.id ? -1 : left.id > right.id ? 1 : 0,
  );
}

export async function getAutomation(
  root: string,
  id: string,
): Promise<Automation> {
  assertValidAutomationId(id);
  const automation = (await listAutomations(root)).find(
    (candidate) => candidate.id === id,
  );
  if (!automation) {
    throw new Error(`Automation "${id}" was not found.`);
  }
  return automation;
}

export async function saveAutomation(
  root: string,
  input: SaveAutomationInput,
): Promise<Automation> {
  const name = input.name.trim();
  const goal = input.goal.trim();
  const id = automationIdFromName(name);
  if (!goal) {
    throw new Error('A non-empty automation goal is required.');
  }

  const store = await loadAutomationStore(root);
  const existing = store.automations.find(
    (candidate) => candidate.id === id,
  );
  if (existing && !input.replace) {
    throw new Error(
      `Automation "${id}" already exists. Use --replace to update it.`,
    );
  }

  const now = new Date().toISOString();
  const automation: Automation = {
    id,
    name,
    workflowId: input.workflowId,
    goal,
    useWorktree: input.useWorktree ?? false,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  const automations = [
    ...store.automations.filter((candidate) => candidate.id !== id),
    automation,
  ].sort((left, right) =>
    left.id < right.id ? -1 : left.id > right.id ? 1 : 0,
  );
  await saveAutomationStore(root, {
    schemaVersion: 1,
    automations,
    updatedAt: now,
  });
  return automation;
}

export async function removeAutomation(
  root: string,
  id: string,
): Promise<Automation> {
  assertValidAutomationId(id);
  const store = await loadAutomationStore(root);
  const automation = store.automations.find(
    (candidate) => candidate.id === id,
  );
  if (!automation) {
    throw new Error(`Automation "${id}" was not found.`);
  }

  await saveAutomationStore(root, {
    schemaVersion: 1,
    automations: store.automations.filter(
      (candidate) => candidate.id !== id,
    ),
    updatedAt: new Date().toISOString(),
  });
  return automation;
}
