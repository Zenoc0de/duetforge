import {execa} from 'execa';
import {isProjectInitialized} from './config.js';
import {findExecutable} from './executables.js';
import type {
  CheckStatus,
  DoctorCheck,
  DoctorReport,
} from './types.js';

const COMMAND_TIMEOUT_MS = 15_000;

interface DoctorOptions {
  signal?: AbortSignal;
}

function summarizeStatus(checks: DoctorCheck[]): CheckStatus {
  if (checks.some((check) => check.status === 'fail')) {
    return 'fail';
  }

  if (checks.some((check) => check.status === 'warn')) {
    return 'warn';
  }

  return 'pass';
}

async function versionCheck(
  id: string,
  label: string,
  executableName: string,
  remedy: string,
  signal?: AbortSignal,
): Promise<{check: DoctorCheck; executable?: string}> {
  const executable = await findExecutable(executableName);
  if (!executable) {
    return {
      check: {
        id,
        label,
        status: 'fail',
        detail: `${executableName} was not found.`,
        remedy,
      },
    };
  }

  try {
    const result = await execa(executable, ['--version'], {
      timeout: COMMAND_TIMEOUT_MS,
      reject: false,
      ...(signal ? {cancelSignal: signal} : {}),
    });
    signal?.throwIfAborted();
    const detail = (result.stdout || result.stderr).trim();

    return {
      executable,
      check: {
        id,
        label,
        status: result.exitCode === 0 ? 'pass' : 'fail',
        detail: detail || `Found at ${executable}.`,
        ...(result.exitCode === 0 ? {} : {remedy}),
      },
    };
  } catch (error) {
    signal?.throwIfAborted();
    return {
      executable,
      check: {
        id,
        label,
        status: 'fail',
        detail: error instanceof Error ? error.message : String(error),
        remedy,
      },
    };
  }
}

export async function runDoctor(
  projectRoot: string,
  options: DoctorOptions = {},
): Promise<DoctorReport> {
  const checks: DoctorCheck[] = [];
  const nodeMajor = Number.parseInt(process.versions.node.split('.')[0] ?? '0', 10);
  checks.push({
    id: 'node',
    label: 'Node.js',
    status: nodeMajor >= 20 ? 'pass' : 'fail',
    detail: `Node.js ${process.versions.node}`,
    ...(nodeMajor >= 20
      ? {}
      : {remedy: 'Install Node.js 20 or newer, then rerun duetforge doctor.'}),
  });

  const [git, claude, codex] = await Promise.all([
    versionCheck(
      'git',
      'Git',
      'git',
      'Install Git and ensure it is available on PATH.',
      options.signal,
    ),
    versionCheck(
      'claude',
      'Claude Code',
      'claude',
      'Install Claude Code and complete its sign-in flow.',
      options.signal,
    ),
    versionCheck(
      'codex',
      'Codex CLI',
      'codex',
      'Install Codex CLI or the ChatGPT desktop app.',
      options.signal,
    ),
  ]);
  checks.push(git.check, claude.check, codex.check);

  if (claude.executable) {
    try {
      const result = await execa(
        claude.executable,
        ['mcp', 'get', 'codex'],
        {
          timeout: COMMAND_TIMEOUT_MS,
          reject: false,
          ...(options.signal
            ? {cancelSignal: options.signal}
            : {}),
        },
      );
      options.signal?.throwIfAborted();
      const output = `${result.stdout}\n${result.stderr}`.trim();
      const connected =
        result.exitCode === 0 && /\bconnected\b/i.test(output);

      checks.push({
        id: 'mcp',
        label: 'Claude to Codex MCP',
        status: connected ? 'pass' : 'fail',
        detail: connected
          ? 'The user-scoped codex MCP server is connected.'
          : 'Claude Code cannot reach the codex MCP server.',
        ...(connected
          ? {}
          : {
              remedy:
                'Run: claude mcp add --scope user --transport stdio codex -- codex mcp-server',
            }),
      });
    } catch (error) {
      options.signal?.throwIfAborted();
      checks.push({
        id: 'mcp',
        label: 'Claude to Codex MCP',
        status: 'fail',
        detail: error instanceof Error ? error.message : String(error),
        remedy:
          'Verify the codex MCP registration with: claude mcp get codex',
      });
    }
  } else {
    checks.push({
      id: 'mcp',
      label: 'Claude to Codex MCP',
      status: 'fail',
      detail: 'Cannot check MCP because Claude Code is unavailable.',
      remedy: 'Install Claude Code first.',
    });
  }

  const initialized = await isProjectInitialized(projectRoot);
  checks.push({
    id: 'project',
    label: 'DuetForge project',
    status: initialized ? 'pass' : 'warn',
    detail: initialized
      ? 'Project state is initialized.'
      : 'This directory has not been initialized.',
    ...(initialized ? {} : {remedy: 'Run: duetforge init'}),
  });

  return {
    status: summarizeStatus(checks),
    checkedAt: new Date().toISOString(),
    projectRoot,
    checks,
  };
}
