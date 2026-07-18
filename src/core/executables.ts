import {constants as fsConstants} from 'node:fs';
import {access} from 'node:fs/promises';
import path from 'node:path';

const FALLBACKS: Record<string, string[]> = {
  claude: [
    path.join(process.env.HOME ?? '', '.local', 'bin', 'claude'),
    '/usr/local/bin/claude',
    '/opt/homebrew/bin/claude',
  ],
  codex: [
    '/Applications/ChatGPT.app/Contents/Resources/codex',
    '/usr/local/bin/codex',
    '/opt/homebrew/bin/codex',
  ],
  git: ['/usr/bin/git', '/usr/local/bin/git', '/opt/homebrew/bin/git'],
};

async function isExecutable(target: string): Promise<boolean> {
  if (!target) {
    return false;
  }

  try {
    await access(target, fsConstants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function candidateNames(name: string): string[] {
  if (process.platform !== 'win32') {
    return [name];
  }

  const extensions = (process.env.PATHEXT ?? '.EXE;.CMD;.BAT')
    .split(';')
    .filter(Boolean);
  return [name, ...extensions.map((extension) => `${name}${extension}`)];
}

export async function findExecutable(
  name: string,
  pathValue = process.env.PATH ?? '',
): Promise<string | undefined> {
  if (name.includes(path.sep) || path.isAbsolute(name)) {
    return (await isExecutable(name)) ? name : undefined;
  }

  for (const directory of pathValue.split(path.delimiter).filter(Boolean)) {
    for (const candidate of candidateNames(name)) {
      const target = path.join(directory, candidate);
      if (await isExecutable(target)) {
        return target;
      }
    }
  }

  for (const target of FALLBACKS[name] ?? []) {
    if (await isExecutable(target)) {
      return target;
    }
  }

  return undefined;
}
