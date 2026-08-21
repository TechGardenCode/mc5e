import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT, RUN_DIR, MODS_DIR, NEOFORGE_VERSION, MINECRAFT_VERSION, isWindows } from '../lib/paths.mjs';

test('REPO_ROOT is the directory holding pack.toml', () => {
  assert.ok(existsSync(join(REPO_ROOT, 'pack.toml')), `no pack.toml under ${REPO_ROOT}`);
});

test('RUN_DIR and MODS_DIR hang off REPO_ROOT', () => {
  assert.equal(RUN_DIR, join(REPO_ROOT, 'run'));
  assert.equal(MODS_DIR, join(REPO_ROOT, 'mods'));
});

test('pinned versions match pack.toml', async () => {
  const { readFile } = await import('node:fs/promises');
  const packToml = await readFile(join(REPO_ROOT, 'pack.toml'), 'utf8');
  assert.match(packToml, new RegExp(`neoforge = "${NEOFORGE_VERSION}"`));
  assert.match(packToml, new RegExp(`minecraft = "${MINECRAFT_VERSION}"`));
});

test('isWindows reflects the running platform', () => {
  assert.equal(isWindows, process.platform === 'win32');
});
