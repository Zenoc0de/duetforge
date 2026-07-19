import {chmod, mkdtemp, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {configureBridge} from '../src/core/setup.js';

describe('MCP bridge setup', () => {
  it(
    'configures once and then reports an existing healthy connection',
    async () => {
      const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-setup-'));
      const marker = path.join(root, 'connected');
      const claude = path.join(root, 'claude');
      const codex = path.join(root, 'codex');

      const claudeScript = `#!/usr/bin/env node
const fs = require("node:fs");
const marker = ${JSON.stringify(marker)};
const args = process.argv.slice(2);
if (args[0] === "mcp" && args[1] === "get") {
  if (fs.existsSync(marker)) {
    console.log("Status: Connected");
    process.exit(0);
  }
  process.exit(1);
}
if (args[0] === "mcp" && args[1] === "add") {
  fs.writeFileSync(marker, "yes");
  process.exit(0);
}
if (args[0] === "mcp" && args[1] === "remove") {
  fs.rmSync(marker, {force: true});
  process.exit(0);
}
console.log("Claude Code fake");
`;
      const codexScript = `#!/usr/bin/env node
console.log("codex fake");
`;

      try {
        await Promise.all([
          writeFile(claude, claudeScript, 'utf8'),
          writeFile(codex, codexScript, 'utf8'),
        ]);
        await Promise.all([chmod(claude, 0o755), chmod(codex, 0o755)]);

        const first = await configureBridge({
          claudePath: claude,
          codexPath: codex,
        });
        const second = await configureBridge({
          claudePath: claude,
          codexPath: codex,
        });

        expect(first.status).toBe('configured');
        expect(first.changed).toBe(true);
        expect(second.status).toBe('connected');
        expect(second.changed).toBe(false);
      } finally {
        await rm(root, {recursive: true, force: true});
      }
    },
    30_000,
  );
});
