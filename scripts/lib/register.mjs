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

// --- Rendering the written judgment ---------------------------------------
// `notes` is where this audit's counter-evidence, corrections, labelled
// inferences and human-verification flags were written — 53 of 55 admitted
// records carry one. renderMarkdown printed them for REJECTED records only,
// so every word of judgment about an ADMITTED mod lived solely in the JSON
// and a reader of this deliverable could not reach it. That is the same
// defect the machine-fields fix removed one layer up: the work was done, the
// reader never saw it.
//
// LAYOUT DECISION. The table already carries ten columns and a note averages
// over a thousand characters, so a cell was never an option — it would have
// destroyed the table to save a heading. Notes go in a per-record block in a
// judgment subsection beneath each tier's table: the table stays the
// scannable index it is, and the record's full reasoning sits one screen
// below its own row, grouped with its tier, in register order.
const NO_NOTES = '*(no notes recorded — nobody has written the judgment for this record down)*';

// Notes are stored as one line with `  ///  ` between paragraphs. Rendering
// that separator as a paragraph break is presentation only; the JSON keeps
// the separator, so nothing is rewritten to make the deliverable readable.
export const notesBody = notes => {
  const text = typeof notes === 'string' ? notes.trim() : '';
  if (!text) return NO_NOTES;
  return text.split(/\s*\/{3}\s*/).map(part => part.trim()).filter(Boolean).join('\n\n');
};

const inline = value => String(value).replace(/\n+/g, ' ').trim();

// The index below is built from this field and from nothing else. Deriving
// it by searching notes for marker words would miss any record phrased
// differently — which is the same class of defect as hiding the notes in the
// first place, so the fix must not reintroduce it in its own index.
export const humanVerification = record => {
  const text = typeof record?.humanVerification === 'string' ? record.humanVerification.trim() : '';
  return text || null;
};

export const HUMAN_VERIFICATION_HEADING = '## Human verification required';

// A flag forty records deep is not a flag. This sits above the first table
// because it is what a person acts on, and because the human smoke-test gate
// consumes exactly this list.
const humanVerificationSection = records => {
  const flagged = records.filter(([, r]) => humanVerification(r));
  const body = flagged.length
    ? flagged.map(([slug, r]) =>
        `- **\`${slug}\`** — ${cell(r.name)}, Tier ${cell(r.tier)}. ${inline(humanVerification(r))}`).join('\n')
    : '*(none — no record currently carries a `humanVerification` entry. Read that as a fact '
      + 'about this register, not about the pack: it means nobody has written one down.)*';

  return `${HUMAN_VERIFICATION_HEADING} (${flagged.length})

These record(s) carry a question **jar inspection cannot settle**. Each needs a running
game — in most cases a client connected to a dedicated server — because the thing in
doubt is what a player sees or what the two sides actually exchange, and a headless
server is blind to both. \`node scripts/mc.mjs test\` cannot close any of these; only a
person playing can.

This list is generated from the \`humanVerification\` field in \`docs/mods/register.json\`
and from nothing else. It is deliberately NOT a search of \`notes\` for phrases like
"requires verification": a record worded unusually would drop out of such a search
silently, and a check that quietly stops checking is the failure this whole register is
built against.

${body}

`;
};

const judgmentBlocks = rows => rows.map(([slug, r]) => {
  const flag = humanVerification(r)
    ? `> **⚠ Human verification required.** ${inline(humanVerification(r))}\n\n`
    : '';
  return `#### ${cell(r.name)} — \`${slug}\`\n\n${flag}${notesBody(r.notes)}\n`;
}).join('\n');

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

**The judgment behind every row is printed below its tier's table**, under *Recorded
judgment*, in register order — that is the \`notes\` field: the counter-evidence, the
corrections, the inferences labelled as inferences, and the reasons a pin was held. A block
reading
\`${NO_NOTES}\`
means none was written, which is a gap in the record rather than a mod with nothing to
say. Paragraph breaks in those blocks are rendered from the
\` /// \` separators the JSON stores on a single line; no wording is altered.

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
  `${cell(r.dependencies)} | ${cell(r.verdict)}<br>${cell(r.verified)}` +
  `${humanVerification(r) ? '<br>**⚠ needs a human**' : ''} |`).join('\n')}

### Recorded judgment — Tier ${tier}

${judgmentBlocks(rows)}
`;
  }).join('');

  const untiered = records.filter(([, r]) => !['A', 'B', 'C'].includes(r.tier));
  const orphanSection = untiered.length
    ? `## Untiered (${untiered.length})\n\n${untiered.map(([s]) => `- \`${s}\``).join('\n')}\n\n`
      + `### Recorded judgment — untiered\n\n${judgmentBlocks(untiered)}\n` : '';

  const rejected = records.filter(([, r]) => r.verdict && r.verdict !== 'admitted');
  // A cut record keeps its tier, so its reasoning is already printed in that
  // tier's judgment section above. Repeating the notes here would put the same
  // two thousand words in the file twice and make one of the two copies the one
  // someone edits. This stays an index; the reasoning has exactly one home.
  const rejectedSection = rejected.length
    ? `## Rejected and deferred\n\n${rejected.map(([slug, r]) =>
        `- \`${slug}\` — **${r.verdict}** (${cell(r.verified)}). ` +
        `Full reasoning in its *Recorded judgment* block above.`).join('\n')}\n` : '';

  return header + humanVerificationSection(records) + byTier + orphanSection + rejectedSection;
}

export async function writeMarkdown(register, path = REGISTER_MD) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, renderMarkdown(register));
}
