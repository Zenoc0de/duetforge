import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Box, Text, useApp, useInput} from 'ink';
import {
  listAutomations,
  saveAutomation,
} from '../core/automations.js';
import {
  initializeProject,
  isProjectInitialized,
} from '../core/config.js';
import {runDoctor} from '../core/doctor.js';
import {inspectGit, type GitInfo} from '../core/git.js';
import {
  runWorkflow,
  type RunWorkflowResult,
} from '../core/orchestrator.js';
import {recentRuns} from '../core/state.js';
import {configureBridge} from '../core/setup.js';
import {WORKFLOWS} from '../workflows/catalog.js';
import {VERSION} from '../version.js';
import type {
  Automation,
  DoctorReport,
  RunEvent,
  RunRecord,
  WorkflowDefinition,
} from '../core/types.js';

type Screen =
  | 'home'
  | 'goal'
  | 'automation-name'
  | 'automations'
  | 'running'
  | 'doctor'
  | 'runs'
  | 'done';

export type RunView = 'conversation' | 'activity';

export type MenuAction =
  | {type: 'workflow'; workflow: WorkflowDefinition}
  | {type: 'init'; label: string}
  | {type: 'connect'; label: string}
  | {type: 'resume'; label: string; run: RunRecord}
  | {type: 'automations'; label: string}
  | {type: 'doctor'; label: string}
  | {type: 'runs'; label: string}
  | {type: 'exit'; label: string};

interface AppProps {
  projectRoot: string;
}

const SPINNER_FRAMES = ['-', '\\', '|', '/'] as const;
const DUET_LOGO = [
  'DDDD   U   U  EEEEE  TTTTT',
  'D   D  U   U  E        T  ',
  'D   D  U   U  EEEE     T  ',
  'D   D  U   U  E        T  ',
  'DDDD    UUU   EEEEE    T  ',
] as const;
const FORGE_LOGO = [
  'FFFFF   OOO   RRRR    GGG   EEEEE',
  'F      O   O  R   R  G      E    ',
  'FFFF   O   O  RRRR   G GGG  EEEE ',
  'F      O   O  R R    G   G  E    ',
  'F       OOO   R  RR   GGG   EEEEE',
] as const;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function finishRun(
  execution: Promise<RunWorkflowResult>,
  refresh: () => Promise<void>,
  onCompleted: (run: RunRecord) => void,
  onExecutionError: (error: unknown) => void,
  onRefreshError: (error: unknown) => void,
): Promise<void> {
  let run: RunRecord;
  try {
    ({run} = await execution);
  } catch (error) {
    onExecutionError(error);
    return;
  }

  onCompleted(run);
  try {
    await refresh();
  } catch (error) {
    onRefreshError(error);
  }
}

export function Logo(): React.JSX.Element {
  return (
    <Box flexDirection="column">
      {DUET_LOGO.map((line, index) => (
        <Box key={`${index}-${line}`}>
          <Text bold color="cyan">
            {line}
          </Text>
          <Text>   </Text>
          <Text bold color="magenta">
            {FORGE_LOGO[index]}
          </Text>
        </Box>
      ))}
    </Box>
  );
}

export function Header({projectRoot}: AppProps): React.JSX.Element {
  return (
    <Box flexDirection="column" marginBottom={1}>
      <Logo />
      <Text>
        <Text bold>DUETFORGE</Text> <Text dimColor>v{VERSION} | </Text>
        Two agents. One build.
      </Text>
      <Text dimColor>Project: {projectRoot}</Text>
    </Box>
  );
}

function Help({children}: {children: React.ReactNode}): React.JSX.Element {
  return (
    <Box marginTop={1}>
      <Text dimColor>{children}</Text>
    </Box>
  );
}

function StatusMarker({status}: {status: 'pass' | 'warn' | 'fail'}): React.JSX.Element {
  const text = status === 'pass' ? '[ok]' : status === 'warn' ? '[!]' : '[x]';
  const color = status === 'pass' ? 'green' : status === 'warn' ? 'yellow' : 'red';
  return <Text color={color}>{text}</Text>;
}

export function HomeScreen({
  actions,
  selected,
  initialized,
  doctor,
  notice,
}: {
  actions: MenuAction[];
  selected: number;
  initialized: boolean;
  doctor?: DoctorReport;
  notice?: string;
}): React.JSX.Element {
  return (
    <Box flexDirection="column">
      <Box marginBottom={1}>
        <Text>
          Project state:{' '}
          <Text color={initialized ? 'green' : 'yellow'}>
            {initialized ? 'ready' : 'not initialized'}
          </Text>
          {'  '}Connection:{' '}
          <Text
            color={
              doctor?.status === 'pass'
                ? 'green'
                : doctor?.status === 'fail'
                  ? 'red'
                  : 'yellow'
            }
          >
            {doctor ? doctor.status : 'checking'}
          </Text>
        </Text>
      </Box>
      <Text bold>Choose an action</Text>
      <Box flexDirection="column" marginTop={1}>
        {actions.map((action, index) => {
          const label =
            action.type === 'workflow' ? action.workflow.label : action.label;
          const description =
            action.type === 'workflow' ? action.workflow.summary : undefined;
          return (
            <Box key={`${action.type}-${label}`} flexDirection="column">
              <Text
                bold={selected === index}
                {...(selected === index ? {color: 'cyan' as const} : {})}
              >
                {selected === index ? '> ' : '  '}
                {label}
              </Text>
              {description && selected === index ? (
                <Text dimColor>    {description}</Text>
              ) : null}
            </Box>
          );
        })}
      </Box>
      {notice ? (
        <Box marginTop={1}>
          <Text color="yellow">{notice}</Text>
        </Box>
      ) : null}
      <Help>Up/Down move  Enter select  q quit</Help>
    </Box>
  );
}

export function GoalScreen({
  workflow,
  goal,
  useWorktree = false,
  gitInfo,
}: {
  workflow: WorkflowDefinition;
  goal: string;
  useWorktree?: boolean;
  gitInfo?: GitInfo;
}): React.JSX.Element {
  return (
    <Box flexDirection="column">
      <Text bold color="cyan">
        {workflow.label}
      </Text>
      <Text dimColor>{workflow.outcome}</Text>
      <Box marginTop={1}>
        <Text bold>Goal: </Text>
        <Text>{goal}</Text>
        <Text color="cyan">_</Text>
      </Box>
      <Box marginTop={1} flexDirection="column">
        <Text>
          Isolation:{' '}
          <Text color={useWorktree ? 'green' : 'yellow'}>
            {useWorktree ? 'dedicated Git worktree' : 'current checkout'}
          </Text>
        </Text>
        {gitInfo?.dirty ? (
          <Text dimColor>
            {useWorktree
              ? 'Uncommitted local changes are excluded; the worktree starts at HEAD.'
              : 'Existing uncommitted changes are visible and must be preserved.'}
          </Text>
        ) : null}
        {!gitInfo?.hasCommit ? (
          <Text dimColor>
            Worktree isolation becomes available after the first Git commit.
          </Text>
        ) : null}
      </Box>
      <Help>
        Enter run  Ctrl+S save  Tab toggle isolation  Esc back  Ctrl+C quit
      </Help>
    </Box>
  );
}

export function AutomationNameScreen({
  workflow,
  goal,
  name,
  useWorktree,
  saving,
  notice,
}: {
  workflow: WorkflowDefinition;
  goal: string;
  name: string;
  useWorktree: boolean;
  saving: boolean;
  notice?: string;
}): React.JSX.Element {
  return (
    <Box flexDirection="column">
      <Text bold color="cyan">
        Save automation
      </Text>
      <Text>
        Workflow: {workflow.label}
        {'  '}Isolation: {useWorktree ? 'Git worktree' : 'current checkout'}
      </Text>
      <Box marginTop={1}>
        <Text dimColor>Goal: {goal}</Text>
      </Box>
      <Box marginTop={1}>
        <Text bold>Name: </Text>
        <Text>{name}</Text>
        {saving ? <Text dimColor> saving</Text> : <Text color="cyan">_</Text>}
      </Box>
      {notice ? (
        <Box marginTop={1}>
          <Text color="yellow">{notice}</Text>
        </Box>
      ) : null}
      <Help>Enter save  Esc back  Ctrl+C quit</Help>
    </Box>
  );
}

export function AutomationsScreen({
  automations,
  selected,
  notice,
}: {
  automations: Automation[];
  selected: number;
  notice?: string;
}): React.JSX.Element {
  return (
    <Box flexDirection="column">
      <Text bold>Saved automations</Text>
      <Box flexDirection="column" marginTop={1}>
        {automations.length === 0 ? (
          <Text dimColor>No saved automations.</Text>
        ) : null}
        {automations.map((automation, index) => (
          <Box key={automation.id} flexDirection="column">
            <Text
              bold={selected === index}
              {...(selected === index ? {color: 'cyan' as const} : {})}
            >
              {selected === index ? '> ' : '  '}
              {automation.name}
            </Text>
            {selected === index ? (
              <>
                <Text dimColor>
                  {'    '}
                  {automation.workflowId}
                  {'  '}
                  {automation.useWorktree ? 'worktree' : 'checkout'}
                </Text>
                <Text dimColor>    {automation.goal}</Text>
              </>
            ) : null}
          </Box>
        ))}
      </Box>
      {notice ? (
        <Box marginTop={1}>
          <Text color="yellow">{notice}</Text>
        </Box>
      ) : null}
      <Help>Up/Down move  Enter run  Esc return</Help>
    </Box>
  );
}

function liveTurnText(value: string): string {
  const maximum = 1_200;
  return value.length <= maximum
    ? value
    : `${value.slice(0, maximum - 48)}\n\n[live view truncated; saved transcript has more]`;
}

export function RunningScreen({
  workflow,
  events,
  spinner,
  view,
  conversationOffset,
}: {
  workflow: WorkflowDefinition;
  events: RunEvent[];
  spinner: string;
  view: RunView;
  conversationOffset: number;
}): React.JSX.Element {
  const conversation = events.filter(
    (runEvent) => runEvent.kind === 'conversation',
  );
  const activity = events.filter(
    (runEvent) => runEvent.kind !== 'conversation',
  );
  const boundedConversationOffset = Math.min(
    Math.max(0, conversation.length - 1),
    conversationOffset,
  );
  const selectedTurn =
    conversation[
      Math.max(0, conversation.length - 1 - boundedConversationOffset)
    ];
  const selectedNumber = selectedTurn
    ? conversation.indexOf(selectedTurn) + 1
    : 0;
  const latestActivity = activity.at(-1);

  return (
    <Box flexDirection="column">
      <Text bold color="cyan">
        {spinner} Running {workflow.label}
      </Text>
      <Text dimColor>
        {view === 'conversation'
          ? 'Live Claude and Codex conversation'
          : 'Workflow activity'}
      </Text>
      {view === 'conversation' ? (
        <Box flexDirection="column" marginTop={1}>
          {selectedTurn ? (
            <>
              <Text bold>
                Turn {selectedNumber}/{conversation.length}
                {'  '}
                <Text
                  color={
                    selectedTurn.speaker === 'claude' ? 'cyan' : 'magenta'
                  }
                >
                  {selectedTurn.speaker?.toUpperCase()} -&gt;{' '}
                  {selectedTurn.recipient?.toUpperCase()}
                </Text>
                {'  '}
                <Text dimColor>{selectedTurn.message}</Text>
              </Text>
              <Box marginTop={1}>
                <Text>
                  {liveTurnText(selectedTurn.detail ?? '(empty response)')}
                </Text>
              </Box>
            </>
          ) : (
            <Text dimColor>Waiting for Claude to contact Codex...</Text>
          )}
          {latestActivity ? (
            <Box marginTop={1}>
              <Text dimColor>
                Activity: {latestActivity.message}
              </Text>
            </Box>
          ) : null}
        </Box>
      ) : (
        <Box flexDirection="column" marginTop={1}>
          {activity.slice(-10).map((runEvent, index) => (
            <Box key={`${runEvent.timestamp}-${index}`} flexDirection="column">
              <Text
                {...(runEvent.kind === 'error'
                  ? {color: 'red' as const}
                  : runEvent.kind === 'warning'
                    ? {color: 'yellow' as const}
                    : runEvent.kind === 'tool'
                      ? {color: 'magenta' as const}
                      : {})}
              >
                {runEvent.kind.padEnd(7)} {runEvent.message}
              </Text>
              {runEvent.detail ? (
                <Text dimColor>        {runEvent.detail}</Text>
              ) : null}
            </Box>
          ))}
        </Box>
      )}
      <Help>
        {view === 'conversation' ? (
          <>
            Up/Down browse turns  Tab activity  Ctrl+C cancel safely
          </>
        ) : (
          <>
            Tab conversation  Ctrl+C cancel safely
          </>
        )}
      </Help>
    </Box>
  );
}

function DoctorScreen({
  report,
}: {
  report: DoctorReport | undefined;
}): React.JSX.Element {
  if (!report) {
    return <Text>Checking local tools...</Text>;
  }

  return (
    <Box flexDirection="column">
      <Text bold>System doctor</Text>
      <Box flexDirection="column" marginTop={1}>
        {report.checks.map((check) => (
          <Box key={check.id} flexDirection="column">
            <Text>
              <StatusMarker status={check.status} /> {check.label}: {check.detail}
            </Text>
            {check.remedy ? (
              <Text color="yellow">     {check.remedy}</Text>
            ) : null}
          </Box>
        ))}
      </Box>
      <Help>Esc return</Help>
    </Box>
  );
}

function RunsScreen({runs}: {runs: RunRecord[]}): React.JSX.Element {
  return (
    <Box flexDirection="column">
      <Text bold>Recent runs</Text>
      <Box flexDirection="column" marginTop={1}>
        {runs.length === 0 ? <Text dimColor>No runs yet.</Text> : null}
        {runs.map((run) => (
          <Text key={run.id}>
            <Text
              color={
                run.status === 'completed'
                  ? 'green'
                  : run.status === 'failed'
                    ? 'red'
                    : 'yellow'
              }
            >
              {run.status.padEnd(9)}
            </Text>{' '}
            {run.workflowId.padEnd(15)} {run.goal}
          </Text>
        ))}
      </Box>
      <Help>Esc return</Help>
    </Box>
  );
}

function DoneScreen({
  run,
  notice,
}: {
  run: RunRecord | undefined;
  notice?: string;
}): React.JSX.Element {
  if (!run) {
    return <Text color="red">The run ended without a result.</Text>;
  }

  return (
    <Box flexDirection="column">
      <Text
        bold
        color={
          run.status === 'completed'
            ? 'green'
            : run.status === 'cancelled'
              ? 'yellow'
              : 'red'
        }
      >
        Run {run.status}
      </Text>
      <Text>Workflow: {run.workflowId}</Text>
      <Text>Run ID: {run.id}</Text>
      {run.summary ? (
        <Box flexDirection="column" marginTop={1}>
          <Text bold>Outcome</Text>
          <Text>
            {run.summary.length > 1_200
              ? `${run.summary.slice(0, 1_197)}...`
              : run.summary}
          </Text>
        </Box>
      ) : null}
      {run.error ? <Text color="red">Error: {run.error}</Text> : null}
      {notice ? <Text color="yellow">{notice}</Text> : null}
      <Help>Enter home  q quit</Help>
    </Box>
  );
}

export function App({projectRoot}: AppProps): React.JSX.Element {
  const {exit} = useApp();
  const [screen, setScreen] = useState<Screen>('home');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [initialized, setInitialized] = useState(false);
  const [doctor, setDoctor] = useState<DoctorReport>();
  const [gitInfo, setGitInfo] = useState<GitInfo>();
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [automationIndex, setAutomationIndex] = useState(0);
  const [automationName, setAutomationName] = useState('');
  const [automationSaving, setAutomationSaving] = useState(false);
  const [workflow, setWorkflow] = useState<WorkflowDefinition>();
  const [goal, setGoal] = useState('');
  const [recoveryFrom, setRecoveryFrom] = useState<RunRecord>();
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [result, setResult] = useState<RunRecord>();
  const [notice, setNotice] = useState<string>();
  const [spinnerIndex, setSpinnerIndex] = useState(0);
  const [useWorktree, setUseWorktree] = useState(false);
  const [runView, setRunView] = useState<RunView>('conversation');
  const [conversationOffset, setConversationOffset] = useState(0);
  const abortController = useRef<AbortController | undefined>(undefined);
  const refreshController = useRef<AbortController | undefined>(undefined);

  const actions = useMemo<MenuAction[]>(
    () => [
      ...WORKFLOWS.map(
        (candidate): MenuAction => ({
          type: 'workflow',
          workflow: candidate,
        }),
      ),
      ...(!initialized
        ? [{type: 'init' as const, label: 'Initialize this project'}]
        : []),
      ...(doctor?.checks.find((check) => check.id === 'mcp')?.status === 'fail'
        ? [{type: 'connect' as const, label: 'Connect Claude and Codex'}]
        : []),
      ...(runs[0] && runs[0].status !== 'completed'
        ? [
            {
              type: 'resume' as const,
              label: `Recover ${runs[0].workflowId}`,
              run: runs[0],
            },
          ]
        : []),
      ...(initialized
        ? [{type: 'automations' as const, label: 'Saved automations'}]
        : []),
      {type: 'doctor', label: 'System doctor'},
      {type: 'runs', label: 'Recent runs'},
      {type: 'exit', label: 'Exit'},
    ],
    [initialized, doctor, runs],
  );

  const refresh = async (): Promise<void> => {
    refreshController.current?.abort();
    const controller = new AbortController();
    refreshController.current = controller;

    try {
      const ready = await isProjectInitialized(projectRoot);
      const [nextGitInfo, nextRuns, nextAutomations] = await Promise.all([
        inspectGit(projectRoot),
        ready ? recentRuns(projectRoot) : Promise.resolve([]),
        ready ? listAutomations(projectRoot) : Promise.resolve([]),
      ]);
      if (controller.signal.aborted) {
        return;
      }

      setInitialized(ready);
      setGitInfo(nextGitInfo);
      setRuns(nextRuns);
      setAutomations(nextAutomations);

      const nextDoctor = await runDoctor(projectRoot, {
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setDoctor(nextDoctor);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        throw error;
      }
    } finally {
      if (refreshController.current === controller) {
        refreshController.current = undefined;
      }
    }
  };

  useEffect(() => {
    void refresh().catch((error: unknown) => {
      setNotice(`Refresh failed: ${errorMessage(error)}`);
    });
    return () => {
      refreshController.current?.abort();
    };
  }, [projectRoot]);

  useEffect(() => {
    setSelectedIndex((current) =>
      Math.min(current, Math.max(0, actions.length - 1)),
    );
  }, [actions.length]);

  useEffect(() => {
    setAutomationIndex((current) =>
      Math.min(current, Math.max(0, automations.length - 1)),
    );
  }, [automations.length]);

  useEffect(() => {
    if (screen !== 'running' || !workflow) {
      return;
    }

    const controller = new AbortController();
    abortController.current = controller;
    setEvents([]);
    setResult(undefined);
    setNotice(undefined);
    setRunView('conversation');
    setConversationOffset(0);

    const execution = runWorkflow({
      projectRoot,
      workflowId: workflow.id,
      goal,
      useWorktree,
      ...(recoveryFrom ? {recoveryFrom} : {}),
      signal: controller.signal,
      onEvent: (runEvent) => {
        setEvents((current) => [...current, runEvent].slice(-100));
        if (runEvent.kind === 'conversation') {
          setConversationOffset((current) =>
            current === 0 ? 0 : current + 1,
          );
        }
      },
    });
    void finishRun(
      execution,
      refresh,
      (run) => {
        setResult(run);
        setScreen('done');
      },
      (error) => {
        setResult({
          schemaVersion: 1,
          id: 'not-started',
          workflowId: workflow.id,
          goal,
          status: 'failed',
          projectRoot,
          startedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          completedAt: new Date().toISOString(),
          error: errorMessage(error),
        });
        setScreen('done');
      },
      (error) => {
        setNotice(
          `Run completed, but refresh failed: ${errorMessage(error)}`,
        );
      },
    ).catch((error: unknown) => {
      setNotice(`Could not finalize the run view: ${errorMessage(error)}`);
    });

    return () => {
      controller.abort();
      if (abortController.current === controller) {
        abortController.current = undefined;
      }
    };
  }, [screen, workflow, goal, projectRoot, recoveryFrom, useWorktree]);

  useEffect(() => {
    if (screen !== 'running') {
      return;
    }
    const timer = setInterval(() => {
      setSpinnerIndex((current) => (current + 1) % SPINNER_FRAMES.length);
    }, 120);
    return () => clearInterval(timer);
  }, [screen]);

  useInput((input, key) => {
    if (key.ctrl && input === 'c') {
      if (screen === 'running') {
        abortController.current?.abort();
      } else {
        exit();
      }
      return;
    }

    if (screen === 'running') {
      const conversationCount = events.filter(
        (runEvent) => runEvent.kind === 'conversation',
      ).length;
      if (key.tab) {
        setRunView((current) =>
          current === 'conversation' ? 'activity' : 'conversation',
        );
      } else if (
        runView === 'conversation' &&
        (key.upArrow || input === 'k')
      ) {
        setConversationOffset((current) =>
          Math.min(Math.max(0, conversationCount - 1), current + 1),
        );
      } else if (
        runView === 'conversation' &&
        (key.downArrow || input === 'j')
      ) {
        setConversationOffset((current) => Math.max(0, current - 1));
      }
      return;
    }

    if (screen === 'home') {
      if (input === 'q') {
        exit();
      } else if (key.upArrow || input === 'k') {
        setSelectedIndex((current) =>
          current === 0 ? actions.length - 1 : current - 1,
        );
      } else if (key.downArrow || input === 'j') {
        setSelectedIndex((current) => (current + 1) % actions.length);
      } else if (key.return) {
        const action = actions[selectedIndex];
        if (!action) {
          return;
        }
        if (action.type === 'exit') {
          exit();
        } else if (action.type === 'doctor') {
          setScreen('doctor');
        } else if (action.type === 'runs') {
          setScreen('runs');
        } else if (action.type === 'automations') {
          setAutomationIndex(0);
          setScreen('automations');
        } else if (action.type === 'init') {
          void initializeProject(projectRoot)
            .then((initResult) => {
              setNotice(
                `Initialized ${initResult.created.length} project files.`,
              );
              setSelectedIndex(0);
              return refresh();
            })
            .catch((error: unknown) => {
              setNotice(`Initialization failed: ${errorMessage(error)}`);
            });
        } else if (action.type === 'connect') {
          setNotice('Configuring the local MCP bridge...');
          void configureBridge()
            .then((setupResult) => {
              setNotice(setupResult.detail);
              return refresh();
            })
            .catch((error: unknown) => {
              setNotice(`Bridge setup failed: ${errorMessage(error)}`);
            });
        } else if (action.type === 'resume') {
          const selected = WORKFLOWS.find(
            (candidate) => candidate.id === action.run.workflowId,
          );
          if (selected) {
            setWorkflow(selected);
            setGoal(action.run.goal);
            setRecoveryFrom(action.run);
            setUseWorktree(false);
            setScreen('running');
          }
        } else if (!initialized) {
          setNotice('Initialize this project before starting a workflow.');
        } else {
          setWorkflow(action.workflow);
          setGoal('');
          setRecoveryFrom(undefined);
          setUseWorktree(false);
          setScreen('goal');
        }
      }
      return;
    }

    if (screen === 'goal') {
      if (key.escape) {
        setScreen('home');
      } else if (key.ctrl && input === 's' && goal.trim()) {
        setAutomationName('');
        setNotice(undefined);
        setScreen('automation-name');
      } else if (key.tab) {
        if (gitInfo?.hasCommit) {
          setUseWorktree((current) => !current);
        }
      } else if (key.return && goal.trim()) {
        setScreen('running');
      } else if (key.backspace || key.delete) {
        setGoal((current) => Array.from(current).slice(0, -1).join(''));
      } else if (input && !key.ctrl && !key.meta) {
        setGoal((current) => `${current}${input.replace(/[\r\n]/g, ' ')}`);
      }
      return;
    }

    if (screen === 'automation-name') {
      if (key.escape && !automationSaving) {
        setNotice(undefined);
        setScreen('goal');
      } else if (
        key.return &&
        automationName.trim() &&
        workflow &&
        !automationSaving
      ) {
        setAutomationSaving(true);
        setNotice(undefined);
        void saveAutomation(projectRoot, {
          name: automationName,
          workflowId: workflow.id,
          goal,
          useWorktree,
        })
          .then(
            async (automation) => {
              const nextAutomations = [
                ...automations.filter(
                  (candidate) => candidate.id !== automation.id,
                ),
                automation,
              ].sort((left, right) =>
                left.id < right.id ? -1 : left.id > right.id ? 1 : 0,
              );
              setAutomations(nextAutomations);
              setNotice(`Saved automation ${automation.id}.`);
              setAutomationIndex(
                nextAutomations.findIndex(
                  (candidate) => candidate.id === automation.id,
                ),
              );
              setScreen('automations');
              try {
                await refresh();
              } catch (error) {
                setNotice(
                  `Automation saved, but refresh failed: ${errorMessage(error)}`,
                );
              }
            },
            (error: unknown) => {
              setNotice(`Automation save failed: ${errorMessage(error)}`);
            },
          )
          .finally(() => {
            setAutomationSaving(false);
          });
      } else if (
        (key.backspace || key.delete) &&
        !automationSaving
      ) {
        setAutomationName((current) =>
          Array.from(current).slice(0, -1).join(''),
        );
      } else if (
        input &&
        !key.ctrl &&
        !key.meta &&
        !automationSaving
      ) {
        setAutomationName((current) =>
          `${current}${input.replace(/[\r\n]/g, ' ')}`,
        );
      }
      return;
    }

    if (screen === 'automations') {
      if (key.escape) {
        setNotice(undefined);
        setScreen('home');
      } else if (automations.length > 0 && (key.upArrow || input === 'k')) {
        setAutomationIndex((current) =>
          current === 0 ? automations.length - 1 : current - 1,
        );
      } else if (
        automations.length > 0 &&
        (key.downArrow || input === 'j')
      ) {
        setAutomationIndex((current) => (current + 1) % automations.length);
      } else if (key.return) {
        const automation = automations[automationIndex];
        const selectedWorkflow = automation
          ? WORKFLOWS.find(
              (candidate) => candidate.id === automation.workflowId,
            )
          : undefined;
        if (automation && selectedWorkflow) {
          setWorkflow(selectedWorkflow);
          setGoal(automation.goal);
          setRecoveryFrom(undefined);
          setUseWorktree(automation.useWorktree);
          setScreen('running');
        }
      }
      return;
    }

    if ((screen === 'doctor' || screen === 'runs') && key.escape) {
      setScreen('home');
      return;
    }

    if (screen === 'done') {
      if (input === 'q') {
        exit();
      } else if (key.return || key.escape) {
        setScreen('home');
      }
    }
  });

  return (
    <Box flexDirection="column" paddingX={1} width={80}>
      <Header projectRoot={projectRoot} />
      {screen === 'home' ? (
        <HomeScreen
          actions={actions}
          selected={selectedIndex}
          initialized={initialized}
          {...(doctor ? {doctor} : {})}
          {...(notice ? {notice} : {})}
        />
      ) : null}
      {screen === 'goal' && workflow ? (
        <GoalScreen
          workflow={workflow}
          goal={goal}
          useWorktree={useWorktree}
          {...(gitInfo ? {gitInfo} : {})}
        />
      ) : null}
      {screen === 'automation-name' && workflow ? (
        <AutomationNameScreen
          workflow={workflow}
          goal={goal}
          name={automationName}
          useWorktree={useWorktree}
          saving={automationSaving}
          {...(notice ? {notice} : {})}
        />
      ) : null}
      {screen === 'automations' ? (
        <AutomationsScreen
          automations={automations}
          selected={automationIndex}
          {...(notice ? {notice} : {})}
        />
      ) : null}
      {screen === 'running' && workflow ? (
        <RunningScreen
          workflow={workflow}
          events={events}
          spinner={SPINNER_FRAMES[spinnerIndex] ?? '-'}
          view={runView}
          conversationOffset={conversationOffset}
        />
      ) : null}
      {screen === 'doctor' ? <DoctorScreen report={doctor} /> : null}
      {screen === 'runs' ? <RunsScreen runs={runs} /> : null}
      {screen === 'done' ? (
        <DoneScreen
          run={result}
          {...(notice ? {notice} : {})}
        />
      ) : null}
    </Box>
  );
}
