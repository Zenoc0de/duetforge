import type {WorkflowDefinition, WorkflowId} from '../core/types.js';

export const WORKFLOWS: readonly WorkflowDefinition[] = [
  {
    id: 'new-app',
    label: 'New application',
    summary: 'Turn a product goal into a tested first vertical slice.',
    outcome: 'A runnable application foundation with one complete user journey.',
    phases: ['Discover', 'Specify', 'Build', 'Verify', 'Review'],
    instructions: [
      'Clarify the audience, primary job, constraints, and smallest valuable journey.',
      'Choose a conservative stack and explain material tradeoffs.',
      'Build one end-to-end vertical slice before expanding breadth.',
      'Include setup, tests, error states, and a useful README.',
    ],
  },
  {
    id: 'web-app',
    label: 'Web application',
    summary: 'Build or extend a production-minded web experience.',
    outcome: 'A responsive, accessible, tested web workflow.',
    phases: ['Inspect', 'UX contract', 'Implement', 'Browser verify', 'Review'],
    instructions: [
      'Define the user journey, information hierarchy, and responsive behavior.',
      'Follow the existing design system when one exists.',
      'Cover loading, empty, error, success, keyboard, and mobile states.',
      'Verify behavior in a real browser and report accessibility risks.',
    ],
  },
  {
    id: 'test-suite',
    label: 'Test suite',
    summary: 'Map risk and add tests that catch meaningful regressions.',
    outcome: 'A focused, maintainable test suite with verified failure sensitivity.',
    phases: ['Risk map', 'Baseline', 'Add tests', 'Failure check', 'Report'],
    instructions: [
      'Prioritize business-critical behavior and historically fragile boundaries.',
      'Match the repository test framework and fixture patterns.',
      'Prove important tests fail when the target behavior is broken.',
      'Avoid implementation-coupled assertions and low-signal coverage padding.',
    ],
  },
  {
    id: 'bug-fix',
    label: 'Bug fix',
    summary: 'Reproduce, diagnose, fix, and prevent a regression.',
    outcome: 'A minimal fix with a regression test and root-cause explanation.',
    phases: ['Reproduce', 'Diagnose', 'Fix', 'Regress', 'Review'],
    instructions: [
      'Establish a reliable reproduction before changing code.',
      'Identify the root cause and affected behavioral boundary.',
      'Keep the patch narrow and preserve unrelated work.',
      'Add a regression test and run the nearest broader test suite.',
    ],
  },
  {
    id: 'review-refactor',
    label: 'Review and refactor',
    summary: 'Find concrete risks, then improve code without changing behavior.',
    outcome: 'Evidence-backed findings and a verified, scoped refactor.',
    phases: ['Inspect', 'Findings', 'Plan', 'Refactor', 'Verify'],
    instructions: [
      'Lead with correctness, security, and regression risks.',
      'Ground findings in files, behavior, and reproducible evidence.',
      'Refactor only where it removes demonstrated complexity or duplication.',
      'Run focused and shared-contract tests after the change.',
    ],
  },
] as const;

export function getWorkflow(id: WorkflowId): WorkflowDefinition {
  const workflow = WORKFLOWS.find((candidate) => candidate.id === id);
  if (!workflow) {
    throw new Error(`Unknown workflow: ${id}`);
  }

  return workflow;
}

export function isWorkflowId(value: string): value is WorkflowId {
  return WORKFLOWS.some((workflow) => workflow.id === value);
}
