import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { addSources, collectSources, isJobStatus, listJobs, summarize, updateStatus } from '../src/queue.ts';
import { readStore, writeStore } from '../src/store.ts';
import { runCli } from '../src/cli.ts';

const tempDirs: string[] = [];

function newTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'capq-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

test('adds queued jobs and skips active duplicates', () => {
  const now = new Date('2024-01-01T00:00:00Z');
  const first = addSources({ version: 1, jobs: [] }, ['/img/a.png', '/img/a.png'], {
    now,
    idFactory: (source) => (source.endsWith('a.png') ? 'a' : 'b'),
  });
  assert.equal(first.jobs.length, 1);
  assert.equal(first.jobs[0].status, 'queued');
  const second = addSources(first, ['/img/a.png', '/img/b.png'], {
    now,
    idFactory: (source) => (source.endsWith('a.png') ? 'a' : 'b'),
  });
  assert.equal(second.jobs.length, 2);
});

test('moves a job through running and done', () => {
  const store = addSources({ version: 1, jobs: [] }, ['/img/a.png'], {
    now: new Date('2024-01-01T00:00:00Z'),
    idFactory: () => 'job-1',
  });
  const running = updateStatus(store, 'job-1', 'running');
  assert.equal(running.jobs[0].attempts, 1);
  const done = updateStatus(running, 'job-1', 'done', 'caption written');
  assert.equal(done.jobs[0].status, 'done');
  assert.equal(done.jobs[0].note, 'caption written');
  assert.deepEqual(summarize(done), { queued: 0, running: 0, done: 1, failed: 0 });
});

test('filters jobs by status', () => {
  const store = addSources({ version: 1, jobs: [] }, ['/img/a.png', '/img/b.png'], {
    idFactory: (source) => source.slice(-5),
  });
  const moved = updateStatus(store, 'a.png', 'failed', 'bad image');
  assert.equal(listJobs(moved, 'failed').length, 1);
  assert.equal(listJobs(moved).length, 2);
});

test('round trips the json store', () => {
  const dir = newTempDir();
  const file = join(dir, 'q.json');
  const store = addSources({ version: 1, jobs: [] }, ['/img/a.png'], { idFactory: () => 'job-1' });
  writeStore(file, store);
  assert.deepEqual(readStore(file), store);
});

test('collects only image files from a directory', () => {
  const dir = newTempDir();
  writeFileSync(join(dir, 'a.png'), 'x');
  writeFileSync(join(dir, 'notes.txt'), 'x');
  assert.deepEqual(collectSources(dir), [join(dir, 'a.png')]);
  assert.equal(isJobStatus('queued'), true);
  assert.equal(isJobStatus('paused'), false);
});

test('runs the cli add, status, and summary commands', () => {
  const dir = newTempDir();
  const storeFile = join(dir, 'q.json');
  const image = join(dir, 'a.png');
  writeFileSync(image, 'x');
  const lines: string[] = [];
  const errors: string[] = [];
  const io = { out: (line: string) => lines.push(line), err: (line: string) => errors.push(line) };
  assert.equal(runCli(['add', image, '--store', storeFile], io), 0);
  assert.match(lines.join(' '), /queued 1 job/);
  const id = readStore(storeFile).jobs[0].id;
  assert.equal(runCli(['status', id, 'done', '--store', storeFile], io), 0);
  assert.equal(runCli(['summary', '--store', storeFile], io), 0);
  assert.match(lines.join(' '), /done: 1/);
  assert.deepEqual(errors, []);
});
