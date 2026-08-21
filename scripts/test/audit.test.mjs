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
  formatMaintenanceFields, newerBuildWarning, findPinnedBuild, pinDriftWarning,
  formatSummary, degradationBanner, JarIntegrityError, JAR_DEPENDENT_CHECKS, checkCurseForge,
  offlineWriteNotice,
} from '../lib/audit.mjs';
import { renderMarkdown, cell } from '../lib/register.mjs';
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

test('checkCoverage does not demand a mod file for a rejected record', () => {
  assert.deepEqual(
    checkCoverage(ENTRIES, {
      'spell-engine': { verdict: 'admitted' },
      artifacts: { verdict: 'admitted' },
      embeddium: { verdict: 'rejected' },
      distanthorizons: { verdict: 'deferred' },
      'mercenaries-and-artificers': { verdict: 'cut' },
    }),
    [],
  );
});

// The exemption keys off the verdict and nothing else, so a record with no
// verdict at all must stay a failure. Without this, a typo'd or half-written
// record — the exact thing checkCoverage exists to catch — would slip through
// the same door the rejections walk out of.
test('checkCoverage still demands a mod file for a record with no verdict', () => {
  const problems = checkCoverage(ENTRIES, {
    'spell-engine': { verdict: 'admitted' },
    artifacts: { verdict: 'admitted' },
    ghost: {},
  });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /ghost/);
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
  // Fix round 4 (M1): this used to read `hash: 'unused-on-a-cache-hit'`, which
  // pinned the bug — the cache-read path checked nothing at all. The pinned
  // hash is now the real one, so the test still proves "no re-fetch" while
  // the new sibling test below proves the verification actually happens.
  const entry = {
    slug: 'x', filename: 'x.jar', url: 'https://example.invalid/x.jar',
    hashFormat: 'sha256', hash: createHash('sha256').update(cached).digest('hex'),
  };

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
    // Fix round 5 (A): the pinned hash is now load-bearing — a local jar is
    // only "inspected" once its bytes are known to be the pinned ones.
    {
      slug: 'x', name: 'X', filename: 'x.jar', side: 'both',
      hashFormat: 'sha512', hash: createHash('sha512').update(zip).digest('hex'),
    },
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

// --- Fix round 4 (C1): a jar-less audit must not read as a clean one -------
// Round 2 made an unresolved dependency a WARN whenever any jar went
// uninspected, which is right — but CI has NO run/mods/ at all, so there
// every jar-level check (dependency closure, side heuristic, setting
// compliance) is vacuous and the run still prints "0 failure(s)" and exits
// 0. That is this project's signature failure mode: a skipped check reading
// as a pass. The fix is not to fail the run — Task 27 needs exit 0 to be
// reachable in CI — but to make the degradation impossible to misread, on
// BOTH the one line a log skimmer greps for and a block they cannot scroll
// past.

test('formatSummary states how many jars went uninspected and names the checks that did not run', () => {
  const line = formatSummary({ mods: 57, records: 57, failures: 0, warnings: 5, fetched: 0, skipped: 57 });
  assert.match(line, /57 of 57 jar\(s\) UNINSPECTED/);
  assert.match(line, /dependency closure/);
  assert.match(line, /side heuristic/);
  assert.match(line, /setting compliance/);
});

test('formatSummary of a fully inspected run says so, so silence never has to be interpreted', () => {
  const line = formatSummary({ mods: 57, records: 57, failures: 0, warnings: 0, fetched: 0, skipped: 0 });
  assert.match(line, /57 of 57 jar\(s\) inspected/);
  assert.doesNotMatch(line, /UNINSPECTED/);
});

test('formatSummary keeps every count the old summary line carried', () => {
  const line = formatSummary({ mods: 57, records: 3, failures: 58, warnings: 2, fetched: 1, skipped: 1 });
  assert.match(line, /57 mod\(s\)/);
  assert.match(line, /3 record\(s\)/);
  assert.match(line, /58 failure\(s\)/);
  assert.match(line, /2 warning\(s\)/);
  assert.match(line, /1 jar\(s\) fetched for inspection/);
});

test('degradationBanner is null when every jar was inspected', () => {
  assert.equal(degradationBanner({ mods: 57, skipped: 0 }), null);
});

test('degradationBanner for a jar-less run says outright that 0 failures does not mean clean', () => {
  const banner = degradationBanner({ mods: 57, skipped: 57 });
  assert.notEqual(banner, null);
  assert.match(banner, /DEGRADED/);
  assert.match(banner, /57 of 57/);
  assert.match(banner, /never ran/);
  assert.match(banner, /NOT that the pack is clean/);
  assert.match(banner, /dependency closure/);
  assert.match(banner, /side heuristic/);
  assert.match(banner, /setting compliance/);
});

test('degradationBanner for a partly inspected run names the count without claiming nothing ran', () => {
  const banner = degradationBanner({ mods: 57, skipped: 1 });
  assert.notEqual(banner, null);
  assert.match(banner, /1 of 57/);
  assert.doesNotMatch(banner, /NOT ONE/);
});

test('a jar-less run carries the degradation on both channels, so neither alone can be missed', () => {
  const counts = { mods: 57, records: 57, failures: 0, warnings: 5, fetched: 0, skipped: 57 };
  assert.match(formatSummary(counts), /UNINSPECTED/);
  assert.match(degradationBanner(counts), /DEGRADED/);
});

// --- Fix round 4 (I1): the machine fields must reach register.md ----------
// Round 3 wrote maintenanceNewestOnTarget into register.json, but
// renderMarkdown emitted a bare r.maintenance, so a reader of the actual
// deliverable still saw only the pinned-release date — the exact problem
// round 3 existed to fix. maintenanceMonths, settingChecked and curseforge
// had the same gap. Each machine field renders on a sub-line of the column
// whose hand-written judgment it substantiates, so the table keeps its ten
// columns.

const RHINO_RECORD = {
  records: {
    rhino: {
      name: 'Rhino', tier: 'C', need: 'kubejs scripting', platforms: 'both stores',
      loader: 'neoforge (declared in META-INF/neoforge.mods.toml)',
      maintenance: '2026-06-08', maintenanceMonths: 2,
      maintenanceNewestOnTarget: 'beta, 2026-07-19 (1mo)',
      curseforge: 'not checked — set CURSEFORGE_API_KEY to mechanise protocol field 2',
      alternatives: 'none', side: 'both', setting: 'clean', settingChecked: 'clean',
      dependencies: [], verdict: 'admitted', verified: '2026-08-20',
    },
  },
};

test('renderMarkdown shows the newer on-target build behind the pinned release, not just the release date', () => {
  const md = renderMarkdown(RHINO_RECORD);
  assert.match(md, /2026-06-08/);
  assert.match(md, /beta, 2026-07-19 \(1mo\)/);
  assert.match(md, /2mo/);
});

test('renderMarkdown surfaces the machine-checked setting scan and CurseForge lookup', () => {
  const md = renderMarkdown(RHINO_RECORD);
  assert.match(md, /CURSEFORGE_API_KEY/);
  assert.match(md, /scan: clean/);
});

test('renderMarkdown omits the machine sub-lines entirely for a record that has none', () => {
  const md = renderMarkdown({
    records: { bare: { name: 'Bare', tier: 'A', maintenance: '2026-01-01', verdict: 'admitted' } },
  });
  assert.doesNotMatch(md, /newest on target/);
  assert.doesNotMatch(md, /scan:/);
  // An unguarded sub-line would render "(undefinedmo)" — a stringified
  // absent value reading as a measured one, which is the same defect in
  // miniature as the one this round is fixing.
  assert.doesNotMatch(md, /undefined/);
});

// --- Fix round 4 (M1): a cache hit must be hash-verified too ---------------
// The download path verifies against the pinned hash and only renames the
// .part into place on a match; the cache-read path returned whatever bytes
// were on disk, unchecked. Cache keys are version-stamped filenames so a
// changed pin cannot serve stale bytes today, but nothing enforced that. A
// mismatch is corruption or tampering, not a transient network problem, so
// it must escape inspectJar's fetch-failure catch rather than becoming one
// more WARN in a run that already prints dozens.

test('fetchJarForInspection verifies the cached bytes against the pinned hash on a cache hit', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mc5e-audit-'));
  await writeFile(join(dir, 'x.jar'), Buffer.from('corrupted cache bytes'));
  let calls = 0;
  const fetchImpl = async () => { calls++; return okResponse(Buffer.from('whatever')); };
  const entry = {
    slug: 'x', filename: 'x.jar', url: 'https://example.invalid/x.jar',
    hashFormat: 'sha256', hash: createHash('sha256').update(Buffer.from('the real jar')).digest('hex'),
  };

  await assert.rejects(fetchJarForInspection(entry, { cacheDir: dir, fetchImpl }), /mismatch/);
  assert.equal(calls, 0, 'a corrupt cache entry must not be silently papered over by a re-fetch');
});

test('inspectJar rethrows a jar integrity failure instead of downgrading it to a skipped-jar warning', async () => {
  await assert.rejects(
    inspectJar(
      { slug: 'x', name: 'X', filename: 'x.jar', side: 'client' },
      {
        skipNetwork: false,
        readLocalJar: async () => { throw enoent(); },
        fetchJar: async () => { throw new JarIntegrityError('x: sha256 mismatch — expected a, got b'); },
      },
    ),
    /mismatch/,
  );
});

test('inspectJar still downgrades an ordinary fetch failure to a skipped jar', async () => {
  const result = await inspectJar(
    { slug: 'x', name: 'X', filename: 'x.jar', side: 'client' },
    {
      skipNetwork: false,
      readLocalJar: async () => { throw enoent(); },
      fetchJar: async () => { throw new Error('GET ... failed after 3 attempts'); },
    },
  );
  assert.equal(result.skipped, true);
  assert.match(result.reason, /network fetch for inspection failed/);
});

// --- Fix round 5 (A): "inspected" must mean "verified" on the local path ---
// M1 closed this for the cache; jars read straight out of run/mods/ were
// still trusted unread. The realistic trigger is not tampering but ordinary
// workflow: change a pin in mods/*.pw.toml, forget to re-run `mc.mjs mods`,
// and the audit inspects the OLD jar while reporting against the NEW pin —
// a false statement in the deliverable produced by a normal sequence of
// actions. Inspecting the wrong bytes is worse than not inspecting, because
// it looks like evidence, so a mismatch aborts rather than warns.

test('inspectJar rejects a local jar whose bytes do not match the pinned hash', async () => {
  const zip = modsTomlZip('x');
  await assert.rejects(
    inspectJar(
      {
        slug: 'x', name: 'X', filename: 'x.jar', side: 'both',
        hashFormat: 'sha512', hash: createHash('sha512').update(Buffer.from('a different jar')).digest('hex'),
      },
      { skipNetwork: true, readLocalJar: async () => zip, fetchJar: async () => zip },
    ),
    /mismatch/,
  );
});

test('a stale local jar names the fix rather than just failing', async () => {
  const zip = modsTomlZip('x');
  await assert.rejects(
    inspectJar(
      {
        slug: 'x', name: 'X', filename: 'x.jar', side: 'both',
        hashFormat: 'sha512', hash: createHash('sha512').update(Buffer.from('a different jar')).digest('hex'),
      },
      { skipNetwork: true, readLocalJar: async () => zip, fetchJar: async () => zip },
    ),
    /mc\.mjs mods/,
  );
});

test('inspectJar accepts a local jar whose bytes match the pinned hash', async () => {
  const zip = modsTomlZip('x');
  const result = await inspectJar(
    {
      slug: 'x', name: 'X', filename: 'x.jar', side: 'both',
      hashFormat: 'sha512', hash: createHash('sha512').update(zip).digest('hex'),
    },
    { skipNetwork: true, readLocalJar: async () => zip, fetchJar: async () => zip },
  );
  assert.equal(result.skipped, false);
  assert.deepEqual(result.modsToml.modIds, ['x']);
});

test('inspectJar refuses to call a local jar inspected when nothing pins its hash', async () => {
  const zip = modsTomlZip('x');
  await assert.rejects(
    inspectJar(
      { slug: 'x', name: 'X', filename: 'x.jar', side: 'both' },
      { skipNetwork: true, readLocalJar: async () => zip, fetchJar: async () => zip },
    ),
    /no .* hash/i,
  );
});

// --- Fix round 5 (B): the "did not run" list must track reality -----------
// JAR_DEPENDENT_CHECKS is what the degradation banner enumerates. Hand-
// maintained, nothing tied it to the checks that actually exist, so a future
// jar-level check added to run() without updating the list would be silently
// absent from the enumeration — the same defect class the banner exists to
// prevent, one level up. Keying the labels by check-function name lets this
// test read run()'s real jar-inspected branch and assert the two agree in
// BOTH directions. The marker assertions below are deliberate: if a refactor
// moves them, this test fails loudly rather than quietly matching nothing
// and reporting a false green (CLAUDE.md trap 2).

test('every jar-dependent check called in run() has a label in JAR_DEPENDENT_CHECKS, and vice versa', async () => {
  const source = await readFile(new URL('../lib/audit.mjs', import.meta.url), 'utf8');

  const runAt = source.indexOf('export async function run(');
  assert.notEqual(runAt, -1, 'run() not found — this test has stopped checking anything');
  const branchAt = source.indexOf('if (inspection.skipped) {', runAt);
  assert.notEqual(branchAt, -1, 'the jar-inspected branch marker moved — update this test, do not delete it');
  const endAt = source.indexOf('if (!skipNetwork && entry.modrinthId)', branchAt);
  assert.notEqual(endAt, -1, 'the end-of-branch marker moved — update this test, do not delete it');

  const called = new Set([...source.slice(branchAt, endAt).matchAll(/\b(check[A-Z]\w*)\s*\(/g)].map(m => m[1]));
  assert.ok(called.size >= 3, `expected at least the 3 known jar-level checks, found ${[...called]}`);

  for (const fn of called) {
    assert.ok(
      Object.hasOwn(JAR_DEPENDENT_CHECKS, fn),
      `${fn}() runs on jar bytes but has no label in JAR_DEPENDENT_CHECKS — ` +
      'the degradation banner would not name it, so a jar-less run would not report it as skipped',
    );
  }
  for (const fn of Object.keys(JAR_DEPENDENT_CHECKS)) {
    assert.ok(called.has(fn), `${fn} is labelled as jar-dependent but run() no longer calls it`);
  }
});

test('the degradation banner names every labelled check', () => {
  const banner = degradationBanner({ mods: 57, skipped: 57 });
  for (const label of Object.values(JAR_DEPENDENT_CHECKS)) assert.ok(banner.includes(label), `${label} missing`);
});

// --- Fix round 5 (C): checked-and-empty is not the same as never checked --
// Both rendered as an em dash, byte-identical: absence of evidence rendering
// as evidence of absence, inside the deliverable itself. A reader could not
// tell a mod verified to have no dependencies from a mod nobody examined.

test('cell renders a verified-empty value differently from an absent one', () => {
  assert.notEqual(cell([]), cell(undefined));
  assert.notEqual(cell(''), cell(null));
  assert.equal(cell(undefined), cell(null));
});

test('renderMarkdown distinguishes verified-empty dependencies from never-recorded ones', () => {
  const md = renderMarkdown({
    records: {
      checked: { name: 'Checked', tier: 'A', dependencies: [], verdict: 'admitted' },
      unchecked: { name: 'Unchecked', tier: 'A', verdict: 'admitted' },
      real: { name: 'Real', tier: 'A', dependencies: ['owo-lib', 'architectury'], verdict: 'admitted' },
    },
  });
  const row = n => md.split('\n').find(l => l.includes(`**${n}**`));
  assert.notEqual(row('Checked'), row('Unchecked'));
  assert.match(row('Checked'), /\(none\)/);
  assert.doesNotMatch(row('Unchecked'), /\(none\)/);
  assert.match(row('Real'), /owo-lib, architectury/);
});

test('renderMarkdown explains both markers once, so neither has to be guessed', () => {
  const md = renderMarkdown({ records: { x: { name: 'X', tier: 'A', verdict: 'admitted' } } });
  assert.match(md, /never been recorded/);
  assert.match(md, /\(none\)/);
});

// Tier A's tenth field is JSON-only by design — the table already carries ten
// columns and an implementation review is paragraphs, not a cell. But a field
// that renders nowhere is a field a reader of register.md cannot know exists,
// and this project's signature failure is a check that is invisible rather
// than absent. The legend is the only place that can say so, so the legend is
// held to saying it — and held to the reason it is needed, which is that the
// value really does not appear in the row.
test('the legend names the JSON-only implementation field that Tier A rows do not show', () => {
  const md = renderMarkdown({
    records: {
      x: {
        name: 'X', tier: 'A', verdict: 'admitted',
        implementation: 'REGISTERS-42-ITEMS',
      },
    },
  });
  assert.match(md, /implementation/);
  assert.match(md, /register\.json/);
  const rows = md.split('\n').filter(l => l.startsWith('| **'));
  assert.equal(rows.length, 1);
  assert.doesNotMatch(rows[0], /REGISTERS-42-ITEMS/);
});

test('an empty-but-present settingChecked still renders its sub-line rather than vanishing', () => {
  const md = renderMarkdown({
    records: { x: { name: 'X', tier: 'A', setting: 'clean', settingChecked: '', verdict: 'admitted' } },
  });
  assert.match(md, /scan: /);
});

// --- Fix round 5 (D): stop repeating 60 characters of instructions 57x -----
// The unchecked state must stay visible — an unchecked field must never be
// mistaken for a passed one — but the remedy belongs in the legend, once,
// not in every row where it crowds out the genuinely variable facts.

test('checkCurseForge reports the unchecked state tersely when no API key is set', async () => {
  const saved = process.env.CURSEFORGE_API_KEY;
  delete process.env.CURSEFORGE_API_KEY;
  try {
    const value = await checkCurseForge('Rhino');
    assert.match(value, /not checked/);
    assert.ok(value.length <= 20, `marker is ${value.length} chars, still boilerplate: ${value}`);
    assert.doesNotMatch(value, /CURSEFORGE_API_KEY/);
  } finally {
    if (saved !== undefined) process.env.CURSEFORGE_API_KEY = saved;
  }
});

test('renderMarkdown states the CurseForge condition once in the legend, not per row', () => {
  const md = renderMarkdown({
    records: {
      a: { name: 'A', tier: 'A', curseforge: 'not checked', verdict: 'admitted' },
      b: { name: 'B', tier: 'A', curseforge: 'not checked', verdict: 'admitted' },
    },
  });
  const rows = md.split('\n').filter(l => l.startsWith('| **'));
  assert.equal(rows.length, 2);
  // Each row still says the field was not checked — that must never be
  // mistaken for a pass — but the remedy appears once, in the legend.
  for (const row of rows) {
    assert.match(row, /CurseForge: not checked/);
    assert.doesNotMatch(row, /CURSEFORGE_API_KEY/);
  }
  assert.equal(md.split('CURSEFORGE_API_KEY').length - 1, 1);
});

// --- Task 22 findings (1)(2)(3): what we ship vs what the project ships ---
// summarise() already returns prerelease, newestOnTarget, versionId and the
// full version list is in hand; all three defects were on the consumer side.
// The OPAC shape is the real one: every on-target build published as beta,
// and a pin deliberately held two minors back.

const OPAC_VERSIONS = [
  onTarget({ id: 'h4aUy171', version_number: 'neoforge-1.21.1-0.29.3', version_type: 'beta', date_published: '2026-07-25T00:00:00Z' }),
  onTarget({ id: 'AzM8UF04', version_number: 'neoforge-1.21.1-0.30.3', version_type: 'beta', date_published: '2026-08-20T00:00:00Z' }),
];
const OPAC_ENTRY = { slug: 'open-parties-and-claims', name: 'OPAC', modrinthVersion: 'h4aUy171' };

test('OPAC fixture sanity: every on-target build is a beta and the pin is not the newest', () => {
  const summary = summarise('open-parties-and-claims', OPAC_VERSIONS, NOW);
  assert.equal(summary.prerelease, true);
  assert.equal(summary.versionId, 'AzM8UF04');
  assert.notEqual(summary.versionId, OPAC_ENTRY.modrinthVersion);
});

// (1) 11 of 55 mods in the real pack have a prerelease as their newest
// on-target build. summarise computes it; the register recorded neither the
// flag nor the note. "Every build for our target is a beta" is exactly the
// maintenance fact protocol field 4 exists to capture.
test('formatMaintenanceFields records that every on-target build is a prerelease', () => {
  const fields = formatMaintenanceFields(summarise('opac', OPAC_VERSIONS, NOW));
  assert.equal(fields.maintenancePrereleaseOnly, true);
});

test('formatMaintenanceFields records the release-channel-alive case too, not only the alarming one', () => {
  const fields = formatMaintenanceFields(summarise('rhino', RHINO_VERSIONS, NOW));
  assert.equal(fields.maintenancePrereleaseOnly, false);
});

test('renderMarkdown shows the prerelease-only marker in column 4', () => {
  const md = renderMarkdown({
    records: { x: { name: 'X', tier: 'A', maintenance: '2026-08-20', maintenancePrereleaseOnly: true, verdict: 'admitted' } },
  });
  const row = md.split('\n').find(l => l.includes('**X**'));
  assert.match(row, /prerelease only/);
});

test('renderMarkdown withholds the prerelease-only marker when a release build exists', () => {
  const md = renderMarkdown({
    records: { x: { name: 'X', tier: 'A', maintenance: '2026-08-20', maintenancePrereleaseOnly: false, verdict: 'admitted' } },
  });
  const row = md.split('\n').find(l => l.includes('**X**'));
  assert.doesNotMatch(row, /prerelease only/);
});

// (2) 24 of 55 mods pin something other than the newest on-target build.
// OPAC recorded maintenance "2026-08-20" (0mo) — which describes 0.30.3,
// not the 0.29.3 we actually ship. A reader saw a zero-month-old date and
// reasonably concluded that was what was installed.
test('findPinnedBuild resolves the pinned version id to its build number, channel and date', () => {
  const pinned = findPinnedBuild(OPAC_VERSIONS, 'h4aUy171', NOW);
  assert.equal(pinned.number, 'neoforge-1.21.1-0.29.3');
  assert.equal(pinned.type, 'beta');
  assert.equal(pinned.date, '2026-07-25');
  assert.equal(pinned.monthsOld, 0);
});

test('findPinnedBuild returns null for a pin the project no longer publishes', () => {
  assert.equal(findPinnedBuild(OPAC_VERSIONS, 'deleted-version-id', NOW), null);
  assert.equal(findPinnedBuild(OPAC_VERSIONS, undefined, NOW), null);
});

test('formatMaintenanceFields records what we ship alongside what the project ships', () => {
  const summary = summarise('opac', OPAC_VERSIONS, NOW);
  const fields = formatMaintenanceFields(summary, findPinnedBuild(OPAC_VERSIONS, 'h4aUy171', NOW));
  // field 4 still answers "how maintained is this project for our target"
  assert.equal(fields.maintenance, '2026-08-20');
  assert.equal(fields.maintenanceMonths, 0);
  // and the register now also says what we actually install
  assert.match(fields.pinned, /neoforge-1\.21\.1-0\.29\.3/);
  assert.match(fields.pinned, /beta/);
  assert.match(fields.pinned, /2026-07-25/);
});

test('renderMarkdown labels the pinned build and the project build so they cannot be confused', () => {
  const md = renderMarkdown({
    records: {
      opac: {
        name: 'OPAC', tier: 'B', maintenance: '2026-08-20', maintenanceMonths: 0,
        maintenanceNewestOnTarget: 'beta, 2026-08-20 (0mo)',
        pinned: 'neoforge-1.21.1-0.29.3 (beta), 2026-07-25 (0mo)',
        maintenancePrereleaseOnly: true, verdict: 'admitted',
      },
    },
  });
  const row = md.split('\n').find(l => l.includes('**OPAC**'));
  assert.match(row, /we ship/);
  assert.match(row, /0\.29\.3/);
  // the project's own newest build must still be there, and must be labelled
  // rather than sitting bare at the head of the cell where it reads as the pin
  assert.match(row, /project/);
  assert.match(row, /2026-08-20/);
  assert.doesNotMatch(row, /\| 2026-08-20/);
});

// (3) The warning called 0.30.3 a "release". It is a beta. For the 11
// prerelease-only mods that told a reader to upgrade to a stable build that
// does not exist — and holding a pin behind a beta is often correct, which
// is exactly what Task 22 did here, with a written reason.
test('pinDriftWarning says "build" and names the channel when no release exists', () => {
  const summary = summarise('open-parties-and-claims', OPAC_VERSIONS, NOW);
  const warning = pinDriftWarning(OPAC_ENTRY, summary, findPinnedBuild(OPAC_VERSIONS, 'h4aUy171', NOW));
  assert.notEqual(warning, null);
  assert.match(warning, /beta/);
  assert.match(warning, /build/);
  assert.doesNotMatch(warning, /\brelease\b/);
  assert.match(warning, /neoforge-1\.21\.1-0\.29\.3/);
});

test('pinDriftWarning still says release when the pin really is behind a stable build', () => {
  const versions = [
    onTarget({ id: 'old', version_number: '1.0.0', version_type: 'release', date_published: '2026-01-10T00:00:00Z' }),
    onTarget({ id: 'new', version_number: '1.2.0', version_type: 'release', date_published: '2026-07-10T00:00:00Z' }),
  ];
  const summary = summarise('m', versions, NOW);
  const warning = pinDriftWarning({ slug: 'm', modrinthVersion: 'old' }, summary, findPinnedBuild(versions, 'old', NOW));
  assert.match(warning, /\brelease\b/);
  assert.match(warning, /1\.2\.0/);
});

test('pinDriftWarning is null when the pin already is the newest build', () => {
  const summary = summarise('opac', OPAC_VERSIONS, NOW);
  assert.equal(
    pinDriftWarning({ slug: 'opac', modrinthVersion: 'AzM8UF04' }, summary, findPinnedBuild(OPAC_VERSIONS, 'AzM8UF04', NOW)),
    null,
  );
});

// --- Queued correction 4: --offline --write must not read as a refresh ----
// `audit --offline --write` writes the register while leaving every
// network-derived field (maintenance*, pinned, curseforge) at whatever it
// already held — see the `if (!skipNetwork && ...)` guards in run(). Nothing
// on stdout distinguished that from a run that actually refreshed them. This
// is stderr-only: it must fire for exactly the --offline --write combination
// and must not fire for a plain --write (which does refresh those fields).

test('offlineWriteNotice fires only for the --offline --write combination', () => {
  assert.equal(typeof offlineWriteNotice({ skipNetwork: true, write: true }), 'string');
  assert.equal(offlineWriteNotice({ skipNetwork: true, write: false }), null);
  assert.equal(offlineWriteNotice({ skipNetwork: false, write: true }), null);
  assert.equal(offlineWriteNotice({ skipNetwork: false, write: false }), null);
});

test('offlineWriteNotice names the fields it did not refresh', () => {
  const notice = offlineWriteNotice({ skipNetwork: true, write: true });
  assert.match(notice, /not (?:been )?refresh/i);
  for (const field of ['maintenance', 'pinned', 'curseforge']) {
    assert.ok(notice.includes(field), `expected the notice to name "${field}", got: ${notice}`);
  }
});

// --- Queued correction 5: the deliverable hid its own judgment ------------
// `notes` is where this audit's counter-evidence, corrections and
// human-verification flags were written: 53 of 55 admitted records carry
// one, 56,834 characters in all. renderMarkdown printed them for REJECTED
// records only, so every word of judgment about an ADMITTED mod existed
// solely in register.json. simply-tooltips was marked REQUIRES HUMAN IN-GAME
// VERIFICATION and a reader of register.md could not learn that. Same defect
// shape as the machine-fields fix: the check ran, the reader never saw it.

test('renderMarkdown prints the notes of an admitted record, not only of a rejected one', () => {
  const md = renderMarkdown({
    records: {
      'simply-tooltips': {
        name: 'Simply Tooltips', tier: 'C', verdict: 'admitted', verified: '2026-08-20',
        notes: 'Corrected from side="client" after reading the item tag out of the jar.',
      },
    },
  });
  assert.match(md, /Corrected from side="client" after reading the item tag out of the jar\./);
});

test('renderMarkdown still prints the notes of a rejected record', () => {
  const md = renderMarkdown({
    records: {
      'shield-api': {
        name: 'Shield API', tier: 'C', verdict: 'cut', verified: '2026-08-20',
        notes: 'No parent in the pack; the capability survives as a jar-in-jar.',
      },
    },
  });
  assert.match(md, /No parent in the pack; the capability survives as a jar-in-jar\./);
});

// A flag buried forty records deep is not a flag. The index is what the
// human smoke-test gate consumes, so it goes near the top, above the tables.
test('renderMarkdown indexes a record carrying humanVerification, above the first tier table', () => {
  const md = renderMarkdown({
    records: {
      'simply-tooltips': {
        name: 'Simply Tooltips', tier: 'C', verdict: 'admitted', notes: 'x',
        humanVerification: 'Client plus dedicated server: confirm Simply Swords unique weapons still get themed tooltips.',
      },
    },
  });
  assert.match(md, /## Human verification required \(1\)/);
  assert.match(md, /Client plus dedicated server: confirm Simply Swords unique weapons still get themed tooltips\./);
  assert.ok(
    md.indexOf('## Human verification required') < md.indexOf('## Tier C'),
    'the index must sit above the first tier table',
  );
});

// THE POINT OF THE STRUCTURED FIELD. An index built by grepping notes for
// marker words silently misses any record phrased differently — the same
// class of defect as the one being fixed. These two records prove the index
// reads `humanVerification` and nothing else: the one whose NOTES shout the
// marker but which carries no field is absent, and the one whose field is
// set but whose notes are bland is present.
test('renderMarkdown builds the index from humanVerification alone, never from notes wording', () => {
  const md = renderMarkdown({
    records: {
      'grep-bait': {
        name: 'Grep Bait', tier: 'A', verdict: 'admitted',
        notes: 'REQUIRES HUMAN IN-GAME VERIFICATION of absolutely everything.',
      },
      'quiet-flag': {
        name: 'Quiet Flag', tier: 'A', verdict: 'admitted',
        notes: 'Nothing alarming was written here at all.',
        humanVerification: 'Boot a client and watch the glyphs.',
      },
    },
  });
  assert.match(md, /## Human verification required \(1\)/);
  const index = md.slice(md.indexOf('## Human verification required'), md.indexOf('## Tier A'));
  assert.match(index, /quiet-flag/);
  assert.match(index, /Boot a client and watch the glyphs\./);
  assert.doesNotMatch(index, /grep-bait/);
});

// Absence of evidence printed as evidence of absence is this file's signature
// defect; a section that vanishes when empty makes "nothing needs a human"
// and "nobody rendered the section" the same page.
test('renderMarkdown renders the human-verification section with an explicit empty state', () => {
  const md = renderMarkdown({
    records: { x: { name: 'X', tier: 'A', verdict: 'admitted', notes: 'n' } },
  });
  assert.match(md, /## Human verification required \(0\)/);
  assert.match(md, /no record currently carries/i);
});
