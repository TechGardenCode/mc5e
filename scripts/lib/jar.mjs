// Enough zip to read a mod jar: walk the central directory, inflate one entry.
// node:zlib does the only genuinely hard part, so this needs no dependency.
import { inflateRawSync } from 'node:zlib';
import { RUN_MODS_DIR } from './paths.mjs';

export const RUN_MODS_FOR_TEST = RUN_MODS_DIR;

const EOCD_SIG = 0x06054b50;
const CENTRAL_SIG = 0x02014b50;

function findEndOfCentralDirectory(buf) {
  // The EOCD is last, but a trailing comment can push it up to 64KB back.
  const from = Math.max(0, buf.length - 0x10000 - 22);
  for (let i = buf.length - 22; i >= from; i--) {
    if (buf.readUInt32LE(i) === EOCD_SIG) return i;
  }
  throw new Error('jar: no end-of-central-directory record — not a zip');
}

export function listEntries(buf) {
  const eocd = findEndOfCentralDirectory(buf);
  const count = buf.readUInt16LE(eocd + 10);
  let offset = buf.readUInt32LE(eocd + 16);

  const entries = [];
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(offset) !== CENTRAL_SIG) {
      throw new Error(`jar: central directory signature mismatch at entry ${i} of ${count} — truncated or corrupt zip`);
    }
    const nameLength = buf.readUInt16LE(offset + 28);
    const extraLength = buf.readUInt16LE(offset + 30);
    const commentLength = buf.readUInt16LE(offset + 32);
    entries.push({
      name: buf.toString('utf8', offset + 46, offset + 46 + nameLength),
      method: buf.readUInt16LE(offset + 10),
      compressedSize: buf.readUInt32LE(offset + 20),
      uncompressedSize: buf.readUInt32LE(offset + 24),
      localOffset: buf.readUInt32LE(offset + 42),
    });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

export function readEntry(buf, name) {
  const entry = listEntries(buf).find(e => e.name === name);
  if (!entry) return null;

  const local = entry.localOffset;
  const nameLength = buf.readUInt16LE(local + 26);
  const extraLength = buf.readUInt16LE(local + 28);
  const start = local + 30 + nameLength + extraLength;
  const data = buf.subarray(start, start + entry.compressedSize);

  if (entry.method === 0) return Buffer.from(data);
  if (entry.method === 8) return inflateRawSync(data);
  throw new Error(`jar: unsupported compression method ${entry.method} for ${name}`);
}

// A targeted reader for neoforge.mods.toml, not a TOML parser. It needs the
// mod ids the jar declares and its dependencies bucketed by NeoForge's own
// type (required — the default when absent — optional, incompatible,
// discouraged, or an unrecognised type), and it has to survive triple-quoted
// description blocks, which routinely contain square brackets that would
// otherwise read as headers, and header lines with a trailing NeoForge-style
// `#comment`.
export function parseModsToml(text) {
  const modIds = [];
  const requiredDependencies = [];
  const optionalDependencies = [];
  const incompatibleDependencies = [];
  const discouragedDependencies = [];
  const unknownTypeDependencies = [];

  const buckets = {
    required: requiredDependencies,
    optional: optionalDependencies,
    incompatible: incompatibleDependencies,
    discouraged: discouragedDependencies,
  };

  let section = '';
  let inBlockString = false;
  let pendingDependency = null;

  const flush = () => {
    if (!pendingDependency?.modId) return;
    // An unrecognised type goes to unknownTypeDependencies, never to a
    // default bucket — a default bucket is exactly what turned NeoForge's
    // "incompatible" into "required" before this fix.
    const list = buckets[pendingDependency.type] ?? unknownTypeDependencies;
    if (!list.includes(pendingDependency.modId)) list.push(pendingDependency.modId);
    pendingDependency = null;
  };

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();

    const quoteCount = (line.match(/'''|"""/g) ?? []).length;
    if (inBlockString) { if (quoteCount % 2 === 1) inBlockString = false; continue; }
    if (quoteCount % 2 === 1) { inBlockString = true; continue; }

    const header = /^\[\[?([^\]]+)\]\]?\s*(?:#.*)?$/.exec(line);
    if (header) {
      flush();
      section = header[1];
      if (section.startsWith('dependencies.')) pendingDependency = { modId: null, type: 'required' };
      continue;
    }

    const pair = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*["']([^"']*)["']/.exec(line);
    if (!pair) continue;
    const [, key, value] = pair;

    if (section === 'mods' && key === 'modId') modIds.push(value);
    if (pendingDependency) {
      if (key === 'modId') pendingDependency.modId = value;
      if (key === 'type') pendingDependency.type = value.toLowerCase();
    }
  }
  flush();

  return {
    modIds,
    requiredDependencies,
    optionalDependencies,
    incompatibleDependencies,
    discouragedDependencies,
    unknownTypeDependencies,
  };
}

export function readModsToml(buf) {
  const raw = readEntry(buf, 'META-INF/neoforge.mods.toml') ?? readEntry(buf, 'META-INF/mods.toml');
  return raw ? parseModsToml(raw.toString('utf8')) : null;
}

// Every en_us.json in the jar, concatenated. This is what field 7 greps.
export function readLangText(buf) {
  return listEntries(buf)
    .filter(e => /^assets\/[^/]+\/lang\/en_us\.json$/.test(e.name))
    .map(e => readEntry(buf, e.name)?.toString('utf8') ?? '')
    .join('\n');
}
