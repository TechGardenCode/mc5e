import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access, mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { neoforgeServerJarPath } from '../lib/setup.mjs';

const exists = async p => { try { await access(p); return true; } catch { return false; } };

test('the install marker is not satisfied by an empty directory with no server jar', async () => {
  const runDir = await mkdtemp(join(tmpdir(), 'mc5e-setup-'));
  const version = '21.1.248';

  // Simulate a process killed between the installer directory being created
  // and the server jar being written into it.
  const markerDir = join(runDir, 'libraries', 'net', 'neoforged', 'neoforge', version);
  await mkdir(markerDir, { recursive: true });

  const marker = neoforgeServerJarPath(runDir, version);
  assert.equal(
    await exists(marker),
    false,
    `expected the marker to require the server jar, but treated an empty directory as installed: ${marker}`,
  );
});

test('the install marker is satisfied once the server jar is actually present', async () => {
  const runDir = await mkdtemp(join(tmpdir(), 'mc5e-setup-'));
  const version = '21.1.248';

  const markerDir = join(runDir, 'libraries', 'net', 'neoforged', 'neoforge', version);
  await mkdir(markerDir, { recursive: true });
  await writeFile(join(markerDir, `neoforge-${version}-server.jar`), 'not a real jar');

  const marker = neoforgeServerJarPath(runDir, version);
  assert.ok(await exists(marker), `expected the marker to be satisfied once the jar exists: ${marker}`);
});
