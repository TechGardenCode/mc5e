import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hashBuffer, verifyBuffer, writeVerified } from '../lib/download.mjs';

const HELLO = Buffer.from('hello');
// Fixed vectors for "hello" — if these ever disagree, the hashing is wrong,
// not the expectation.
const HELLO_SHA256 = '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824';

test('hashBuffer produces the known sha256 of "hello"', () => {
  assert.equal(hashBuffer(HELLO, 'sha256'), HELLO_SHA256);
});

test('hashBuffer supports sha512 and sha1', () => {
  assert.equal(hashBuffer(HELLO, 'sha512').length, 128);
  assert.equal(hashBuffer(HELLO, 'sha1').length, 40);
});

test('verifyBuffer accepts a matching hash, case-insensitively', () => {
  verifyBuffer(HELLO, { algorithm: 'sha256', expected: HELLO_SHA256.toUpperCase(), label: 'hello' });
});

test('verifyBuffer throws with the label on a mismatch', () => {
  assert.throws(
    () => verifyBuffer(HELLO, { algorithm: 'sha256', expected: 'deadbeef', label: 'thing.jar' }),
    /thing\.jar/,
  );
});

test('writeVerified writes the file only when the hash matches', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mc5e-'));
  const good = join(dir, 'good.bin');
  await writeVerified(good, HELLO, { algorithm: 'sha256', expected: HELLO_SHA256, label: 'good' });
  assert.deepEqual(await readFile(good), HELLO);

  const bad = join(dir, 'bad.bin');
  await assert.rejects(
    writeVerified(bad, HELLO, { algorithm: 'sha256', expected: 'deadbeef', label: 'bad' }),
  );
  await assert.rejects(readFile(bad), /ENOENT/);
});

test('writeVerified leaves no .part file behind on success', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mc5e-'));
  const dest = join(dir, 'x.bin');
  await writeVerified(dest, HELLO, { algorithm: 'sha256', expected: HELLO_SHA256, label: 'x' });
  const { readdir } = await import('node:fs/promises');
  assert.deepEqual(await readdir(dir), ['x.bin']);
});
