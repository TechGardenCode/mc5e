import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, lstat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { linkDir, copyInto, mergeProperties } from '../lib/link.mjs';

test('linkDir makes the target readable through the link path', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mc5e-'));
  const target = join(dir, 'target');
  await mkdir(target);
  await writeFile(join(target, 'marker.txt'), 'present');

  const link = join(dir, 'link');
  await linkDir(target, link);

  assert.equal(await readFile(join(link, 'marker.txt'), 'utf8'), 'present');
  assert.ok((await lstat(link)).isSymbolicLink());
});

test('linkDir is idempotent', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mc5e-'));
  const target = join(dir, 'target');
  await mkdir(target);
  const link = join(dir, 'link');
  await linkDir(target, link);
  await linkDir(target, link);
  assert.ok((await lstat(link)).isSymbolicLink());
});

test('copyInto copies files but does not delete extras at the destination', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mc5e-'));
  const src = join(dir, 'src', 'nested');
  await mkdir(src, { recursive: true });
  await writeFile(join(src, 'ours.json'), '{"ours":true}');

  const dest = join(dir, 'dest');
  await mkdir(dest, { recursive: true });
  await writeFile(join(dest, 'generated.json'), '{"theirs":true}');

  await copyInto(join(dir, 'src'), dest);

  assert.equal(await readFile(join(dest, 'nested', 'ours.json'), 'utf8'), '{"ours":true}');
  assert.equal(await readFile(join(dest, 'generated.json'), 'utf8'), '{"theirs":true}');
});

test('mergeProperties overwrites our keys and keeps everything else', () => {
  const existing = 'motd=old\nview-distance=10\nspawn-protection=16\n';
  const merged = mergeProperties(existing, { motd: 'mc5e', 'enable-rcon': 'true' });
  assert.match(merged, /^motd=mc5e$/m);
  assert.match(merged, /^view-distance=10$/m);
  assert.match(merged, /^spawn-protection=16$/m);
  assert.match(merged, /^enable-rcon=true$/m);
  assert.equal(merged.match(/^motd=/gm).length, 1);
});

test('mergeProperties preserves comment lines', () => {
  const merged = mergeProperties('#Minecraft server properties\nmotd=old\n', { motd: 'new' });
  assert.match(merged, /^#Minecraft server properties$/m);
});
