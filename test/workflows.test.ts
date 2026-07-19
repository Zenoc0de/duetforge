import {describe, expect, it} from 'vitest';
import {initializeProject, loadProjectConfig} from '../src/core/config.js';
import {createRunRecord} from '../src/core/state.js';
import {WORKFLOWS, getWorkflow} from '../src/workflows/catalog.js';
import {buildOrchestrationPrompt} from '../src/workflows/prompt.js';
import {mkdtemp, rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

describe('workflow catalog', () => {
  it('contains unique workflow IDs and ordered phases', () => {
    const ids = WORKFLOWS.map((workflow) => workflow.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual([
      'new-app',
      'web-app',
      'test-suite',
      'bug-fix',
      'review-refactor',
    ]);
    expect(WORKFLOWS.every((workflow) => workflow.phases.length >= 5)).toBe(
      true,
    );
  });

  it('builds a constrained two-session orchestration prompt', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-prompt-'));
    try {
      await initializeProject(root);
      const config = await loadProjectConfig(root);
      const workflow = getWorkflow('bug-fix');
      const run = createRunRecord(root, workflow.id, 'Fix duplicate invoices');
      const prompt = buildOrchestrationPrompt({workflow, config, run});

      expect(prompt).toContain('mcp__codex__codex');
      expect(prompt).toContain('mcp__codex__codex-reply');
      expect(prompt).toContain('sandbox "read-only"');
      expect(prompt).toContain('sandbox "workspace-write"');
      expect(prompt).toMatch(
        /Never give a reviewer workspace-write\s+access/,
      );
      expect(prompt).toContain('Fix duplicate invoices');
      expect(prompt).toContain('Do not overwrite unrelated uncommitted work');
      expect(prompt).toContain('Do not publish, deploy, push');
    } finally {
      await rm(root, {recursive: true, force: true});
    }
  });

  it('builds state-based recovery instructions for a fresh MCP process', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'duetforge-recovery-prompt-'));
    try {
      await initializeProject(root);
      const config = await loadProjectConfig(root);
      const workflow = getWorkflow('bug-fix');
      const run = createRunRecord(root, workflow.id, 'Recover the failed fix');
      const previous = createRunRecord(
        root,
        workflow.id,
        'Recover the failed fix',
      );
      previous.status = 'failed';
      const prompt = buildOrchestrationPrompt({
        workflow,
        config,
        run,
        recoveryFrom: previous,
      });

      expect(prompt).toContain(`recovering run ${previous.id}`);
      expect(prompt).toContain('status "failed"');
      expect(prompt).toContain('Do not use its old Codex thread ID');
      expect(prompt).toContain('durable files in .duetforge');
    } finally {
      await rm(root, {recursive: true, force: true});
    }
  });
});
