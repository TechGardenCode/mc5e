import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectForServer, planPrune } from '../lib/mods.mjs';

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
