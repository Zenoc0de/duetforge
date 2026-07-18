import {execa} from 'execa';
import {findExecutable} from './executables.js';
import {compactText} from './redact.js';

export interface SetupResult {
  status: 'connected' | 'configured' | 'failed';
  changed: boolean;
  claudePath?: string;
  codexPath?: string;
  detail: string;
  remedy?: string;
}

const TIMEOUT_MS = 20_000;

async function connectionIsHealthy(claude: string): Promise<boolean> {
  const result = await execa(claude, ['mcp', 'get', 'codex'], {
    timeout: TIMEOUT_MS,
    reject: false,
  });
  return (
    result.exitCode === 0 &&
    /\bconnected\b/i.test(`${result.stdout}\n${result.stderr}`)
  );
}

export async function configureBridge(options: {
  replace?: boolean;
  claudePath?: string;
  codexPath?: string;
} = {}): Promise<SetupResult> {
  const [claude, codex] = await Promise.all([
    findExecutable(options.claudePath ?? 'claude'),
    findExecutable(options.codexPath ?? 'codex'),
  ]);

  if (!claude || !codex) {
    const missing = [
      ...(!claude ? ['Claude Code'] : []),
      ...(!codex ? ['Codex CLI'] : []),
    ].join(' and ');
    return {
      status: 'failed',
      changed: false,
      ...(claude ? {claudePath: claude} : {}),
      ...(codex ? {codexPath: codex} : {}),
      detail: `${missing} could not be found.`,
      remedy: 'Install the missing CLI, authenticate it, and rerun duetforge setup.',
    };
  }

  if (!options.replace && (await connectionIsHealthy(claude))) {
    return {
      status: 'connected',
      changed: false,
      claudePath: claude,
      codexPath: codex,
      detail: 'Claude Code is already connected to the Codex MCP server.',
    };
  }

  if (options.replace) {
    await execa(claude, ['mcp', 'remove', 'codex', '-s', 'user'], {
      timeout: TIMEOUT_MS,
      reject: false,
    });
  }

  const result = await execa(
    claude,
    [
      'mcp',
      'add',
      '--scope',
      'user',
      '--transport',
      'stdio',
      'codex',
      '--',
      codex,
      'mcp-server',
    ],
    {
      timeout: TIMEOUT_MS,
      reject: false,
    },
  );

  if (result.exitCode !== 0 || !(await connectionIsHealthy(claude))) {
    return {
      status: 'failed',
      changed: false,
      claudePath: claude,
      codexPath: codex,
      detail:
        compactText(result.stderr || result.stdout) ||
        'Claude Code did not report a healthy Codex MCP connection.',
      remedy:
        'Inspect the existing entry with "claude mcp get codex", then rerun "duetforge setup --replace" if it is safe to replace.',
    };
  }

  return {
    status: 'configured',
    changed: true,
    claudePath: claude,
    codexPath: codex,
    detail: 'Configured the user-scoped Claude to Codex MCP bridge.',
  };
}
