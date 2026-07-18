import {describe, expect, it} from 'vitest';
import {compactText, redactSecrets} from '../src/core/redact.js';

describe('secret redaction', () => {
  it('removes common provider keys and bearer tokens', () => {
    const providerKey = ['sk', 'abcdefghijklmnopqrstuvwxyz'].join('-');
    const input =
      `OPENAI_API_KEY=${providerKey} ` +
      'Authorization: Bearer abcdefghijklmnopqrstuvwxyz ' +
      '{"password":"hunter2"}';
    const output = redactSecrets(input);

    expect(output).not.toContain(providerKey);
    expect(output).not.toContain('hunter2');
    expect(output).toContain('[REDACTED]');
  });

  it('compacts multiline output and applies a maximum length', () => {
    expect(compactText('a\n\n  b')).toBe('a b');
    expect(compactText('x'.repeat(100), 20)).toHaveLength(20);
  });
});
