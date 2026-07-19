import React from 'react';
import {render} from 'ink-testing-library';
import {describe, expect, it} from 'vitest';
import {
  AutomationNameScreen,
  AutomationsScreen,
  finishRun,
  GoalScreen,
  Header,
  HomeScreen,
  RunningScreen,
  type MenuAction,
} from '../src/tui/App.js';
import {WORKFLOWS} from '../src/workflows/catalog.js';
import type {
  Automation,
  RunEvent,
  RunRecord,
} from '../src/core/types.js';

describe('terminal UI', () => {
  it('renders the product identity and project path', () => {
    const view = render(<Header projectRoot="/tmp/example" />);
    expect(view.lastFrame()).toContain('DDDD   U   U  EEEEE  TTTTT');
    expect(view.lastFrame()).toContain('FFFFF   OOO   RRRR    GGG   EEEEE');
    expect(view.lastFrame()).toContain('TTTTT   FFFFF');
    expect(view.lastFrame()).toContain('DDDD    UUU   EEEEE    T');
    expect(view.lastFrame()).toContain('F       OOO   R  RR   GGG   EEEEE');
    expect(view.lastFrame()).toContain('DUETFORGE');
    expect(view.lastFrame()).toContain('Two agents. One build.');
    expect(view.lastFrame()).toContain('/tmp/example');
  });

  it('renders a stable workflow menu and goal editor', () => {
    const actions: MenuAction[] = [
      {type: 'workflow', workflow: WORKFLOWS[0]!},
      {type: 'doctor', label: 'System doctor'},
      {type: 'runs', label: 'Recent runs'},
      {type: 'exit', label: 'Exit'},
    ];
    const home = render(
      <HomeScreen
        actions={actions}
        selected={0}
        initialized={true}
      />,
    );
    const goal = render(
      <GoalScreen workflow={WORKFLOWS[0]!} goal="Ship a useful slice" />,
    );

    expect(home.lastFrame()).toContain('New application');
    expect(home.lastFrame()).toContain('System doctor');
    expect(goal.lastFrame()).toContain('Ship a useful slice');
  });

  it('keeps a completed result when the post-run refresh fails', async () => {
    const run: RunRecord = {
      schemaVersion: 1,
      id: 'completed-run',
      workflowId: 'bug-fix',
      goal: 'Preserve the result',
      status: 'completed',
      projectRoot: '/tmp/example',
      startedAt: '2026-07-18T00:00:00.000Z',
      updatedAt: '2026-07-18T00:01:00.000Z',
      completedAt: '2026-07-18T00:01:00.000Z',
    };
    let completed: RunRecord | undefined;
    const executionErrors: unknown[] = [];
    const refreshErrors: unknown[] = [];

    await finishRun(
      Promise.resolve({run, prompt: 'prompt'}),
      () => Promise.reject(new Error('refresh failed')),
      (value) => {
        completed = value;
      },
      (error) => {
        executionErrors.push(error);
      },
      (error) => {
        refreshErrors.push(error);
      },
    );

    expect(completed).toBe(run);
    expect(completed?.status).toBe('completed');
    expect(executionErrors).toEqual([]);
    expect(refreshErrors[0]).toEqual(new Error('refresh failed'));
  });

  it('renders automation naming and saved automation screens', () => {
    const automation: Automation = {
      id: 'release-check',
      name: 'Release Check',
      workflowId: 'review-refactor',
      goal: 'Review the release candidate',
      useWorktree: true,
      createdAt: '2026-07-18T00:00:00.000Z',
      updatedAt: '2026-07-18T00:00:00.000Z',
    };
    const naming = render(
      <AutomationNameScreen
        workflow={WORKFLOWS[0]!}
        goal="Build the first slice"
        name="First slice"
        useWorktree={false}
        saving={false}
      />,
    );
    const saved = render(
      <AutomationsScreen automations={[automation]} selected={0} />,
    );

    expect(naming.lastFrame()).toContain('Save automation');
    expect(naming.lastFrame()).toContain('First slice');
    expect(saved.lastFrame()).toContain('Release Check');
    expect(saved.lastFrame()).toContain('Review the release candidate');
    expect(saved.lastFrame()).toContain('worktree');
  });

  it('renders the live agent conversation and activity views', () => {
    const events: RunEvent[] = [
      {
        timestamp: '2026-07-18T00:00:00.000Z',
        kind: 'tool',
        message: 'New Codex session',
      },
      {
        timestamp: '2026-07-18T00:00:01.000Z',
        kind: 'conversation',
        message: 'Inspection / review',
        detail: 'Inspect the repository and identify risks.',
        speaker: 'claude',
        recipient: 'codex',
      },
      {
        timestamp: '2026-07-18T00:00:02.000Z',
        kind: 'conversation',
        message: 'Inspection / review response',
        detail: 'The repository is healthy.',
        speaker: 'codex',
        recipient: 'claude',
      },
    ];
    const conversation = render(
      <RunningScreen
        workflow={WORKFLOWS[0]!}
        events={events}
        spinner="|"
        view="conversation"
        conversationOffset={0}
      />,
    );
    const previousTurn = render(
      <RunningScreen
        workflow={WORKFLOWS[0]!}
        events={events}
        spinner="|"
        view="conversation"
        conversationOffset={1}
      />,
    );
    const activity = render(
      <RunningScreen
        workflow={WORKFLOWS[0]!}
        events={events}
        spinner="|"
        view="activity"
        conversationOffset={0}
      />,
    );

    expect(conversation.lastFrame()).toContain('CODEX -> CLAUDE');
    expect(conversation.lastFrame()).toContain('The repository is healthy.');
    expect(previousTurn.lastFrame()).toContain('CLAUDE -> CODEX');
    expect(previousTurn.lastFrame()).toContain('identify risks');
    expect(activity.lastFrame()).toContain('New Codex session');
    expect(activity.lastFrame()).not.toContain('The repository is healthy.');
  });
});
