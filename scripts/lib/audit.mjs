// The machine-checkable half of the admission protocol — fields 2, 3, 4, 6, 7
// and 8. Fields 1, 5 and 9 are judgment and live in register.json by hand.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CACHE_DIR, MODS_DIR, RUN_MODS_DIR } from './paths.mjs';
import { readModEntries } from './pwtoml.mjs';
import { fetchVersions, monthsSince, summarise } from './modrinth.mjs';
import { downloadVerified, fetchJson, verifyBuffer } from './download.mjs';
import { listEntries, readEntry, readLangText, readModsToml } from './jar.mjs';
import { readRegister, writeMarkdown, writeRegister } from './register.mjs';

// Where NeoForge's jar-in-jar (META-INF/jarjar/) and forgified-fabric-api's
// bundled Fabric submodules (META-INF/jars/) nest a jar-inside-a-jar, each
// declaring its own modId that our top-level-only mods.toml read would
// otherwise never see. Confirmed against the real jars in this pack:
// forgified-fabric-api-...jar bundles 44 submodules under META-INF/jars/,
// one of which (fabric-api-base-...jar) provides "fabric_api_base";
// kotlinforforge-5.12.0-all.jar has NO top-level mods.toml at all and puts
// its real "kotlinforforge" id in a nested META-INF/jarjar/*.jar. One level
// of nesting is enough — nothing in this pack nests two jars deep, and
// unbounded recursion buys nothing but a self-inflicted zip-bomb risk.
const NESTED_JAR_PATTERN = /^META-INF\/(?:jars|jarjar)\/[^/]+\.jar$/;

export function collectNestedModIds(buf, names) {
  const ids = [];
  for (const name of names) {
    if (!NESTED_JAR_PATTERN.test(name)) continue;
    let nestedBuf;
    try {
      nestedBuf = readEntry(buf, name);
    } catch {
      continue; // malformed nested entry — skip it rather than fail the whole audit
    }
    if (!nestedBuf) continue;
    let nestedModsToml;
    try {
      nestedModsToml = readModsToml(nestedBuf);
    } catch {
      continue; // nested bytes aren't a well-formed jar — skip it
    }
    if (nestedModsToml) ids.push(...nestedModsToml.modIds);
  }
  return ids;
}

// Client-only mods (side="client") never land in run/mods/, so without this
// they got zero jar-level checking — including the field 7 setting scan.
// Task 25 adds seven more of them. Fetched into a cache so a repeat audit
// run doesn't re-download, and verified against the hash already pinned in
// mods/*.pw.toml — the same guarantee packwiz itself gives a real install.
const INSPECT_CACHE_DIR = join(CACHE_DIR, 'inspect');

// Bytes that do not match the pinned hash are the wrong bytes, whatever
// put them there — a stale run/mods/, a corrupt cache, tampering. This is
// the one failure that must NOT be absorbed into inspectJar's "skipped,
// we'll warn" branch and buried among dozens of routine WARN lines,
// because an inspection of the wrong jar is worse than no inspection: it
// looks like evidence.
export class JarIntegrityError extends Error {}

// "Inspected" has to mean "we know which bytes we read". Without this,
// `57 of 57 jar(s) inspected` can be literally true while a jar is the
// wrong version, and every field the register then records about that mod
// is derived from bytes nobody checked. The realistic trigger is not
// tampering but ordinary workflow: change a pin in mods/*.pw.toml, forget
// to re-run `mc.mjs mods`, and the audit reads the OLD jar while reporting
// against the NEW pin. A missing pin is failed the same way — an
// unverifiable jar cannot be called verified.
function verifyPinnedBytes(entry, buf, where, remedy) {
  if (!entry.hash || !entry.hashFormat) {
    throw new JarIntegrityError(
      `${entry.slug}: no download hash pinned in mods/${entry.slug}.pw.toml, so ${where} cannot be ` +
      'verified — nothing derived from it may be recorded as checked',
    );
  }
  try {
    verifyBuffer(buf, { algorithm: entry.hashFormat, expected: entry.hash, label: `${entry.slug} (${where})` });
  } catch (err) {
    throw new JarIntegrityError(`${err.message} — ${remedy}`);
  }
}

export async function fetchJarForInspection(entry, { cacheDir = INSPECT_CACHE_DIR, fetchImpl = fetch } = {}) {
  const cachePath = join(cacheDir, entry.filename);
  let cached = null;
  try {
    cached = await readFile(cachePath);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  // The download path hash-verifies before the .part is renamed into place,
  // but that guarantee expires the moment the bytes are at rest: nothing
  // stops the file being edited, truncated by a full disk, or left over
  // from a pin that has since changed. Cache keys are version-stamped
  // filenames, so today a changed pin cannot serve stale bytes — but that
  // was an accident of naming, not an enforced invariant. Now it is
  // enforced.
  if (cached) {
    verifyPinnedBytes(entry, cached, `the cached jar at ${cachePath}`, `delete ${cachePath} and re-run to re-fetch`);
    return cached;
  }
  if (!entry.url) throw new Error(`${entry.slug}: no download url recorded in mods/*.pw.toml`);
  await downloadVerified(
    entry.url, cachePath,
    { algorithm: entry.hashFormat, expected: entry.hash, label: entry.slug },
    { fetchImpl },
  );
  return readFile(cachePath);
}

// FORBIDDEN_VOCABULARY itself stays exactly as strict as it was — this only
// lets a specific mod's register.json record clear a specific term, and the
// clearance is always printed (with its justification) rather than
// dropped, so a suppressed hit can never look like a check that found
// nothing.
export function partitionSettingHits(hits, allowlist = []) {
  const justificationByTerm = new Map(
    (allowlist ?? []).map(a => [String(a.term).toLowerCase(), a.justification ?? '(no justification recorded)']),
  );
  const failing = [];
  const allowed = [];
  for (const hit of hits) {
    const justification = justificationByTerm.get(hit.toLowerCase());
    if (justification !== undefined) allowed.push({ term: hit, justification });
    else failing.push(hit);
  }
  return { failing, allowed };
}

// OQ-8's grep, generalised to every mod (protocol field 7). Word-bounded so
// "gunpowder" and "rifling" — both vanilla-adjacent and harmless — do not fire.
export const FORBIDDEN_VOCABULARY = [
  'musket', 'pistol', 'rifle', 'gun', 'blunderbuss', 'firearm', 'bullet', 'cartridge',
  'shotgun', 'revolver', 'flintlock', 'ammunition',
  'circuit', 'reactor', 'turbine', 'generator', 'battery', 'transistor', 'laser', 'plasma',
];

// Dependencies every mod declares and no mod ships.
const PSEUDO_DEPENDENCIES = new Set(['neoforge', 'forge', 'minecraft', 'java', 'fml']);

// Protocol field 2 is a dual-platform check and CurseForge's API needs a key.
// With CURSEFORGE_API_KEY set this is mechanical; without it the field is written
// as "not checked" rather than left blank, so an unchecked field can never be
// mistaken for a passed one. gameId 432 is Minecraft, classId 6 is Mods,
// modLoaderType 6 is NeoForge.
export async function checkCurseForge(name) {
  const key = process.env.CURSEFORGE_API_KEY;
  // Terse on purpose: this lands in all 57 rows. The remedy is stated once,
  // in register.md's legend, rather than 57 times where it would crowd out
  // the facts that actually vary between mods.
  if (!key) return 'not checked';
  try {
    const url = `https://api.curseforge.com/v1/mods/search?gameId=432&classId=6`
      + `&searchFilter=${encodeURIComponent(name)}&gameVersion=1.21.1&modLoaderType=6`;
    const hit = (await fetchJson(url, { headers: { 'x-api-key': key } })).data?.[0];
    return hit ? `${hit.slug}, ${hit.downloadCount} downloads` : 'no 1.21.1 NeoForge listing found';
  } catch (err) {
    return `lookup failed: ${err.message}`;
  }
}

// Field 4 asks "did a 1.21.1 NeoForge build ship recently", not "is the
// build we pinned recent" — those differ whenever a mod's stable channel
// goes quiet while its beta channel stays alive (rhino: a 2-month-old
// release with a 1-month-old beta behind it). `maintenance` stays the
// pinned RELEASE date — that's what's actually pinned — but the true
// newest on-target build (any channel) is recorded right beside it, so a
// reader never sees a stale date alone and mistakes it for the whole
// story. Also keeps "no build exists" and "a build exists but its
// publish date didn't parse" as distinct register text — collapsing them
// into the same string would record a mod with builds as having none.
export function formatMaintenanceFields(summary, pinned = null) {
  const maintenance = summary.dateUnknown
    ? `build ${summary.latest ?? summary.versionId ?? '(unknown)'} exists, but its publish date is missing or unparseable`
    : summary.date ?? 'no 1.21.1 NeoForge build';

  const fields = { maintenance, maintenanceMonths: summary.monthsOld };

  if (summary.newestOnTarget) {
    const { date, type, monthsOld } = summary.newestOnTarget;
    fields.maintenanceNewestOnTarget = date ? `${type}, ${date} (${monthsOld}mo)` : `${type}, date unknown`;
  }

  // 11 of the pack's 55 Modrinth-tracked mods have a prerelease as their
  // newest on-target build. summarise() computed that and the register
  // dropped it — the third time in this phase a producer’s fact died at
  // its consumer. Written as a real boolean either way rather than only
  // when alarming, so it is never the absence of a marker that has to be
  // interpreted. It is absent only when the network check did not run,
  // and maintenanceNewestOnTarget is absent then too, so those two states
  // stay distinguishable (fix round 5's rule).
  fields.maintenancePrereleaseOnly = summary.prerelease === true;

  // What we actually install, recorded beside what the project last
  // shipped. Same shape as maintenanceNewestOnTarget so the column reads
  // consistently, and always labelled in register.md so neither date can
  // stand in for the other.
  if (pinned) {
    const when = pinned.dateUnknown
      ? 'publish date unknown'
      : `${pinned.date} (${pinned.monthsOld}mo)`;
    fields.pinned = `${pinned.number} (${pinned.type}), ${when}`;
  }

  return fields;
}

// The "a newer build sits behind the pinned release" fact must reach a
// human regardless of `stale` — rhino's release (2mo) and beta (1mo) are
// both comfortably under the 12-month threshold, so `summary.stale` is
// false and a stale-gated warning would drop this entirely. Sourced from
// the structural `newestOnTarget`/`prerelease` fields rather than parsing
// `summary.note`, so it can never drift out of sync with what note says.
// newestOnTarget.type === 'release' is only possible when the true newest
// on-target build IS the reported release (summarise() computes trueNewest
// as the global on-target newest by date, and latestRelease() as the
// newest release — if the newest release also happens to be the global
// newest, they are the same build and its type is exactly 'release').
export function newerBuildWarning(entry, summary) {
  if (summary.prerelease || !summary.newestOnTarget) return null;
  if (summary.newestOnTarget.type === 'release') return null;
  const { date, type, monthsOld } = summary.newestOnTarget;
  const when = date ? `${date} (${monthsOld}mo)` : 'date unknown';
  return `${entry.slug}: a newer 1.21.1 NeoForge build (${type}, ${when}) is available behind ` +
    `the pinned release ${summary.latest ?? '(unknown)'} (${summary.date ?? 'date unknown'}) — protocol field 4`;
}

// Every check that needs a jar open in front of it. For a jar that was
// never opened, each of these found nothing because it never ran — which
// prints identically to finding nothing because there was nothing to find.
// Naming them is the difference between the two.
// Keyed by the name of the function that implements the check, so the list
// can be held to run()'s real call sites instead of to somebody's memory: a
// test reads the jar-inspected branch of run(), pulls out every check*()
// it calls, and requires the two to agree in both directions. That is the
// cheapest guard that makes an omission self-evident — a new jar-level
// check added without a label fails the suite naming itself, and a label
// left behind by a deleted check fails too. A registry that each check
// registered itself with would be the same guarantee at several times the
// machinery, for three checks.
export const JAR_DEPENDENT_CHECKS = {
  checkDependencies: 'dependency closure (protocol field 8)',
  checkSideHeuristic: 'side heuristic (protocol field 6)',
  checkSetting: 'setting compliance (protocol field 7)',
};

// CI has no run/mods/ at all, so there EVERY jar-level check is vacuous and
// the run still prints "0 failure(s)" and exits 0 — a skipped check reading
// as a pass, this project's signature failure mode. Exit 0 has to stay
// reachable (Task 27 requires it), so the fix is loudness, not failure, and
// it is deliberately redundant: the fact rides on the single line a CI log
// skimmer greps for AND on a block they cannot scroll past. Either channel
// alone can be missed; both cannot.
export function formatSummary({ mods, records, failures, warnings, fetched, skipped }) {
  const coverage = skipped > 0
    ? `${skipped} of ${mods} jar(s) UNINSPECTED — ${Object.values(JAR_DEPENDENT_CHECKS).join(', ')} did not run for them`
    : `${mods} of ${mods} jar(s) inspected`;
  return `audit: ${mods} mod(s), ${records} record(s), ${failures} failure(s), `
    + `${warnings} warning(s), ${fetched} jar(s) fetched for inspection, ${coverage}`;
}

export function degradationBanner({ mods, skipped }) {
  if (!skipped) return null;
  const rule = '='.repeat(78);
  const total = skipped === mods;
  return [
    rule,
    total
      ? `DEGRADED AUDIT — NOT ONE of the ${mods} jar(s) was inspected (${skipped} of ${mods}).`
      : `DEGRADED AUDIT — ${skipped} of ${mods} jar(s) were not inspected.`,
    total
      ? 'No jar was opened, so none of these checks ran at all:'
      : 'These checks did not run for the uninspected mods:',
    ...Object.values(JAR_DEPENDENT_CHECKS).map(c => `  - ${c}`),
    total
      ? 'A "0 failure(s)" result from this run means those checks found nothing'
      : 'A clean result for those mods means those checks found nothing',
    'because they never ran — NOT that the pack is clean. Do not read this run',
    'as a full pass. Populate run/mods/ (node scripts/mc.mjs mods) and re-audit',
    'before treating the jar-level fields as verified.',
    rule,
  ].join('\n');
}

// `summarise` answers "how maintained is this project for our target".
// It does not answer "what do we actually install", and 24 of the pack's
// 55 Modrinth-tracked mods pin something other than the newest on-target
// build — open-parties-and-claims recorded a 0-month-old date describing
// 0.30.3 while shipping 0.29.3. A reader of register.md saw the fresh date
// and reasonably concluded that was what was installed. This resolves the
// pinned version id (already in mods/*.pw.toml, already in the version
// list summarise was handed) to the build it names, so both facts can be
// recorded side by side and neither can stand in for the other.
export function findPinnedBuild(versions, versionId, now = new Date()) {
  if (!versionId) return null;
  const version = (versions ?? []).find(v => v.id === versionId);
  if (!version) return null;

  const iso = version.date_published;
  const parsed = iso ? new Date(iso) : null;
  const readable = parsed !== null && !Number.isNaN(parsed.getTime());

  return {
    id: version.id,
    number: version.version_number ?? version.id,
    type: version.version_type ?? 'unknown channel',
    date: readable ? iso.slice(0, 10) : null,
    monthsOld: readable ? monthsSince(iso, now) : null,
    dateUnknown: !readable,
  };
}

// The old text said "pinned version is not the newest 1.21.1 NeoForge
// release" and named a build that, for the 11 prerelease-only mods in this
// pack, is a beta. That told a reader to move to a stable build which does
// not exist. The channel changes the decision: being behind a release is
// usually something to fix, being behind a beta is often a deliberate hold
// — Task 22 held open-parties-and-claims at 0.29.3 for a written reason —
// so the two must not render as the same sentence.
export function pinDriftWarning(entry, summary, pinned) {
  if (!summary.versionId || !entry.modrinthVersion) return null;
  if (summary.versionId === entry.modrinthVersion) return null;

  // summarise reports a release when one exists and falls back to the
  // newest build of any channel otherwise, so `prerelease` tells us exactly
  // which of the two `versionId` refers to.
  const channel = summary.prerelease ? (summary.newestOnTarget?.type ?? 'prerelease') : 'release';
  const ahead = summary.prerelease ? 'newest 1.21.1 NeoForge build' : 'newest 1.21.1 NeoForge release';
  const ours = pinned
    ? `${pinned.number} (${pinned.type}, ${pinned.date ?? 'publish date unknown'})`
    : `${entry.modrinthVersion} (not among the project's published versions)`;

  return `${entry.slug}: pinned build ${ours} is behind the ${ahead} ` +
    `(${summary.latest ?? '(unknown)'}, ${channel}, ${summary.date ?? 'publish date unknown'}) — ` +
    `a pin held behind a ${channel} is often deliberate; record the reason in the register if so`;
}

export function checkCoverage(entries, records) {
  const problems = [];
  const recorded = new Set(Object.keys(records));

  for (const entry of entries) {
    if (!recorded.has(entry.slug)) {
      problems.push(`${entry.slug}: in mods/ but has no record in docs/mods/register.json`);
    }
  }
  for (const slug of recorded) {
    const record = records[slug];
    // Rejected, deferred and cut mods are not in mods/ BY DESIGN — that is
    // what the verdict means. Before this, every such record was reported as
    // a coverage failure, so recording a decision not to install something
    // made the audit go red: the register's own purpose fought its own
    // checker, and the cheap way out was to leave the decision unrecorded.
    // Keyed on the verdict alone. A record with NO verdict is still failed,
    // because "nobody has decided yet" is exactly the half-written record
    // this check exists to surface, and it must not inherit the exemption.
    if (record.verdict && record.verdict !== 'admitted') continue;
    if (!entries.some(e => e.slug === slug)) {
      problems.push(`${slug}: has a register record but no mods/${slug}.pw.toml`);
    }
  }
  return problems;
}

export function checkDependencies(entry, modsToml, presentModIds) {
  if (!modsToml) return [];
  return modsToml.requiredDependencies
    .filter(id => !PSEUDO_DEPENDENCIES.has(id.toLowerCase()) && !presentModIds.has(id.toLowerCase()))
    .map(id => `${entry.slug}: requires mod id "${id}", which nothing in the pack provides`);
}

export function checkSetting(langText) {
  const lower = langText.toLowerCase();
  return FORBIDDEN_VOCABULARY.filter(term => new RegExp(`\\b${term}s?\\b`).test(lower));
}

export function checkSideHeuristic(entry, entryNames) {
  if (entry.side !== 'client') return [];
  const serverData = entryNames.filter(n => /^data\/[^/]+\/(recipe|loot_table|advancement|tags)\//.test(n));
  if (serverData.length === 0) return [];
  return [
    `${entry.slug}: declared side="client" but the jar ships ${serverData.length} server-side ` +
    `data/ file(s) (e.g. ${serverData[0]}) — confirm by hand; a wrong side value breaks every ` +
    `client install and is invisible to the headless server`,
  ];
}

function inspectBuffer(buf, { fetched = false } = {}) {
  const names = listEntries(buf).map(e => e.name);
  return {
    names,
    modsToml: readModsToml(buf),
    lang: readLangText(buf),
    nestedModIds: collectNestedModIds(buf, names),
    skipped: false,
    fetched,
  };
}

// Not in run/mods/ can mean two very different things. For side="client"
// mods it is the normal, permanent state on a headless server — `mods`
// never resolves them there — so a verified network fetch is the right
// recovery, and it is the only way any environment without a real client
// install gets field 7 (or any jar-level) coverage of them. For anything
// else, missing locally just means `mods` hasn't populated run/mods/ yet:
// on a real checkout that's a bug to fix, not a fetch to make, and in CI —
// which has NO run/mods/ at all — an ungated fallback here would mean
// `audit` re-downloads the entire 57-jar pack on every run. So only
// side="client" gets the fallback; everything else is skipped with a WARN
// naming why.
export async function inspectJar(entry, {
  skipNetwork = false,
  readLocalJar = filename => readFile(join(RUN_MODS_DIR, filename)),
  fetchJar = fetchJarForInspection,
} = {}) {
  let local = null;
  try {
    local = await readLocalJar(entry.filename);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  if (local) {
    verifyPinnedBytes(
      entry, local, `the jar in run/mods/ (${entry.filename})`,
      'the jar in run/mods/ is not the bytes mods/*.pw.toml pins; the usual cause is a changed pin ' +
      'with a stale run/mods/, so re-run `node scripts/mc.mjs mods`',
    );
    return inspectBuffer(local);
  }

  if (entry.side !== 'client') {
    return {
      skipped: true,
      reason: `not in run/mods/ and side="${entry.side}" (not client-only) — not fetched for inspection`,
    };
  }
  if (skipNetwork) {
    return { skipped: true, reason: 'not in run/mods/ (client-side); --offline skips the network fetch for inspection' };
  }
  try {
    const buf = await fetchJar(entry);
    return inspectBuffer(buf, { fetched: true });
  } catch (err) {
    // Bytes that don't match the pinned hash are not a fetch
    // that failed — it is evidence something is wrong with the bytes on
    // disk. Downgrading that to one more WARN in a run that already prints
    // dozens is exactly the swallowing this round exists to stop.
    if (err instanceof JarIntegrityError) throw err;
    return { skipped: true, reason: `not in run/mods/ (client-side), and the network fetch for inspection failed: ${err.message}` };
  }
}

// An unresolved required dependency is only a hard FAIL when every jar that
// could have provided it was actually inspected. If any jar in the pack
// went uninspected (client-side and offline, a failed fetch, whatever), we
// cannot rule out that it was the provider — reporting a FAIL then would be
// a conclusion the evidence doesn't support, so it becomes a WARN naming
// how many jars were never looked at.
export function classifyDependencyProblems(depProblems, skippedCount) {
  if (!depProblems.length) return { failing: [], warning: [] };
  if (skippedCount > 0) {
    return {
      failing: [],
      warning: depProblems.map(p =>
        `${p} (unresolved, and ${skippedCount} jar(s) were not inspected — cannot confirm absence)`),
    };
  }
  return { failing: depProblems, warning: [] };
}

// `--offline --write` writes the register (register.json and register.md)
// while every network-derived field — maintenance, maintenanceNewestOnTarget,
// maintenancePrereleaseOnly, pinned, curseforge — is left exactly as it was:
// the `if (!skipNetwork && ...)` guards in run() simply never touch a
// `record` in this mode. That is deliberate and stays deliberate: a later
// task wires `audit --write --offline` into CI specifically because it does
// NOT refresh those fields, and refreshing them would make CI go red every
// time any of the pack's ~55 mods publishes a build. But nothing on stdout
// told a reader which case a given `--write` run was — "these fields are
// current" and "these fields are whatever they were the last time someone
// ran a network audit" printed identically. This is the fourth time in this
// project that two materially different states were externally
// indistinguishable. stderr-only and additive: it changes no return value,
// no summary field and no exit code, so it cannot affect CI's pass/fail —
// only what a human watching the run understands about it.
export function offlineWriteNotice({ skipNetwork, write }) {
  if (!skipNetwork || !write) return null;
  return 'audit: NOTE this run was --offline --write — maintenance, maintenanceNewestOnTarget, ' +
    'maintenancePrereleaseOnly, pinned and curseforge were NOT refreshed and retain whatever values ' +
    'they already held before this run';
}

export async function run(argv = []) {
  const write = argv.includes('--write');
  const skipNetwork = argv.includes('--offline');

  const entries = await readModEntries(MODS_DIR);
  const register = await readRegister();
  register.records ??= {};

  const problems = [...checkCoverage(entries, register.records)];
  const warnings = [];

  // Every mod id the pack provides, so dependency closure can be checked.
  // Nested jars (jar-in-jar / bundled Fabric submodules) count too — see
  // collectNestedModIds's comment for why the top-level modsToml alone
  // under-reports this.
  const inspections = new Map();
  const presentModIds = new Set();
  for (const entry of entries) {
    const inspection = await inspectJar(entry, { skipNetwork });
    inspections.set(entry.slug, inspection);
    if (!inspection.skipped) {
      for (const id of inspection.modsToml?.modIds ?? []) presentModIds.add(id.toLowerCase());
      for (const id of inspection.nestedModIds ?? []) presentModIds.add(id.toLowerCase());
    }
  }

  // If any jar in the pack went uninspected, an unresolved dependency can
  // never be more than a WARN — see classifyDependencyProblems. fetchedCount
  // is the visible cost of (e)'s network fallback: how many jars audit
  // actually downloaded this run, so that cost is never implicit.
  const skippedCount = [...inspections.values()].filter(i => i.skipped).length;
  const fetchedForInspectionCount = [...inspections.values()].filter(i => i.fetched).length;

  for (const entry of entries) {
    const record = register.records[entry.slug];
    const inspection = inspections.get(entry.slug);

    if (inspection.skipped) {
      warnings.push(`${entry.slug}: jar checks skipped (side=${entry.side}) — ${inspection.reason}`);
    } else {
      const dependencyResult = classifyDependencyProblems(
        checkDependencies(entry, inspection.modsToml, presentModIds), skippedCount,
      );
      problems.push(...dependencyResult.failing);
      warnings.push(...dependencyResult.warning);
      problems.push(...checkSideHeuristic(entry, inspection.names));

      const hits = checkSetting(inspection.lang);
      const { failing, allowed } = partitionSettingHits(hits, record?.settingAllowlist ?? []);
      if (failing.length) {
        problems.push(
          `${entry.slug}: setting-compliance hits in en_us.json — ${failing.join(', ')} ` +
          `(protocol field 7; medieval high fantasy only)`,
        );
      }
      if (allowed.length) {
        warnings.push(
          `${entry.slug}: setting-compliance hits ALLOWED by register.json settingAllowlist — ` +
          allowed.map(a => `${a.term} (${a.justification})`).join('; '),
        );
      }
      if (record) {
        record.settingChecked = !hits.length
          ? 'clean'
          : failing.length
            ? failing.join(', ')
            : `clean except allowlisted: ${allowed.map(a => a.term).join(', ')}`;
      }
    }

    if (!skipNetwork && entry.modrinthId) {
      // The version list is kept rather than discarded into summarise():
      // resolving which build we pinned needs the same data, and fetching
      // it again would be a second round trip for facts already in hand.
      const versions = await fetchVersions(entry.modrinthId);
      const summary = summarise(entry.slug, versions);
      const pinned = findPinnedBuild(versions, entry.modrinthVersion);
      if (record) Object.assign(record, formatMaintenanceFields(summary, pinned));
      if (summary.stale) warnings.push(`${entry.slug}: ${summary.note}`);
      const newerBuild = newerBuildWarning(entry, summary);
      if (newerBuild) warnings.push(newerBuild);
      const drift = pinDriftWarning(entry, summary, pinned);
      if (drift) warnings.push(drift);
    }

    if (!skipNetwork && record) record.curseforge = await checkCurseForge(entry.name);

    if (record && inspection?.modsToml) {
      record.dependencies = inspection.modsToml.requiredDependencies
        .filter(id => !PSEUDO_DEPENDENCIES.has(id.toLowerCase()));
      record.loader = 'neoforge (declared in META-INF/neoforge.mods.toml)';
    }
  }

  if (write) {
    await writeRegister(register);
    await writeMarkdown(register);
    console.log('audit: register.json updated and register.md regenerated');
  }
  const skippedRefreshNotice = offlineWriteNotice({ skipNetwork, write });
  if (skippedRefreshNotice) console.error(skippedRefreshNotice);

  for (const warning of warnings) console.warn(`audit: WARN ${warning}`);
  for (const problem of problems) console.error(`audit: FAIL ${problem}`);

  // Deliberately on both channels. console.error keeps the block visible to
  // anyone watching stderr (where the FAIL lines already go) and makes it
  // impossible to scroll past; the stdout summary line carries the same
  // fact for anyone who greps only for `audit:` totals. A reader who sees
  // either one cannot mistake "we inspected nothing" for "we found nothing".
  const banner = degradationBanner({ mods: entries.length, skipped: skippedCount });
  if (banner) for (const line of banner.split(/\r?\n/)) console.error(`audit: ${line}`);

  console.log(formatSummary({
    mods: entries.length,
    records: Object.keys(register.records).length,
    failures: problems.length,
    warnings: warnings.length,
    fetched: fetchedForInspectionCount,
    skipped: skippedCount,
  }));
  return problems.length ? 1 : 0;
}
