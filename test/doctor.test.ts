import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {runDoctor} from '../src/core/doctor.js';

const roots: string[] = [];

afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(
    roots.splice(0).map((root) => rm(root, {recursive: true, force: true})),
  );
});

describe('system doctor', () => {
  it('cancels executable checks when its signal is aborted', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-doctor-'));
    roots.push(root);
    const bin = path.join(root, 'bin');
    await mkdir(bin);
    const script = `#!${process.execPath}
process.on('SIGTERM', () => process.exit(0));
setInterval(() => {}, 1_000);
`;
    await Promise.all(
      ['git', 'claude', 'codex'].map((name) =>
        writeFile(path.join(bin, name), script, {mode: 0o755}),
      ),
    );
    vi.stubEnv('PATH', bin);

    const controller = new AbortController();
    const doctor = runDoctor(root, {signal: controller.signal});
    setTimeout(() => controller.abort(), 100);

    await expect(doctor).rejects.toThrow();
  });
});
