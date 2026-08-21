import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { listEntries, readEntry, parseModsToml, readModsToml, readLangText, RUN_MODS_FOR_TEST } from '../lib/jar.mjs';

// Zip builder: any number of entries, each stored or deflated. Enough to
// exercise the reader without shipping a binary fixture into the repo.
function buildZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const { name, contents, method = 'deflate' } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const raw = Buffer.from(contents, 'utf8');
    const isStored = method === 'stored';
    const data = isStored ? raw : deflateRawSync(raw);
    const methodCode = isStored ? 0 : 8;

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(methodCode, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(local, 30);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(methodCode, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    locals.push(local, data);
    centrals.push(central);
    offset += local.length + data.length;
  }

  const localsAll = Buffer.concat(locals);
  const centralAll = Buffer.concat(centrals);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralAll.length, 12);
  eocd.writeUInt32LE(localsAll.length, 16);

  return Buffer.concat([localsAll, centralAll, eocd]);
}

// Two entries — one deflated, one stored — so the central-directory advance
// (offset += 46 + name + extra + comment) is genuinely exercised, and the
// stored (method 0) path, which one real jar in this pack uses, is covered.
const ZIP = buildZip([
  { name: 'assets/x/lang/en_us.json', contents: '{"item.x.sword":"Sword"}' },
  { name: 'META-INF/MANIFEST.MF', contents: 'Manifest-Version: 1.0\n', method: 'stored' },
]);

test('listEntries names every file in the archive', () => {
  assert.deepEqual(listEntries(ZIP).map(e => e.name), [
    'assets/x/lang/en_us.json',
    'META-INF/MANIFEST.MF',
  ]);
});

test('readEntry inflates a deflated entry back to its original bytes', () => {
  assert.equal(readEntry(ZIP, 'assets/x/lang/en_us.json').toString('utf8'), '{"item.x.sword":"Sword"}');
});

test('readEntry returns stored (uncompressed) bytes unchanged', () => {
  assert.equal(readEntry(ZIP, 'META-INF/MANIFEST.MF').toString('utf8'), 'Manifest-Version: 1.0\n');
});

test('readEntry returns null for a name that is not present', () => {
  assert.equal(readEntry(ZIP, 'nope.txt'), null);
});

test('listEntries throws rather than silently truncating on a corrupt central directory', () => {
  const good = buildZip([{ name: 'a.txt', contents: 'hi' }]);
  const corrupt = Buffer.from(good);
  const eocdOffset = corrupt.length - 22;
  // Claim 2 entries while only 1 central-directory record actually exists,
  // so the second walk step lands on the EOCD signature instead of a
  // central-directory record.
  corrupt.writeUInt16LE(2, eocdOffset + 8);
  corrupt.writeUInt16LE(2, eocdOffset + 10);
  assert.throws(() => listEntries(corrupt), /jar:/);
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

test('parseModsToml recognises a header line with a trailing comment', () => {
  // NeoForge's own template ships headers like this — see cristellib below.
  const toml = `
[[mods]] #mandatory
modId="cristellib"
`;
  assert.deepEqual(parseModsToml(toml).modIds, ['cristellib']);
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

test('parseModsToml buckets dependencies by their explicit type, not just optional vs everything else', () => {
  const toml = `
[[mods]]
modId="thing"

[[dependencies.thing]]
modId="neoforge"

[[dependencies.thing]]
modId="jei"
type="optional"

[[dependencies.thing]]
modId="rival"
type="incompatible"

[[dependencies.thing]]
modId="oldthing"
type="discouraged"

[[dependencies.thing]]
modId="mystery"
type="something_new"
`;
  const parsed = parseModsToml(toml);
  assert.deepEqual(parsed.requiredDependencies, ['neoforge']);
  assert.deepEqual(parsed.optionalDependencies, ['jei']);
  assert.deepEqual(parsed.incompatibleDependencies, ['rival']);
  assert.deepEqual(parsed.discouragedDependencies, ['oldthing']);
  assert.deepEqual(parsed.unknownTypeDependencies, ['mystery']);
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

test('readModsToml finds mod ids past a NeoForge-style trailing comment on the header line', () => {
  const zip = buildZip([
    { name: 'META-INF/neoforge.mods.toml', contents: '[[mods]] #mandatory\nmodId="cristellib"\n' },
  ]);
  assert.deepEqual(readModsToml(zip).modIds, ['cristellib']);
});

test('readModsToml keeps an incompatible dependency out of requiredDependencies', () => {
  const zip = buildZip([
    { name: 'META-INF/neoforge.mods.toml', contents: `
[[mods]]
modId="thing"

[[dependencies.thing]]
modId="rival"
type="incompatible"
` },
  ]);
  const parsed = readModsToml(zip);
  assert.deepEqual(parsed.requiredDependencies, []);
  assert.deepEqual(parsed.incompatibleDependencies, ['rival']);
});

test('readModsToml returns null when the jar has no mods.toml at all', () => {
  const zip = buildZip([{ name: 'assets/x/lang/en_us.json', contents: '{}' }]);
  assert.equal(readModsToml(zip), null);
});

test('readLangText concatenates every lang/en_us.json in the jar and ignores other languages', () => {
  const zip = buildZip([
    { name: 'assets/a/lang/en_us.json', contents: '{"a":"1"}' },
    { name: 'assets/b/lang/en_us.json', contents: '{"b":"2"}', method: 'stored' },
    { name: 'assets/a/lang/fr_fr.json', contents: '{"a":"nope"}' },
  ]);
  const text = readLangText(zip);
  assert.ok(text.includes('"a":"1"'));
  assert.ok(text.includes('"b":"2"'));
  assert.ok(!text.includes('nope'));
});

test('reads a real jar from run/mods when one is present', { skip: !existsSync(RUN_MODS_FOR_TEST) }, () => {
  const jars = readdirSync(RUN_MODS_FOR_TEST).filter(f => f.endsWith('.jar'));
  assert.ok(jars.length > 0, 'run/mods has no jars — run: node scripts/mc.mjs mods');
  const buf = readFileSync(join(RUN_MODS_FOR_TEST, jars[0]));
  const names = listEntries(buf).map(e => e.name);
  assert.ok(names.includes('META-INF/neoforge.mods.toml') || names.includes('META-INF/mods.toml'),
    `${jars[0]} has no mods.toml — entries start: ${names.slice(0, 5).join(', ')}`);
});

test('every jar in run/mods parses to a non-empty modIds list, or reports no toml at all', { skip: !existsSync(RUN_MODS_FOR_TEST) }, () => {
  const jars = readdirSync(RUN_MODS_FOR_TEST).filter(f => f.endsWith('.jar'));
  const emptyModIds = [];
  for (const jar of jars) {
    const buf = readFileSync(join(RUN_MODS_FOR_TEST, jar));
    const parsed = readModsToml(buf);
    // kotlinforforge legitimately ships no mods.toml at all — that is NOT a failure.
    if (parsed === null) continue;
    if (parsed.modIds.length === 0) emptyModIds.push(jar);
  }
  assert.deepEqual(emptyModIds, [], `jars that parsed to an empty modIds list: ${emptyModIds.join(', ')}`);
});

// The synthetic fixtures above prove the parser can bucket an incompatible
// dependency; this proves it does so on the real bytes NeoForge mod authors
// actually ship, which is where the original bug came from. It used to name
// one jar — puffish_attributes, whose mods.toml declares puffish_skills
// incompatible — and that jar was cut from the pack by the Phase 3 mod audit,
// which turned a green suite red for a reason that had nothing to do with the
// parser. Pinning a parser test to one mod's continued membership of the pack
// is the wrong coupling, so it now sweeps every jar present. The
// at-least-one-jar assertion is the integrity check: without it a pack that
// happened to contain no incompatible declaration would pass this vacuously,
// which is the "a skipped check reads as a pass" failure this project keeps
// tripping over.
test('no jar in run/mods records an incompatible dependency as required', { skip: !existsSync(RUN_MODS_FOR_TEST) }, () => {
  const jars = readdirSync(RUN_MODS_FOR_TEST).filter(f => f.endsWith('.jar'));
  const withIncompatible = [];
  const leaked = [];
  for (const jar of jars) {
    const parsed = readModsToml(readFileSync(join(RUN_MODS_FOR_TEST, jar)));
    if (!parsed?.incompatibleDependencies.length) continue;
    withIncompatible.push(`${jar} (${parsed.incompatibleDependencies.join(', ')})`);
    for (const id of parsed.incompatibleDependencies) {
      if (parsed.requiredDependencies.includes(id)) leaked.push(`${jar}: ${id}`);
    }
  }
  assert.ok(withIncompatible.length > 0,
    'no jar in run/mods declares an incompatible dependency, so this test proved nothing — ' +
    'check that run/mods is populated (node scripts/mc.mjs mods) before trusting a pass');
  assert.deepEqual(leaked, [],
    `incompatible ids that also landed in requiredDependencies: ${leaked.join('; ')}`);
});
