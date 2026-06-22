import { createHash } from 'node:crypto';
import { readdirSync, statSync } from 'node:fs';
import { extname, resolve } from 'node:path';

export type JobStatus = 'queued' | 'running' | 'done' | 'failed';

export interface Job {
  id: string;
  source: string;
  status: JobStatus;
  attempts: number;
  createdAt: string;
  updatedAt: string;
  note?: string;
}

export interface QueueStore {
  version: 1;
  jobs: Job[];
}

export interface AddOptions {
  now?: Date;
  idFactory?: (source: string) => string;
}

const ACTIVE: JobStatus[] = ['queued', 'running'];
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);

export function isJobStatus(value: string): value is JobStatus {
  return value === 'queued' || value === 'running' || value === 'done' || value === 'failed';
}

export function collectSources(input: string): string[] {
  const absolute = resolve(input);
  const stat = statSync(absolute);
  if (stat.isFile()) return [absolute];
  if (!stat.isDirectory()) return [];
  const out: string[] = [];
  for (const entry of readdirSync(absolute, { withFileTypes: true })) {
    const child = resolve(absolute, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectSources(child));
    } else if (IMAGE_EXTENSIONS.has(extname(entry.name).toLowerCase())) {
      out.push(child);
    }
  }
  return out.sort();
}

function defaultId(source: string, now: Date): string {
  return createHash('sha1').update(`${source}:${now.toISOString()}`).digest('hex').slice(0, 12);
}

export function addSources(store: QueueStore, sources: string[], options: AddOptions = {}): QueueStore {
  const now = options.now ?? new Date();
  const stamp = now.toISOString();
  const makeId = options.idFactory ?? ((source: string) => defaultId(source, now));
  const jobs = [...store.jobs];
  for (const source of sources) {
    const active = jobs.some((job) => job.source === source && ACTIVE.includes(job.status));
    if (active) continue;
    jobs.push({
      id: makeId(source),
      source,
      status: 'queued',
      attempts: 0,
      createdAt: stamp,
      updatedAt: stamp,
    });
  }
  return { version: 1, jobs };
}

export function listJobs(store: QueueStore, status?: JobStatus): Job[] {
  return status ? store.jobs.filter((job) => job.status === status) : [...store.jobs];
}

export function updateStatus(store: QueueStore, id: string, status: JobStatus, note?: string): QueueStore {
  const now = new Date().toISOString();
  let found = false;
  const jobs = store.jobs.map((job) => {
    if (job.id !== id) return job;
    found = true;
    const next: Job = { ...job, status, updatedAt: now };
    if (status === 'running') next.attempts = job.attempts + 1;
    if (note !== undefined) next.note = note;
    return next;
  });
  if (!found) throw new Error(`job not found: ${id}`);
  return { version: 1, jobs };
}

export function summarize(store: QueueStore): Record<JobStatus, number> {
  const counts: Record<JobStatus, number> = { queued: 0, running: 0, done: 0, failed: 0 };
  for (const job of store.jobs) counts[job.status] += 1;
  return counts;
}
