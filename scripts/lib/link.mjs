// Filesystem plumbing that has to behave the same on Windows as on POSIX.
//
// The Windows part matters: a directory symlink needs Developer Mode or an
// elevated shell, but a junction needs neither. Node exposes junctions through
// symlink()'s third argument, and a junction target must be absolute.
import { cp, lstat, mkdir, rm, symlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isWindows } from './paths.mjs';

export async function linkDir(target, linkPath) {
  const absoluteTarget = resolve(target);
  await mkdir(absoluteTarget, { recursive: true });

  let stat;
  try {
    stat = await lstat(linkPath);
  } catch {
    // Nothing there yet; nothing to clear.
  }

  if (stat) {
    // fs.rm never follows a symlink into its target, so the intended path
    // (re-linking our own previous junction/symlink) is already safe. The
    // danger is entirely a caller pointing linkPath at something real — a
    // transposed-arguments bug, say — in which case this must refuse rather
    // than silently deleting tracked source.
    if (!stat.isSymbolicLink()) {
      throw new Error(
        `linkDir: refusing to remove ${linkPath} — expected a symlink/junction there, found a real ${stat.isDirectory() ? 'directory' : 'file'}`,
      );
    }
    await rm(linkPath, { recursive: true, force: true });
  }

  await symlink(absoluteTarget, linkPath, isWindows ? 'junction' : 'dir');
}

// One-way copy: everything in src lands in dest, and anything already in dest
// that src does not mention is left alone. That is what keeps mod-generated
// configs in run/config/ while still delivering the ones we track.
export async function copyInto(src, dest) {
  await mkdir(dest, { recursive: true });
  await cp(src, dest, { recursive: true, force: true });
}

// server.properties is a flat key=value file that the server rewrites on every
// launch, adding keys we never set. Merging rather than replacing means our
// settings win and the server's own defaults survive.
export function mergeProperties(existing, overrides) {
  const remaining = new Map(Object.entries(overrides));
  // Java's Properties.load() (what the server itself reads) takes the LAST
  // occurrence of a duplicate key. If our override rewrote only the first
  // occurrence, a later duplicate would still win at runtime and this
  // function's entire job — guaranteeing our settings take effect — would
  // silently fail. So every occurrence of an overridden key is dropped and
  // collapsed to one line, appended (via `remaining`, below) in override
  // order; this also happens to normalize away duplicates the server itself
  // never writes.
  const lines = existing.split(/\r?\n/).filter(line => line !== '').filter(line => {
    const match = /^([A-Za-z0-9._-]+)=/.exec(line);
    return !(match && remaining.has(match[1]));
  });

  for (const [key, value] of remaining) lines.push(`${key}=${value}`);
  return lines.join('\n') + '\n';
}
