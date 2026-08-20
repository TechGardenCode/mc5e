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

test('every advertised command is dispatchable', () => {
  // The usage text is hand-written while COMMANDS is a separate object, so they
  // can drift. A command that is documented but not routed would exit 2 as if
  // misspelled; one that is routed but undocumented is invisible. Both are bugs.
  //
  // Modules for later tasks do not exist yet, so a dispatchable command fails at
  // import with exit 1 — distinct from the exit 2 that means "not a command",
  // which is exactly the distinction being asserted.
  const usage = runCli('--help').stdout;
  const advertised = usage
    .split('\n')
    .map(line => /^ {2}(\w+)/.exec(line)?.[1])
    .filter(Boolean);

  assert.ok(advertised.length >= 10, `parsed only ${advertised.length} commands from usage`);

  for (const command of advertised) {
    assert.notEqual(
      runCli(command).status, 2,
      `usage advertises "${command}" but the dispatcher rejects it as unknown`,
    );
  }
});
