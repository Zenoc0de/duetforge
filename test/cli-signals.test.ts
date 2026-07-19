import {
  access,
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {execa} from 'execa';
import {afterEach, describe, expect, it} from 'vitest';
import {initializeProject} from '../src/core/config.js';
import {resolveProjectPaths} from '../src/core/paths.js';
import {latestRun} from '../src/core/state.js';

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, {recursive: true, force: true})),
  );
});

async function waitForFile(target: string): Promise<void> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    try {
      await access(target);
      return;
    } catch {
      await delay(25);
    }
  }
  throw new Error(`Timed out waiting for ${target}`);
}

async function createWaitingClaude(
  root: string,
  signalMarker: string,
): Promise<string> {
  const bin = path.join(root, 'bin');
  const target = path.join(bin, 'claude');
  const lock = resolveProjectPaths(root).lock;
  await mkdir(bin);
  await writeFile(
    target,
    `#!/usr/bin/env node
import {existsSync, writeFileSync} from "node:fs";
const marker = ${JSON.stringify(signalMarker)};
const lock = ${JSON.stringify(lock)};
writeFileSync(\`\${marker}.started\`, "started");
process.on("SIGTERM", () => {
  writeFileSync(marker, existsSync(lock) ? "lock-present" : "lock-missing");
  process.exit(0);
});
console.log(JSON.stringify({
  type: "system",
  subtype: "init",
  session_id: "signal-test"
}));
setInterval(() => {}, 1000);
`,
    'utf8',
  );
  await chmod(target, 0o755);
  return bin;
}

describe('CLI signal handling', () => {
  it.each(['SIGINT', 'SIGTERM'] as const)(
    'settles Claude and records cancellation after %s',
    async (signal) => {
      const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-cli-signal-'));
      roots.push(root);
      await initializeProject(root);
      const marker = path.join(root, signal.toLowerCase());
      const bin = await createWaitingClaude(root, marker);

      const subprocess = execa(
        process.execPath,
        [
          '--import',
          'tsx',
          path.resolve('src/cli.tsx'),
          '-C',
          root,
          'run',
          'bug-fix',
          '--goal',
          `Exercise ${signal}`,
          '--quiet',
        ],
        {
          cwd: path.resolve('.'),
          env: {
            ...process.env,
            PATH: `${bin}${path.delimiter}${process.env.PATH ?? ''}`,
          },
          reject: false,
          timeout: 30_000,
          forceKillAfterDelay: 2_000,
        },
      );

      await waitForFile(`${marker}.started`);
      subprocess.kill(signal);
      const result = await subprocess;

      expect(result.timedOut).toBe(false);
      expect(result.exitCode).toBe(1);
      expect(await readFile(marker, 'utf8')).toBe('lock-present');
      await expect(access(resolveProjectPaths(root).lock)).rejects.toThrow();
      expect((await latestRun(root))?.status).toBe('cancelled');
    },
    45_000,
  );
});
