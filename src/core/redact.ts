const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [/\bsk-[A-Za-z0-9_-]{16,}\b/g, '[REDACTED_OPENAI_KEY]'],
  [/\bsk-ant-[A-Za-z0-9_-]{16,}\b/g, '[REDACTED_ANTHROPIC_KEY]'],
  [
    /\b(OPENAI_API_KEY|ANTHROPIC_API_KEY|API_KEY|ACCESS_TOKEN|AUTH_TOKEN)\s*=\s*[^\s]+/gi,
    '$1=[REDACTED]',
  ],
  [/\bBearer\s+[A-Za-z0-9._~+/=-]{12,}\b/gi, 'Bearer [REDACTED]'],
  [
    /("(?:password|secret|token|apiKey|api_key)"\s*:\s*")[^"]+(")/gi,
    '$1[REDACTED]$2',
  ],
];

export function redactSecrets(value: string): string {
  return SECRET_PATTERNS.reduce(
    (redacted, [pattern, replacement]) =>
      redacted.replace(pattern, replacement),
    value,
  );
}

export function compactText(value: string, maximum = 600): string {
  const compact = redactSecrets(value).replace(/\s+/g, ' ').trim();
  return compact.length <= maximum
    ? compact
    : `${compact.slice(0, maximum - 3)}...`;
}
