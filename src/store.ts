import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { QueueStore } from './queue.ts';

export function readStore(filePath: string): QueueStore {
  const absolute = resolve(filePath);
  if (!existsSync(absolute)) return { version: 1, jobs: [] };
  const raw = readFileSync(absolute, 'utf8').trim();
  if (!raw) return { version: 1, jobs: [] };
  const parsed = JSON.parse(raw) as Partial<QueueStore>;
  if (parsed.version !== 1 || !Array.isArray(parsed.jobs)) {
    throw new Error(`invalid store: ${filePath}`);
  }
  return { version: 1, jobs: parsed.jobs };
}

export function writeStore(filePath: string, store: QueueStore): void {
  const absolute = resolve(filePath);
  mkdirSync(dirname(absolute), { recursive: true });
  const temp = `${absolute}.tmp`;
  writeFileSync(temp, JSON.stringify(store, null, 2), 'utf8');
  renameSync(temp, absolute);
}
