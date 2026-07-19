import type {DoctorReport, RunEvent, RunRecord} from './core/types.js';

export function formatDoctor(report: DoctorReport): string {
  const lines = [
    `DuetForge doctor: ${report.status.toUpperCase()}`,
    `Project: ${report.projectRoot}`,
    '',
  ];

  for (const check of report.checks) {
    const marker =
      check.status === 'pass' ? '[ok]' : check.status === 'warn' ? '[!]' : '[x]';
    lines.push(`${marker} ${check.label}: ${check.detail}`);
    if (check.remedy) {
      lines.push(`    ${check.remedy}`);
    }
  }

  return lines.join('\n');
}

export function formatRunEvent(runEvent: RunEvent): string {
  const time = new Date(runEvent.timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  if (
    runEvent.kind === 'conversation' &&
    runEvent.speaker &&
    runEvent.recipient
  ) {
    const direction =
      `${runEvent.speaker.toUpperCase()} -> ` +
      runEvent.recipient.toUpperCase();
    const header = `[${time}] ${direction} | ${runEvent.message}`;
    const detail = runEvent.detail
      ? `\n${runEvent.detail
          .split('\n')
          .map((line) => `    ${line}`)
          .join('\n')}`
      : '';
    return `${header}${detail}`;
  }
  const detail = runEvent.detail ? ` - ${runEvent.detail}` : '';
  return `[${time}] ${runEvent.kind.padEnd(7)} ${runEvent.message}${detail}`;
}

export function formatRunSummary(run: RunRecord): string {
  const lines = [
    `Run: ${run.id}`,
    `Workflow: ${run.workflowId}`,
    `Status: ${run.status}`,
    `Goal: ${run.goal}`,
  ];
  if (run.summary) {
    lines.push('', run.summary);
  }
  if (run.error) {
    lines.push('', `Error: ${run.error}`);
  }
  if (run.worktree) {
    lines.push(
      '',
      `Worktree: ${run.worktree.path}`,
      `Branch: ${run.worktree.branch}`,
    );
  }
  return lines.join('\n');
}
