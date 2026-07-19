import {compactText, transcriptText} from './redact.js';
import type {
  AgentId,
  RunEvent,
  RunEventKind,
} from './types.js';

export interface ParsedClaudeLine {
  events: RunEvent[];
  sessionId?: string;
  finalResult?: string;
  failed?: boolean;
}

interface PendingToolCall {
  id?: string;
  name: string;
  label: string;
  codex: boolean;
}

interface EventMetadata {
  speaker?: AgentId;
  recipient?: AgentId;
  exchangeId?: string;
  threadId?: string;
}

function now(): string {
  return new Date().toISOString();
}

function event(
  kind: RunEventKind,
  message: string,
  detail?: string,
  metadata: EventMetadata = {},
): RunEvent {
  return {
    timestamp: now(),
    kind,
    message,
    ...(detail ? {detail} : {}),
    ...metadata,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function contentBlocks(value: unknown): Array<Record<string, unknown>> {
  if (!isRecord(value) || !Array.isArray(value.content)) {
    return [];
  }

  return value.content.filter(isRecord);
}

function toolLabel(name: string): string {
  if (name.endsWith('codex-reply')) {
    return 'Codex continuation';
  }

  if (name.endsWith('codex')) {
    return 'New Codex session';
  }

  return name;
}

function isCodexTool(name: string): boolean {
  return name.endsWith('codex') || name.endsWith('codex-reply');
}

function conversationLabel(
  name: string,
  input: Record<string, unknown> | undefined,
): string {
  if (name.endsWith('codex-reply')) {
    return 'Follow-up';
  }

  if (input?.sandbox === 'read-only') {
    return 'Inspection / review';
  }

  if (input?.sandbox === 'workspace-write') {
    return 'Implementation';
  }

  return 'Codex session';
}

function parseJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

function resultPayload(value: unknown): unknown {
  if (typeof value === 'string') {
    return parseJson(value) ?? value;
  }
  return value;
}

function resultText(value: unknown): string {
  const payload = resultPayload(value);
  if (typeof payload === 'string') {
    return transcriptText(payload);
  }
  if (Array.isArray(payload)) {
    const parts = payload
      .map((item) => resultText(item))
      .filter(Boolean);
    return transcriptText(parts.join('\n\n'));
  }
  if (isRecord(payload)) {
    for (const key of ['content', 'text', 'result', 'error', 'message']) {
      if (payload[key] !== undefined) {
        const text = resultText(payload[key]);
        if (text) {
          return text;
        }
      }
    }
  }

  return transcriptText(JSON.stringify(payload ?? ''));
}

function resultThreadId(value: unknown): string | undefined {
  const payload = resultPayload(value);
  return isRecord(payload) && typeof payload.threadId === 'string'
    ? payload.threadId
    : undefined;
}

function toolInput(block: Record<string, unknown>): Record<string, unknown> | undefined {
  return isRecord(block.input) ? block.input : undefined;
}

function toolPrompt(block: Record<string, unknown>): string | undefined {
  const prompt = toolInput(block)?.prompt;
  return typeof prompt === 'string' ? transcriptText(prompt) : undefined;
}

export class ClaudeStreamParser {
  readonly #pendingById = new Map<string, PendingToolCall>();
  readonly #pendingWithoutId: PendingToolCall[] = [];

  #rememberToolCall(block: Record<string, unknown>, name: string): PendingToolCall {
    const input = toolInput(block);
    const id = typeof block.id === 'string' ? block.id : undefined;
    const pending: PendingToolCall = {
      ...(id ? {id} : {}),
      name,
      label: conversationLabel(name, input),
      codex: isCodexTool(name),
    };
    if (id) {
      this.#pendingById.set(id, pending);
    } else {
      this.#pendingWithoutId.push(pending);
    }
    return pending;
  }

  #takeToolCall(block: Record<string, unknown>): PendingToolCall | undefined {
    const id =
      typeof block.tool_use_id === 'string' ? block.tool_use_id : undefined;
    if (id) {
      const pending = this.#pendingById.get(id);
      this.#pendingById.delete(id);
      return pending;
    }
    return this.#pendingWithoutId.shift();
  }

  public parseLine(line: string): ParsedClaudeLine {
    const trimmed = line.trim();
    if (!trimmed) {
      return {events: []};
    }

    let value: unknown;
    try {
      value = JSON.parse(trimmed);
    } catch {
      return {
        events: [
          event('warning', 'Unstructured Claude output', compactText(line)),
        ],
      };
    }

    if (!isRecord(value)) {
      return {events: []};
    }

    const type = typeof value.type === 'string' ? value.type : '';
    if (type === 'system' && value.subtype === 'init') {
      const sessionId =
        typeof value.session_id === 'string' ? value.session_id : undefined;
      return {
        events: [event('agent', 'Claude lead session started')],
        ...(sessionId ? {sessionId} : {}),
      };
    }

    if (type === 'assistant' && isRecord(value.message)) {
      const events: RunEvent[] = [];
      for (const block of contentBlocks(value.message)) {
        if (block.type === 'tool_use' && typeof block.name === 'string') {
          const pending = this.#rememberToolCall(block, block.name);
          events.push(event('tool', toolLabel(block.name)));
          const prompt = toolPrompt(block);
          if (pending.codex && prompt) {
            events.push(
              event('conversation', pending.label, prompt, {
                speaker: 'claude',
                recipient: 'codex',
                ...(pending.id ? {exchangeId: pending.id} : {}),
              }),
            );
          }
        } else if (block.type === 'text' && typeof block.text === 'string') {
          const text = compactText(block.text);
          if (text) {
            events.push(event('agent', 'Claude update', text));
          }
        }
      }
      return {events};
    }

    if (type === 'user' && isRecord(value.message)) {
      const events: RunEvent[] = [];
      for (const block of contentBlocks(value.message)) {
        if (block.type !== 'tool_result') {
          continue;
        }

        const pending = this.#takeToolCall(block);
        const rawContent = block.content ?? '';
        const detail = resultText(rawContent);
        const failed = block.is_error === true;
        events.push(
          event(
            failed ? 'error' : 'result',
            pending?.codex
              ? failed
                ? 'Codex returned an error'
                : 'Codex responded'
              : `${pending?.name ?? 'Tool'} ${failed ? 'failed' : 'responded'}`,
            compactText(detail),
          ),
        );
        if (pending?.codex && detail) {
          const threadId = resultThreadId(rawContent);
          events.push(
            event(
              'conversation',
              `${pending.label}${failed ? ' error' : ' response'}`,
              detail,
              {
                speaker: 'codex',
                recipient: 'claude',
                ...(pending.id ? {exchangeId: pending.id} : {}),
                ...(threadId ? {threadId} : {}),
              },
            ),
          );
        }
      }
      return {events};
    }

    if (type === 'result') {
      const failed = value.is_error === true || value.subtype !== 'success';
      const finalResult =
        typeof value.result === 'string'
          ? compactText(value.result, 4_000)
          : undefined;
      return {
        events: [
          event(
            failed ? 'error' : 'result',
            failed ? 'Claude workflow failed' : 'Claude workflow completed',
            finalResult,
          ),
        ],
        ...(finalResult ? {finalResult} : {}),
        failed,
      };
    }

    return {events: []};
  }
}

export function parseClaudeStreamLine(line: string): ParsedClaudeLine {
  return new ClaudeStreamParser().parseLine(line);
}
