import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { downloadVerified, fetchBuffer, hashBuffer, verifyBuffer, writeVerified } from '../lib/download.mjs';

// A response object shaped like the subset of the Fetch API's Response that
// fetchBuffer actually uses, so stubs below don't need a real fetch.
const okResponse = bytes => ({
  ok: true,
  status: 200,
  statusText: 'OK',
  arrayBuffer: async () => Uint8Array.from(bytes).buffer,
});
const statusResponse = (status, statusText) => ({ ok: false, status, statusText });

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

test('writeVerified creates a genuinely nested, missing parent directory', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mc5e-'));
  const dest = join(dir, 'a', 'b', 'c', 'deep.bin');
  await writeVerified(dest, HELLO, { algorithm: 'sha256', expected: HELLO_SHA256, label: 'deep' });
  assert.deepEqual(await readFile(dest), HELLO);
});

test('writeVerified cleans up the .part file when the final write step fails', async () => {
  // A hash mismatch throws before the try block even starts, so it never
  // exercises the cleanup path. Force a genuine write-time failure instead:
  // pre-create the destination as a directory, so writeFile(part) succeeds
  // but rename(part, dest) cannot possibly work. Errno differs by platform
  // (EISDIR on Linux, EPERM on Windows), so assert on the outcome only.
  const dir = await mkdtemp(join(tmpdir(), 'mc5e-'));
  const dest = join(dir, 'blocked.bin');
  await mkdir(dest);
  await assert.rejects(
    writeVerified(dest, HELLO, { algorithm: 'sha256', expected: HELLO_SHA256, label: 'blocked' }),
  );
  const entries = await readdir(dir);
  assert.ok(!entries.includes('blocked.bin.part'), `expected no .part file, found: ${entries}`);
});

test('fetchBuffer fails fast on a 404 and does not retry', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return statusResponse(404, 'Not Found'); };
  await assert.rejects(
    fetchBuffer('https://example.invalid/mod.jar', { fetchImpl, retries: 3, label: 'mod.jar' }),
    /404/,
  );
  assert.equal(calls, 1);
});

test('fetchBuffer retries a 429 (rate limited) rather than failing fast', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return statusResponse(429, 'Too Many Requests'); };
  await assert.rejects(
    fetchBuffer('https://example.invalid/mod.jar', { fetchImpl, retries: 3, label: 'mod.jar' }),
  );
  assert.equal(calls, 3);
});

test('fetchBuffer retries a 500 the full retry budget, then fails', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return statusResponse(500, 'Internal Server Error'); };
  await assert.rejects(
    fetchBuffer('https://example.invalid/mod.jar', { fetchImpl, retries: 3, label: 'mod.jar' }),
  );
  assert.equal(calls, 3);
});

test('fetchBuffer retries a thrown network error and returns the bytes on the next success', async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls++;
    if (calls === 1) throw new Error('ECONNRESET');
    return okResponse(HELLO);
  };
  const result = await fetchBuffer('https://example.invalid/mod.jar', { fetchImpl, retries: 3, label: 'mod.jar' });
  assert.deepEqual(result, HELLO);
  assert.equal(calls, 2);
});

test('fetchBuffer treats a timeout as retryable and reports it clearly', async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls++;
    const err = new Error('The operation was aborted due to timeout');
    err.name = 'TimeoutError';
    throw err;
  };
  await assert.rejects(
    fetchBuffer('https://example.invalid/mod.jar', { fetchImpl, retries: 2, label: 'mod.jar' }),
    /timed out/,
  );
  assert.equal(calls, 2);
});

test('downloadVerified threads the label into a fetch failure message', async () => {
  // The label deliberately shares no text with the URL or dest path, so a
  // match against it proves the label was threaded through — not a false
  // positive from the URL itself containing the expected substring.
  const dir = await mkdtemp(join(tmpdir(), 'mc5e-'));
  const dest = join(dir, 'output.bin');
  const fetchImpl = async () => statusResponse(404, 'Not Found');
  await assert.rejects(
    downloadVerified(
      'https://example.invalid/dl?id=42',
      dest,
      { algorithm: 'sha256', expected: HELLO_SHA256, label: 'Quiver Quartermaster' },
      { fetchImpl },
    ),
    /Quiver Quartermaster/,
  );
});
