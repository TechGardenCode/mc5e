import { test } from 'node:test';
import assert from 'node:assert/strict';
import { argsFileName, buildJavaArgs, parseJvmArgs } from '../lib/server.mjs';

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
