export const WORKFLOW_IDS = [
  'new-app',
  'web-app',
  'test-suite',
  'bug-fix',
  'review-refactor',
] as const;

export type WorkflowId = (typeof WORKFLOW_IDS)[number];

export type CheckStatus = 'pass' | 'warn' | 'fail';

export interface DoctorCheck {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
  remedy?: string;
}

export interface DoctorReport {
  status: CheckStatus;
  checkedAt: string;
  projectRoot: string;
  checks: DoctorCheck[];
}

export interface WorkflowDefinition {
  id: WorkflowId;
  label: string;
  summary: string;
  outcome: string;
  phases: readonly string[];
  instructions: readonly string[];
}

export interface Automation {
  id: string;
  name: string;
  workflowId: WorkflowId;
  goal: string;
  useWorktree: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AutomationStore {
  schemaVersion: 1;
  automations: Automation[];
  updatedAt: string;
}

export type SandboxMode = 'read-only' | 'workspace-write';
export type ApprovalPolicy = 'untrusted' | 'on-request' | 'never';

export interface ProjectConfig {
  schemaVersion: 1;
  projectName: string;
  leader: 'claude';
  implementer: 'codex';
  defaults: {
    sandbox: SandboxMode;
    approvalPolicy: ApprovalPolicy;
  };
  createdAt: string;
}

export type RunStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type RunEventKind =
  | 'run'
  | 'phase'
  | 'agent'
  | 'tool'
  | 'conversation'
  | 'result'
  | 'warning'
  | 'error';

export type AgentId = 'claude' | 'codex';

export interface RunEvent {
  timestamp: string;
  kind: RunEventKind;
  message: string;
  detail?: string;
  speaker?: AgentId;
  recipient?: AgentId;
  exchangeId?: string;
  threadId?: string;
}

export interface RunRecord {
  schemaVersion: 1;
  id: string;
  workflowId: WorkflowId;
  goal: string;
  status: RunStatus;
  projectRoot: string;
  executionRoot?: string;
  worktree?: {
    path: string;
    branch: string;
  };
  startedAt: string;
  updatedAt: string;
  completedAt?: string;
  claudeSessionId?: string;
  summary?: string;
  error?: string;
}

export interface ProjectState {
  schemaVersion: 1;
  currentRunId?: string;
  recentRunIds: string[];
  updatedAt: string;
}

export interface InitResult {
  root: string;
  created: string[];
  skipped: string[];
}
