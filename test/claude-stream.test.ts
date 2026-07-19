import {describe, expect, it} from 'vitest';
import {
  ClaudeStreamParser,
  parseClaudeStreamLine,
} from '../src/core/claude-stream.js';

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

  it('captures paired, readable Claude and Codex conversation turns', () => {
    const parser = new ClaudeStreamParser();
    const request = parser.parseLine(
      JSON.stringify({
        type: 'assistant',
        message: {
          content: [
            {
              type: 'tool_use',
              id: 'call-1',
              name: 'mcp__codex__codex',
              input: {
                sandbox: 'read-only',
                prompt: 'Inspect the repository.\nReport the risky paths.',
              },
            },
          ],
        },
      }),
    );
    const response = parser.parseLine(
      JSON.stringify({
        type: 'user',
        message: {
          content: [
            {
              type: 'tool_result',
              tool_use_id: 'call-1',
              content: JSON.stringify({
                threadId: 'codex-thread-1',
                content: 'Inspection complete.\nOne risky path remains.',
              }),
            },
          ],
        },
      }),
    );

    expect(request.events[1]).toMatchObject({
      kind: 'conversation',
      message: 'Inspection / review',
      speaker: 'claude',
      recipient: 'codex',
      exchangeId: 'call-1',
      detail: 'Inspect the repository.\nReport the risky paths.',
    });
    expect(response.events[1]).toMatchObject({
      kind: 'conversation',
      message: 'Inspection / review response',
      speaker: 'codex',
      recipient: 'claude',
      exchangeId: 'call-1',
      threadId: 'codex-thread-1',
      detail: 'Inspection complete.\nOne risky path remains.',
    });
  });

  it('keeps non-Codex tool results out of the conversation', () => {
    const parser = new ClaudeStreamParser();
    parser.parseLine(
      JSON.stringify({
        type: 'assistant',
        message: {
          content: [
            {
              type: 'tool_use',
              id: 'search-1',
              name: 'ToolSearch',
              input: {query: 'codex'},
            },
          ],
        },
      }),
    );
    const response = parser.parseLine(
      JSON.stringify({
        type: 'user',
        message: {
          content: [
            {
              type: 'tool_result',
              tool_use_id: 'search-1',
              content: 'Found two tools.',
            },
          ],
        },
      }),
    );

    expect(response.events).toHaveLength(1);
    expect(response.events[0]?.message).toBe('ToolSearch responded');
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
    const parser = new ClaudeStreamParser();
    const request = parser.parseLine(
      JSON.stringify({
        type: 'assistant',
        message: {
          content: [
            {
              type: 'tool_use',
              id: 'secret-call',
              name: 'mcp__codex__codex',
              input: {prompt: `Inspect OPENAI_API_KEY=${providerKey}.`},
            },
          ],
        },
      }),
    );
    const parsed = parser.parseLine(
      JSON.stringify({
        type: 'user',
        message: {
          content: [
            {
              type: 'tool_result',
              tool_use_id: 'secret-call',
              content: `OPENAI_API_KEY=${providerKey}`,
            },
          ],
        },
      }),
    );

    expect(request.events[1]?.detail).not.toContain(providerKey);
    expect(parsed.events[0]?.detail).not.toContain(providerKey);
    expect(parsed.events[1]?.detail).not.toContain(providerKey);
  });
});
