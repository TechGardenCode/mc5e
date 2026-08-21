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

// Newest by publish date regardless of channel — the true answer to "has
// anything shipped for our target recently", independent of which build we
// choose to report as `latest`.
function newestOnTargetOf(target) {
  return target
    .slice()
    .sort((a, b) => new Date(b.date_published) - new Date(a.date_published))[0] ?? null;
}

// A date_published that's missing or fails to parse must not crash the
// caller, and must not be silently treated as a real date either — a
// fabricated date in the register is worse than a visible gap.
function dateInfo(version, now) {
  const iso = version.date_published;
  const parsed = iso ? new Date(iso) : null;
  if (!parsed || Number.isNaN(parsed.getTime())) {
    return { date: null, monthsOld: null, dateUnknown: true };
  }
  return { date: iso.slice(0, 10), monthsOld: monthsSince(iso, now), dateUnknown: false };
}

export function summarise(slug, versions, now = new Date()) {
  const target = pickTargetVersions(versions);

  // Genuinely nothing targets us — this is the only case that may say "no
  // 1.21.1 NeoForge build exists". The count describes only the versions
  // that really are for other targets.
  if (target.length === 0) {
    return {
      slug, latest: null, date: null, monthsOld: null, stale: true, prerelease: false, dateUnknown: false,
      note: `no 1.21.1 NeoForge build exists (${versions.length - target.length} version(s) for other targets)`,
      versionId: null,
      newestOnTarget: null,
    };
  }

  // On-target builds exist. Prefer a release for the reported build — you
  // pin a release, not a beta — and only fall back to the newest on-target
  // build of any channel when no release exists at all (accessories: 52+
  // betas, zero releases, for our exact target).
  const release = latestRelease(target);
  const trueNewest = newestOnTargetOf(target);
  const reported = release ?? trueNewest;
  const prerelease = !release;

  const reportedInfo = dateInfo(reported, now);
  const newestInfo = dateInfo(trueNewest, now);

  // "Has anything shipped for our target recently" — the question field 4
  // actually asks, and what drives cut decisions — tracks the true newest
  // on-target build, not the age of whichever build we pinned as `latest`.
  // An unknown date can't safely be called fresh; treat it as needing a
  // look, same as the "no build" branch above.
  const stale = newestInfo.dateUnknown ? true : newestInfo.monthsOld > STALE_MONTHS;

  const notes = [];
  if (reportedInfo.dateUnknown) {
    notes.push(`build ${reported.version_number ?? reported.id} has a missing or unparseable publish date`);
  }
  if (prerelease) notes.push('newest 1.21.1 NeoForge build is a prerelease');
  if (release && trueNewest.id !== release.id) {
    const behind = newestInfo.dateUnknown ? 'date unknown' : newestInfo.date;
    notes.push(`a newer prerelease (${trueNewest.version_number}, ${behind}) is available behind the reported release`);
  }
  if (stale && !newestInfo.dateUnknown) {
    notes.push(`last 1.21.1 NeoForge build is ${newestInfo.monthsOld} months old`);
  }

  return {
    slug,
    latest: reported.version_number,
    versionId: reported.id,
    date: reportedInfo.date,
    monthsOld: reportedInfo.monthsOld,
    stale,
    prerelease,
    dateUnknown: reportedInfo.dateUnknown,
    newestOnTarget: { date: newestInfo.date, type: trueNewest.version_type, monthsOld: newestInfo.monthsOld },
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
  // Both states have date === null, and collapsing them was the very
  // conflation the comment below forbids: a mod with a live 1.21.1 NeoForge
  // build whose publish date won't parse would render as a mod that has no
  // build at all. `find` prints this line and Tasks 21-26 read `find`
  // output as admission evidence, so that mislabel would reject a mod for
  // a fact that isn't true of it. dateUnknown is checked first because
  // summarise() sets it only when a build really does exist.
  if (summary.dateUnknown) return `BUILD ${summary.latest ?? '(unnamed)'}, PUBLISH DATE UNKNOWN`;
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
  if (!hits.length) {
    // An empty result has twice been read as "no build exists" and twice been
    // wrong — Mercenaries and Artificers and the whole FTB family are
    // CurseForge-only with current 1.21.1 NeoForge releases, and every one of
    // them looks exactly like this.
    console.log(`find: nothing on Modrinth for "${query}" on ${LOADER} ${MINECRAFT_VERSION}`);
    console.log(
      'find: this means NOT ON MODRINTH, not that no build exists — a CurseForge-only ' +
      'mod always looks like this. Check CurseForge before concluding anything.',
    );
    return 1;
  }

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
