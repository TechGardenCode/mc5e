#!/usr/bin/env node
// mc5e tooling. Dispatch only — every command's logic lives in scripts/lib/.
//
//   node scripts/mc.mjs <command> [args]
//
// Commands sent via `cmd`/`test` take NO leading slash (RCON convention).

const COMMANDS = {
  setup:  () => import('./lib/setup.mjs'),
  mods:   () => import('./lib/mods.mjs'),
  start:  () => import('./lib/server.mjs').then(m => ({ run: m.runStart })),
  stop:   () => import('./lib/server.mjs').then(m => ({ run: m.runStop })),
  status: () => import('./lib/server.mjs').then(m => ({ run: m.runStatus })),
  cmd:    () => import('./lib/server.mjs').then(m => ({ run: m.runCmd })),
  test:   () => import('./lib/test.mjs'),
  lint:   () => import('./lib/lint.mjs'),
  find:   () => import('./lib/modrinth.mjs').then(m => ({ run: m.runFind })),
  audit:  () => import('./lib/audit.mjs'),
  census: () => import('./lib/census.mjs'),
  client: () => import('./lib/client.mjs'),
};

const USAGE = `usage: node scripts/mc.mjs <command> [args]

  setup                 bootstrap run/ from empty (idempotent)
  mods [--only a,b]     resolve mods/*.pw.toml into run/mods/
                        changing which mods --only selects forces a full
                        re-download of whatever it prunes (no cache), and it
                        does NOT resolve dependencies -- narrowing to one mod
                        can fail for an unrelated missing library
  start                 start the server, wait for RCON
  stop | status         stop the server / report whether it is up
  cmd "<command>"       send one RCON command (no leading slash)
  test [--min-assertions N]
                        lint, reload, run the suite; exit code is authoritative
  lint                  Puffish Skills stub-node check
  find "<query>"        search Modrinth for 1.21.1 NeoForge builds
  audit [--write]       run the machine-checkable admission checks
  census                registry and content census
  client                export the pack and print Prism setup
`;

const [, , name, ...rest] = process.argv;

// Asking for help is not an error: it goes to stdout and exits 0, so `mc.mjs
// --help | less` works and CI can tell "help requested" from "bad command".
//
// `undefined` (no argument at all), not `!name`: an empty-string argument is far
// more likely an unset shell variable that interpolated to nothing than someone
// asking for help, and reporting success for that would hide the caller's bug.
// It falls through to the unknown-command path and exits 2.
const wantsHelp = name === undefined || name === '-h' || name === '--help';

if (wantsHelp || !(name in COMMANDS)) {
  (wantsHelp ? process.stdout : process.stderr).write(USAGE);
  process.exit(wantsHelp ? 0 : 2);
}

try {
  const mod = await COMMANDS[name]();
  const code = await mod.run(rest);
  process.exit(typeof code === 'number' ? code : 0);
} catch (err) {
  process.stderr.write(`mc5e: ${name} failed: ${err.message}\n`);
  if (process.env.MC5E_DEBUG) process.stderr.write(`${err.stack}\n`);
  process.exit(1);
}
