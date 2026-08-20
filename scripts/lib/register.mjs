// docs/mods/register.json is the source of truth; register.md is generated
// from it. Parsing a hand-written markdown table to check the machine fields
// would be fragile, and the fragility would show up as a check that quietly
// stops checking.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { REGISTER_JSON, REGISTER_MD } from './paths.mjs';

export const TIERS = { A: 'content', B: 'infrastructure', C: 'library' };

export async function readRegister(path = REGISTER_JSON) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return { records: {} };
    throw err;
  }
}

export async function writeRegister(register, path = REGISTER_JSON) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(register, null, 2)}\n`);
}

const cell = value => {
  if (value === null || value === undefined || value === '') return '—';
  return String(Array.isArray(value) ? value.join(', ') : value).replace(/\|/g, '\\|').replace(/\n/g, ' ');
};

export function renderMarkdown(register) {
  const records = Object.entries(register.records ?? {}).sort(([a], [b]) => a.localeCompare(b));

  const header =
`# Mod admission register

<!-- GENERATED FILE — do not edit.
     Source: docs/mods/register.json. Regenerate with: node scripts/mc.mjs audit --write
     The nine fields are defined in
     docs/superpowers/specs/2026-08-20-pack-baseline-and-mod-audit-design.md §8.1. -->

No mod enters or remains in the pack without a record here. \`mc.mjs audit\` runs
in CI, so this is a failing build rather than a discipline someone has to
remember.

${records.length} record(s).

`;

  const byTier = ['A', 'B', 'C'].map(tier => {
    const rows = records.filter(([, r]) => r.tier === tier);
    if (!rows.length) return '';
    return `## Tier ${tier} — ${TIERS[tier]} (${rows.length})

| Mod | 1. Need | 2. Platforms | 3. Loader | 4. Last 1.21.1 NeoForge | 5. Alternatives | 6. Side | 7. Setting | 8. Dependencies | 9. Verdict / verified |
|---|---|---|---|---|---|---|---|---|---|
${rows.map(([slug, r]) =>
  `| **${cell(r.name)}**<br>\`${slug}\` | ${cell(r.need)} | ${cell(r.platforms)} | ${cell(r.loader)} | ` +
  `${cell(r.maintenance)} | ${cell(r.alternatives)} | ${cell(r.side)} | ${cell(r.setting)} | ` +
  `${cell(r.dependencies)} | ${cell(r.verdict)}<br>${cell(r.verified)} |`).join('\n')}

`;
  }).join('');

  const untiered = records.filter(([, r]) => !['A', 'B', 'C'].includes(r.tier));
  const orphanSection = untiered.length
    ? `## Untiered (${untiered.length})\n\n${untiered.map(([s]) => `- \`${s}\``).join('\n')}\n\n` : '';

  const rejected = records.filter(([, r]) => r.verdict && r.verdict !== 'admitted');
  const rejectedSection = rejected.length
    ? `## Rejected and deferred\n\n${rejected.map(([slug, r]) =>
        `- \`${slug}\` — **${r.verdict}** (${cell(r.verified)}): ${cell(r.notes ?? r.need)}`).join('\n')}\n` : '';

  return header + byTier + orphanSection + rejectedSection;
}

export async function writeMarkdown(register, path = REGISTER_MD) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, renderMarkdown(register));
}
