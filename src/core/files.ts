import {access, mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import path from 'node:path';

export async function pathExists(target: string): Promise<boolean> {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

export async function ensureDirectory(target: string): Promise<void> {
  await mkdir(target, {recursive: true});
}

export async function readJsonFile<T>(target: string): Promise<T> {
  return JSON.parse(await readFile(target, 'utf8')) as T;
}

export async function writeTextAtomic(
  target: string,
  content: string,
): Promise<void> {
  await ensureDirectory(path.dirname(target));
  const temporary = `${target}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(temporary, content, {encoding: 'utf8', mode: 0o600});
  await rename(temporary, target);
}

export async function writeJsonAtomic(
  target: string,
  value: unknown,
): Promise<void> {
  await writeTextAtomic(target, `${JSON.stringify(value, null, 2)}\n`);
}
