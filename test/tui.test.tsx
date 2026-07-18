import React from 'react';
import {render} from 'ink-testing-library';
import {describe, expect, it} from 'vitest';
import {
  GoalScreen,
  Header,
  HomeScreen,
  type MenuAction,
} from '../src/tui/App.js';
import {WORKFLOWS} from '../src/workflows/catalog.js';

describe('terminal UI', () => {
  it('renders the product identity and project path', () => {
    const view = render(<Header projectRoot="/tmp/example" />);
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
});
