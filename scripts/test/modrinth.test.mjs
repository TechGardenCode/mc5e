import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickTargetVersions, latestRelease, monthsSince, summarise } from '../lib/modrinth.mjs';

const VERSIONS = [
  { id: 'a', version_number: '0.8.12', loaders: ['neoforge'], game_versions: ['1.21.1'], date_published: '2026-07-06T00:00:00Z', version_type: 'release' },
  { id: 'b', version_number: '0.8.13-beta', loaders: ['neoforge'], game_versions: ['1.21.1'], date_published: '2026-08-07T00:00:00Z', version_type: 'beta' },
  { id: 'c', version_number: '0.9.0', loaders: ['neoforge'], game_versions: ['1.21.4'], date_published: '2026-08-10T00:00:00Z', version_type: 'release' },
  { id: 'd', version_number: '0.8.12', loaders: ['fabric'], game_versions: ['1.21.1'], date_published: '2026-07-06T00:00:00Z', version_type: 'release' },
];

test('pickTargetVersions keeps only neoforge builds for 1.21.1', () => {
  assert.deepEqual(pickTargetVersions(VERSIONS).map(v => v.id), ['a', 'b']);
});

test('latestRelease ignores betas', () => {
  assert.equal(latestRelease(pickTargetVersions(VERSIONS)).id, 'a');
});

test('latestRelease returns null when nothing targets us', () => {
  assert.equal(latestRelease(pickTargetVersions([VERSIONS[2], VERSIONS[3]])), null);
});

test('monthsSince measures whole months from a fixed reference', () => {
  assert.equal(monthsSince('2025-01-24T00:00:00Z', new Date('2026-08-20T00:00:00Z')), 18);
  assert.equal(monthsSince('2026-07-06T00:00:00Z', new Date('2026-08-20T00:00:00Z')), 1);
});

test('summarise flags a build older than twelve months on our target', () => {
  const stale = summarise('embeddium', [
    { id: 'x', version_number: '1.0.15', loaders: ['neoforge'], game_versions: ['1.21.1'], date_published: '2025-01-24T00:00:00Z', version_type: 'release' },
  ], new Date('2026-08-20T00:00:00Z'));
  assert.equal(stale.stale, true);
  assert.equal(stale.monthsOld, 18);
  assert.equal(stale.latest, '1.0.15');
});

test('summarise does not flag a current build', () => {
  const fresh = summarise('sodium', VERSIONS, new Date('2026-08-20T00:00:00Z'));
  assert.equal(fresh.stale, false);
  assert.equal(fresh.latest, '0.8.12');
});

test('summarise reports no target build rather than pretending it is fresh', () => {
  const none = summarise('noisium', [VERSIONS[2]], new Date('2026-08-20T00:00:00Z'));
  assert.equal(none.latest, null);
  assert.equal(none.stale, true);
  assert.match(none.note, /no 1\.21\.1 neoforge build/i);
});
