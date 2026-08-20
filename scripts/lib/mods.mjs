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

export function planPrune(filesOnDisk, wantedEntries) {
  const keep = new Set(wantedEntries.map(e => e.filename));
  return filesOnDisk.filter(f => f.endsWith('.jar') && !keep.has(f));
}

const exists = async p => { try { await access(p); return true; } catch { return false; } };

export async function run(argv) {
  const onlyIndex = argv.indexOf('--only');
  const only = onlyIndex === -1 ? null : (argv[onlyIndex + 1] ?? '').split(',').filter(Boolean);

  const entries = await readModEntries(MODS_DIR);
  const wanted = selectForServer(entries, only);
  await mkdir(RUN_MODS_DIR, { recursive: true });

  let downloaded = 0;
  let skipped = 0;

  for (const entry of wanted) {
    if (!entry.url) {
      throw new Error(
        `mods: ${entry.file} has no [download] url — CurseForge-sourced entries need a manual jar drop into run/mods/`,
      );
    }
    const dest = join(RUN_MODS_DIR, entry.filename);
    if (await exists(dest)) { skipped++; continue; }

    process.stdout.write(`mods: ${entry.name} -> ${entry.filename}\n`);
    await downloadVerified(entry.url, dest, {
      algorithm: entry.hashFormat,
      expected: entry.hash,
      label: entry.name,
    });
    downloaded++;
  }

  const stale = planPrune(await readdir(RUN_MODS_DIR), wanted);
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
