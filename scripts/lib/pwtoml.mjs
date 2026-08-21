// A parser for packwiz's .pw.toml shape, not for TOML in general. packwiz emits
// only `key = value` lines and `[table]` / `[table.sub]` headers, with string,
// integer and boolean scalars. Anything else throws rather than being skipped:
// a silently dropped line here would become a mod that never downloads.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

export function parsePwToml(text) {
  const root = {};
  let table = root;

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) continue;

    const header = /^\[([^\]]+)\]$/.exec(line);
    if (header) {
      table = root;
      for (const part of header[1].split('.')) {
        if (typeof table[part] !== 'object' || table[part] === null) table[part] = {};
        table = table[part];
      }
      continue;
    }

    const pair = /^([A-Za-z0-9_.-]+)\s*=\s*(.+)$/.exec(line);
    if (!pair) throw new Error(`pwtoml: cannot parse line: ${raw}`);
    table[pair[1]] = parseValue(pair[2].trim());
  }

  return root;
}

function parseValue(value) {
  if (value.startsWith('"') && value.endsWith('"')) {
    return value.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^-?\d+$/.test(value)) return Number(value);
  throw new Error(`pwtoml: unsupported value: ${value}`);
}

// Normalised view of one mod, so no caller has to know the file layout.
export function toModEntry(file, doc) {
  return {
    file,
    slug: file.replace(/\.pw\.toml$/, ''),
    name: doc.name,
    filename: doc.filename,
    side: doc.side ?? 'both',
    url: doc.download?.url,
    hashFormat: doc.download?.['hash-format'],
    hash: doc.download?.hash,
    modrinthId: doc.update?.modrinth?.['mod-id'] ?? null,
    modrinthVersion: doc.update?.modrinth?.version ?? null,
  };
}

export async function readModEntries(modsDir) {
  const files = (await readdir(modsDir)).filter(f => f.endsWith('.pw.toml')).sort();
  return Promise.all(
    files.map(async file => toModEntry(file, parsePwToml(await readFile(join(modsDir, file), 'utf8')))),
  );
}
