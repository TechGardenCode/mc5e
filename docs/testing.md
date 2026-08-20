# Testing harness

A headless NeoForge 1.21.1 server with KubeJS and RCON, for running real
in-game commands (`/reload`, `/function mc5e:test/run_all`) against real
results instead of guessing.

## One-time setup (not committed)

The server itself lives in `run/`, which is gitignored — every machine that
runs tests installs it locally:

1. Download the NeoForge 1.21.1 installer from
   `https://maven.neoforged.net/releases/net/neoforged/neoforge/` (the
   `21.1.x` line) and run it with `--installServer .` from inside `run/`.
2. Write `eula=true` to `run/eula.txt`.
3. Put the KubeJS + Rhino jars (NeoForge build, matching 1.21.1) in
   `run/mods/`. Resolve the current build from the Modrinth API:
   `https://api.modrinth.com/v2/project/kubejs/version?loaders=%5B%22neoforge%22%5D&game_versions=%5B%221.21.1%22%5D`
   — check the `dependencies` array for anything `required` (currently just
   Rhino) and fetch that too.
4. Set RCON options in `run/server.properties`
   (`enable-rcon=true`, `rcon.port=25575`, `rcon.password=mc5e`,
   `broadcast-rcon-to-ops=true`, `online-mode=false`), plus
   `view-distance=4`, `simulation-distance=4`,
   `level-type=minecraft:flat` so it boots fast.
5. Symlink the repo's kubejs directory into the server so datapack/script
   edits apply without copying:
   `ln -sfn "$(pwd)/kubejs" run/kubejs`

## Usage

```
node scripts/mc.mjs start              # boot the server, block until RCON is up
node scripts/mc.mjs cmd "<command>"    # run one command via RCON, print the response
node scripts/mc.mjs test                # lint, reload, run the mc5e suite, report pass/fail
node scripts/mc.mjs stop                # stop the server cleanly
```

Commands passed to `cmd`/`test` do **not** take a leading slash — that's the
RCON convention (`node scripts/mc.mjs cmd "function mc5e:ping"`, not
`"/function mc5e:ping"`).

`node scripts/mc.mjs start` waits for the server to boot and RCON to accept
connections, up to `START_TIMEOUT` seconds (default 300). If it doesn't come
up in time it exits non-zero and prints the tail of the server log.

### `node scripts/mc.mjs test` is the interface every task verifies against

It first runs the Puffish Skills tree lint (`scripts/lib/lint.mjs`, a Node
port of the repo-local lint over every Puffish Skills category registered in
`config/puffish_skills/config.json`, catching definitions with no reward and
no "not yet implemented" disclaimer — something no in-game assertion can
express, since nothing reads a datapack's own JSON as data), then `reload`,
then `function mc5e:test/run_all`, then reads back `$test mc5e.test.pass` /
`$test mc5e.test.fail` over RCON and prints:

```
mc5e: <N> passed, <M> failed
```

**The exit code is authoritative, not the printed text or in-game chat:**
exit 0 when `M == 0`, the tree lint passed, AND the assertion total meets the
floor (see below), non-zero otherwise. Scripts and agents should check `$?`,
e.g.:

```
node scripts/mc.mjs test && echo "suite green" || echo "suite red"
```

This exists because `test/end.mcfunction`'s `tellraw @a` (kept as-is for real
players) delivers to zero recipients on a headless server with no client
connected — there's no chat output to read on this path. The scoreboards are
the real, always-populated result; the exit code surfaces them as something
checkable without parsing chat text or game logs.

RCON itself is implemented in `scripts/lib/rcon.mjs`, a zero-dependency Node
client for the Source RCON protocol used by `rcon.password`/`rcon.port` — no
Python required on either CI (Linux) or a developer machine (Windows).

## The suite is parked down to the harness self-test

The custom 5e layer — the nine content suites (`ac`, `check`, `class`,
`core`, `creation`, `dice`, `race`, and the rest) — was moved to `parked/` on
2026-08-20 so the pack boots at pure mod defaults for the baseline and
inventory pass (see `parked/README.md`). `test/run_all.mcfunction` currently
calls only `mc5e:test/begin`, `mc5e:test/suite/harness`, and
`mc5e:test/end` — the harness self-test, which exercises `assert_eq`
against itself and makes exactly five assertions. `MIN_ASSERTIONS` in
`scripts/lib/test.mjs` is set to **5** to match. Restoring the parked content
suites means appending their calls back into `run_all.mcfunction` (per the
unparking steps in `parked/README.md`) and raising the floor to match —
never lowering it to keep a run green.

## Datapack path

Anything under `kubejs/data/` in the repo (e.g.
`kubejs/data/mc5e/function/foo.mcfunction`) loads as a datapack once the
server picks up the linked `run/kubejs` directory (a junction on Windows, a
symlink elsewhere) and you run `node scripts/mc.mjs cmd "reload"`. This was
verified end-to-end as part of setting up this harness: a function placed at
`kubejs/data/mc5e/function/ping.mcfunction` ran successfully after `reload`,
with its `say` output showing up in the server log. This is the mechanism
every later test function (e.g. `mc5e:test/run_all`) depends on.
