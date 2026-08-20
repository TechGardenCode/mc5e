// Fetch and hash-verify. Nothing lands at its final path until the hash checks
// out, so an interrupted download cannot leave a half-written jar that looks
// complete on the next run.
import { createHash } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { USER_AGENT } from './paths.mjs';

// Comfortable for a large jar (tens of MB) even on a slow connection, while
// still bounding a hung connection to something well short of "forever".
const DEFAULT_TIMEOUT_MS = 120_000;

// Backoff base for retries. Kept small (rather than the original 500ms) so a
// test can exercise a full retry sequence — including the 500 case, which
// retries `retries` times — without the suite spending whole seconds asleep.
// A few tens of milliseconds of extra backoff makes no practical difference
// against real network latency in the unattended 57-mod loop this feeds.
const RETRY_BACKOFF_MS = 25;

export function hashBuffer(buffer, algorithm) {
  return createHash(algorithm).update(buffer).digest('hex');
}

export function verifyBuffer(buffer, { algorithm, expected, label }) {
  const actual = hashBuffer(buffer, algorithm);
  if (actual.toLowerCase() !== String(expected).trim().toLowerCase()) {
    throw new Error(`${label}: ${algorithm} mismatch — expected ${expected}, got ${actual}`);
  }
  return actual;
}

export async function writeVerified(dest, buffer, verification) {
  verifyBuffer(buffer, verification);
  await mkdir(dirname(dest), { recursive: true });
  const part = `${dest}.part`;
  try {
    await writeFile(part, buffer);
    await rename(part, dest);
  } catch (err) {
    await rm(part, { force: true });
    throw err;
  }
}

// 429 (rate limited) and 5xx (server-side trouble) describe transient
// conditions worth waiting out. Any other 4xx describes the request itself —
// a stale/renamed/mistyped URL, a private file — and no amount of retrying
// changes that.
function isRetryableStatus(status) {
  return status === 429 || status >= 500;
}

// Marks an error as deliberately not retried, so the catch block below can
// tell "this request can never succeed" apart from "something transient
// happened" without resorting to string-matching on the message.
class NonRetryableFetchError extends Error {}

export async function fetchBuffer(url, {
  headers = {},
  retries = 3,
  label = url,
  fetchImpl = fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetchImpl(url, {
        headers: { 'user-agent': USER_AGENT, ...headers },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      if (!isRetryableStatus(res.status)) {
        throw new NonRetryableFetchError(
          `${label}: GET ${url} -> HTTP ${res.status} ${res.statusText} (client error, not retrying)`,
        );
      }
      throw new Error(`${label}: GET ${url} -> HTTP ${res.status} ${res.statusText}`);
    } catch (err) {
      if (err instanceof NonRetryableFetchError) throw err;
      lastError = (err.name === 'TimeoutError' || err.name === 'AbortError')
        ? new Error(`${label}: GET ${url} timed out after ${timeoutMs}ms`)
        : err;
      if (attempt < retries) await new Promise(r => setTimeout(r, RETRY_BACKOFF_MS * attempt));
    }
  }
  throw new Error(`${label}: GET ${url} failed after ${retries} attempts (network/server error): ${lastError.message}`);
}

export async function fetchJson(url, options) {
  return JSON.parse((await fetchBuffer(url, options)).toString('utf8'));
}

export async function downloadVerified(url, dest, verification, fetchOptions = {}) {
  const buffer = await fetchBuffer(url, { label: verification.label, ...fetchOptions });
  await writeVerified(dest, buffer, verification);
}
