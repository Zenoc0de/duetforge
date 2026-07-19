# Contributing

Thank you for improving DuetForge.

## Development Setup

```bash
npm install
npm run check
```

Use Node.js 20 or newer. Keep changes scoped, preserve the CLI's JSON contracts,
and add tests proportional to behavioral risk.

## Pull Requests

1. Explain the user problem and chosen behavior.
2. Include tests for the changed contract.
3. Run `npm run check`.
4. Update user-facing documentation when commands or workflows change.
5. Call out security, compatibility, and migration considerations.

Do not include provider credentials, private repository content, generated run
logs, local `.duetforge/runs` data, or
`.duetforge/automations.json`. Share only reviewed automation templates through
`.duetforge/automations.example.json`.

## Design Principles

- Terminal-first and keyboard-efficient
- Local-first with explicit trust boundaries
- Durable state over hidden conversational memory
- Small, reviewable agent handoffs
- Provider-neutral project language
- Transparent failure instead of optimistic success claims

## Issues

Bug reports should include the DuetForge version, operating system, Node
version, relevant `duetforge doctor` results, reproduction steps, and redacted
errors. Never paste credentials or proprietary source.
