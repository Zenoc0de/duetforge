import path from 'node:path';

export const DUETFORGE_DIR = '.duetforge';

export interface ProjectPaths {
  root: string;
  duetforge: string;
  config: string;
  automations: string;
  automationExamples: string;
  state: string;
  brief: string;
  tasks: string;
  acceptanceCriteria: string;
  buildLog: string;
  runs: string;
  lock: string;
}

export function resolveProjectPaths(root: string): ProjectPaths {
  const absoluteRoot = path.resolve(root);
  const duetforge = path.join(absoluteRoot, DUETFORGE_DIR);

  return {
    root: absoluteRoot,
    duetforge,
    config: path.join(duetforge, 'config.json'),
    automations: path.join(duetforge, 'automations.json'),
    automationExamples: path.join(duetforge, 'automations.example.json'),
    state: path.join(duetforge, 'state.json'),
    brief: path.join(duetforge, 'PROJECT_BRIEF.md'),
    tasks: path.join(duetforge, 'TASKS.md'),
    acceptanceCriteria: path.join(duetforge, 'ACCEPTANCE_CRITERIA.md'),
    buildLog: path.join(duetforge, 'BUILD_LOG.md'),
    runs: path.join(duetforge, 'runs'),
    lock: path.join(duetforge, 'run.lock'),
  };
}
