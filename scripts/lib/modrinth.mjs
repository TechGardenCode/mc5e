// Modrinth queries, scoped to one question: when did a 1.21.1 NeoForge build of
// this project last ship? "Actively maintained" and "maintained for us" are
// different facts, and only the second one matters here.
import { fetchJson } from './download.mjs';
import { LOADER, MINECRAFT_VERSION } from './paths.mjs';

const API = 'https://api.modrinth.com/v2';
const STALE_MONTHS = 12;

export function pickTargetVersions(versions) {
  return versions.filter(v =>
    (v.loaders ?? []).includes(LOADER) && (v.game_versions ?? []).includes(MINECRAFT_VERSION));
}

export function latestRelease(versions) {
  const releases = versions
    .filter(v => v.version_type === 'release')
    .sort((a, b) => new Date(b.date_published) - new Date(a.date_published));
  return releases[0] ?? null;
}

export function monthsSince(iso, now = new Date()) {
  const then = new Date(iso);
  return (now.getFullYear() - then.getFullYear()) * 12
    + (now.getMonth() - then.getMonth())
    - (now.getDate() < then.getDate() ? 1 : 0);
}

export function summarise(slug, versions, now = new Date()) {
  const target = pickTargetVersions(versions);
  const newest = latestRelease(target);

  if (!newest) {
    return {
      slug, latest: null, date: null, monthsOld: null, stale: true,
      note: `no 1.21.1 NeoForge build exists (${versions.length} version(s) for other targets)`,
      versionId: null,
    };
  }

  const monthsOld = monthsSince(newest.date_published, now);
  return {
    slug,
    latest: newest.version_number,
    versionId: newest.id,
    date: newest.date_published.slice(0, 10),
    monthsOld,
    stale: monthsOld > STALE_MONTHS,
    note: monthsOld > STALE_MONTHS ? `last 1.21.1 NeoForge build is ${monthsOld} months old` : '',
  };
}

export async function fetchVersions(idOrSlug) {
  return fetchJson(`${API}/project/${encodeURIComponent(idOrSlug)}/version`);
}

export async function fetchProject(idOrSlug) {
  return fetchJson(`${API}/project/${encodeURIComponent(idOrSlug)}`);
}

export async function search(query) {
  const facets = JSON.stringify([
    [`categories:${LOADER}`],
    [`versions:${MINECRAFT_VERSION}`],
    ['project_type:mod'],
  ]);
  const url = `${API}/search?query=${encodeURIComponent(query)}&facets=${encodeURIComponent(facets)}&limit=8`;
  return (await fetchJson(url)).hits;
}

export async function runFind(argv) {
  const query = argv.join(' ');
  if (!query) { console.error('usage: node scripts/mc.mjs find "<query>"'); return 2; }

  const hits = await search(query);
  if (!hits.length) { console.log(`find: nothing on Modrinth for "${query}" on ${LOADER} ${MINECRAFT_VERSION}`); return 1; }

  for (const hit of hits) {
    const summary = summarise(hit.slug, await fetchVersions(hit.project_id));
    const age = summary.date ? `${summary.date} (${summary.monthsOld}mo)` : 'NO 1.21.1 NEOFORGE BUILD';
    console.log(
      `${hit.slug.padEnd(28)} ${String(hit.project_id).padEnd(10)} ` +
      `${String(hit.downloads).padStart(10)} dl  ${age}${summary.stale ? '  [STALE]' : ''}`,
    );
    console.log(`  ${hit.title} — ${hit.description.slice(0, 100)}`);
  }
  console.log(
    '\nfind: downloads here are Modrinth-only and undercount by up to 6x for mods that ' +
    'also ship on CurseForge. Check both before deciding (protocol field 2).',
  );
  return 0;
}

export const run = runFind;
