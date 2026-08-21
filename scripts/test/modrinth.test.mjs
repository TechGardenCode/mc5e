import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  pickTargetVersions, latestRelease, monthsSince, summarise,
  formatAge, formatHitLine, runFind,
} from '../lib/modrinth.mjs';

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

// Fix round 1 / Finding 1: accessories has 52 on-target (1.21.1 + neoforge)
// builds, all betas — no release among them. The old code called
// latestRelease() directly on the target set, found nothing, and reported
// "no 1.21.1 NeoForge build exists" for a mod that ships weekly. summarise
// must fall back to the newest on-target build of any channel and say so
// plainly, rather than claiming the target set is empty when it is not.
test('summarise falls back to the newest on-target build when only betas target us', () => {
  const betaOnly = summarise('accessories', [
    { id: 'y1', version_number: '1.1.0-beta.1', loaders: ['neoforge'], game_versions: ['1.21.1'], date_published: '2026-06-01T00:00:00Z', version_type: 'beta' },
    { id: 'y2', version_number: '1.1.0-beta.2', loaders: ['neoforge'], game_versions: ['1.21.1'], date_published: '2026-07-15T00:00:00Z', version_type: 'beta' },
    { id: 'y0', version_number: '1.0.9', loaders: ['fabric'], game_versions: ['1.21.1'], date_published: '2026-07-20T00:00:00Z', version_type: 'release' },
  ], new Date('2026-08-20T00:00:00Z'));
  // Must pick the newest ON-TARGET build (y2), not the newest build overall
  // (the fabric release y0 is not our loader and must be ignored) and must
  // not claim no build exists.
  assert.equal(betaOnly.latest, '1.1.0-beta.2');
  assert.equal(betaOnly.versionId, 'y2');
  assert.equal(betaOnly.date, '2026-07-15');
  assert.equal(betaOnly.monthsOld, 1);
  assert.equal(betaOnly.prerelease, true);
  assert.equal(betaOnly.stale, false);
  assert.doesNotMatch(betaOnly.note, /no 1\.21\.1 neoforge build/i);
  assert.match(betaOnly.note, /prerelease/i);
});

test('summarise still marks a beta-only build stale past twelve months', () => {
  const staleBeta = summarise('oldmod', [
    { id: 'z1', version_number: '0.1.0-beta', loaders: ['neoforge'], game_versions: ['1.21.1'], date_published: '2025-01-24T00:00:00Z', version_type: 'beta' },
  ], new Date('2026-08-20T00:00:00Z'));
  assert.equal(staleBeta.prerelease, true);
  assert.equal(staleBeta.stale, true);
  assert.equal(staleBeta.monthsOld, 18);
  assert.match(staleBeta.note, /prerelease/i);
  assert.match(staleBeta.note, /18 months/);
});

// STALE_MONTHS boundary — only 18mo and 1mo were exercised before.
test('summarise does not flag a build at exactly twelve months old', () => {
  const s = summarise('boundary12', [
    { id: 'p', version_number: '1.0.0', loaders: ['neoforge'], game_versions: ['1.21.1'], date_published: '2025-08-20T00:00:00Z', version_type: 'release' },
  ], new Date('2026-08-20T00:00:00Z'));
  assert.equal(s.monthsOld, 12);
  assert.equal(s.stale, false);
});

test('summarise flags a build at exactly thirteen months old', () => {
  const s = summarise('boundary13', [
    { id: 'p', version_number: '1.0.0', loaders: ['neoforge'], game_versions: ['1.21.1'], date_published: '2025-07-20T00:00:00Z', version_type: 'release' },
  ], new Date('2026-08-20T00:00:00Z'));
  assert.equal(s.monthsOld, 13);
  assert.equal(s.stale, true);
});

// formatAge: the display layer. A future or clock-skewed date_published must
// never render as a negative age.
test('formatAge clamps a future-dated build instead of printing a negative age', () => {
  assert.equal(formatAge({ date: '2026-09-01', monthsOld: -3 }), '2026-09-01 (0mo, future-dated?)');
});

test('formatAge renders a normal age unchanged', () => {
  assert.equal(formatAge({ date: '2026-07-06', monthsOld: 1 }), '2026-07-06 (1mo)');
});

test('formatAge marks a genuinely missing build', () => {
  assert.equal(formatAge({ date: null, monthsOld: null }), 'NO 1.21.1 NEOFORGE BUILD');
});

// Fix round 1 / Finding 2: a failed per-hit lookup must render visibly
// differently from a mod that genuinely has no 1.21.1 NeoForge build. The two
// must never look the same — find output is read as admission evidence.
test('formatHitLine marks a failed lookup distinctly from a genuinely missing build', () => {
  const hit = { slug: 'ghost', project_id: 'zzz', downloads: 0, title: 'Ghost', description: 'x' };
  const noBuild = formatHitLine(hit, { date: null, monthsOld: null, stale: true });
  const failed = formatHitLine(hit, new Error('HTTP 404'));
  assert.match(noBuild, /NO 1\.21\.1 NEOFORGE BUILD/);
  assert.match(failed, /LOOKUP FAILED/);
  assert.notEqual(noBuild, failed);
  assert.doesNotMatch(failed, /NO 1\.21\.1 NEOFORGE BUILD/);
  assert.doesNotMatch(noBuild, /LOOKUP FAILED/);
});

test('formatHitLine renders a normal summary with its slug, id, downloads and age', () => {
  const hit = { slug: 'sodium', project_id: 'AANobbMI', downloads: 210385030, title: 'Sodium', description: 'x' };
  const line = formatHitLine(hit, { date: '2026-07-06', monthsOld: 1, stale: false, prerelease: false });
  assert.match(line, /^sodium\s+AANobbMI\s+210385030 dl {2}2026-07-06 \(1mo\)$/);
});

// Fix round 1 / Finding 2, end to end: one failing hit must not abort the
// rest of the listing. Stubs global fetch so this stays network-free; no
// npm dependency, just reassigning the global the tooling already reads.
test('runFind keeps going past a hit whose version lookup fails', async () => {
  const originalFetch = globalThis.fetch;
  const originalLog = console.log;
  const lines = [];
  console.log = (...args) => lines.push(args.join(' '));
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('/search')) {
      return {
        ok: true, status: 200,
        async arrayBuffer() {
          return Buffer.from(JSON.stringify({
            hits: [
              { slug: 'badproj', project_id: 'BAD1', downloads: 100, title: 'Bad Project', description: 'desc' },
              { slug: 'goodproj', project_id: 'GOOD1', downloads: 200, title: 'Good Project', description: 'desc' },
            ],
          }));
        },
      };
    }
    if (u.includes('/project/BAD1/version')) {
      return { ok: false, status: 404, statusText: 'Not Found', async arrayBuffer() { return Buffer.from(''); } };
    }
    if (u.includes('/project/GOOD1/version')) {
      return {
        ok: true, status: 200,
        async arrayBuffer() {
          return Buffer.from(JSON.stringify([
            { id: 'v1', version_number: '1.0.0', loaders: ['neoforge'], game_versions: ['1.21.1'], date_published: '2026-07-01T00:00:00Z', version_type: 'release' },
          ]));
        },
      };
    }
    throw new Error(`unexpected fetch url in test: ${u}`);
  };
  try {
    const code = await runFind(['whatever']);
    assert.equal(code, 0);
    const out = lines.join('\n');
    assert.match(out, /badproj.*LOOKUP FAILED/);
    // The critical assertion: goodproj still rendered even though badproj,
    // resolved first, failed. Before the fix this line never printed —
    // the thrown error propagated out of the loop and aborted the listing.
    assert.match(out, /goodproj.*2026-07-01/);
  } finally {
    globalThis.fetch = originalFetch;
    console.log = originalLog;
  }
});

// Fix round 2 / Q1 (rhino shape): an older release must not hide a newer
// prerelease from the stale computation. latest/date/monthsOld stay pinned
// to the reported release ("you pin a release, not a beta") but `stale`
// tracks the true newest on-target build of ANY channel, and a note
// surfaces the gap when one exists behind the pinned release.
test('summarise computes staleness from the true newest on-target build, not the pinned release, when a newer prerelease exists', () => {
  const rhino = summarise('rhino', [
    { id: 'r1', version_number: '1.0.0', loaders: ['neoforge'], game_versions: ['1.21.1'], date_published: '2023-01-01T00:00:00Z', version_type: 'release' },
    { id: 'r2', version_number: '1.1.0-beta.1', loaders: ['neoforge'], game_versions: ['1.21.1'], date_published: '2026-08-15T00:00:00Z', version_type: 'beta' },
  ], new Date('2026-08-20T00:00:00Z'));
  // Reported build stays pinned to the release.
  assert.equal(rhino.latest, '1.0.0');
  assert.equal(rhino.versionId, 'r1');
  assert.equal(rhino.date, '2023-01-01');
  assert.equal(rhino.prerelease, false);
  // Must not be reported as 43-months stale when a build shipped 5 days
  // ago — staleness tracks the true newest on-target build, not the
  // pinned release's own age.
  assert.equal(rhino.stale, false);
  assert.equal(rhino.newestOnTarget.date, '2026-08-15');
  assert.equal(rhino.newestOnTarget.type, 'beta');
  assert.equal(rhino.newestOnTarget.monthsOld, 0);
  assert.match(rhino.note, /newer prerelease/i);
});

// Fix round 2 / Q2: a null date_published must not crash summarise, and
// must not be silently treated as a valid date — it gets a clearly-marked
// unknown state instead of a fabricated one.
test('summarise does not throw on a null date_published, and marks the date unknown rather than fabricating one', () => {
  const broken = summarise('brokenmod', [
    { id: 'q1', version_number: '2.0.0', loaders: ['neoforge'], game_versions: ['1.21.1'], date_published: null, version_type: 'release' },
  ], new Date('2026-08-20T00:00:00Z'));
  assert.equal(broken.latest, '2.0.0');
  assert.equal(broken.date, null);
  assert.equal(broken.monthsOld, null);
  assert.equal(broken.dateUnknown, true);
  assert.match(broken.note, /missing or unparseable/i);
});

test('summarise does not silently compute a bogus age from an unparseable date_published string', () => {
  const broken = summarise('brokenmod2', [
    { id: 'q2', version_number: '2.0.1', loaders: ['neoforge'], game_versions: ['1.21.1'], date_published: 'not-a-real-date', version_type: 'release' },
  ], new Date('2026-08-20T00:00:00Z'));
  assert.equal(broken.dateUnknown, true);
  assert.equal(broken.date, null);
  assert.equal(broken.monthsOld, null);
});

// Fix round 4 (M2): the untreated twin of round 3's finding (2). formatAge's
// own comment forbids conflating "we could not read a date" with "there is
// no build", yet it returned NO 1.21.1 NEOFORGE BUILD for both, because both
// states have date === null. `find` prints this line and Tasks 21-26 read
// `find` output as admission evidence, so a mod with a live 1.21.1 NeoForge
// build whose publish date happens not to parse must never render as a mod
// that has none. Built from real summarise() output rather than hand-rolled
// summary objects, so the two states are exactly the ones summarise emits.
const AGE_NOW = new Date('2026-08-20T00:00:00Z');

test('formatAge distinguishes a build with an unreadable date from a mod with no build at all', () => {
  const unknownDate = summarise('brokenmod', [
    { id: 'q1', version_number: '2.0.0', loaders: ['neoforge'], game_versions: ['1.21.1'], date_published: null, version_type: 'release' },
  ], AGE_NOW);
  const noBuild = summarise('otherloader', [
    { id: 'f1', version_number: '1.0.0', loaders: ['fabric'], game_versions: ['1.20.1'], date_published: '2026-01-01T00:00:00Z', version_type: 'release' },
  ], AGE_NOW);

  assert.equal(formatAge(noBuild), 'NO 1.21.1 NEOFORGE BUILD');
  assert.notEqual(formatAge(unknownDate), formatAge(noBuild));
  assert.match(formatAge(unknownDate), /unknown/i);
  assert.match(formatAge(unknownDate), /2\.0\.0/);
});
