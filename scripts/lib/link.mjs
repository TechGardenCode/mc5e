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

  try {
    await lstat(linkPath);
    await rm(linkPath, { recursive: true, force: true });
  } catch {
    // Nothing there yet; nothing to clear.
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
  const lines = existing.split(/\r?\n/).filter(line => line !== '').map(line => {
    const match = /^([A-Za-z0-9._-]+)=/.exec(line);
    if (!match || !remaining.has(match[1])) return line;
    const key = match[1];
    const value = remaining.get(key);
    remaining.delete(key);
    return `${key}=${value}`;
  });

  for (const [key, value] of remaining) lines.push(`${key}=${value}`);
  return lines.join('\n') + '\n';
}
