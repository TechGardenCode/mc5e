// The CLI's own argument dispatch, exercised by spawning it.
//
// mc.mjs runs its dispatch at module top level and calls process.exit, so it
// cannot be imported into the test runner — spawning sidesteps that entirely and
// tests the thing users actually invoke, exit code and stream included.
//
// This file exists because `--help` once exited 2, the same code as an unknown
// command, and nothing caught it: no test touched mc.mjs and CI only ever ran
// one subcommand. Exit codes are an interface. They get tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { REPO_ROOT } from '../lib/paths.mjs';

const CLI = join(REPO_ROOT, 'scripts', 'mc.mjs');

function runCli(...args) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
}

for (const flag of ['--help', '-h']) {
  test(`${flag} prints usage on stdout and exits 0`, () => {
    const result = runCli(flag);
    assert.equal(result.status, 0, `expected exit 0, got ${result.status}`);
    assert.match(result.stdout, /^usage: node scripts\/mc\.mjs/);
    assert.equal(result.stderr, '', 'help is not an error, so stderr stays empty');
  });
}

test('no arguments prints usage on stdout and exits 0', () => {
  const result = runCli();
  assert.equal(result.status, 0);
  assert.match(result.stdout, /^usage: node scripts\/mc\.mjs/);
  assert.equal(result.stderr, '');
});

test('an unknown command prints usage on stderr and exits 2', () => {
  const result = runCli('nonsense');
  assert.equal(result.status, 2, `expected exit 2, got ${result.status}`);
  assert.match(result.stderr, /^usage: node scripts\/mc\.mjs/);
  assert.equal(result.stdout, '', 'a rejected command must not write to stdout');
});

test('an empty command argument is an error, not a help request', () => {
  // `mc.mjs "$CMD"` with CMD unset reaches here. Reporting success would hide
  // the caller's bug behind a usage message that looks deliberate.
  const result = runCli('');
  assert.equal(result.status, 2, `expected exit 2, got ${result.status}`);
  assert.equal(result.stdout, '');
});

test('help and rejection print the same usage text', () => {
  // Guards against the two paths drifting apart as commands are added.
  assert.equal(runCli('--help').stdout, runCli('nonsense').stderr);
});

test('the usage text and the dispatch table do not drift', async () => {
  // The usage text is hand-written while COMMANDS is a separate object, so they
  // can drift apart. A command documented but not routed is rejected as if it
  // were misspelled; one routed but undocumented is invisible. Both are bugs.
  //
  // This check is deliberately STATIC — it reads the source and never invokes a
  // command. An earlier version of this test ran each advertised command to see
  // whether the dispatcher accepted it. That was safe only while the modules
  // were unwritten stubs. The moment they existed it silently began running
  // `setup`, `mods` and `start` on every suite run, booting a real Minecraft
  // server three times before anyone noticed. A test must never invoke a verb
  // whose whole job is a side effect.
  const source = await readFile(CLI, 'utf8');
  const table = source.slice(source.indexOf('const COMMANDS'), source.indexOf('const USAGE'));
  const routed = [...table.matchAll(/^ {2}(\w+):/gm)].map(m => m[1]);

  assert.ok(routed.length >= 10, `parsed only ${routed.length} commands from COMMANDS`);

  const usage = runCli('--help').stdout;
  // Commands appear as `  name ...` or share a line as `  stop | status`.
  const advertised = new Set(
    [...usage.matchAll(/^ {2}(\w+)|\| (\w+)/gm)].map(m => m[1] ?? m[2]),
  );

  for (const command of routed) {
    assert.ok(advertised.has(command), `COMMANDS routes "${command}" but the usage text never mentions it`);
  }
  for (const command of advertised) {
    assert.ok(routed.includes(command), `the usage text advertises "${command}" but COMMANDS does not route it`);
  }
});
