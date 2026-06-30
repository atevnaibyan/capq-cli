import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { readStore, writeStore } from './store.ts';
import { addSources, collectSources, isJobStatus, listJobs, summarize, updateStatus } from './queue.ts';
import type { JobStatus } from './queue.ts';

export interface CliIo {
  out: (line: string) => void;
  err: (line: string) => void;
}

const HELP = `capq - caption job queue

usage:
  capq add <path...> --store q.json
  capq list [--status queued] --store q.json
  capq status <id> <queued|running|done|failed> [--note text] --store q.json
  capq summary --store q.json`;

const defaultIo: CliIo = {
  out: (line) => console.log(line),
  err: (line) => console.error(line),
};

function requireStatus(value: string | undefined): JobStatus {
  if (value === undefined || !isJobStatus(value)) {
    throw new Error('status must be queued, running, done, or failed');
  }
  return value;
}

export function runCli(argv: string[], io: CliIo = defaultIo): number {
  try {
    const { values, positionals } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        store: { type: 'string', default: 'q.json' },
        status: { type: 'string' },
        note: { type: 'string' },
        help: { type: 'boolean', short: 'h' },
      },
    });
    const command = positionals[0];
    if (values.help || command === undefined || command === 'help') {
      io.out(HELP);
      return 0;
    }
    const storePath = values.store;
    if (command === 'add') {
      const inputs = positionals.slice(1);
      if (inputs.length === 0) throw new Error('add needs at least one path');
      const sources = inputs.flatMap((input) => collectSources(input));
      if (sources.length === 0) throw new Error('no image files found');
      const store = readStore(storePath);
      const before = store.jobs.length;
      const next = addSources(store, sources);
      writeStore(storePath, next);
      io.out(`queued ${next.jobs.length - before} job(s) in ${storePath}`);
      return 0;
    }
    if (command === 'list') {
      const filter = values.status === undefined ? undefined : requireStatus(values.status);
      const jobs = listJobs(readStore(storePath), filter);
      if (jobs.length === 0) {
        io.out('no jobs');
        return 0;
      }
      for (const job of jobs) {
        io.out(`${job.id} ${job.status} ${job.source}`);
      }
      return 0;
    }
    if (command === 'status') {
      const id = positionals[1];
      if (!id) throw new Error('status needs a job id');
      const status = requireStatus(positionals[2]);
      const next = updateStatus(readStore(storePath), id, status, values.note);
      writeStore(storePath, next);
      io.out(`updated ${id} to ${status}`);
      return 0;
    }
    if (command === 'summary') {
      const counts = summarize(readStore(storePath));
      for (const status of ['queued', 'running', 'done', 'failed'] as JobStatus[]) {
        io.out(`${status}: ${counts[status]}`);
      }
      return 0;
    }
    throw new Error(`unknown command: ${command}`);
  } catch (error) {
    io.err(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  process.exitCode = runCli(process.argv.slice(2));
}
