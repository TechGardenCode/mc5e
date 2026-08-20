import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  checkCoverage, checkDependencies, checkSetting, checkSideHeuristic, FORBIDDEN_VOCABULARY,
  collectNestedModIds, fetchJarForInspection, partitionSettingHits,
  inspectJar, classifyDependencyProblems,
  formatMaintenanceFields, newerBuildWarning,
} from '../lib/audit.mjs';
import { renderMarkdown } from '../lib/register.mjs';
import { listEntries } from '../lib/jar.mjs';
import { summarise } from '../lib/modrinth.mjs';

// Local zip builder, same shape as jar.test.mjs's — duplicated rather than
// imported because jar.test.mjs exports nothing and this fix round is
// explicitly forbidden from touching scripts/lib/jar.mjs or its test. Unlike
// that one, `contents` may be a Buffer directly, needed to embed one built
// zip (a nested jar) inside another.
function buildZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const { name, contents, method = 'deflate' } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const raw = Buffer.isBuffer(contents) ? contents : Buffer.from(contents, 'utf8');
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

// A response object shaped like the subset of the Fetch API's Response that
// fetchBuffer (and so fetchJarForInspection) actually uses.
const okResponse = bytes => ({
  ok: true,
  status: 200,
  statusText: 'OK',
  arrayBuffer: async () => Uint8Array.from(bytes).buffer,
});

const ENTRIES = [
  { slug: 'spell-engine', name: 'Spell Engine', side: 'both' },
  { slug: 'artifacts', name: 'Artifacts', side: 'both' },
];

test('checkCoverage reports a mod with no register record', () => {
  const problems = checkCoverage(ENTRIES, { 'spell-engine': { verdict: 'admitted' } });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /artifacts/);
});

test('checkCoverage reports a record with no mod file', () => {
  const problems = checkCoverage(ENTRIES, {
    'spell-engine': { verdict: 'admitted' },
    artifacts: { verdict: 'admitted' },
    ghost: { verdict: 'admitted' },
  });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /ghost/);
});

test('checkCoverage accepts a fully covered pack', () => {
  assert.deepEqual(
    checkCoverage(ENTRIES, { 'spell-engine': { verdict: 'admitted' }, artifacts: { verdict: 'admitted' } }),
    [],
  );
});

test('checkDependencies flags a required dependency that is not in the pack', () => {
  const problems = checkDependencies(
    { slug: 'spell-engine', name: 'Spell Engine' },
    { requiredDependencies: ['neoforge', 'minecraft', 'architectury', 'owo'] },
    new Set(['architectury']),
  );
  assert.equal(problems.length, 1);
  assert.match(problems[0], /owo/);
});

test('checkDependencies ignores the neoforge and minecraft pseudo-dependencies', () => {
  assert.deepEqual(
    checkDependencies({ slug: 'x', name: 'X' }, { requiredDependencies: ['neoforge', 'minecraft'] }, new Set()),
    [],
  );
});

test('checkSetting finds firearm vocabulary in a lang blob', () => {
  const hits = checkSetting('{"item.merc.musket":"Flintlock Musket","item.merc.bullet":"Lead Bullet"}');
  assert.deepEqual(hits.sort(), ['bullet', 'flintlock', 'musket']);
});

test('checkSetting does not fire on innocent words that contain a term', () => {
  assert.deepEqual(checkSetting('{"item.x.gunpowder_pouch":"Gunpowder Pouch","block.x.rifling":"Rifling"}'), []);
});

test('checkSetting returns nothing for a clean lang blob', () => {
  assert.deepEqual(checkSetting('{"item.x.longsword":"Longsword","item.x.spell_book":"Spell Book"}'), []);
});

test('the forbidden vocabulary covers the OQ-8 terms', () => {
  for (const term of ['musket', 'pistol', 'rifle', 'gun', 'blunderbuss', 'firearm', 'bullet', 'cartridge']) {
    assert.ok(FORBIDDEN_VOCABULARY.includes(term), `${term} missing`);
  }
});

test('checkSideHeuristic questions a client mod that ships server data', () => {
  const problems = checkSideHeuristic({ slug: 'x', name: 'X', side: 'client' },
    ['assets/x/lang/en_us.json', 'data/x/recipe/thing.json', 'data/x/loot_table/thing.json']);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /data\//);
});

test('checkSideHeuristic accepts a client mod that ships only assets', () => {
  assert.deepEqual(
    checkSideHeuristic({ slug: 'x', name: 'X', side: 'client' }, ['assets/x/lang/en_us.json']),
    [],
  );
});

test('renderMarkdown emits one row per record with all nine fields', () => {
  const md = renderMarkdown({
    records: {
      'spell-engine': {
        name: 'Spell Engine', tier: 'A', need: 'spell system', platforms: 'both stores',
        loader: 'neoforge', maintenance: '2026-05-14', alternatives: 'none comparable',
        side: 'both, verified', setting: 'clean', dependencies: ['owo-lib'],
        verdict: 'admitted', verified: '2026-08-20',
      },
    },
  });
  // Fix round 1 (d): the previous version of this test only checked 3 of the
  // 9 protocol fields (name, verdict, verified) despite its name claiming
  // full coverage — the third test this phase to make that exact mistake.
  // Every field gets its own assertion now.
  assert.match(md, /Spell Engine/);          // Mod
  assert.match(md, /spell system/);          // 1. Need
  assert.match(md, /both stores/);           // 2. Platforms
  assert.match(md, /\bneoforge\b/);          // 3. Loader
  assert.match(md, /2026-05-14/);            // 4. Last 1.21.1 NeoForge
  assert.match(md, /none comparable/);       // 5. Alternatives
  assert.match(md, /both, verified/);        // 6. Side
  assert.match(md, /\| clean \|/);           // 7. Setting
  assert.match(md, /owo-lib/);               // 8. Dependencies
  assert.match(md, /admitted/);              // 9. Verdict
  assert.match(md, /2026-08-20/);            // 9. verified (date)
});

// --- Fix round 1 (a): nested jar resolution -------------------------------
// forgified-fabric-api bundles 44 Fabric submodules under META-INF/jars/,
// each its own valid nested jar declaring its own modId; kotlin-for-forge
// has NO top-level mods.toml at all and puts its real modId in a nested
// META-INF/jarjar/*.jar. Both patterns are real, observed against the
// actual jars in run/mods/, not hypothetical.

test('collectNestedModIds finds a mod id inside a nested META-INF/jars/*.jar', () => {
  const inner = buildZip([
    { name: 'META-INF/neoforge.mods.toml', contents: 'modLoader="javafml"\n[[mods]]\nmodId="fabric_api_base"\n' },
  ]);
  const outer = buildZip([{ name: 'META-INF/jars/fabric-api-base-1.jar', contents: inner, method: 'stored' }]);
  const names = listEntries(outer).map(e => e.name);
  assert.deepEqual(collectNestedModIds(outer, names), ['fabric_api_base']);
});

test('collectNestedModIds finds a mod id inside a nested META-INF/jarjar/*.jar', () => {
  const inner = buildZip([
    { name: 'META-INF/neoforge.mods.toml', contents: 'modLoader="javafml"\n[[mods]]\nmodId="kotlinforforge"\n' },
  ]);
  const outer = buildZip([{ name: 'META-INF/jarjar/thedarkcolour.kffmod.jar', contents: inner, method: 'stored' }]);
  const names = listEntries(outer).map(e => e.name);
  assert.deepEqual(collectNestedModIds(outer, names), ['kotlinforforge']);
});

test('collectNestedModIds combines ids from multiple nested jars', () => {
  const innerA = buildZip([
    { name: 'META-INF/neoforge.mods.toml', contents: 'modLoader="javafml"\n[[mods]]\nmodId="mod_a"\n' },
  ]);
  const innerB = buildZip([
    { name: 'META-INF/neoforge.mods.toml', contents: 'modLoader="javafml"\n[[mods]]\nmodId="mod_b"\n' },
  ]);
  const outer = buildZip([
    { name: 'META-INF/jars/a.jar', contents: innerA, method: 'stored' },
    { name: 'META-INF/jars/b.jar', contents: innerB, method: 'stored' },
  ]);
  const names = listEntries(outer).map(e => e.name);
  assert.deepEqual(collectNestedModIds(outer, names).sort(), ['mod_a', 'mod_b']);
});

test('collectNestedModIds ignores non-jar entries under META-INF/jars and META-INF/jarjar', () => {
  const outer = buildZip([
    { name: 'META-INF/jars/', contents: '' },
    { name: 'META-INF/jarjar/metadata.json', contents: '{}' },
  ]);
  const names = listEntries(outer).map(e => e.name);
  assert.deepEqual(collectNestedModIds(outer, names), []);
});

// --- Fix round 1 (b): client-side jar inspection --------------------------
// A client-only mod's jar never reaches run/mods/, so audit had no way to
// jar-inspect it at all. fetchJarForInspection fetches it into a cache
// directory, verified against the hash already pinned in mods/*.pw.toml —
// exactly what packwiz itself would verify — and skips the fetch on a cache
// hit. fetchImpl is injectable so these tests never touch the network.

test('fetchJarForInspection fetches, verifies against the pinned hash, and caches a jar not yet present', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mc5e-audit-'));
  const bytes = Buffer.from('pretend jar bytes');
  const hash = createHash('sha256').update(bytes).digest('hex');
  let calls = 0;
  const fetchImpl = async () => { calls++; return okResponse(bytes); };
  const entry = { slug: 'x', filename: 'x.jar', url: 'https://example.invalid/x.jar', hashFormat: 'sha256', hash };

  const result = await fetchJarForInspection(entry, { cacheDir: dir, fetchImpl });
  assert.deepEqual(result, bytes);
  assert.equal(calls, 1);
  assert.deepEqual(await readFile(join(dir, 'x.jar')), bytes);
});

test('fetchJarForInspection does not re-fetch a jar already present in the cache', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mc5e-audit-'));
  const cached = Buffer.from('already cached bytes');
  await writeFile(join(dir, 'x.jar'), cached);
  const fetchImpl = async () => { throw new Error('fetchImpl should not be called on a cache hit'); };
  const entry = { slug: 'x', filename: 'x.jar', url: 'https://example.invalid/x.jar', hashFormat: 'sha256', hash: 'unused-on-a-cache-hit' };

  const result = await fetchJarForInspection(entry, { cacheDir: dir, fetchImpl });
  assert.deepEqual(result, cached);
});

test('fetchJarForInspection throws and writes nothing when the download does not match the pinned hash', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mc5e-audit-'));
  const bytes = Buffer.from('wrong bytes entirely');
  const fetchImpl = async () => okResponse(bytes);
  const entry = { slug: 'x', filename: 'x.jar', url: 'https://example.invalid/x.jar', hashFormat: 'sha256', hash: 'deadbeef' };

  await assert.rejects(fetchJarForInspection(entry, { cacheDir: dir, fetchImpl }));
  await assert.rejects(readFile(join(dir, 'x.jar')), /ENOENT/);
});

// --- Fix round 1 (c): setting allowlist ------------------------------------
// FORBIDDEN_VOCABULARY itself is untouched. A per-record settingAllowlist in
// register.json can clear a specific term for a specific mod, but the hit is
// still printed (as an allowed WARN with its justification) rather than
// silently dropped — a suppressed check must never look like a clean one.

test('partitionSettingHits fails a hit with no matching allowlist entry', () => {
  const { failing, allowed } = partitionSettingHits(['bullet'], []);
  assert.deepEqual(failing, ['bullet']);
  assert.deepEqual(allowed, []);
});

test('partitionSettingHits allows a hit listed in the allowlist and carries its justification', () => {
  const { failing, allowed } = partitionSettingHits(
    ['bullet'],
    [{ term: 'bullet', justification: 'vanilla Shulker-bullet terminology, not firearms' }],
  );
  assert.deepEqual(failing, []);
  assert.deepEqual(allowed, [{ term: 'bullet', justification: 'vanilla Shulker-bullet terminology, not firearms' }]);
});

test('partitionSettingHits still fails hits not covered by a narrower allowlist', () => {
  const { failing, allowed } = partitionSettingHits(
    ['bullet', 'musket'],
    [{ term: 'bullet', justification: 'x' }],
  );
  assert.deepEqual(failing, ['musket']);
  assert.equal(allowed.length, 1);
  assert.equal(allowed[0].term, 'bullet');
});

// --- Fix round 2 (e): gate the inspection fetch on side === 'client' -----
// Locally run/mods/ already has every jar `mods` resolved, so an ungated
// fetch fallback is invisible. CI has NO run/mods/ at all, so without this
// gate `audit` would download the entire 57-jar pack on every CI run. Only
// side="client" mods are legitimately, permanently absent from run/mods/ —
// anything else missing locally means `mods` hasn't run (or CI's cache is
// cold), not that a client-only recovery path is the right one.
// inspectJar takes injectable readLocalJar/fetchJar so these tests never
// touch the real filesystem or network.

function enoent() {
  const err = new Error('no such file');
  err.code = 'ENOENT';
  return err;
}

const modsTomlZip = modId => buildZip([
  { name: 'META-INF/neoforge.mods.toml', contents: `modLoader="javafml"\n[[mods]]\nmodId="${modId}"\n` },
]);

test('inspectJar does not attempt a network fetch for a non-client mod missing locally', async () => {
  let fetchCalls = 0;
  const result = await inspectJar(
    { slug: 'x', name: 'X', filename: 'x.jar', side: 'both' },
    {
      skipNetwork: false,
      readLocalJar: async () => { throw enoent(); },
      fetchJar: async () => { fetchCalls++; return modsTomlZip('x'); },
    },
  );
  assert.equal(fetchCalls, 0);
  assert.equal(result.skipped, true);
  assert.match(result.reason, /side="both"/);
});

test('inspectJar fetches a client-side mod missing locally, when network is allowed', async () => {
  let fetchCalls = 0;
  const result = await inspectJar(
    { slug: 'simply-tooltips', name: 'Simply Tooltips', filename: 'st.jar', side: 'client' },
    {
      skipNetwork: false,
      readLocalJar: async () => { throw enoent(); },
      fetchJar: async () => { fetchCalls++; return modsTomlZip('simplytooltips'); },
    },
  );
  assert.equal(fetchCalls, 1);
  assert.equal(result.skipped, false);
  assert.equal(result.fetched, true);
  assert.deepEqual(result.modsToml.modIds, ['simplytooltips']);
});

test('inspectJar skips a client-side mod without fetching when --offline', async () => {
  let fetchCalls = 0;
  const result = await inspectJar(
    { slug: 'simply-tooltips', name: 'Simply Tooltips', filename: 'st.jar', side: 'client' },
    {
      skipNetwork: true,
      readLocalJar: async () => { throw enoent(); },
      fetchJar: async () => { fetchCalls++; return modsTomlZip('simplytooltips'); },
    },
  );
  assert.equal(fetchCalls, 0);
  assert.equal(result.skipped, true);
  assert.match(result.reason, /--offline/);
});

test('inspectJar reads a jar found locally without ever calling fetchJar, regardless of side', async () => {
  let fetchCalls = 0;
  const zip = modsTomlZip('x');
  const result = await inspectJar(
    { slug: 'x', name: 'X', filename: 'x.jar', side: 'both' },
    {
      skipNetwork: false,
      readLocalJar: async () => zip,
      fetchJar: async () => { fetchCalls++; return zip; },
    },
  );
  assert.equal(fetchCalls, 0);
  assert.equal(result.skipped, false);
  assert.equal(result.fetched, false);
});

// --- Fix round 2 (f): don't report a failure the evidence can't support ---
// An unresolved required dependency is a hard FAIL only when every jar that
// could have provided it was actually inspected. If any jar in the pack
// went uninspected, we cannot rule out that it was the provider, so the
// same finding becomes a WARN naming how many jars were skipped.

test('classifyDependencyProblems keeps an unresolved dependency as a failure when every jar was inspected', () => {
  const result = classifyDependencyProblems(['x: requires mod id "y", which nothing in the pack provides'], 0);
  assert.deepEqual(result.failing, ['x: requires mod id "y", which nothing in the pack provides']);
  assert.deepEqual(result.warning, []);
});

test('classifyDependencyProblems downgrades an unresolved dependency to a warning when jars went uninspected', () => {
  const result = classifyDependencyProblems(['x: requires mod id "y", which nothing in the pack provides'], 3);
  assert.deepEqual(result.failing, []);
  assert.equal(result.warning.length, 1);
  assert.match(result.warning[0], /requires mod id "y"/);
  assert.match(result.warning[0], /unresolved, and 3 jar\(s\) were not inspected/);
});

test('classifyDependencyProblems returns nothing for an already-resolved dependency regardless of skip count', () => {
  assert.deepEqual(classifyDependencyProblems([], 5), { failing: [], warning: [] });
});

// --- Fix round 3: maintenance fields (findings 1-3) -----------------------
// summarise() already keeps the reported-release facts (date/monthsOld) and
// the true-newest-on-target facts (newestOnTarget, dateUnknown) structurally
// separate, precisely so a consumer doesn't have to parse `note` text or
// conflate them. These tests build real summarise() output — not
// hand-rolled summary objects — from version fixtures, so a regression in
// how audit.mjs reads that shape is caught the same way a regression in
// producing it would be.

const NOW = new Date('2026-08-20T00:00:00Z');
const onTarget = over => ({ loaders: ['neoforge'], game_versions: ['1.21.1'], ...over });

// The rhino shape all three findings converge on: a release that on its own
// looks fine (2 months old, well under the 12-month staleness threshold),
// with a newer beta (1 month old) sitting behind it — also not stale, so
// nothing here trips `summary.stale` at all.
const RHINO_VERSIONS = [
  onTarget({ id: 'rel1', version_number: '1.0.0', version_type: 'release', date_published: '2026-06-20T00:00:00Z' }),
  onTarget({ id: 'beta1', version_number: '1.1.0-beta', version_type: 'beta', date_published: '2026-07-20T00:00:00Z' }),
];

test('rhino fixture sanity: neither the release nor the true newest build is stale', () => {
  const summary = summarise('rhino', RHINO_VERSIONS, NOW);
  assert.equal(summary.stale, false);
  assert.equal(summary.date, '2026-06-20');
  assert.equal(summary.newestOnTarget.type, 'beta');
  assert.equal(summary.newestOnTarget.date, '2026-07-20');
});

// (1) A stale-gated register write would show maintenance "2026-06-20" with
// no accompanying signal that a newer build exists — a three-and-a-half-
// year-old date (in the real rhino case) presented as clean. maintenance
// must stay the pinned release date (that's what's actually pinned), but a
// second field must carry the true-newest-on-target facts beside it.
test('formatMaintenanceFields keeps maintenance as the release date and adds the true newest build beside it', () => {
  const summary = summarise('rhino', RHINO_VERSIONS, NOW);
  const fields = formatMaintenanceFields(summary);
  assert.equal(fields.maintenance, '2026-06-20');
  assert.equal(fields.maintenanceMonths, 2);
  assert.match(fields.maintenanceNewestOnTarget, /beta/);
  assert.match(fields.maintenanceNewestOnTarget, /2026-07-20/);
  assert.match(fields.maintenanceNewestOnTarget, /1mo/);
});

// (2) "no build exists" and "a build exists but its date didn't parse" must
// never collapse into the same register text — a mod with builds must
// never be recorded as having none.
test('formatMaintenanceFields gives an unparseable-but-present build its own text, distinct from "no build"', () => {
  const noDateVersions = [onTarget({ id: 'x1', version_number: '2.0.0', version_type: 'release', date_published: null })];
  const summary = summarise('x', noDateVersions, NOW);
  assert.equal(summary.dateUnknown, true);
  const fields = formatMaintenanceFields(summary);
  assert.notEqual(fields.maintenance, 'no 1.21.1 NeoForge build');
  assert.match(fields.maintenance, /unparseable|missing/);
  assert.match(fields.maintenance, /2\.0\.0/);
});

test('formatMaintenanceFields still reports "no 1.21.1 NeoForge build" when genuinely nothing targets us', () => {
  const summary = summarise('y', [{ loaders: ['fabric'], game_versions: ['1.20.1'], version_type: 'release', date_published: '2020-01-01T00:00:00Z' }], NOW);
  const fields = formatMaintenanceFields(summary);
  assert.equal(fields.maintenance, 'no 1.21.1 NeoForge build');
});

// (3) The "newer build behind the release" fact must reach a human
// regardless of `stale`, sourced from the structural newestOnTarget field,
// not from parsing `note`.
test('newerBuildWarning fires for the rhino shape even though nothing is stale', () => {
  const summary = summarise('rhino', RHINO_VERSIONS, NOW);
  const warning = newerBuildWarning({ slug: 'rhino' }, summary);
  assert.notEqual(warning, null);
  assert.match(warning, /rhino/);
  assert.match(warning, /beta/);
  assert.match(warning, /2026-07-20/);
});

test('newerBuildWarning is null when the pinned release is already the newest on-target build', () => {
  const singleRelease = [onTarget({ id: 'rel1', version_number: '1.0.0', version_type: 'release', date_published: '2026-06-20T00:00:00Z' })];
  const summary = summarise('solo', singleRelease, NOW);
  assert.equal(newerBuildWarning({ slug: 'solo' }, summary), null);
});

test('newerBuildWarning is null when there is no release at all to sit behind (reported build IS the newest)', () => {
  const betaOnly = [onTarget({ id: 'b1', version_number: '1.0.0-beta', version_type: 'beta', date_published: '2026-06-20T00:00:00Z' })];
  const summary = summarise('betaonly', betaOnly, NOW);
  assert.equal(summary.prerelease, true);
  assert.equal(newerBuildWarning({ slug: 'betaonly' }, summary), null);
});
