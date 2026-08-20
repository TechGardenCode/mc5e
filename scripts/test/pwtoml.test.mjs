import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePwToml, toModEntry, readModEntries } from '../lib/pwtoml.mjs';
import { MODS_DIR } from '../lib/paths.mjs';

const SPELL_ENGINE = `name = "Spell Engine"
filename = "spell_engine-neoforge-1.9.15+1.21.1.jar"
side = "both"

[download]
url = "https://cdn.modrinth.com/data/XvoWJaA2/versions/TYYv9406/spell_engine.jar"
hash-format = "sha512"
hash = "6cdf75cf"

[update]
[update.modrinth]
mod-id = "XvoWJaA2"
version = "TYYv9406"
`;

test('parses top-level keys', () => {
  const doc = parsePwToml(SPELL_ENGINE);
  assert.equal(doc.name, 'Spell Engine');
  assert.equal(doc.filename, 'spell_engine-neoforge-1.9.15+1.21.1.jar');
  assert.equal(doc.side, 'both');
});

test('parses nested tables', () => {
  const doc = parsePwToml(SPELL_ENGINE);
  assert.equal(doc.download['hash-format'], 'sha512');
  assert.equal(doc.update.modrinth['mod-id'], 'XvoWJaA2');
  assert.equal(doc.update.modrinth.version, 'TYYv9406');
});

test('ignores blank lines and comments', () => {
  const doc = parsePwToml('# a comment\n\nname = "X"\n');
  assert.equal(doc.name, 'X');
  assert.equal(Object.keys(doc).length, 1);
});

test('coerces booleans and integers', () => {
  const doc = parsePwToml('optional = true\ncount = 12\n');
  assert.equal(doc.optional, true);
  assert.equal(doc.count, 12);
});

test('throws on an unparseable line rather than dropping it', () => {
  assert.throws(() => parsePwToml('this is not toml\n'), /cannot parse line/);
});

test('readModEntries reads every mod in the pack', async () => {
  const mods = await readModEntries(MODS_DIR);
  assert.ok(mods.length >= 50, `expected the full pack, got ${mods.length}`);
  for (const m of mods) {
    assert.ok(m.name, `${m.file} has no name`);
    assert.ok(m.filename, `${m.file} has no filename`);
    assert.ok(m.url, `${m.file} has no download url`);
    assert.ok(m.hash, `${m.file} has no hash`);
    assert.ok(['both', 'client', 'server'].includes(m.side), `${m.file} side=${m.side}`);
  }
});

// toModEntry holds the defaults and the normalisation, but until now it was only
// ever reached through readModEntries against real files — all 57 of which are
// complete, so none of these branches was ever taken.
test('toModEntry derives the slug from the file name', () => {
  assert.equal(toModEntry('spell-engine.pw.toml', {}).slug, 'spell-engine');
  assert.equal(toModEntry('owo-lib.pw.toml', {}).file, 'owo-lib.pw.toml');
});

test('toModEntry defaults an absent side to both', () => {
  // packwiz omits `side` when a mod belongs on both, so absent is the ordinary
  // case rather than an error.
  assert.equal(toModEntry('x.pw.toml', {}).side, 'both');
  assert.equal(toModEntry('x.pw.toml', { side: 'client' }).side, 'client');
});

test('toModEntry maps a complete document', () => {
  const entry = toModEntry('jei.pw.toml', {
    name: 'Just Enough Items',
    filename: 'jei-1.21.1.jar',
    side: 'both',
    download: { url: 'https://example.invalid/jei.jar', 'hash-format': 'sha512', hash: 'abc' },
    update: { modrinth: { 'mod-id': 'u6dRKJwZ', version: 'xyz' } },
  });

  assert.deepEqual(entry, {
    file: 'jei.pw.toml',
    slug: 'jei',
    name: 'Just Enough Items',
    filename: 'jei-1.21.1.jar',
    side: 'both',
    url: 'https://example.invalid/jei.jar',
    hashFormat: 'sha512',
    hash: 'abc',
    modrinthId: 'u6dRKJwZ',
    modrinthVersion: 'xyz',
  });
});

test('toModEntry leaves a missing download block undefined rather than blank', () => {
  // A truncated or half-written .pw.toml parses without error and arrives here.
  // This module deliberately does not reject it. What it does guarantee is that
  // the absent fields stay `undefined` instead of becoming plausible-looking
  // empty strings — so the consumer's own check fires loudly, rather than the
  // pack quietly resolving a mod to nothing.
  const entry = toModEntry('broken.pw.toml', { name: 'Broken' });

  assert.equal(entry.url, undefined);
  assert.equal(entry.hash, undefined);
  assert.equal(entry.hashFormat, undefined);
  assert.equal(entry.filename, undefined);
  assert.equal(entry.modrinthId, null, 'modrinth fields normalise to null, not undefined');
  assert.equal(entry.modrinthVersion, null);
});
