import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectForServer, planPrune, parseOnlyFlag, planDownload, pruneKeepList } from '../lib/mods.mjs';

const ENTRIES = [
  { slug: 'spell-engine', filename: 'spell_engine.jar', side: 'both' },
  { slug: 'sodium', filename: 'sodium.jar', side: 'client' },
  { slug: 'spark', filename: 'spark.jar', side: 'server' },
];

test('selectForServer keeps both and server, drops client', () => {
  assert.deepEqual(selectForServer(ENTRIES).map(e => e.slug), ['spell-engine', 'spark']);
});

test('--only narrows to the named slugs', () => {
  assert.deepEqual(selectForServer(ENTRIES, ['spark']).map(e => e.slug), ['spark']);
});

test('--only naming a client mod still drops it', () => {
  assert.deepEqual(selectForServer(ENTRIES, ['sodium']), []);
});

test('--only naming an unknown slug throws rather than silently installing nothing', () => {
  assert.throws(() => selectForServer(ENTRIES, ['nope']), /nope/);
});

test('planPrune removes jars not in the wanted set and keeps the rest', () => {
  const onDisk = ['spell_engine.jar', 'spark.jar', 'stale-mod.jar', 'notes.txt'];
  assert.deepEqual(planPrune(onDisk, selectForServer(ENTRIES)), ['stale-mod.jar']);
});

test('planPrune leaves non-jar files alone', () => {
  assert.deepEqual(planPrune(['README.md'], []), []);
});

// --- parseOnlyFlag -----------------------------------------------------
// Defect 1: `--only` with a missing/empty/all-commas value must throw, not
// silently return [] (which selectForServer's `only && only.length` guard
// then treats as "no restriction" -- installing everything on a bisect tool
// whose entire purpose is narrowing).

test('parseOnlyFlag returns null when the flag is absent', () => {
  assert.equal(parseOnlyFlag(['mods']), null);
});

test('parseOnlyFlag parses a normal comma-separated value', () => {
  assert.deepEqual(parseOnlyFlag(['--only', 'a,b']), ['a', 'b']);
});

test('parseOnlyFlag drops a stray empty entry from a stray comma', () => {
  assert.deepEqual(parseOnlyFlag(['--only', 'a,,b']), ['a', 'b']);
});

test('parseOnlyFlag throws when the flag is the last argument (value missing)', () => {
  assert.throws(() => parseOnlyFlag(['--only']), /--only/);
});

test('parseOnlyFlag throws when the value is an empty string', () => {
  assert.throws(() => parseOnlyFlag(['--only', '']), /--only/);
});

test('parseOnlyFlag throws when the value is commas only', () => {
  assert.throws(() => parseOnlyFlag(['--only', ',,']), /--only/);
});

test('parseOnlyFlag throws when --only is repeated, instead of letting one win silently', () => {
  assert.throws(() => parseOnlyFlag(['--only', 'a', '--only', 'b']), /--only/);
});

// --- planDownload --------------------------------------------------------
// Defect 2a: a manually-dropped CurseForge jar (no [download] url) that is
// already on disk must be accepted (skip), not rejected for lacking a URL it
// will never need again. The old code checked the URL before existence, so
// the documented manual-drop workflow could never actually succeed.

const CURSEFORGE_ENTRY = { file: 'example.pw.toml', filename: 'example.jar', url: undefined };
const URL_ENTRY = { file: 'example.pw.toml', filename: 'example.jar', url: 'https://example.test/example.jar' };

test('planDownload skips a URL-less entry whose jar is already present (manual drop honoured)', () => {
  assert.equal(planDownload(CURSEFORGE_ENTRY, true), 'skip');
});

test('planDownload throws for a URL-less entry whose jar is missing', () => {
  assert.throws(() => planDownload(CURSEFORGE_ENTRY, false), /no \[download\] url/);
});

test('planDownload downloads when the entry has a URL and the jar is missing', () => {
  assert.equal(planDownload(URL_ENTRY, false), 'download');
});

test('planDownload skips when the entry has a URL and the jar is already present', () => {
  assert.equal(planDownload(URL_ENTRY, true), 'skip');
});

// --- pruneKeepList ---------------------------------------------------------
// Defect 2b: bisecting with --only excludes a URL-less (manual-drop) entry
// from `wanted`, so passing `wanted` straight into planPrune deletes its jar
// -- and because it has no URL, mods can never restore it automatically.

test('pruneKeepList protects a URL-less entry even when --only excludes it', () => {
  const allEntries = [
    { slug: 'a', filename: 'a.jar', side: 'both', url: 'https://example.test/a.jar' },
    { slug: 'b', filename: 'b.jar', side: 'both', url: undefined },
  ];
  const wanted = selectForServer(allEntries, ['a']); // bisecting down to 'a' only
  const onDisk = ['a.jar', 'b.jar'];
  assert.deepEqual(planPrune(onDisk, pruneKeepList(allEntries, wanted)), []);
});

test('pruneKeepList still lets a URL-having entry excluded by --only be pruned', () => {
  const allEntries = [
    { slug: 'a', filename: 'a.jar', side: 'both', url: 'https://example.test/a.jar' },
    { slug: 'b', filename: 'b.jar', side: 'both', url: 'https://example.test/b.jar' },
  ];
  const wanted = selectForServer(allEntries, ['a']);
  const onDisk = ['a.jar', 'b.jar'];
  assert.deepEqual(planPrune(onDisk, pruneKeepList(allEntries, wanted)), ['b.jar']);
});
