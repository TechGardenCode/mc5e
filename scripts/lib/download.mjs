// Fetch and hash-verify. Nothing lands at its final path until the hash checks
// out, so an interrupted download cannot leave a half-written jar that looks
// complete on the next run.
import { createHash } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { USER_AGENT } from './paths.mjs';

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

export async function fetchBuffer(url, { headers = {}, retries = 3 } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': USER_AGENT, ...headers } });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      lastError = err;
      if (attempt < retries) await new Promise(r => setTimeout(r, 500 * attempt));
    }
  }
  throw new Error(`GET ${url} failed after ${retries} attempts: ${lastError.message}`);
}

export async function fetchJson(url, options) {
  return JSON.parse((await fetchBuffer(url, options)).toString('utf8'));
}

export async function downloadVerified(url, dest, verification) {
  await writeVerified(dest, await fetchBuffer(url), verification);
}
