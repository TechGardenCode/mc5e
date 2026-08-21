// Resolve mods/*.pw.toml into run/mods/. Every entry in this pack carries a
// direct URL and a sha512, so this is exact and the Java packwiz-installer
// bootstrap is not needed. A CurseForge-sourced entry would have no URL; that
// case throws loudly rather than skipping the mod.
import { access, mkdir, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { downloadVerified } from './download.mjs';
import { readModEntries } from './pwtoml.mjs';
import { MODS_DIR, RUN_MODS_DIR } from './paths.mjs';

export function selectForServer(entries, only = null) {
  let pool = entries;

  if (only && only.length) {
    const wanted = new Set(only);
    const known = new Set(entries.map(e => e.slug));
    for (const slug of wanted) {
      if (!known.has(slug)) throw new Error(`mods: --only names an unknown mod: ${slug}`);
    }
    pool = entries.filter(e => wanted.has(e.slug));
  }

  return pool.filter(e => e.side !== 'client');
}

// Parses `--only a,b` out of argv for a bisect tool whose whole purpose is
// narrowing 56 mods down to a few. Three outcomes, deliberately distinct:
//   - flag absent            -> null (no restriction; the common case)
//   - flag present, usable   -> a non-empty array of slugs
//   - flag present, unusable -> throws
// "Unusable" covers a missing value (`--only` as the last arg), an empty
// string, and a value that is commas only -- all of them would previously
// split/filter down to `[]`, which selectForServer's `only && only.length`
// guard treats as "no restriction", silently installing the entire pack.
// That is exactly backwards for a tool meant to narrow things down, so this
// never returns []: unusable input is always an error.
//
// A stray comma inside an otherwise-usable value (`a,,b`) is not an error --
// filter(Boolean) just drops the empty slug, which is the friendlier read.
//
// `--only` given twice is rejected outright rather than letting the first
// (or last) occurrence win silently -- ambiguous intent on a bisect flag
// should surface as an error, not a coin flip only the developer can see.
export function parseOnlyFlag(argv) {
  const indices = [];
  argv.forEach((arg, i) => { if (arg === '--only') indices.push(i); });
  if (indices.length === 0) return null;
  if (indices.length > 1) {
    throw new Error('mods: --only given more than once; pass a single comma-separated list instead');
  }

  const only = (argv[indices[0] + 1] ?? '').split(',').filter(Boolean);
  if (only.length === 0) {
    throw new Error('mods: --only given with no usable value (missing, empty, or commas only)');
  }
  return only;
}

export function planPrune(filesOnDisk, wantedEntries) {
  const keep = new Set(wantedEntries.map(e => e.filename));
  return filesOnDisk.filter(f => f.endsWith('.jar') && !keep.has(f));
}

// A jar whose entry has no [download] url (CurseForge-sourced, needs a
// manual drop into run/mods/) can never be re-fetched by this tool. planPrune
// only keeps what it's handed, so if --only narrows `wanted` past such an
// entry, its jar would otherwise be deleted on the next prune with no way to
// get it back automatically. This widens the keep-list handed to planPrune
// to include every URL-less entry from the *full* entry set, regardless of
// --only, without touching planPrune's own two-argument contract.
export function pruneKeepList(entries, wanted) {
  return [...wanted, ...entries.filter(e => !e.url)];
}

// Decides what to do with one wanted entry, given whether its jar is already
// on disk. Existence is checked FIRST: a manually-dropped CurseForge jar
// (entry.url absent) that is already present must be accepted, not rejected
// for lacking a URL it will never need again. Only a genuinely missing jar
// with no URL to fetch it from is an error.
export function planDownload(entry, destExists) {
  if (destExists) return 'skip';
  if (!entry.url) {
    throw new Error(
      `mods: ${entry.file} has no [download] url — CurseForge-sourced entries need a manual jar drop into run/mods/`,
    );
  }
  return 'download';
}

const exists = async p => { try { await access(p); return true; } catch { return false; } };

export async function run(argv) {
  const only = parseOnlyFlag(argv);

  const entries = await readModEntries(MODS_DIR);
  const wanted = selectForServer(entries, only);
  await mkdir(RUN_MODS_DIR, { recursive: true });

  let downloaded = 0;
  let skipped = 0;

  for (const entry of wanted) {
    const dest = join(RUN_MODS_DIR, entry.filename);
    if (planDownload(entry, await exists(dest)) === 'skip') { skipped++; continue; }

    process.stdout.write(`mods: ${entry.name} -> ${entry.filename}\n`);
    await downloadVerified(entry.url, dest, {
      algorithm: entry.hashFormat,
      expected: entry.hash,
      label: entry.name,
    });
    downloaded++;
  }

  const stale = planPrune(await readdir(RUN_MODS_DIR), pruneKeepList(entries, wanted));
  for (const file of stale) {
    process.stdout.write(`mods: pruning ${file}\n`);
    await rm(join(RUN_MODS_DIR, file));
  }

  console.log(
    `mods: ${wanted.length} server-side (${downloaded} downloaded, ${skipped} already present), ` +
    `${stale.length} pruned, ${entries.filter(e => e.side === 'client').length} client-only skipped`,
  );
  return 0;
}
