// The machine-checkable half of the admission protocol — fields 2, 3, 4, 6, 7
// and 8. Fields 1, 5 and 9 are judgment and live in register.json by hand.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { MODS_DIR, RUN_MODS_DIR } from './paths.mjs';
import { readModEntries } from './pwtoml.mjs';
import { fetchVersions, summarise } from './modrinth.mjs';
import { fetchJson } from './download.mjs';
import { listEntries, readLangText, readModsToml } from './jar.mjs';
import { readRegister, writeMarkdown, writeRegister } from './register.mjs';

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

async function inspectJar(entry) {
  try {
    const buf = await readFile(join(RUN_MODS_DIR, entry.filename));
    return { names: listEntries(buf).map(e => e.name), modsToml: readModsToml(buf), lang: readLangText(buf) };
  } catch (err) {
    if (err.code === 'ENOENT') return null;   // client-only, or `mods` not run yet
    throw err;
  }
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
  const inspections = new Map();
  const presentModIds = new Set();
  for (const entry of entries) {
    const inspection = await inspectJar(entry);
    inspections.set(entry.slug, inspection);
    for (const id of inspection?.modsToml?.modIds ?? []) presentModIds.add(id.toLowerCase());
  }

  for (const entry of entries) {
    const record = register.records[entry.slug];
    const inspection = inspections.get(entry.slug);

    if (!inspection) {
      warnings.push(`${entry.slug}: jar not in run/mods/ (side=${entry.side}) — jar checks skipped`);
    } else {
      problems.push(...checkDependencies(entry, inspection.modsToml, presentModIds));
      problems.push(...checkSideHeuristic(entry, inspection.names));

      const hits = checkSetting(inspection.lang);
      if (hits.length) {
        problems.push(
          `${entry.slug}: setting-compliance hits in en_us.json — ${hits.join(', ')} ` +
          `(protocol field 7; medieval high fantasy only)`,
        );
      }
      if (record) record.settingChecked = hits.length ? hits.join(', ') : 'clean';
    }

    if (!skipNetwork && entry.modrinthId) {
      const summary = summarise(entry.slug, await fetchVersions(entry.modrinthId));
      if (record) {
        record.maintenance = summary.date ?? 'no 1.21.1 NeoForge build';
        record.maintenanceMonths = summary.monthsOld;
      }
      if (summary.stale) warnings.push(`${entry.slug}: ${summary.note}`);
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
    `${problems.length} failure(s), ${warnings.length} warning(s)`,
  );
  return problems.length ? 1 : 0;
}
