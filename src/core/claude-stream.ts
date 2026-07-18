import {compactText} from './redact.js';
import type {RunEvent, RunEventKind} from './types.js';

export interface ParsedClaudeLine {
  events: RunEvent[];
  sessionId?: string;
  finalResult?: string;
  failed?: boolean;
}

function now(): string {
  return new Date().toISOString();
}

function event(
  kind: RunEventKind,
  message: string,
  detail?: string,
): RunEvent {
  return {
    timestamp: now(),
    kind,
    message,
    ...(detail ? {detail} : {}),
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

export function parseClaudeStreamLine(line: string): ParsedClaudeLine {
  const trimmed = line.trim();
  if (!trimmed) {
    return {events: []};
  }

  let value: unknown;
  try {
    value = JSON.parse(trimmed);
  } catch {
    return {
      events: [event('warning', 'Unstructured Claude output', compactText(line))],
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
        events.push(event('tool', toolLabel(block.name)));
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

      const rawContent =
        typeof block.content === 'string'
          ? block.content
          : JSON.stringify(block.content ?? '');
      const detail = compactText(rawContent);
      events.push(
        event(
          block.is_error === true ? 'error' : 'result',
          block.is_error === true ? 'Codex returned an error' : 'Codex responded',
          detail,
        ),
      );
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
