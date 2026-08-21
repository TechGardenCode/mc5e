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

// "Checked, and the answer is nothing" and "nobody has looked" are not the
// same fact, and rendering both as an em dash put this project's signature
// failure mode inside the deliverable itself: absence of evidence printed
// as evidence of absence. A reader could not tell a mod verified to have no
// dependencies from a mod no one had examined. Two markers, explained once
// in the legend below.
export const ABSENT = '—';
export const VERIFIED_EMPTY = '*(none)*';

const escape = text => text.replace(/\|/g, '\\|').replace(/\n/g, ' ');

export const cell = value => {
  if (value === null || value === undefined) return ABSENT;
  if (Array.isArray(value)) return value.length ? escape(value.join(', ')) : VERIFIED_EMPTY;
  const text = String(value);
  return text === '' ? VERIFIED_EMPTY : escape(text);
};

// `audit` computes machine fields (maintenanceNewestOnTarget,
// maintenanceMonths, settingChecked, curseforge) into register.json, but
// register.md is the deliverable a human actually reads — a machine field
// that never renders is a check nobody sees. The table already carries ten
// columns and must stay readable, so each machine field goes on a sub-line
// of the column whose hand-written judgment it substantiates (the same
// <br> stacking the Mod and Verdict columns already use) rather than as a
// column of its own. That also keeps the evidence next to the claim it
// backs: the reader sees "clean" and, directly beneath, what the scan
// actually found.
const stacked = (primary, ...extras) => [cell(primary), ...extras.filter(Boolean)].join('<br>');

// Column 4 must never show the pinned release date alone while a newer
// on-target build sits behind it — that lone date reading as the whole
// story is exactly the defect fix round 3 was written to remove, and it
// survived because that fix stopped at the JSON.
// Every line in this column is labelled, because the unlabelled lead line
// was being read as the pin. open-parties-and-claims showed a bare
// "2026-08-20 (0mo)" describing build 0.30.3 while the pack ships 0.29.3;
// 24 of 55 mods pin something other than the project’s newest on-target
// build, so that misreading was available on nearly half the table. "We
// ship" leads because it is the fact a reader assumes the top line means.
const maintenanceCell = r => {
  const lines = [];
  const labelled = r.pinned != null;

  if (labelled) lines.push(`**we ship:** ${cell(r.pinned)}`);

  const age = r.maintenanceMonths === null || r.maintenanceMonths === undefined
    ? ''
    : ` (${r.maintenanceMonths}mo)`;
  lines.push(`${labelled ? 'project last built: ' : ''}${cell(r.maintenance)}${age}`);

  if (r.maintenanceNewestOnTarget != null) lines.push(`newest on target: ${cell(r.maintenanceNewestOnTarget)}`);

  // Only the notable state gets a line. Its absence is not ambiguous: a
  // record where the network check ran carries `newest on target`, whose
  // channel is the evidence a release build exists, and a record where it
  // did not run carries neither line.
  if (r.maintenancePrereleaseOnly === true) lines.push('**prerelease only** — no release-channel build targets 1.21.1');

  return lines.join('<br>');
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

**Reading the table.** \`${ABSENT}\` means the field has never been recorded — nobody has
checked it, and an empty cell is never a pass. \`${VERIFIED_EMPTY}\` means it *was* checked
and the answer is genuinely empty (no dependencies, no setting hits). A row reading
\`CurseForge: not checked\` means \`CURSEFORGE_API_KEY\` was unset when the audit last
ran, so protocol field 2 was not mechanised for that mod — set the key and re-run
\`node scripts/mc.mjs audit --write\` to fill it in. In column 4, **we ship** is the build this pack actually pins and **project last built**
is the project's own newest — they differ for roughly half the pack, so read the label, not
the position. **prerelease only** means no release-channel build targets 1.21.1 at all, so
every build available to us is a beta.
Sub-lines under a column are
machine-computed by \`audit\`; the line above them is the hand-written judgment they
substantiate.

**Tier A records carry a tenth field this table does not show.** \`implementation\` — what the
mod registers, its configuration surface, which systems it hooks — is the depth §8.3 gives
Tier A on top of the nine fields, and it lives only in \`docs/mods/register.json\`. It is
written empty at admission and filled by the Phase 4 inventory pass, which is the same
effort. An empty \`implementation\` therefore means the inventory has not reached that mod
yet, never that the mod has nothing to declare — and because the field never renders here,
reading this table alone cannot tell you which. Open the JSON.

`;

  const byTier = ['A', 'B', 'C'].map(tier => {
    const rows = records.filter(([, r]) => r.tier === tier);
    if (!rows.length) return '';
    return `## Tier ${tier} — ${TIERS[tier]} (${rows.length})

| Mod | 1. Need | 2. Platforms | 3. Loader | 4. Last 1.21.1 NeoForge | 5. Alternatives | 6. Side | 7. Setting | 8. Dependencies | 9. Verdict / verified |
|---|---|---|---|---|---|---|---|---|---|
${rows.map(([slug, r]) =>
  `| **${cell(r.name)}**<br>\`${slug}\` | ${cell(r.need)} | ` +
  `${stacked(r.platforms, r.curseforge == null ? null : `CurseForge: ${cell(r.curseforge)}`)} | ${cell(r.loader)} | ` +
  `${maintenanceCell(r)} | ${cell(r.alternatives)} | ${cell(r.side)} | ` +
  `${stacked(r.setting, r.settingChecked == null ? null : `scan: ${cell(r.settingChecked)}`)} | ` +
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
