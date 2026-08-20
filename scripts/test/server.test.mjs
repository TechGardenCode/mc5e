import { test } from 'node:test';
import assert from 'node:assert/strict';
import { argsFileName, buildJavaArgs, decideStart, parseJvmArgs, stopWaitMs } from '../lib/server.mjs';

test('argsFileName picks the platform args file', () => {
  assert.equal(argsFileName('win32'), 'win_args.txt');
  assert.equal(argsFileName('linux'), 'unix_args.txt');
  assert.equal(argsFileName('darwin'), 'unix_args.txt');
});

test('parseJvmArgs drops comments and blank lines', () => {
  const text = '# Xmx and Xms set the maximum and minimum RAM\n\n-Xmx4G\n-Xms2G\n';
  assert.deepEqual(parseJvmArgs(text), ['-Xmx4G', '-Xms2G']);
});

test('parseJvmArgs falls back to a default heap when the file is all comments', () => {
  assert.deepEqual(parseJvmArgs('# nothing here\n'), ['-Xmx6G']);
});

test('buildJavaArgs reproduces what run.sh would have invoked', () => {
  const args = buildJavaArgs(['-Xmx4G'], 'libraries/net/neoforged/neoforge/21.1.248/unix_args.txt');
  assert.deepEqual(args, [
    '-Xmx4G',
    '@libraries/net/neoforged/neoforge/21.1.248/unix_args.txt',
    'nogui',
  ]);
});

// A2: decideStart is the pure "what should runStart do" seam pulled out of
// the RCON/pid I/O around it.
test('decideStart spawns when nothing is tracked and nothing answers RCON', () => {
  assert.deepEqual(
    decideStart({ trackedAlive: false, trackedPid: null, rconAnswering: false }),
    { action: 'spawn' },
  );
});

test('decideStart refuses when the tracked pid is alive, without needing RCON', () => {
  const decision = decideStart({ trackedAlive: true, trackedPid: 4242, rconAnswering: false });
  assert.equal(decision.action, 'refuse');
  assert.match(decision.message, /already running \(pid 4242\)/);
});

test('decideStart refuses when RCON answers but no pid is tracked for it', () => {
  const decision = decideStart({ trackedAlive: false, trackedPid: null, rconAnswering: true });
  assert.equal(decision.action, 'refuse');
  assert.match(decision.message, /not tracked|no tracked pid/);
  assert.match(decision.message, /RCON/);
});

test('decideStart prefers the tracked-alive reason when both are true', () => {
  // Belt and suspenders: runStart never actually probes RCON once
  // trackedAlive is true, but the decision function's own precedence should
  // still make sense if it ever were called that way.
  const decision = decideStart({ trackedAlive: true, trackedPid: 99, rconAnswering: true });
  assert.match(decision.message, /already running/);
});

// A3: stopWaitMs is the pure "how long should stop wait" seam.
test('stopWaitMs waits the full two minutes once RCON accepted the stop', () => {
  assert.equal(stopWaitMs(true), 120000);
});

test('stopWaitMs cuts the wait down substantially when RCON never accepted anything', () => {
  const waitMs = stopWaitMs(false);
  assert.ok(waitMs < 120000, `expected a shortened wait, got ${waitMs}ms`);
  assert.ok(waitMs > 0, 'a zero wait would skip giving even a wedged process a moment to exit on its own');
});
