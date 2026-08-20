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

// Newest by publish date regardless of channel. Used only as the fallback
// when the target set has no release — releases-only stays the rule for
// latestRelease() itself; see its own comment.
function newestOnTarget(target) {
  return target
    .slice()
    .sort((a, b) => new Date(b.date_published) - new Date(a.date_published))[0] ?? null;
}

export function summarise(slug, versions, now = new Date()) {
  const target = pickTargetVersions(versions);

  // Genuinely nothing targets us — this is the only case that may say "no
  // 1.21.1 NeoForge build exists". The count describes only the versions
  // that really are for other targets.
  if (target.length === 0) {
    return {
      slug, latest: null, date: null, monthsOld: null, stale: true, prerelease: false,
      note: `no 1.21.1 NeoForge build exists (${versions.length - target.length} version(s) for other targets)`,
      versionId: null,
    };
  }

  // On-target builds exist. Prefer a release; if the newest work on our
  // target is a beta/alpha (accessories: 52 betas, zero releases, for our
  // exact target), report that build honestly rather than claiming the
  // target set is empty.
  const release = latestRelease(target);
  const newest = release ?? newestOnTarget(target);
  const prerelease = !release;

  const monthsOld = monthsSince(newest.date_published, now);
  const stale = monthsOld > STALE_MONTHS;
  const notes = [];
  if (prerelease) notes.push('newest 1.21.1 NeoForge build is a prerelease');
  if (stale) notes.push(`last 1.21.1 NeoForge build is ${monthsOld} months old`);

  return {
    slug,
    latest: newest.version_number,
    versionId: newest.id,
    date: newest.date_published.slice(0, 10),
    monthsOld,
    stale,
    prerelease,
    note: notes.join('; '),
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

// A future/clock-skewed date_published would otherwise print a negative
// age (e.g. "-3mo"). Never observed in real data; clamp it visibly rather
// than silently displaying nonsense.
export function formatAge(summary) {
  if (!summary.date) return 'NO 1.21.1 NEOFORGE BUILD';
  if (summary.monthsOld < 0) return `${summary.date} (0mo, future-dated?)`;
  return `${summary.date} (${summary.monthsOld}mo)`;
}

// A failed per-hit lookup and a mod with genuinely no 1.21.1 NeoForge build
// must never render the same way — find output is read as admission
// evidence, and conflating "we couldn't check" with "we checked and there's
// nothing" would misinform exactly the decision this tool exists to inform.
export function formatHitLine(hit, summary) {
  const head = `${hit.slug.padEnd(28)} ${String(hit.project_id).padEnd(10)} ` +
    `${String(hit.downloads).padStart(10)} dl  `;
  if (summary instanceof Error) return `${head}LOOKUP FAILED: ${summary.message}`;
  const age = formatAge(summary);
  return `${head}${age}${summary.stale ? '  [STALE]' : ''}${summary.prerelease ? '  [PRERELEASE]' : ''}`;
}

export async function runFind(argv) {
  const query = argv.join(' ');
  if (!query) { console.error('usage: node scripts/mc.mjs find "<query>"'); return 2; }

  const hits = await search(query);
  if (!hits.length) { console.log(`find: nothing on Modrinth for "${query}" on ${LOADER} ${MINECRAFT_VERSION}`); return 1; }

  for (const hit of hits) {
    // One bad hit (deleted/private/rate-limited project) must not discard
    // every hit already resolved — catch per hit and keep going.
    let summaryOrError;
    try {
      summaryOrError = summarise(hit.slug, await fetchVersions(hit.project_id));
    } catch (err) {
      summaryOrError = err;
    }
    console.log(formatHitLine(hit, summaryOrError));
    console.log(`  ${hit.title} — ${hit.description.slice(0, 100)}`);
  }
  console.log(
    '\nfind: downloads here are Modrinth-only and undercount by up to 6x for mods that ' +
    'also ship on CurseForge. Check both before deciding (protocol field 2).',
  );
  return 0;
}

export const run = runFind;
