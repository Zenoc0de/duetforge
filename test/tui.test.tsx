import React from 'react';
import {render} from 'ink-testing-library';
import {describe, expect, it} from 'vitest';
import {
  finishRun,
  GoalScreen,
  Header,
  HomeScreen,
  type MenuAction,
} from '../src/tui/App.js';
import {WORKFLOWS} from '../src/workflows/catalog.js';
import type {RunRecord} from '../src/core/types.js';

describe('terminal UI', () => {
  it('renders the product identity and project path', () => {
    const view = render(<Header projectRoot="/tmp/example" />);
    expect(view.lastFrame()).toContain('DD  U U EEE TTT');
    expect(view.lastFrame()).toContain('FFF  O  RR   GG EEE');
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
});
