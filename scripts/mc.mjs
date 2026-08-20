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

if (!name || name === '-h' || name === '--help' || !(name in COMMANDS)) {
  process.stderr.write(USAGE);
  process.exit(name && !(name in COMMANDS) ? 2 : 0);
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
