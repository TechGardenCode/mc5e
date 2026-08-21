import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  argsFileName, buildJavaArgs, decideJavaHome, decideStart, javaBinaryPath,
  parseJavaHomeProperty, parseJvmArgs, stopWaitMs,
} from '../lib/server.mjs';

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

// `java` on PATH can be a launcher shim (observed: Oracle's javapath) that
// execs the real JDK as a *child* process rather than becoming it, so the
// pid Node gets back from spawn('java', ...) is the shim's, not the server's.
// parseJavaHomeProperty and decideJavaHome are the pure seams pulled out of
// resolving a real binary before spawning: string-parse the probe's output,
// then decide which candidate wins, both without touching a filesystem or
// a process.
test('parseJavaHomeProperty reads java.home out of -XshowSettings:properties -version output', () => {
  const text =
    'Property settings:\r\n' +
    '    java.class.path = \r\n' +
    '    java.home = C:\\Program Files\\Java\\jdk-21\r\n' +
    '    java.vendor = Oracle Corporation\r\n' +
    '\r\n' +
    'openjdk version "21.0.4" 2024-07-16\r\n';
  assert.equal(parseJavaHomeProperty(text), 'C:\\Program Files\\Java\\jdk-21');
});

test('parseJavaHomeProperty returns null when there is no java.home line', () => {
  assert.equal(parseJavaHomeProperty('openjdk version "21.0.4"\n'), null);
  assert.equal(parseJavaHomeProperty(''), null);
  assert.equal(parseJavaHomeProperty(undefined), null);
});

test('javaBinaryPath appends bin/java.exe on Windows', () => {
  assert.equal(
    javaBinaryPath('C:\\Program Files\\Java\\jdk-21', 'win32'),
    'C:\\Program Files\\Java\\jdk-21\\bin\\java.exe',
  );
});

test('javaBinaryPath appends bin/java on POSIX', () => {
  assert.equal(javaBinaryPath('/usr/lib/jvm/jdk-21', 'linux'), '/usr/lib/jvm/jdk-21/bin/java');
});

test('decideJavaHome trusts JAVA_HOME when it is set and its binary exists', () => {
  assert.deepEqual(
    decideJavaHome({ envHome: 'C:\\jdk-home', envHomeExists: true, probedHome: 'C:\\probed-home' }),
    { home: 'C:\\jdk-home', source: 'JAVA_HOME' },
  );
});

test('decideJavaHome falls back to the probe when JAVA_HOME is unset', () => {
  assert.deepEqual(
    decideJavaHome({ envHome: undefined, envHomeExists: false, probedHome: 'C:\\probed-home' }),
    { home: 'C:\\probed-home', source: 'probe' },
  );
});

test('decideJavaHome falls back to the probe when JAVA_HOME is stale (set but its binary is missing)', () => {
  assert.deepEqual(
    decideJavaHome({ envHome: 'C:\\stale-home', envHomeExists: false, probedHome: 'C:\\probed-home' }),
    { home: 'C:\\probed-home', source: 'probe' },
  );
});

test('decideJavaHome reports fallback when neither JAVA_HOME nor the probe yield a usable home', () => {
  assert.deepEqual(
    decideJavaHome({ envHome: undefined, envHomeExists: false, probedHome: null }),
    { home: null, source: 'fallback' },
  );
});
