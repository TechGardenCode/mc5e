import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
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

// The CurseForge shape, copied from mods/ftb-quests-forge.pw.toml. CurseForge's
// terms forbid redistributing direct download links, so packwiz records no url
// at all and resolves the jar through [update.curseforge] instead. Three mods in
// this pack are sourced this way and the pack is correct.
const FTB_QUESTS = `name = "FTB Quests (NeoForge)"
filename = "ftb-quests-neoforge-2101.1.33.jar"
side = "both"

[download]
hash-format = "sha1"
hash = "e1a30e1c75f7d02d5cb5b6ffd76fff373730cad4"
mode = "metadata:curseforge"

[update]
[update.curseforge]
file-id = 8685244
project-id = 289412
`;

// Neither a url nor CurseForge metadata: parses cleanly, names a real-looking
// jar, and nothing on earth can fetch it.
const UNFETCHABLE = `name = "Nowhere Mod"
filename = "nowhere-1.21.1.jar"
side = "both"

[download]
hash-format = "sha1"
hash = "0000000000000000000000000000000000000000"
`;

// What a mod entry must carry to be resolvable at all. `url` alone was the
// invariant while the pack was Modrinth-only; it stopped being true when the FTB
// family came in from CurseForge. The real rule is that SOME source must be
// recorded — a direct download url, or the project-id/file-id pair packwiz needs
// to ask CurseForge for one. An entry with neither is still a defect, and this is
// the only place that catches it: parsePwToml accepts it, toModEntry normalises
// it to `undefined`, and mods.mjs keeps url-less entries in the wanted set so it
// will never prune the jar that is not there.
function downloadSource(doc) {
  if (doc.download?.url) return 'url';
  const cf = doc.update?.curseforge;
  if (cf?.['project-id'] && cf?.['file-id']) return 'curseforge';
  return null;
}

function assertResolvable(file, doc) {
  assert.ok(
    downloadSource(doc),
    `${file} has neither a [download] url nor a complete [update.curseforge] ` +
    'project-id/file-id pair — nothing can fetch this jar',
  );
}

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
    assert.ok(m.hash, `${m.file} has no hash`);
    assert.ok(m.hashFormat, `${m.file} has no hash format`);
    assert.ok(['both', 'client', 'server'].includes(m.side), `${m.file} side=${m.side}`);
  }
});

test('every mod in the pack records a download source', async () => {
  // toModEntry surfaces `url` but not the curseforge update block, so this
  // invariant has to be checked against the raw document rather than the entry.
  const files = (await readdir(MODS_DIR)).filter(f => f.endsWith('.pw.toml')).sort();
  assert.ok(files.length >= 50, `expected the full pack, got ${files.length}`);

  const bySource = { url: 0, curseforge: 0 };
  for (const file of files) {
    const doc = parsePwToml(await readFile(join(MODS_DIR, file), 'utf8'));
    assertResolvable(file, doc);
    bySource[downloadSource(doc)] += 1;
  }

  // Both shapes are present, so neither branch of assertResolvable is dead: a
  // pack that drifted back to url-only would silently stop exercising the other.
  assert.ok(bySource.url > 0, 'no Modrinth-sourced entry left in the pack');
  assert.ok(bySource.curseforge > 0, 'no CurseForge-sourced entry left in the pack');
});

test('downloadSource distinguishes the two legitimate shapes', () => {
  assert.equal(downloadSource(parsePwToml(SPELL_ENGINE)), 'url');
  assert.equal(downloadSource(parsePwToml(FTB_QUESTS)), 'curseforge');
});

test('an entry with neither a url nor CurseForge metadata is still a defect', () => {
  assert.equal(downloadSource(parsePwToml(UNFETCHABLE)), null);
  assert.throws(
    () => assertResolvable('nowhere.pw.toml', parsePwToml(UNFETCHABLE)),
    /nowhere\.pw\.toml has neither a \[download\] url nor a complete \[update\.curseforge\]/,
  );
});

test('a half-written CurseForge block does not count as a source', () => {
  // packwiz writes project-id and file-id together; one without the other is a
  // truncated file, and resolving it would need a lookup nothing here performs.
  assert.equal(downloadSource({ update: { curseforge: { 'project-id': 289412 } } }), null);
  assert.equal(downloadSource({ update: { curseforge: { 'file-id': 8685244 } } }), null);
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
