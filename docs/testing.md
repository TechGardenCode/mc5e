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
scripts/mc.sh start              # boot the server, block until RCON is up
scripts/mc.sh cmd "<command>"    # run one command via RCON, print the response
scripts/mc.sh test                # reload, run the mc5e suite, report pass/fail
scripts/mc.sh stop                # stop the server cleanly
```

Commands passed to `cmd`/`test` do **not** take a leading slash — that's the
RCON convention (`scripts/mc.sh cmd "function mc5e:ping"`, not
`"/function mc5e:ping"`).

`scripts/mc.sh start` waits for the server to boot and RCON to accept
connections, up to `START_TIMEOUT` seconds (default 300). If it doesn't come
up in time it exits non-zero and prints the tail of the server log.

### `scripts/mc.sh test` is the interface every task verifies against

It first runs `scripts/check_puffish_tree.py` (a repo-local lint over every
Puffish Skills category registered in `config/puffish_skills/config.json`,
catching definitions with no reward and no "not yet implemented" disclaimer
— something no in-game assertion can express, since nothing reads a
datapack's own JSON as data), then `reload`, then
`function mc5e:test/run_all`, then reads back `$test mc5e.test.pass` /
`$test mc5e.test.fail` over RCON and prints:

```
mc5e: <N> passed, <M> failed
```

**The exit code is authoritative, not the printed text or in-game chat:**
exit 0 when `M == 0` AND the tree lint passed, non-zero otherwise. Scripts
and agents should check `$?`, e.g.:

```
scripts/mc.sh test && echo "suite green" || echo "suite red"
```

This exists because `test/end.mcfunction`'s `tellraw @a` (kept as-is for real
players) delivers to zero recipients on a headless server with no client
connected — there's no chat output to read on this path. The scoreboards are
the real, always-populated result; the exit code surfaces them as something
checkable without parsing chat text or game logs.

RCON itself is implemented in `scripts/rcon.py`, a small stdlib-only Python 3
client for the Source RCON protocol used by `rcon.password`/`rcon.port`. It's
not meant to be run directly — `mc.sh` shells out to it.

## Datapack path

Anything under `kubejs/data/` in the repo (e.g.
`kubejs/data/mc5e/function/foo.mcfunction`) loads as a datapack once the
server picks up the `run/kubejs` symlink and you run `scripts/mc.sh cmd
"reload"`. This was verified end-to-end as part of setting up this harness:
a function placed at `kubejs/data/mc5e/function/ping.mcfunction` ran
successfully after `reload`, with its `say` output showing up in the server
log. This is the mechanism every later test function (e.g.
`mc5e:test/run_all`) depends on.
