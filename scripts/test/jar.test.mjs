import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { listEntries, readEntry, parseModsToml, RUN_MODS_FOR_TEST } from '../lib/jar.mjs';

// Minimal zip builder: one deflated entry. Enough to exercise the reader
// without shipping a binary fixture into the repo.
function buildZip(name, contents) {
  const nameBuf = Buffer.from(name, 'utf8');
  const raw = Buffer.from(contents, 'utf8');
  const deflated = deflateRawSync(raw);

  const local = Buffer.alloc(30 + nameBuf.length);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(8, 8);            // deflate
  local.writeUInt32LE(deflated.length, 18);
  local.writeUInt32LE(raw.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  nameBuf.copy(local, 30);

  const central = Buffer.alloc(46 + nameBuf.length);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(deflated.length, 20);
  central.writeUInt32LE(raw.length, 24);
  central.writeUInt16LE(nameBuf.length, 28);
  central.writeUInt32LE(0, 42);         // local header offset
  nameBuf.copy(central, 46);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(central.length, 12);
  eocd.writeUInt32LE(local.length + deflated.length, 16);

  return Buffer.concat([local, deflated, central, eocd]);
}

const ZIP = buildZip('assets/x/lang/en_us.json', '{"item.x.sword":"Sword"}');

test('listEntries names every file in the archive', () => {
  assert.deepEqual(listEntries(ZIP).map(e => e.name), ['assets/x/lang/en_us.json']);
});

test('readEntry inflates a deflated entry back to its original bytes', () => {
  assert.equal(readEntry(ZIP, 'assets/x/lang/en_us.json').toString('utf8'), '{"item.x.sword":"Sword"}');
});

test('readEntry returns null for a name that is not present', () => {
  assert.equal(readEntry(ZIP, 'nope.txt'), null);
});

test('parseModsToml extracts the mod ids', () => {
  const toml = `
modLoader="javafml"
[[mods]]
modId="spell_engine"
version="1.9.15"
description='''
Multi-line
description here
'''
[[mods]]
modId="spell_engine_extra"
`;
  assert.deepEqual(parseModsToml(toml).modIds, ['spell_engine', 'spell_engine_extra']);
});

test('parseModsToml extracts required dependencies and ignores optional ones', () => {
  const toml = `
[[mods]]
modId="thing"

[[dependencies.thing]]
modId="neoforge"
type="required"

[[dependencies.thing]]
modId="architectury"
type="required"

[[dependencies.thing]]
modId="jei"
type="optional"
`;
  const parsed = parseModsToml(toml);
  assert.deepEqual(parsed.requiredDependencies.sort(), ['architectury', 'neoforge']);
  assert.deepEqual(parsed.optionalDependencies, ['jei']);
});

test('parseModsToml survives a triple-quoted block containing a bracket', () => {
  const toml = `
[[mods]]
modId="thing"
description='''
Changelog:
[[mods]]
modId="ghost"

[[dependencies.thing]]
modId="phantom"
type="required"
'''
`;
  assert.deepEqual(parseModsToml(toml).modIds, ['thing']);
  assert.deepEqual(parseModsToml(toml).requiredDependencies, []);
});

test('reads a real jar from run/mods when one is present', { skip: !existsSync(RUN_MODS_FOR_TEST) }, () => {
  const jars = readdirSync(RUN_MODS_FOR_TEST).filter(f => f.endsWith('.jar'));
  assert.ok(jars.length > 0, 'run/mods has no jars — run: node scripts/mc.mjs mods');
  const buf = readFileSync(join(RUN_MODS_FOR_TEST, jars[0]));
  const names = listEntries(buf).map(e => e.name);
  assert.ok(names.includes('META-INF/neoforge.mods.toml') || names.includes('META-INF/mods.toml'),
    `${jars[0]} has no mods.toml — entries start: ${names.slice(0, 5).join(', ')}`);
});
