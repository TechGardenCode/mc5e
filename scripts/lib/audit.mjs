// The machine-checkable half of the admission protocol — fields 2, 3, 4, 6, 7
// and 8. Fields 1, 5 and 9 are judgment and live in register.json by hand.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CACHE_DIR, MODS_DIR, RUN_MODS_DIR } from './paths.mjs';
import { readModEntries } from './pwtoml.mjs';
import { fetchVersions, summarise } from './modrinth.mjs';
import { downloadVerified, fetchJson } from './download.mjs';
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

export async function fetchJarForInspection(entry, { cacheDir = INSPECT_CACHE_DIR, fetchImpl = fetch } = {}) {
  const cachePath = join(cacheDir, entry.filename);
  try {
    return await readFile(cachePath);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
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
  if (!key) return 'not checked — set CURSEFORGE_API_KEY to mechanise protocol field 2';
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
export function formatMaintenanceFields(summary) {
  const maintenance = summary.dateUnknown
    ? `build ${summary.latest ?? summary.versionId ?? '(unknown)'} exists, but its publish date is missing or unparseable`
    : summary.date ?? 'no 1.21.1 NeoForge build';

  const fields = { maintenance, maintenanceMonths: summary.monthsOld };

  if (summary.newestOnTarget) {
    const { date, type, monthsOld } = summary.newestOnTarget;
    fields.maintenanceNewestOnTarget = date ? `${type}, ${date} (${monthsOld}mo)` : `${type}, date unknown`;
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

export function checkCoverage(entries, records) {
  const problems = [];
  const recorded = new Set(Object.keys(records));

  for (const entry of entries) {
    if (!recorded.has(entry.slug)) {
      problems.push(`${entry.slug}: in mods/ but has no record in docs/mods/register.json`);
    }
  }
  for (const slug of recorded) {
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
  try {
    const buf = await readLocalJar(entry.filename);
    return inspectBuffer(buf);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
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
      const summary = summarise(entry.slug, await fetchVersions(entry.modrinthId));
      if (record) Object.assign(record, formatMaintenanceFields(summary));
      if (summary.stale) warnings.push(`${entry.slug}: ${summary.note}`);
      const newerBuild = newerBuildWarning(entry, summary);
      if (newerBuild) warnings.push(newerBuild);
      if (summary.versionId && entry.modrinthVersion && summary.versionId !== entry.modrinthVersion) {
        warnings.push(`${entry.slug}: pinned version is not the newest 1.21.1 NeoForge release (${summary.latest}, ${summary.date})`);
      }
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

  for (const warning of warnings) console.warn(`audit: WARN ${warning}`);
  for (const problem of problems) console.error(`audit: FAIL ${problem}`);

  console.log(
    `audit: ${entries.length} mod(s), ${Object.keys(register.records).length} record(s), ` +
    `${problems.length} failure(s), ${warnings.length} warning(s), ` +
    `${fetchedForInspectionCount} jar(s) fetched for inspection`,
  );
  return problems.length ? 1 : 0;
}
