import {describe, expect, it} from 'vitest';
import {parseClaudeStreamLine} from '../src/core/claude-stream.js';

describe('Claude stream parser', () => {
  it('captures the Claude session and Codex tool calls', () => {
    const initialized = parseClaudeStreamLine(
      JSON.stringify({
        type: 'system',
        subtype: 'init',
        session_id: 'claude-session-1',
      }),
    );
    const tool = parseClaudeStreamLine(
      JSON.stringify({
        type: 'assistant',
        message: {
          content: [
            {
              type: 'tool_use',
              name: 'mcp__codex__codex-reply',
            },
          ],
        },
      }),
    );

    expect(initialized.sessionId).toBe('claude-session-1');
    expect(tool.events[0]?.message).toBe('Codex continuation');
  });

  it('captures successful final output', () => {
    const parsed = parseClaudeStreamLine(
      JSON.stringify({
        type: 'result',
        subtype: 'success',
        is_error: false,
        result: 'All checks passed.',
      }),
    );

    expect(parsed.failed).toBe(false);
    expect(parsed.finalResult).toBe('All checks passed.');
    expect(parsed.events[0]?.kind).toBe('result');
  });

  it('does not leak keys from tool results', () => {
    const providerKey = ['sk', 'abcdefghijklmnopqrstuvwxyz'].join('-');
    const parsed = parseClaudeStreamLine(
      JSON.stringify({
        type: 'user',
        message: {
          content: [
            {
              type: 'tool_result',
              content: `OPENAI_API_KEY=${providerKey}`,
            },
          ],
        },
      }),
    );

    expect(parsed.events[0]?.detail).not.toContain(providerKey);
  });
});
