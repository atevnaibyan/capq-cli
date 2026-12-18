import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runCli } from '../src/cli.ts';

test('rejects unknown status values', () => {
  const errors: string[] = [];
  const code = runCli(['status', 'abc', 'paused', '--store', 'q.json'], {
    out: () => undefined,
    err: (line) => errors.push(line),
  });
  assert.equal(code, 1);
  assert.match(errors.join(' '), /status must be/);
});
