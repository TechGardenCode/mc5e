# Pack Baseline and Mod Audit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> **Before Task 1:** this is implementation work, so `CLAUDE.md` working agreement #1 applies — invoke `superpowers:using-git-worktrees` and work in an isolated worktree. Never implement on `main`.

**Goal:** Park the custom 5e layer, replace the bash + Python tooling with zero-dependency Node, validate every mod under a written admission protocol, boot the pack at stock mod defaults, and produce an inventory grounded in observation.

**Architecture:** `scripts/mc.mjs` is a thin CLI that dispatches to one focused module per command under `scripts/lib/`. Pure logic (TOML parsing, RCON framing, hashing, lint rules, log triage, audit rules) is unit-tested with the built-in `node:test` runner; anything needing a live server is proved by the Phase 2 baseline boot instead. The custom 5e layer moves to `parked/` rather than being deleted, and the test harness stays alive with a self-test suite so the cumulative-assertion integrity check keeps its meaning.

**Tech Stack:** Node 20.15 (no npm dependencies — `node:test`, `node:net`, `node:crypto`, `node:zlib`, global `fetch`), packwiz, NeoForge 21.1.248 / Minecraft 1.21.1, RCON.

**Source spec:** `docs/superpowers/specs/2026-08-20-pack-baseline-and-mod-audit-design.md`

**Execution:** subagent-driven, one fresh subagent per task with review between them.
Two hard stops for the author to review: after **Task 17** (the pack boots on this
machine for the first time, toolchain proven, mod list unchanged) and after
**Task 27** (every mod recorded, CI enforcing it). A third handback is the
**Task 31a** smoke gate, which only a human can run.

---

## Deliberate refinements to the spec

Three places where following the spec literally would break something. Each is implemented as described here and recorded in the register during Task 34.

1. **The load tag is retargeted, not parked.** Spec §5 parks `kubejs/data/minecraft/tags/function/load.json`. But that tag is what creates `mc5e.test.pass` and `mc5e.test.fail`, and `CLAUDE.md` trap #2 says `assert_eq` silently no-ops on an unknown objective. Parking the tag outright would make the harness self-test report a false green with zero assertions — the exact failure the harness exists to prevent. Instead the tag is retargeted to a new `mc5e:test/init`, which declares only the harness's own objectives and no 5e state.

2. **`config/` is copied into `run/`, not linked.** Spec §6.2 says link both `kubejs/` and `config/`. Linking `config/` means ~70 mods write their generated defaults straight into the tracked `config/` directory, where `packwiz refresh` indexes them and ships them to clients. `kubejs/` is still linked (we edit it and `/reload`); `config/` is copied one-way on `setup` and on every `start`, so generated defaults stay in the gitignored `run/config/`, which is exactly where Phase 4 wants to read them from.

3. **`docs/mods/register.md` is generated from `docs/mods/register.json`.** Spec §10 names the markdown as the artifact. Parsing hand-written markdown tables to check the machine fields would be fragile, so the JSON holds the records and `mc.mjs audit --write` regenerates the markdown. CI verifies the markdown is current, the same pattern as `packwiz refresh` / `index.toml`.

---

## File Structure

**Created — tooling**

| File | Responsibility |
|---|---|
| `scripts/mc.mjs` | CLI entry. Argument parsing and dispatch only; no business logic |
| `scripts/lib/paths.mjs` | Repo root, `run/`, platform detection, pinned NeoForge version |
| `scripts/lib/pwtoml.mjs` | Parse packwiz's `.pw.toml` shape. Not a general TOML parser |
| `scripts/lib/rcon.mjs` | RCON packet framing and a client over `net.Socket` |
| `scripts/lib/download.mjs` | `fetch` + hash verification + atomic write |
| `scripts/lib/link.mjs` | Junction on Windows, symlink elsewhere; recursive copy |
| `scripts/lib/setup.mjs` | `setup` — bootstrap `run/` from empty |
| `scripts/lib/mods.mjs` | `mods` — resolve `mods/*.pw.toml` into `run/mods/` |
| `scripts/lib/server.mjs` | `start`, `stop`, `status` |
| `scripts/lib/test.mjs` | `test` — lint, reload, suite, assertion floor |
| `scripts/lib/lint.mjs` | `lint` — Puffish stub-node check, replacing the Python |
| `scripts/lib/jar.mjs` | Zip central-directory reader; `neoforge.mods.toml` and lang extraction |
| `scripts/lib/modrinth.mjs` | Modrinth API client; `find` command |
| `scripts/lib/register.mjs` | Read `register.json`, render `register.md` |
| `scripts/lib/audit.mjs` | `audit` — the machine-checkable admission fields |
| `scripts/lib/logtriage.mjs` | Classify `WARN`/`ERROR` lines from a boot log |
| `scripts/lib/census.mjs` | `census` — static jar/data analysis plus live probes |
| `scripts/lib/client.mjs` | `client` — export and Prism instructions |
| `scripts/test/*.test.mjs` | `node --test` unit tests, one per pure-logic module |

**Created — content and docs**

| File | Responsibility |
|---|---|
| `parked/` | The custom 5e layer, off the load path, with a `README.md` recording origins |
| `kubejs/data/mc5e/function/test/init.mcfunction` | Declares only the harness objectives |
| `kubejs/data/mc5e/function/test/suite/harness.mcfunction` | The self-test — 5 assertions |
| `docs/mods/register.json` | One admission record per mod. Hand-written judgment fields |
| `docs/mods/register.md` | Generated from the JSON |
| `docs/inventory/2026-08-20-mod-inventory.md` | Phase 5 inventory |

**Modified**

| File | Change |
|---|---|
| `kubejs/data/minecraft/tags/function/load.json` | Retargeted to `mc5e:test/init` |
| `kubejs/data/mc5e/function/test/run_all.mcfunction` | Calls the harness suite only |
| `config/puffish_skills/config.json` | `"categories": []` |
| `.gitignore` · `.packwizignore` | `parked/`, generated KubeJS dirs |
| `.github/workflows/packwiz.yml` | `setup-node`; `lint`, `audit`, and unit tests replace the Python step |
| `CLAUDE.md` · `docs/testing.md` | `scripts/mc.sh` → `node scripts/mc.mjs` |
| `docs/open-questions.md` | OQ-8 and OQ-9 closed |
| `docs/superpowers/specs/2026-08-02-mc5e-foundation-design.md` | §10 and §11 corrections |
| `docs/NEXT-SESSION.md` | Rewritten |

**Deleted**

`scripts/mc.sh` · `scripts/rcon.py` · `scripts/check_puffish_tree.py` — after Task 14 proves the replacements.

---

# Phase 0 — Park the custom layer

Goal: the pack contains no 5e content and boots at pure mod defaults, while the test harness stays alive and provably non-empty.

## Task 1: Create the parking area and move the 5e resolution layer

**Files:**
- Create: `parked/README.md`
- Move: `kubejs/data/mc5e/function/{ac,check,class,core,creation,dice,race}/` → `parked/kubejs/data/mc5e/function/`
- Move: `kubejs/data/mc5e/function/init.mcfunction` → `parked/kubejs/data/mc5e/function/init.mcfunction`
- Move: `kubejs/data/mc5e/loot_table/` → `parked/kubejs/data/mc5e/loot_table/`
- Modify: `.gitignore`, `.packwizignore`

- [ ] **Step 1: Create the parking directory tree**

```bash
mkdir -p parked/kubejs/data/mc5e/function
mkdir -p parked/config
```

- [ ] **Step 2: Move the resolution layer with `git mv` so history follows**

```bash
git mv kubejs/data/mc5e/function/ac      parked/kubejs/data/mc5e/function/ac
git mv kubejs/data/mc5e/function/check   parked/kubejs/data/mc5e/function/check
git mv kubejs/data/mc5e/function/class   parked/kubejs/data/mc5e/function/class
git mv kubejs/data/mc5e/function/core    parked/kubejs/data/mc5e/function/core
git mv kubejs/data/mc5e/function/creation parked/kubejs/data/mc5e/function/creation
git mv kubejs/data/mc5e/function/dice    parked/kubejs/data/mc5e/function/dice
git mv kubejs/data/mc5e/function/race    parked/kubejs/data/mc5e/function/race
git mv kubejs/data/mc5e/function/init.mcfunction parked/kubejs/data/mc5e/function/init.mcfunction
git mv kubejs/data/mc5e/loot_table       parked/kubejs/data/mc5e/loot_table
```

- [ ] **Step 3: Verify nothing 5e-shaped remains outside `test/`**

```bash
find kubejs/data/mc5e -type f | sort
```

Expected: only paths under `kubejs/data/mc5e/function/test/`. If anything else appears, move it too.

- [ ] **Step 4: Write `parked/README.md`**

```markdown
# parked/

The custom 5e layer, moved off the load path on 2026-08-20 so the pack boots at
pure mod defaults for the baseline and inventory pass. Nothing here is deleted —
`git log --follow` on any file still shows its full history.

Why moving and not commenting: KubeJS always loads `data/`, so a datapack cannot
be disabled in place. It has to leave the tree.

| Parked path | Original path |
|---|---|
| `parked/kubejs/data/mc5e/function/{ac,check,class,core,creation,dice,race}/` | `kubejs/data/mc5e/function/` |
| `parked/kubejs/data/mc5e/function/init.mcfunction` | `kubejs/data/mc5e/function/init.mcfunction` |
| `parked/kubejs/data/mc5e/loot_table/` | `kubejs/data/mc5e/loot_table/` |
| `parked/kubejs/data/mc5e/function/test/suite/*.mcfunction` | `kubejs/data/mc5e/function/test/suite/` |
| `parked/config/originpacks/mc5e/` | `config/originpacks/mc5e/` |
| `parked/config/puffish_skills/categories/fighter/` | `config/puffish_skills/categories/fighter/` |
| `parked/scripts/check_puffish_tree.py` | `scripts/check_puffish_tree.py` |

## What stayed behind, and why

`kubejs/data/mc5e/function/test/` — `assert_eq`, `begin`, `end`, `fail`,
`subject`, `subject_end`, `run_all` — is harness infrastructure with no 5e logic
in it. It stays so that the cumulative-assertion integrity check (`CLAUDE.md`
trap #2) keeps its meaning through the baseline, and so Phase 4 has somewhere to
write throwaway probes. It is exercised by `test/suite/harness.mcfunction`, which
tests the harness against itself.

The load tag was **retargeted**, not parked. It now points at `mc5e:test/init`,
which declares only `mc5e.test.pass`, `mc5e.test.fail` and `mc5e.harness`.
Parking it outright would leave those objectives undeclared, and an undeclared
objective makes `assert_eq` no-op silently — a green suite with zero assertions.

## Unparking

`git mv` the tree back, restore `load.json` to `{"values": ["mc5e:init"]}`,
restore `config/puffish_skills/config.json`'s `categories` array, and restore
`run_all.mcfunction`'s suite list from git history.
```

- [ ] **Step 5: Exclude `parked/` from the pack and from packwiz's index**

Append to `.packwizignore`:

```
# The custom 5e layer, parked during the baseline and inventory pass.
# See parked/README.md.
parked/
```

Append to `.gitignore`:

```
# KubeJS writes these itself on first boot; they are not part of the pack.
kubejs/config/
kubejs/exported/
```

And append the same two lines to `.packwizignore`, so generated KubeJS state never reaches a client:

```
kubejs/config/
kubejs/exported/
```

- [ ] **Step 6: Refresh the index and confirm the parked files left it**

```bash
packwiz refresh
grep -c "parked/" index.toml
```

Expected: `0`.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "chore: park the 5e resolution layer and Fighter loot table"
```

## Task 2: Retarget the load tag and add a harness-only init

**Files:**
- Create: `kubejs/data/mc5e/function/test/init.mcfunction`
- Modify: `kubejs/data/minecraft/tags/function/load.json`

- [ ] **Step 1: Write the harness init**

Create `kubejs/data/mc5e/function/test/init.mcfunction`:

```
# Harness objectives only. No 5e state is declared here — the 5e init is in
# parked/kubejs/data/mc5e/function/init.mcfunction.
#
# This file exists because CLAUDE.md trap #2 is that assert_eq silently no-ops
# against an undeclared objective: parking the 5e init without replacing these
# three declarations would produce a green suite with zero assertions, which is
# indistinguishable from a passing one.
#
# Objective names stay <= 16 characters.
scoreboard objectives add mc5e.test.pass dummy "mc5e tests passed"
scoreboard objectives add mc5e.test.fail dummy "mc5e tests failed"
scoreboard objectives add mc5e.harness dummy "harness self-test scratch"

tellraw @a {"text":"[mc5e] test harness loaded (5e layer parked)","color":"gray"}
```

- [ ] **Step 2: Retarget the load tag**

Replace the contents of `kubejs/data/minecraft/tags/function/load.json` with:

```json
{
  "values": ["mc5e:test/init"]
}
```

- [ ] **Step 3: Confirm nothing still references the parked init**

```bash
grep -rn "mc5e:init" kubejs/ config/ .github/ scripts/ || echo "no references — good"
```

Expected: `no references — good`.

- [ ] **Step 4: Commit**

```bash
git add kubejs/data/mc5e/function/test/init.mcfunction kubejs/data/minecraft/tags/function/load.json
git commit -m "feat: harness-only load init, retargeted load tag"
```

## Task 3: Replace the content suites with a harness self-test

The nine content suites test parked functions, so they must go. What replaces them has to be a real test of the harness, not a token assertion — otherwise the assertion floor it protects is meaningless.

**Files:**
- Move: `kubejs/data/mc5e/function/test/suite/*.mcfunction` → `parked/kubejs/data/mc5e/function/test/suite/`
- Create: `kubejs/data/mc5e/function/test/suite/harness.mcfunction`
- Modify: `kubejs/data/mc5e/function/test/run_all.mcfunction`

- [ ] **Step 1: Park the nine content suites**

```bash
mkdir -p parked/kubejs/data/mc5e/function/test/suite
git mv kubejs/data/mc5e/function/test/suite/ac.mcfunction       parked/kubejs/data/mc5e/function/test/suite/
git mv kubejs/data/mc5e/function/test/suite/creation.mcfunction parked/kubejs/data/mc5e/function/test/suite/
git mv kubejs/data/mc5e/function/test/suite/dice.mcfunction     parked/kubejs/data/mc5e/function/test/suite/
git mv kubejs/data/mc5e/function/test/suite/fighter.mcfunction  parked/kubejs/data/mc5e/function/test/suite/
git mv kubejs/data/mc5e/function/test/suite/mods.mcfunction     parked/kubejs/data/mc5e/function/test/suite/
git mv kubejs/data/mc5e/function/test/suite/prof.mcfunction     parked/kubejs/data/mc5e/function/test/suite/
git mv kubejs/data/mc5e/function/test/suite/race.mcfunction     parked/kubejs/data/mc5e/function/test/suite/
git mv kubejs/data/mc5e/function/test/suite/save.mcfunction     parked/kubejs/data/mc5e/function/test/suite/
git mv kubejs/data/mc5e/function/test/suite/skill.mcfunction    parked/kubejs/data/mc5e/function/test/suite/
```

- [ ] **Step 2: Write the self-test suite**

Create `kubejs/data/mc5e/function/test/suite/harness.mcfunction`:

```
# The harness testing itself. Five assertions, and the count matters: it is the
# floor that `mc.mjs test --min-assertions` enforces, which is the only defence
# against assertions vanishing silently (CLAUDE.md trap #2).

# --- 1. assert_eq matches an equal value, and increments pass by exactly 1 ---
scoreboard players set $h mc5e.harness 7
scoreboard players operation $psnap mc5e.harness = $test mc5e.test.pass
function mc5e:test/assert_eq {msg:"assert_eq matches an equal value",holder:"$h",obj:"mc5e.harness",val:"7"}
scoreboard players operation $pdelta mc5e.harness = $test mc5e.test.pass
scoreboard players operation $pdelta mc5e.harness -= $psnap mc5e.harness
function mc5e:test/assert_eq {msg:"a passing assert_eq increments mc5e.test.pass by exactly 1",holder:"$pdelta",obj:"mc5e.harness",val:"1"}

# --- 2. assert_eq fails on an unequal value ---
# This deliberately provokes a failure, so it snapshots mc5e.test.fail, measures
# the delta, and restores the snapshot before asserting. Without the restore the
# self-test would report itself red. A restore (not a reset to 0) so that a real
# failure earlier in the run survives.
scoreboard players operation $fsnap mc5e.harness = $test mc5e.test.fail
function mc5e:test/assert_eq {msg:"(deliberate failure - harness self-test, ignore)",holder:"$h",obj:"mc5e.harness",val:"8"}
scoreboard players operation $fdelta mc5e.harness = $test mc5e.test.fail
scoreboard players operation $fdelta mc5e.harness -= $fsnap mc5e.harness
scoreboard players operation $test mc5e.test.fail = $fsnap mc5e.harness
function mc5e:test/assert_eq {msg:"a failing assert_eq increments mc5e.test.fail by exactly 1",holder:"$fdelta",obj:"mc5e.harness",val:"1"}

# --- 3. The marker-entity subject lifecycle ---
# Counted by iteration rather than `execute store result ... if entity`, because
# a store whose condition fails is trap #9 territory: it looks like a 0 and it
# looks like a skipped write, and the two are indistinguishable afterwards.
function mc5e:test/subject
scoreboard players set $cnt mc5e.harness 0
execute as @e[tag=mc5e_test_t] run scoreboard players add $cnt mc5e.harness 1
function mc5e:test/assert_eq {msg:"test/subject leaves exactly one marker",holder:"$cnt",obj:"mc5e.harness",val:"1"}

function mc5e:test/subject_end
scoreboard players set $cnt mc5e.harness 0
execute as @e[tag=mc5e_test_t] run scoreboard players add $cnt mc5e.harness 1
function mc5e:test/assert_eq {msg:"test/subject_end removes the marker",holder:"$cnt",obj:"mc5e.harness",val:"0"}
```

Note: no line in this file begins with `$`. `assert_eq` itself is the macro function; its *callers* are ordinary lines. Prefixing any line here would throw `Macro without variables` at load time and the whole suite would vanish (trap #3).

- [ ] **Step 3: Point `run_all` at the self-test only**

Replace the contents of `kubejs/data/mc5e/function/test/run_all.mcfunction`:

```
# The nine content suites are parked with the layer they test — see
# parked/README.md. Restore them from git history when the layer unparks.
function mc5e:test/begin
function mc5e:test/suite/harness
function mc5e:test/end
```

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "test: park the content suites, add a harness self-test"
```

## Task 4: Park the Origins and Puffish content, deregister the category

**Files:**
- Move: `config/originpacks/mc5e/` → `parked/config/originpacks/mc5e/`
- Move: `config/puffish_skills/categories/fighter/` → `parked/config/puffish_skills/categories/fighter/`
- Move: `scripts/check_puffish_tree.py` → `parked/scripts/check_puffish_tree.py`
- Modify: `config/puffish_skills/config.json`

- [ ] **Step 1: Park the config content**

```bash
mkdir -p parked/config/originpacks parked/config/puffish_skills/categories parked/scripts
git mv config/originpacks/mc5e parked/config/originpacks/mc5e
git mv config/puffish_skills/categories/fighter parked/config/puffish_skills/categories/fighter
git mv scripts/check_puffish_tree.py parked/scripts/check_puffish_tree.py
```

`check_puffish_tree.py` is parked rather than deleted because Task 12 ports its rule to Node and needs the original to check the port against.

- [ ] **Step 2: Deregister the category**

Replace the contents of `config/puffish_skills/config.json`:

```json
{
	"version": 3,

	"show_warnings": true,

	"categories": []
}
```

- [ ] **Step 3: Verify `config/` now holds nothing of ours but the Puffish registration**

```bash
find config -type f | sort
```

Expected: exactly `config/puffish_skills/config.json`.

- [ ] **Step 4: Refresh and commit**

```bash
packwiz refresh
git add -A
git commit -m "chore: park the dwarf origin and fighter tree, deregister the category"
```
---

# Phase 1 — Node tooling

Goal: every operation the project needs runs from `node scripts/mc.mjs` on Windows, macOS and Linux, with no shell and no Python.

Unit tests use the runner built into Node 20 — `node --test scripts/test/` — so there is still no npm dependency. Modules that need a live server (`setup`, `start`, `mods`, `census`) are not unit-tested; Phase 2 is their test.

## Task 5: Scaffold the CLI and the path module

**Files:**
- Create: `scripts/mc.mjs`
- Create: `scripts/lib/paths.mjs`
- Test: `scripts/test/paths.test.mjs`

- [ ] **Step 1: Write the failing test**

Create `scripts/test/paths.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT, RUN_DIR, MODS_DIR, NEOFORGE_VERSION, MINECRAFT_VERSION, isWindows } from '../lib/paths.mjs';

test('REPO_ROOT is the directory holding pack.toml', () => {
  assert.ok(existsSync(join(REPO_ROOT, 'pack.toml')), `no pack.toml under ${REPO_ROOT}`);
});

test('RUN_DIR and MODS_DIR hang off REPO_ROOT', () => {
  assert.equal(RUN_DIR, join(REPO_ROOT, 'run'));
  assert.equal(MODS_DIR, join(REPO_ROOT, 'mods'));
});

test('pinned versions match pack.toml', async () => {
  const { readFile } = await import('node:fs/promises');
  const packToml = await readFile(join(REPO_ROOT, 'pack.toml'), 'utf8');
  assert.match(packToml, new RegExp(`neoforge = "${NEOFORGE_VERSION}"`));
  assert.match(packToml, new RegExp(`minecraft = "${MINECRAFT_VERSION}"`));
});

test('isWindows reflects the running platform', () => {
  assert.equal(isWindows, process.platform === 'win32');
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `node --test scripts/test/paths.test.mjs`
Expected: FAIL — `Cannot find module '../lib/paths.mjs'`.

- [ ] **Step 3: Write the module**

Create `scripts/lib/paths.mjs`:

```js
// Every path the tooling uses, derived once from this file's own location so
// nothing depends on the caller's working directory.
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));

export const REPO_ROOT = resolve(HERE, '..', '..');
export const SCRIPTS_DIR = join(REPO_ROOT, 'scripts');
export const RUN_DIR = join(REPO_ROOT, 'run');
export const MODS_DIR = join(REPO_ROOT, 'mods');
export const RUN_MODS_DIR = join(RUN_DIR, 'mods');
export const KUBEJS_DIR = join(REPO_ROOT, 'kubejs');
export const CONFIG_DIR = join(REPO_ROOT, 'config');
export const RUN_CONFIG_DIR = join(RUN_DIR, 'config');
export const CACHE_DIR = join(RUN_DIR, '.cache');
export const PID_FILE = join(RUN_DIR, 'server.pid');
export const LATEST_LOG = join(RUN_DIR, 'logs', 'latest.log');
export const LAUNCH_LOG = join(RUN_DIR, 'logs', 'launch.log');
export const DOCS_DIR = join(REPO_ROOT, 'docs');
export const REGISTER_JSON = join(DOCS_DIR, 'mods', 'register.json');
export const REGISTER_MD = join(DOCS_DIR, 'mods', 'register.md');

// Pinned. These must agree with pack.toml; scripts/test/paths.test.mjs enforces it.
export const MINECRAFT_VERSION = '1.21.1';
export const NEOFORGE_VERSION = '21.1.248';
export const LOADER = 'neoforge';

export const isWindows = process.platform === 'win32';

// Modrinth asks for a contact string in the User-Agent. Repo URL, no email.
export const USER_AGENT = 'mc5e-tooling/0.1 (github.com/techgardencode/mc5e)';

export const RCON_HOST = process.env.RCON_HOST ?? '127.0.0.1';
export const RCON_PORT = Number(process.env.RCON_PORT ?? 25575);
export const RCON_PASSWORD = process.env.RCON_PASSWORD ?? 'mc5e';
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test scripts/test/paths.test.mjs`
Expected: PASS, 4 tests.

- [ ] **Step 5: Write the CLI entry point**

Create `scripts/mc.mjs`:

```js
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

// Asking for help is not an error: it goes to stdout and exits 0, so `mc.mjs
// --help | less` works and CI can tell "help requested" from "bad command".
const wantsHelp = !name || name === '-h' || name === '--help';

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
```

- [ ] **Step 6: Verify the CLI runs and rejects unknown commands**

```bash
node scripts/mc.mjs --help; echo "exit=$?"
node scripts/mc.mjs nonsense; echo "exit=$?"
```

Expected: usage text both times. `exit=0` on the first, on **stdout** — an explicit
help request is not an error. `exit=2` on the second, on **stderr**.

- [ ] **Step 7: Commit**

```bash
git add scripts/mc.mjs scripts/lib/paths.mjs scripts/test/paths.test.mjs
git commit -m "feat: mc.mjs CLI skeleton and path module"
```

## Task 6: The `.pw.toml` parser

**Files:**
- Create: `scripts/lib/pwtoml.mjs`
- Test: `scripts/test/pwtoml.test.mjs`

- [ ] **Step 1: Write the failing test**

Create `scripts/test/pwtoml.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePwToml, readModEntries } from '../lib/pwtoml.mjs';
import { MODS_DIR } from '../lib/paths.mjs';

const SPELL_ENGINE = `name = "Spell Engine"
filename = "spell_engine-neoforge-1.9.15+1.21.1.jar"
side = "both"

[download]
url = "https://cdn.modrinth.com/data/XvoWJaA2/versions/TYYv9406/spell_engine.jar"
hash-format = "sha512"
hash = "6cdf75cf"

[update]
[update.modrinth]
mod-id = "XvoWJaA2"
version = "TYYv9406"
`;

test('parses top-level keys', () => {
  const doc = parsePwToml(SPELL_ENGINE);
  assert.equal(doc.name, 'Spell Engine');
  assert.equal(doc.filename, 'spell_engine-neoforge-1.9.15+1.21.1.jar');
  assert.equal(doc.side, 'both');
});

test('parses nested tables', () => {
  const doc = parsePwToml(SPELL_ENGINE);
  assert.equal(doc.download['hash-format'], 'sha512');
  assert.equal(doc.update.modrinth['mod-id'], 'XvoWJaA2');
  assert.equal(doc.update.modrinth.version, 'TYYv9406');
});

test('ignores blank lines and comments', () => {
  const doc = parsePwToml('# a comment\n\nname = "X"\n');
  assert.equal(doc.name, 'X');
  assert.equal(Object.keys(doc).length, 1);
});

test('coerces booleans and integers', () => {
  const doc = parsePwToml('optional = true\ncount = 12\n');
  assert.equal(doc.optional, true);
  assert.equal(doc.count, 12);
});

test('throws on an unparseable line rather than dropping it', () => {
  assert.throws(() => parsePwToml('this is not toml\n'), /cannot parse line/);
});

test('readModEntries reads every mod in the pack', async () => {
  const mods = await readModEntries(MODS_DIR);
  assert.ok(mods.length >= 50, `expected the full pack, got ${mods.length}`);
  for (const m of mods) {
    assert.ok(m.name, `${m.file} has no name`);
    assert.ok(m.filename, `${m.file} has no filename`);
    assert.ok(m.url, `${m.file} has no download url`);
    assert.ok(m.hash, `${m.file} has no hash`);
    assert.ok(['both', 'client', 'server'].includes(m.side), `${m.file} side=${m.side}`);
  }
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `node --test scripts/test/pwtoml.test.mjs`
Expected: FAIL — `Cannot find module '../lib/pwtoml.mjs'`.

- [ ] **Step 3: Write the module**

Create `scripts/lib/pwtoml.mjs`:

```js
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
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test scripts/test/pwtoml.test.mjs`
Expected: PASS, 6 tests. The last one confirms all 57 mods carry a direct URL and hash — the assumption §6.3 of the spec rests on.

- [ ] **Step 5: Commit**

```bash
git add scripts/lib/pwtoml.mjs scripts/test/pwtoml.test.mjs
git commit -m "feat: packwiz .pw.toml parser"
```

## Task 7: RCON

**Files:**
- Create: `scripts/lib/rcon.mjs`
- Test: `scripts/test/rcon.test.mjs`

- [ ] **Step 1: Write the failing test**

Framing is pure and gets real tests; the socket loop is proved by Phase 2.

Create `scripts/test/rcon.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodePacket, decodePackets, TYPE_COMMAND, TYPE_AUTH, TYPE_RESPONSE } from '../lib/rcon.mjs';

test('encodePacket frames length, id, type, body and two nulls', () => {
  const buf = encodePacket(7, TYPE_COMMAND, 'list');
  assert.equal(buf.length, 4 + 10 + 4);
  assert.equal(buf.readInt32LE(0), 14);        // length excludes its own field
  assert.equal(buf.readInt32LE(4), 7);
  assert.equal(buf.readInt32LE(8), TYPE_COMMAND);
  assert.equal(buf.toString('ascii', 12, 16), 'list');
  assert.equal(buf.readUInt8(16), 0);
  assert.equal(buf.readUInt8(17), 0);
});

test('encode then decode round-trips', () => {
  const { packets, rest } = decodePackets(encodePacket(3, TYPE_RESPONSE, 'hello world'));
  assert.equal(rest.length, 0);
  assert.deepEqual(packets, [{ id: 3, type: TYPE_RESPONSE, body: 'hello world' }]);
});

test('decodePackets splits several packets from one buffer', () => {
  const buf = Buffer.concat([
    encodePacket(1, TYPE_RESPONSE, 'first'),
    encodePacket(2, TYPE_RESPONSE, 'second'),
  ]);
  const { packets, rest } = decodePackets(buf);
  assert.equal(rest.length, 0);
  assert.deepEqual(packets.map(p => p.body), ['first', 'second']);
});

test('decodePackets keeps a partial trailing packet in rest', () => {
  const whole = encodePacket(1, TYPE_RESPONSE, 'complete');
  const buf = Buffer.concat([whole, encodePacket(2, TYPE_RESPONSE, 'truncated').subarray(0, 6)]);
  const { packets, rest } = decodePackets(buf);
  assert.equal(packets.length, 1);
  assert.equal(rest.length, 6);
});

test('decodePackets tolerates an empty body', () => {
  const { packets } = decodePackets(encodePacket(9, TYPE_RESPONSE, ''));
  assert.deepEqual(packets, [{ id: 9, type: TYPE_RESPONSE, body: '' }]);
});

test('auth and command types match the protocol constants', () => {
  assert.equal(TYPE_AUTH, 3);
  assert.equal(TYPE_COMMAND, 2);
  assert.equal(TYPE_RESPONSE, 0);
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `node --test scripts/test/rcon.test.mjs`
Expected: FAIL — `Cannot find module '../lib/rcon.mjs'`.

- [ ] **Step 3: Write the module**

Create `scripts/lib/rcon.mjs`:

```js
// Source RCON over a raw socket. Four int32 fields and two null terminators —
// small enough that a dependency would cost more than it saves.
import net from 'node:net';
import { RCON_HOST, RCON_PORT, RCON_PASSWORD } from './paths.mjs';

export const TYPE_RESPONSE = 0;
export const TYPE_COMMAND = 2;
export const TYPE_AUTH_RESPONSE = 2;
export const TYPE_AUTH = 3;

export function encodePacket(id, type, body) {
  const payload = Buffer.from(body, 'ascii');
  const buf = Buffer.alloc(14 + payload.length);
  buf.writeInt32LE(10 + payload.length, 0);
  buf.writeInt32LE(id, 4);
  buf.writeInt32LE(type, 8);
  payload.copy(buf, 12);
  buf.writeUInt8(0, 12 + payload.length);
  buf.writeUInt8(0, 13 + payload.length);
  return buf;
}

export function decodePackets(buffer) {
  const packets = [];
  let offset = 0;
  while (buffer.length - offset >= 4) {
    const length = buffer.readInt32LE(offset);
    if (length < 10 || buffer.length - offset - 4 < length) break;
    packets.push({
      id: buffer.readInt32LE(offset + 4),
      type: buffer.readInt32LE(offset + 8),
      body: buffer.toString('ascii', offset + 12, offset + 4 + length - 2),
    });
    offset += 4 + length;
  }
  return { packets, rest: buffer.subarray(offset) };
}

export class Rcon {
  constructor({ host = RCON_HOST, port = RCON_PORT, password = RCON_PASSWORD, timeoutMs = 30000 } = {}) {
    Object.assign(this, { host, port, password, timeoutMs });
    this.socket = null;
    this.nextId = 1;
    this.pending = new Map();   // id -> {resolve, reject, chunks}
    this.buffer = Buffer.alloc(0);
  }

  connect() {
    return new Promise((resolve, reject) => {
      const socket = net.createConnection({ host: this.host, port: this.port });
      socket.setTimeout(this.timeoutMs);
      socket.once('error', reject);
      socket.once('timeout', () => { socket.destroy(); reject(new Error('rcon: socket timed out')); });
      socket.once('connect', () => {
        socket.removeListener('error', reject);
        socket.on('error', err => this.#failAll(err));
        socket.on('data', chunk => this.#onData(chunk));
        this.socket = socket;
        this.#auth().then(resolve, reject);
      });
    });
  }

  async #auth() {
    const id = this.nextId++;
    const authed = new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, chunks: [], isAuth: true });
    });
    this.socket.write(encodePacket(id, TYPE_AUTH, this.password));
    return authed;
  }

  // Minecraft splits long responses across packets. Sending an empty follow-up
  // command gives us a sentinel: when its id comes back, the real response is
  // complete. Cheap, and correct whether or not the server actually split.
  send(command) {
    if (!this.socket) throw new Error('rcon: not connected');
    const id = this.nextId++;
    const sentinelId = this.nextId++;
    const done = new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, chunks: [] });
      this.pending.set(sentinelId, { resolve: () => {}, reject: () => {}, chunks: [], sentinelFor: id });
    });
    this.socket.write(encodePacket(id, TYPE_COMMAND, command));
    this.socket.write(encodePacket(sentinelId, TYPE_COMMAND, ''));
    return done;
  }

  #onData(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    const { packets, rest } = decodePackets(this.buffer);
    this.buffer = rest;

    for (const packet of packets) {
      if (packet.id === -1) { this.#failAll(new Error('rcon: authentication failed')); return; }

      const entry = this.pending.get(packet.id);
      if (!entry) continue;

      if (entry.isAuth) {
        this.pending.delete(packet.id);
        entry.resolve(this);
        continue;
      }

      if (entry.sentinelFor !== undefined) {
        const real = this.pending.get(entry.sentinelFor);
        this.pending.delete(packet.id);
        if (real) {
          this.pending.delete(entry.sentinelFor);
          real.resolve(real.chunks.join(''));
        }
        continue;
      }

      entry.chunks.push(packet.body);
    }
  }

  #failAll(err) {
    for (const [id, entry] of this.pending) { this.pending.delete(id); entry.reject(err); }
  }

  close() {
    this.socket?.end();
    this.socket = null;
  }
}

// One-shot helper for callers that do not want to manage a connection.
export async function rconSend(command, options) {
  const rcon = new Rcon(options);
  await rcon.connect();
  try { return await rcon.send(command); } finally { rcon.close(); }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test scripts/test/rcon.test.mjs`
Expected: PASS, 6 tests.

- [ ] **Step 5: Commit**

```bash
git add scripts/lib/rcon.mjs scripts/test/rcon.test.mjs
git commit -m "feat: RCON client over node:net"
```

## Task 8: Verified downloads

**Files:**
- Create: `scripts/lib/download.mjs`
- Test: `scripts/test/download.test.mjs`

- [ ] **Step 1: Write the failing test**

Create `scripts/test/download.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hashBuffer, verifyBuffer, writeVerified } from '../lib/download.mjs';

const HELLO = Buffer.from('hello');
// Fixed vectors for "hello" — if these ever disagree, the hashing is wrong,
// not the expectation.
const HELLO_SHA256 = '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824';

test('hashBuffer produces the known sha256 of "hello"', () => {
  assert.equal(hashBuffer(HELLO, 'sha256'), HELLO_SHA256);
});

test('hashBuffer supports sha512 and sha1', () => {
  assert.equal(hashBuffer(HELLO, 'sha512').length, 128);
  assert.equal(hashBuffer(HELLO, 'sha1').length, 40);
});

test('verifyBuffer accepts a matching hash, case-insensitively', () => {
  verifyBuffer(HELLO, { algorithm: 'sha256', expected: HELLO_SHA256.toUpperCase(), label: 'hello' });
});

test('verifyBuffer throws with the label on a mismatch', () => {
  assert.throws(
    () => verifyBuffer(HELLO, { algorithm: 'sha256', expected: 'deadbeef', label: 'thing.jar' }),
    /thing\.jar/,
  );
});

test('writeVerified writes the file only when the hash matches', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mc5e-'));
  const good = join(dir, 'good.bin');
  await writeVerified(good, HELLO, { algorithm: 'sha256', expected: HELLO_SHA256, label: 'good' });
  assert.deepEqual(await readFile(good), HELLO);

  const bad = join(dir, 'bad.bin');
  await assert.rejects(
    writeVerified(bad, HELLO, { algorithm: 'sha256', expected: 'deadbeef', label: 'bad' }),
  );
  await assert.rejects(readFile(bad), /ENOENT/);
});

test('writeVerified leaves no .part file behind on success', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mc5e-'));
  const dest = join(dir, 'x.bin');
  await writeVerified(dest, HELLO, { algorithm: 'sha256', expected: HELLO_SHA256, label: 'x' });
  const { readdir } = await import('node:fs/promises');
  assert.deepEqual(await readdir(dir), ['x.bin']);
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `node --test scripts/test/download.test.mjs`
Expected: FAIL — `Cannot find module '../lib/download.mjs'`.

- [ ] **Step 3: Write the module**

Create `scripts/lib/download.mjs`:

```js
// Fetch and hash-verify. Nothing lands at its final path until the hash checks
// out, so an interrupted download cannot leave a half-written jar that looks
// complete on the next run.
import { createHash } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { USER_AGENT } from './paths.mjs';

export function hashBuffer(buffer, algorithm) {
  return createHash(algorithm).update(buffer).digest('hex');
}

export function verifyBuffer(buffer, { algorithm, expected, label }) {
  const actual = hashBuffer(buffer, algorithm);
  if (actual.toLowerCase() !== String(expected).trim().toLowerCase()) {
    throw new Error(`${label}: ${algorithm} mismatch — expected ${expected}, got ${actual}`);
  }
  return actual;
}

export async function writeVerified(dest, buffer, verification) {
  verifyBuffer(buffer, verification);
  await mkdir(dirname(dest), { recursive: true });
  const part = `${dest}.part`;
  try {
    await writeFile(part, buffer);
    await rename(part, dest);
  } catch (err) {
    await rm(part, { force: true });
    throw err;
  }
}

export async function fetchBuffer(url, { headers = {}, retries = 3 } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': USER_AGENT, ...headers } });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      lastError = err;
      if (attempt < retries) await new Promise(r => setTimeout(r, 500 * attempt));
    }
  }
  throw new Error(`GET ${url} failed after ${retries} attempts: ${lastError.message}`);
}

export async function fetchJson(url, options) {
  return JSON.parse((await fetchBuffer(url, options)).toString('utf8'));
}

export async function downloadVerified(url, dest, verification) {
  await writeVerified(dest, await fetchBuffer(url), verification);
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test scripts/test/download.test.mjs`
Expected: PASS, 6 tests.

- [ ] **Step 5: Commit**

```bash
git add scripts/lib/download.mjs scripts/test/download.test.mjs
git commit -m "feat: hash-verified download helper"
```

## Task 9: Linking, copying, and `setup`

**Files:**
- Create: `scripts/lib/link.mjs`
- Create: `scripts/lib/setup.mjs`
- Test: `scripts/test/link.test.mjs`

- [ ] **Step 1: Write the failing test**

Create `scripts/test/link.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, lstat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { linkDir, copyInto, mergeProperties } from '../lib/link.mjs';

test('linkDir makes the target readable through the link path', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mc5e-'));
  const target = join(dir, 'target');
  await mkdir(target);
  await writeFile(join(target, 'marker.txt'), 'present');

  const link = join(dir, 'link');
  await linkDir(target, link);

  assert.equal(await readFile(join(link, 'marker.txt'), 'utf8'), 'present');
  assert.ok((await lstat(link)).isSymbolicLink());
});

test('linkDir is idempotent', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mc5e-'));
  const target = join(dir, 'target');
  await mkdir(target);
  const link = join(dir, 'link');
  await linkDir(target, link);
  await linkDir(target, link);
  assert.ok((await lstat(link)).isSymbolicLink());
});

test('copyInto copies files but does not delete extras at the destination', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mc5e-'));
  const src = join(dir, 'src', 'nested');
  await mkdir(src, { recursive: true });
  await writeFile(join(src, 'ours.json'), '{"ours":true}');

  const dest = join(dir, 'dest');
  await mkdir(dest, { recursive: true });
  await writeFile(join(dest, 'generated.json'), '{"theirs":true}');

  await copyInto(join(dir, 'src'), dest);

  assert.equal(await readFile(join(dest, 'nested', 'ours.json'), 'utf8'), '{"ours":true}');
  assert.equal(await readFile(join(dest, 'generated.json'), 'utf8'), '{"theirs":true}');
});

test('mergeProperties overwrites our keys and keeps everything else', () => {
  const existing = 'motd=old\nview-distance=10\nspawn-protection=16\n';
  const merged = mergeProperties(existing, { motd: 'mc5e', 'enable-rcon': 'true' });
  assert.match(merged, /^motd=mc5e$/m);
  assert.match(merged, /^view-distance=10$/m);
  assert.match(merged, /^spawn-protection=16$/m);
  assert.match(merged, /^enable-rcon=true$/m);
  assert.equal(merged.match(/^motd=/gm).length, 1);
});

test('mergeProperties preserves comment lines', () => {
  const merged = mergeProperties('#Minecraft server properties\nmotd=old\n', { motd: 'new' });
  assert.match(merged, /^#Minecraft server properties$/m);
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `node --test scripts/test/link.test.mjs`
Expected: FAIL — `Cannot find module '../lib/link.mjs'`.

- [ ] **Step 3: Write the module**

Create `scripts/lib/link.mjs`:

```js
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
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test scripts/test/link.test.mjs`
Expected: PASS, 5 tests. On Windows the `linkDir` tests confirm a junction is created without elevation — if they fail with `EPERM`, the junction fallback is wrong and must be fixed before continuing.

- [ ] **Step 5: Write the `setup` command**

Create `scripts/lib/setup.mjs`:

```js
// Bootstrap run/ from nothing. Idempotent: every step checks for its own
// output first, so re-running after a failure resumes rather than restarting.
import { spawn } from 'node:child_process';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fetchBuffer, writeVerified } from './download.mjs';
import { copyInto, linkDir, mergeProperties } from './link.mjs';
import {
  CACHE_DIR, CONFIG_DIR, KUBEJS_DIR, NEOFORGE_VERSION,
  RUN_CONFIG_DIR, RUN_DIR, RUN_MODS_DIR,
} from './paths.mjs';

const MAVEN = 'https://maven.neoforged.net/releases/net/neoforged/neoforge';
const INSTALLER_URL = `${MAVEN}/${NEOFORGE_VERSION}/neoforge-${NEOFORGE_VERSION}-installer.jar`;

// Server settings we own. Everything else is left at the server's own default.
//
// max-tick-time=-1 disables the watchdog. With seventy mods a single chunk-gen
// or datapack-reload tick can exceed the 60s default and the watchdog kills the
// server mid-boot — which reads as a crash and is not one.
const PROPERTIES = {
  'enable-rcon': 'true',
  'rcon.port': '25575',
  'rcon.password': 'mc5e',
  'broadcast-rcon-to-ops': 'true',
  'online-mode': 'false',
  'max-tick-time': '-1',
  'sync-chunk-writes': 'false',
  'view-distance': '6',
  'simulation-distance': '4',
  'level-seed': 'mc5e',
  'motd': 'mc5e baseline',
};

const exists = async p => { try { await access(p); return true; } catch { return false; } };

function execute(command, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: 'inherit', shell: false });
    child.on('error', reject);
    child.on('exit', code => code === 0 ? resolve() : reject(new Error(`${command} exited ${code}`)));
  });
}

async function installServer() {
  const installedMarker = join(RUN_DIR, 'libraries', 'net', 'neoforged', 'neoforge', NEOFORGE_VERSION);
  if (await exists(installedMarker)) {
    console.log(`setup: NeoForge ${NEOFORGE_VERSION} already installed`);
    return;
  }

  const installer = join(CACHE_DIR, `neoforge-${NEOFORGE_VERSION}-installer.jar`);
  if (!(await exists(installer))) {
    console.log(`setup: fetching NeoForge ${NEOFORGE_VERSION} installer`);
    // Maven publishes a .sha1 sidecar next to every artifact. Using it means the
    // hash is the publisher's, not one pasted into this repo by hand.
    const expected = (await fetchBuffer(`${INSTALLER_URL}.sha1`)).toString('utf8').trim().split(/\s+/)[0];
    const jar = await fetchBuffer(INSTALLER_URL);
    await writeVerified(installer, jar, { algorithm: 'sha1', expected, label: 'neoforge installer' });
  }

  console.log('setup: running --installServer (this takes a few minutes)');
  await execute('java', ['-jar', installer, '--installServer'], RUN_DIR);
}

export async function runSetup() {
  await mkdir(RUN_DIR, { recursive: true });
  await mkdir(CACHE_DIR, { recursive: true });
  await mkdir(RUN_MODS_DIR, { recursive: true });

  await installServer();

  await writeFile(join(RUN_DIR, 'eula.txt'), 'eula=true\n');

  // The installer writes this file with everything commented out. 6G is
  // comfortable for a ~70-mod server and leaves the machine room to run a
  // client instance beside it during the play pass.
  await writeFile(join(RUN_DIR, 'user_jvm_args.txt'), '# Managed by scripts/lib/setup.mjs\n-Xmx6G\n-Xms2G\n');

  const propsPath = join(RUN_DIR, 'server.properties');
  const existing = (await exists(propsPath)) ? await readFile(propsPath, 'utf8') : '';
  await writeFile(propsPath, mergeProperties(existing, PROPERTIES));

  // kubejs/ is linked because we edit it and /reload. config/ is copied because
  // linking it would let seventy mods write their generated defaults into the
  // tracked tree, where packwiz would index them and ship them to clients.
  await linkDir(KUBEJS_DIR, join(RUN_DIR, 'kubejs'));
  await copyInto(CONFIG_DIR, RUN_CONFIG_DIR);

  console.log('setup: run/ is ready — next: node scripts/mc.mjs mods');
  return 0;
}

export const run = runSetup;
```

- [ ] **Step 6: Bootstrap the server for real**

```bash
node scripts/mc.mjs setup
```

Expected: installer fetched and sha1-verified, `--installServer` runs to completion, then `setup: run/ is ready`. Confirm:

```bash
ls run/libraries/net/neoforged/neoforge/21.1.248/
ls run/kubejs/data/mc5e/function/test/
grep -E "enable-rcon|max-tick-time" run/server.properties
```

Expected: an args file (`unix_args.txt` and/or `win_args.txt`) in the first; the harness functions visible through the link in the second; `enable-rcon=true` and `max-tick-time=-1` in the third.

- [ ] **Step 7: Verify idempotency**

```bash
node scripts/mc.mjs setup
```

Expected: `setup: NeoForge 21.1.248 already installed`, no re-download, exit 0.

- [ ] **Step 8: Commit**

```bash
git add scripts/lib/link.mjs scripts/lib/setup.mjs scripts/test/link.test.mjs
git commit -m "feat: run/ bootstrap with junction-safe linking"
```

## Task 10: The `mods` command

**Files:**
- Create: `scripts/lib/mods.mjs`
- Test: `scripts/test/mods.test.mjs`

- [ ] **Step 1: Write the failing test**

Selection and pruning are pure functions and get tested; the downloading is proved by Phase 2.

Create `scripts/test/mods.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectForServer, planPrune } from '../lib/mods.mjs';

const ENTRIES = [
  { slug: 'spell-engine', filename: 'spell_engine.jar', side: 'both' },
  { slug: 'sodium', filename: 'sodium.jar', side: 'client' },
  { slug: 'spark', filename: 'spark.jar', side: 'server' },
];

test('selectForServer keeps both and server, drops client', () => {
  assert.deepEqual(selectForServer(ENTRIES).map(e => e.slug), ['spell-engine', 'spark']);
});

test('--only narrows to the named slugs', () => {
  assert.deepEqual(selectForServer(ENTRIES, ['spark']).map(e => e.slug), ['spark']);
});

test('--only naming a client mod still drops it', () => {
  assert.deepEqual(selectForServer(ENTRIES, ['sodium']), []);
});

test('--only naming an unknown slug throws rather than silently installing nothing', () => {
  assert.throws(() => selectForServer(ENTRIES, ['nope']), /nope/);
});

test('planPrune removes jars not in the wanted set and keeps the rest', () => {
  const onDisk = ['spell_engine.jar', 'spark.jar', 'stale-mod.jar', 'notes.txt'];
  assert.deepEqual(planPrune(onDisk, selectForServer(ENTRIES)), ['stale-mod.jar']);
});

test('planPrune leaves non-jar files alone', () => {
  assert.deepEqual(planPrune(['README.md'], []), []);
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `node --test scripts/test/mods.test.mjs`
Expected: FAIL — `Cannot find module '../lib/mods.mjs'`.

- [ ] **Step 3: Write the module**

Create `scripts/lib/mods.mjs`:

```js
// Resolve mods/*.pw.toml into run/mods/. Every entry in this pack carries a
// direct URL and a sha512, so this is exact and the Java packwiz-installer
// bootstrap is not needed. A CurseForge-sourced entry would have no URL; that
// case throws loudly rather than skipping the mod.
import { access, mkdir, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { downloadVerified } from './download.mjs';
import { readModEntries } from './pwtoml.mjs';
import { MODS_DIR, RUN_MODS_DIR } from './paths.mjs';

export function selectForServer(entries, only = null) {
  let pool = entries;

  if (only && only.length) {
    const wanted = new Set(only);
    const known = new Set(entries.map(e => e.slug));
    for (const slug of wanted) {
      if (!known.has(slug)) throw new Error(`mods: --only names an unknown mod: ${slug}`);
    }
    pool = entries.filter(e => wanted.has(e.slug));
  }

  return pool.filter(e => e.side !== 'client');
}

export function planPrune(filesOnDisk, wantedEntries) {
  const keep = new Set(wantedEntries.map(e => e.filename));
  return filesOnDisk.filter(f => f.endsWith('.jar') && !keep.has(f));
}

const exists = async p => { try { await access(p); return true; } catch { return false; } };

export async function run(argv) {
  const onlyIndex = argv.indexOf('--only');
  const only = onlyIndex === -1 ? null : (argv[onlyIndex + 1] ?? '').split(',').filter(Boolean);

  const entries = await readModEntries(MODS_DIR);
  const wanted = selectForServer(entries, only);
  await mkdir(RUN_MODS_DIR, { recursive: true });

  let downloaded = 0;
  let skipped = 0;

  for (const entry of wanted) {
    if (!entry.url) {
      throw new Error(
        `mods: ${entry.file} has no [download] url — CurseForge-sourced entries need a manual jar drop into run/mods/`,
      );
    }
    const dest = join(RUN_MODS_DIR, entry.filename);
    if (await exists(dest)) { skipped++; continue; }

    process.stdout.write(`mods: ${entry.name} -> ${entry.filename}\n`);
    await downloadVerified(entry.url, dest, {
      algorithm: entry.hashFormat,
      expected: entry.hash,
      label: entry.name,
    });
    downloaded++;
  }

  const stale = planPrune(await readdir(RUN_MODS_DIR), wanted);
  for (const file of stale) {
    process.stdout.write(`mods: pruning ${file}\n`);
    await rm(join(RUN_MODS_DIR, file));
  }

  console.log(
    `mods: ${wanted.length} server-side (${downloaded} downloaded, ${skipped} already present), ` +
    `${stale.length} pruned, ${entries.filter(e => e.side === 'client').length} client-only skipped`,
  );
  return 0;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test scripts/test/mods.test.mjs`
Expected: PASS, 6 tests.

- [ ] **Step 5: Resolve the real mod list**

```bash
node scripts/mc.mjs mods
ls run/mods/*.jar | wc -l
```

Expected: every server-side mod downloaded and hash-verified, and a count matching the summary line. Any hash mismatch is a hard stop — investigate before continuing, do not delete and retry blindly.

- [ ] **Step 6: Verify `--only` bisects**

```bash
node scripts/mc.mjs mods --only kubejs,architectury-api
ls run/mods/
```

Expected: only those jars remain; everything else is pruned. Then restore the full set:

```bash
node scripts/mc.mjs mods
```

- [ ] **Step 7: Commit**

```bash
git add scripts/lib/mods.mjs scripts/test/mods.test.mjs
git commit -m "feat: mod resolution with hash verification and --only bisect"
```
## Task 11: `start`, `stop`, `status`, `cmd`

The bash version hunted for the java process with `pgrep -f` because `run.sh` forks. Spawning java directly removes that entirely — the child PID *is* the server.

**Files:**
- Create: `scripts/lib/server.mjs`
- Test: `scripts/test/server.test.mjs`

- [ ] **Step 1: Write the failing test**

Create `scripts/test/server.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { argsFileName, buildJavaArgs, parseJvmArgs } from '../lib/server.mjs';

test('argsFileName picks the platform args file', () => {
  assert.equal(argsFileName('win32'), 'win_args.txt');
  assert.equal(argsFileName('linux'), 'unix_args.txt');
  assert.equal(argsFileName('darwin'), 'unix_args.txt');
});

test('parseJvmArgs drops comments and blank lines', () => {
  const text = '# Xmx and Xms set the maximum and minimum RAM\n\n-Xmx4G\n-Xms2G\n';
  assert.deepEqual(parseJvmArgs(text), ['-Xmx4G', '-Xms2G']);
});

test('parseJvmArgs falls back to a default heap when the file is all comments', () => {
  assert.deepEqual(parseJvmArgs('# nothing here\n'), ['-Xmx6G']);
});

test('buildJavaArgs reproduces what run.sh would have invoked', () => {
  const args = buildJavaArgs(['-Xmx4G'], 'libraries/net/neoforged/neoforge/21.1.248/unix_args.txt');
  assert.deepEqual(args, [
    '-Xmx4G',
    '@libraries/net/neoforged/neoforge/21.1.248/unix_args.txt',
    'nogui',
  ]);
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `node --test scripts/test/server.test.mjs`
Expected: FAIL — `Cannot find module '../lib/server.mjs'`.

- [ ] **Step 3: Write the module**

Create `scripts/lib/server.mjs`:

```js
// Process control for the headless test server.
//
// run.sh/run.bat is not invoked. It forks java as its last statement without
// exec, so the shell's pid is not the server's — which is why the bash version
// had to hunt for the real process with pgrep. Spawning java with the same two
// @argfiles run.sh uses makes the child pid the server pid, and works
// identically on Windows.
import { spawn } from 'node:child_process';
import { open, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Rcon, rconSend } from './rcon.mjs';
import {
  LATEST_LOG, LAUNCH_LOG, NEOFORGE_VERSION, PID_FILE,
  RUN_DIR, CONFIG_DIR, RUN_CONFIG_DIR,
} from './paths.mjs';
import { copyInto } from './link.mjs';

const START_TIMEOUT_MS = Number(process.env.START_TIMEOUT ?? 600) * 1000;

export function argsFileName(platform) {
  return platform === 'win32' ? 'win_args.txt' : 'unix_args.txt';
}

export function parseJvmArgs(text) {
  const args = text.split(/\r?\n/).map(l => l.trim()).filter(l => l !== '' && !l.startsWith('#'));
  return args.length ? args : ['-Xmx6G'];
}

export function buildJavaArgs(jvmArgs, argsPath) {
  return [...jvmArgs, `@${argsPath}`, 'nogui'];
}

async function readPid() {
  try { return Number((await readFile(PID_FILE, 'utf8')).trim()); } catch { return null; }
}

function isAlive(pid) {
  if (!pid) return false;
  try { process.kill(pid, 0); return true; } catch { return false; }
}

async function rconReady() {
  try { await rconSend('list'); return true; } catch { return false; }
}

async function tailLog(path, lines) {
  try {
    const text = await readFile(path, 'utf8');
    return text.split(/\r?\n/).slice(-lines).join('\n');
  } catch { return '(no log)'; }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function runStart() {
  const existing = await readPid();
  if (isAlive(existing)) {
    console.error(`start: already running (pid ${existing})`);
    return 1;
  }

  // Re-deliver our tracked configs on every start, so an edit in config/ takes
  // effect without a full re-setup. Mod-generated files in run/config/ are left
  // untouched — copyInto never deletes.
  await copyInto(CONFIG_DIR, RUN_CONFIG_DIR);

  await mkdir(join(RUN_DIR, 'logs'), { recursive: true });
  const argsPath = join('libraries', 'net', 'neoforged', 'neoforge', NEOFORGE_VERSION, argsFileName(process.platform))
    .replace(/\\/g, '/');

  let jvmArgs = ['-Xmx6G'];
  try { jvmArgs = parseJvmArgs(await readFile(join(RUN_DIR, 'user_jvm_args.txt'), 'utf8')); } catch {}

  const launchLog = await open(LAUNCH_LOG, 'w');
  const child = spawn('java', buildJavaArgs(jvmArgs, argsPath), {
    cwd: RUN_DIR,
    detached: true,
    stdio: ['ignore', launchLog.fd, launchLog.fd],
  });
  child.unref();
  await writeFile(PID_FILE, String(child.pid));

  console.error(`start: pid ${child.pid}, waiting for RCON (up to ${START_TIMEOUT_MS / 1000}s)`);

  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (!isAlive(child.pid)) {
      console.error('start: the server process died during startup');
      console.error('----- latest.log -----\n' + await tailLog(LATEST_LOG, 80));
      console.error('----- launch.log -----\n' + await tailLog(LAUNCH_LOG, 40));
      await rm(PID_FILE, { force: true });
      await launchLog.close();
      return 1;
    }
    if (await rconReady()) {
      await launchLog.close();
      console.error(`start: up (pid ${child.pid})`);
      return 0;
    }
    await sleep(2000);
  }

  console.error(`start: RCON never answered within ${START_TIMEOUT_MS / 1000}s`);
  console.error('----- latest.log -----\n' + await tailLog(LATEST_LOG, 80));
  await launchLog.close();
  return 1;
}

export async function runStop() {
  const pid = await readPid();
  if (!isAlive(pid)) {
    await rm(PID_FILE, { force: true });
    console.error('stop: not running');
    return 0;
  }

  try { await rconSend('stop'); } catch { /* already going down, or RCON never came up */ }

  const deadline = Date.now() + 120000;
  while (Date.now() < deadline && isAlive(pid)) await sleep(1000);

  if (isAlive(pid)) {
    console.error(`stop: did not exit cleanly, terminating pid ${pid}`);
    try { process.kill(pid); } catch {}
    await sleep(3000);
    try { process.kill(pid, 'SIGKILL'); } catch {}
  }

  await rm(PID_FILE, { force: true });
  console.error('stop: stopped');
  return 0;
}

export async function runStatus() {
  const pid = await readPid();
  if (!isAlive(pid)) { console.log('status: down'); return 1; }
  const rcon = await rconReady();
  console.log(`status: up (pid ${pid}), rcon ${rcon ? 'answering' : 'not answering'}`);
  return rcon ? 0 : 1;
}

export async function runCmd(argv) {
  if (!argv.length) { console.error('usage: node scripts/mc.mjs cmd "<command>"'); return 2; }
  const response = await rconSend(argv.join(' '));
  process.stdout.write(response.endsWith('\n') ? response : `${response}\n`);
  return 0;
}

export { Rcon };
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test scripts/test/server.test.mjs`
Expected: PASS, 4 tests.

- [ ] **Step 5: Commit — do not boot yet**

The first boot is Task 16, deliberately, so that a failure has one cause rather than two.

```bash
git add scripts/lib/server.mjs scripts/test/server.test.mjs
git commit -m "feat: server start/stop/status/cmd without a shell"
```

## Task 12: `lint` — the Puffish stub-node check in Node

**Files:**
- Create: `scripts/lib/lint.mjs`
- Test: `scripts/test/lint.test.mjs`

The rule, unchanged from the Python: every Puffish skill definition must have a non-empty `rewards` array, or say `not yet implemented` in its description. A node with neither renders correctly and does nothing when clicked, and the in-game suite structurally cannot see it — no vanilla command reads a datapack's own JSON as data.

- [ ] **Step 1: Write the failing test**

Create `scripts/test/lint.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkDefinitions } from '../lib/lint.mjs';

test('a definition with rewards passes', () => {
  const failures = checkDefinitions('fighter', {
    surge: { rewards: [{ type: 'puffish_skills:command' }] },
  });
  assert.deepEqual(failures, []);
});

test('a definition with no rewards and no marker fails', () => {
  const failures = checkDefinitions('fighter', { stub: { description: 'Action Surge' } });
  assert.equal(failures.length, 1);
  assert.match(failures[0], /fighter\/stub/);
});

test('an empty rewards array is treated as no rewards', () => {
  assert.equal(checkDefinitions('fighter', { stub: { rewards: [] } }).length, 1);
});

test('the stub marker excuses an empty rewards array', () => {
  const failures = checkDefinitions('fighter', {
    stub: { rewards: [], description: 'Second Wind - not yet implemented' },
  });
  assert.deepEqual(failures, []);
});

test('the stub marker is matched case-insensitively', () => {
  assert.deepEqual(
    checkDefinitions('fighter', { stub: { description: 'NOT YET IMPLEMENTED' } }),
    [],
  );
});

test('a translatable description object is read through its text field', () => {
  assert.deepEqual(
    checkDefinitions('fighter', { stub: { description: { text: 'not yet implemented' } } }),
    [],
  );
});

test('several bad definitions all report', () => {
  assert.equal(checkDefinitions('f', { a: {}, b: {}, c: { rewards: [1] } }).length, 2);
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `node --test scripts/test/lint.test.mjs`
Expected: FAIL — `Cannot find module '../lib/lint.mjs'`.

- [ ] **Step 3: Write the module**

Create `scripts/lib/lint.mjs`:

```js
// Port of the parked scripts/check_puffish_tree.py.
//
// It closes a blind spot the in-game harness structurally cannot reach: the
// suite calls the .mcfunction a tree node's reward points at, directly, and
// never touches the tree's own JSON. A definition with an empty rewards array
// therefore passes every assertion while doing nothing when a player clicks it.
// That exact bug shipped once. No vanilla command reads datapack JSON as data
// (/data get only targets entities, blocks and storage), so this cannot be an
// in-game assertion and runs as a repo-local check instead.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { REPO_ROOT } from './paths.mjs';

const STUB_MARKER = 'not yet implemented';

export function checkDefinitions(categoryName, definitions) {
  const failures = [];
  for (const [skillId, definition] of Object.entries(definitions)) {
    const rewards = definition.rewards ?? [];
    const raw = definition.description ?? '';
    const description = typeof raw === 'object' ? (raw.text ?? '') : String(raw);
    const marked = description.toLowerCase().includes(STUB_MARKER);
    if (rewards.length === 0 && !marked) {
      failures.push(
        `${categoryName}/${skillId}: no rewards and the description does not say ` +
        `"${STUB_MARKER}" — this node silently does nothing when unlocked`,
      );
    }
  }
  return failures;
}

// The category list comes from Puffish's own config, not from the directory
// listing: a category directory that is not registered there is invisible to
// Puffish too, so linting it would report on something the game never loads.
export async function discoverCategories(repoRoot = REPO_ROOT) {
  const configPath = join(repoRoot, 'config', 'puffish_skills', 'config.json');
  const config = JSON.parse(await readFile(configPath, 'utf8'));
  return (config.categories ?? []).map(name => ({
    name,
    dir: join(repoRoot, 'config', 'puffish_skills', 'categories', name),
  }));
}

export async function runLint(repoRoot = REPO_ROOT) {
  const categories = await discoverCategories(repoRoot);

  if (categories.length === 0) {
    console.log('lint: no Puffish categories registered — nothing to check');
    return 0;
  }

  let checked = 0;
  const failures = [];
  for (const category of categories) {
    const definitions = JSON.parse(await readFile(join(category.dir, 'definitions.json'), 'utf8'));
    checked += Object.keys(definitions).length;
    failures.push(...checkDefinitions(category.name, definitions));
  }

  if (failures.length) {
    console.error('lint: FAIL');
    for (const failure of failures) console.error(`  ${failure}`);
    return 1;
  }

  console.log(`lint: OK — ${checked} definition(s) across ${categories.length} categor(ies)`);
  return 0;
}

export const run = () => runLint();
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test scripts/test/lint.test.mjs`
Expected: PASS, 7 tests.

- [ ] **Step 5: Verify the no-categories path is a clean pass, not a silent skip**

```bash
node scripts/mc.mjs lint; echo "exit=$?"
```

Expected: `lint: no Puffish categories registered — nothing to check` and `exit=0`. This is the correct state for the parked baseline; the message exists so an empty pass never looks like a real one.

- [ ] **Step 6: Check the port against the original on the parked tree**

```bash
node -e "import('./scripts/lib/lint.mjs').then(async m => { const fs = await import('node:fs/promises'); const d = JSON.parse(await fs.readFile('parked/config/puffish_skills/categories/fighter/definitions.json','utf8')); console.log(m.checkDefinitions('fighter', d)); })"
python parked/scripts/check_puffish_tree.py parked/config/puffish_skills/categories/fighter
```

Expected: both report the same verdict on the same file. If Python is unavailable, compare the Node output against the assertion that the parked fighter tree passed CI before it was parked — it did, so an empty array is the expected result.

- [ ] **Step 7: Commit**

```bash
git add scripts/lib/lint.mjs scripts/test/lint.test.mjs
git commit -m "feat: Puffish stub-node lint in Node, replacing the Python"
```

## Task 13: `test` — reload, run the suite, enforce the assertion floor

**Files:**
- Create: `scripts/lib/test.mjs`
- Test: `scripts/test/test-cmd.test.mjs`

The floor is the point of this task. `CLAUDE.md` trap #2 is that `assert_eq` no-ops against an unknown objective, so a suite whose objectives failed to declare reports `0 passed, 0 failed` and exits green. Reading the scoreboards is necessary but not sufficient; the total has to be checked too.

- [ ] **Step 1: Write the failing test**

Create `scripts/test/test-cmd.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScore, evaluate, MIN_ASSERTIONS } from '../lib/test.mjs';

test('parseScore reads the count out of a scoreboard get response', () => {
  assert.equal(parseScore('[$test] has 5 [mc5e tests passed]'), 5);
  assert.equal(parseScore('$test has 0 [mc5e tests failed]'), 0);
});

test('parseScore returns null when the objective does not exist', () => {
  assert.equal(parseScore("Can't get value of mc5e.test.pass for $test; none is set"), null);
});

test('parseScore returns null on an empty response', () => {
  assert.equal(parseScore(''), null);
});

test('evaluate passes on failures=0 and enough assertions', () => {
  const result = evaluate({ passed: 5, failed: 0, minAssertions: 5, lintOk: true });
  assert.equal(result.code, 0);
});

test('evaluate fails when any assertion failed', () => {
  const result = evaluate({ passed: 4, failed: 1, minAssertions: 5, lintOk: true });
  assert.equal(result.code, 1);
  assert.match(result.reason, /1 assertion/);
});

test('evaluate fails a green run whose assertion total is below the floor', () => {
  const result = evaluate({ passed: 2, failed: 0, minAssertions: 5, lintOk: true });
  assert.equal(result.code, 1);
  assert.match(result.reason, /assertions vanished|below the floor/i);
});

test('evaluate fails the 0/0 case that an undeclared objective produces', () => {
  const result = evaluate({ passed: 0, failed: 0, minAssertions: 5, lintOk: true });
  assert.equal(result.code, 1);
});

test('evaluate fails when the lint failed even if the suite was green', () => {
  const result = evaluate({ passed: 5, failed: 0, minAssertions: 5, lintOk: false });
  assert.equal(result.code, 1);
  assert.match(result.reason, /lint/);
});

test('the floor matches the harness self-test assertion count', () => {
  assert.equal(MIN_ASSERTIONS, 5);
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `node --test scripts/test/test-cmd.test.mjs`
Expected: FAIL — `Cannot find module '../lib/test.mjs'`.

- [ ] **Step 3: Write the module**

Create `scripts/lib/test.mjs`:

```js
// Lint, reload, run the suite, and judge the result.
//
// The scoreboards are the authoritative signal, not the chat output: the suite
// reports through `tellraw @a`, and on a headless server with no players that
// goes nowhere. The assertion floor is the second half of the signal — see
// evaluate().
import { Rcon } from './rcon.mjs';
import { runLint } from './lint.mjs';

// The harness self-test makes exactly five assertions (see
// kubejs/data/mc5e/function/test/suite/harness.mcfunction). Raise this in step
// with the suite; never lower it to make a red run green.
export const MIN_ASSERTIONS = 5;

export function parseScore(response) {
  const match = /\bhas\s+(-?\d+)\b/.exec(response ?? '');
  return match ? Number(match[1]) : null;
}

export function evaluate({ passed, failed, minAssertions, lintOk }) {
  const total = passed + failed;

  if (!lintOk) return { code: 1, reason: 'lint failed' };
  if (failed > 0) return { code: 1, reason: `${failed} assertion(s) failed` };
  if (total < minAssertions) {
    return {
      code: 1,
      reason:
        `only ${total} assertion(s) ran, below the floor of ${minAssertions} — ` +
        `assertions vanished. An undeclared objective makes assert_eq no-op silently, ` +
        `and a macro line without $(...) stops its whole function loading`,
    };
  }
  return { code: 0, reason: `${passed} passed, ${failed} failed` };
}

export async function run(argv = []) {
  const floorIndex = argv.indexOf('--min-assertions');
  const minAssertions = floorIndex === -1 ? MIN_ASSERTIONS : Number(argv[floorIndex + 1]);

  console.log('--- lint ---');
  const lintOk = (await runLint()) === 0;

  const rcon = new Rcon();
  await rcon.connect();
  try {
    console.log('--- reload ---');
    console.log(await rcon.send('reload'));

    console.log('--- function mc5e:test/run_all ---');
    await rcon.send('function mc5e:test/run_all');

    const passed = parseScore(await rcon.send('scoreboard players get $test mc5e.test.pass'));
    const failed = parseScore(await rcon.send('scoreboard players get $test mc5e.test.fail'));

    if (passed === null || failed === null) {
      console.error(
        'mc5e: could not read the test scoreboards — the objectives may not be declared, ' +
        'which is exactly the state that makes assert_eq no-op silently',
      );
      return 1;
    }

    const verdict = evaluate({ passed, failed, minAssertions, lintOk });
    console.log(`mc5e: ${passed} passed, ${failed} failed`);
    if (verdict.code !== 0) console.error(`mc5e: FAIL — ${verdict.reason}`);
    return verdict.code;
  } finally {
    rcon.close();
  }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test scripts/test/test-cmd.test.mjs`
Expected: PASS, 9 tests.

- [ ] **Step 5: Commit**

```bash
git add scripts/lib/test.mjs scripts/test/test-cmd.test.mjs
git commit -m "feat: test command with an assertion floor"
```

## Task 14: `client` — export and Prism instructions

**Files:**
- Create: `scripts/lib/client.mjs`

Only a `.mrpack` export is scripted. The Prism side is printed rather than automated because the mod list changes repeatedly through Phases 3 and 4, and a `packwiz-installer` instance re-resolves on every launch while an imported `.mrpack` is a snapshot.

- [ ] **Step 1: Write the module**

Create `scripts/lib/client.mjs`:

```js
// Export the pack and explain how to point a client at it.
import { spawn } from 'node:child_process';
import { readdir, rm } from 'node:fs/promises';
import { REPO_ROOT } from './paths.mjs';

const BOOTSTRAP =
  'https://github.com/packwiz/packwiz-installer-bootstrap/releases/download/v0.0.3/packwiz-installer-bootstrap.jar';

function runPackwiz(args) {
  return new Promise((resolve, reject) => {
    const child = spawn('packwiz', args, { cwd: REPO_ROOT, stdio: 'inherit', shell: false });
    child.on('error', err => reject(new Error(
      `packwiz not found on PATH (${err.code}) — install it with: go install github.com/packwiz/packwiz@latest`,
    )));
    child.on('exit', code => code === 0 ? resolve() : reject(new Error(`packwiz exited ${code}`)));
  });
}

export async function run() {
  for (const file of (await readdir(REPO_ROOT)).filter(f => f.endsWith('.mrpack'))) {
    await rm(file, { force: true });
  }

  await runPackwiz(['refresh']);
  await runPackwiz(['mr', 'export']);

  const exported = (await readdir(REPO_ROOT)).filter(f => f.endsWith('.mrpack'));
  console.log(`\nclient: exported ${exported.join(', ')}\n`);
  console.log(`Live instance (preferred while the mod list is still moving):

  1. In this repo:            packwiz serve
  2. In Prism, create a 1.21.1 / NeoForge 21.1.248 instance.
  3. Edit > Settings > Custom commands > Pre-launch command:

       "$INST_JAVA" -jar packwiz-installer-bootstrap.jar http://localhost:8080/pack.toml

  4. Drop packwiz-installer-bootstrap.jar into the instance's .minecraft folder:
       ${BOOTSTRAP}
  5. Settings > Java > Maximum memory: 6144 MiB. The headless server holds 6G
     of its own while you play, so both are live on the same machine.

  The instance re-resolves the mod list on every launch, so Phase 3 and 4
  changes arrive without re-importing anything.

Snapshot instance (for handing the pack to someone else):

  Prism > Add Instance > Import from zip > select the .mrpack above.
`);
  return 0;
}
```

- [ ] **Step 2: Verify the export works**

```bash
node scripts/mc.mjs client
ls *.mrpack
```

Expected: an `.mrpack` is produced and the instructions print. `*.mrpack` is already gitignored.

- [ ] **Step 3: Commit**

```bash
git add scripts/lib/client.mjs
git commit -m "feat: client export and Prism setup instructions"
```

## Task 15: Retire the bash and Python tooling, move CI to Node

**Files:**
- Delete: `scripts/mc.sh`, `scripts/rcon.py`
- Modify: `.github/workflows/packwiz.yml`, `CLAUDE.md`, `docs/testing.md`

`check_puffish_tree.py` is already in `parked/`; the other two have no successor state worth keeping.

- [ ] **Step 1: Confirm the whole Node suite is green before deleting anything**

```bash
node --test scripts/test/
```

Expected: PASS across every test file. Do not proceed on a red suite.

- [ ] **Step 2: Delete the superseded scripts**

```bash
git rm scripts/mc.sh scripts/rcon.py
```

- [ ] **Step 3: Rewrite the CI workflow**

Replace `.github/workflows/packwiz.yml` with:

```yaml
name: Validate pack

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: "20"

      - uses: actions/setup-go@v5
        with:
          go-version: "1.22"

      - name: Install packwiz
        run: go install github.com/packwiz/packwiz@latest

      - name: Unit tests
        run: node --test scripts/test/

      - name: Verify index is current
        run: |
          packwiz refresh
          git diff --exit-code index.toml \
            || (echo "::error::index.toml is stale — run 'packwiz refresh' and commit" && exit 1)

      - name: Lint Puffish Skills trees for silent stub nodes
        run: node scripts/mc.mjs lint

      - name: Export Modrinth pack
        run: packwiz mr export

      - uses: actions/upload-artifact@v4
        with:
          name: mc5e-mrpack
          path: "*.mrpack"
```

The `audit` step is added in Task 27, once `audit` and the register exist. Adding it now would fail every build in between.

- [ ] **Step 4: Update the testing section of `CLAUDE.md`**

Replace the fenced command block under `## Testing` with:

```
node scripts/mc.mjs setup      # bootstrap run/ (once, idempotent)
node scripts/mc.mjs mods       # resolve mods/*.pw.toml into run/mods/
node scripts/mc.mjs start      # boot headless server, wait for RCON
node scripts/mc.mjs test       # lint + reload + suite; exits non-zero on failure
node scripts/mc.mjs cmd "<cmd>"  # one command, NO leading slash
node scripts/mc.mjs stop
node --test scripts/test/      # unit tests for the tooling itself
```

Replace the sentence `` `kubejs/` is symlinked into the server, so edits apply on `/reload`. `` with:

```
`kubejs/` is linked into the server — a junction on Windows, a symlink elsewhere —
so edits apply on `/reload`. `config/` is **copied** into `run/config/` on every
`start` instead, so the seventy-odd mods writing their generated defaults cannot
pollute the tracked tree or ship to clients through `index.toml`.
```

Add a tenth trap to the `## Traps that have already cost time` list:

```
10. **A green suite with a low assertion total is a failure, not a pass.** `mc.mjs
    test` enforces a floor (`MIN_ASSERTIONS` in `scripts/lib/test.mjs`) for
    exactly this reason. Raise the floor when you add assertions; never lower it
    to make a run green.
```

- [ ] **Step 5: Update `docs/testing.md`**

```bash
grep -n "mc\.sh\|rcon\.py\|check_puffish_tree\|python3" docs/testing.md
```

Rewrite every hit to the `node scripts/mc.mjs ...` equivalent from Step 4, and add a short section recording that the content suites are parked, that `run_all` currently runs only `test/suite/harness`, and that the assertion floor is 5.

- [ ] **Step 6: Confirm nothing still references the deleted scripts**

```bash
grep -rn "mc\.sh\|scripts/rcon\.py\|check_puffish_tree" --include="*.md" --include="*.yml" --include="*.mjs" . | grep -v "^./parked/" | grep -v "docs/superpowers/"
```

Expected: no output. Hits under `parked/` and in historical specs and plans are fine and should be left alone.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "chore: retire the bash and Python tooling, move CI to Node"
```

---

# Phase 2 — Baseline boot

Goal: a known-good bisect point. The existing 57 mods, unchanged, proving the new toolchain before anything is added to the pack.

This ordering is deliberate. Rewriting the harness immediately before it must prove a changed pack would make any failure ambiguous — two suspects, no way to separate them. Phase 2 costs one extra boot and buys the difference between debugging fifteen new variables and debugging seventy.

## Task 16: Boot the unchanged pack and triage the log

**Files:**
- Create: `docs/inventory/2026-08-20-baseline-boot.md`

- [ ] **Step 1: Start from a clean run directory**

```bash
node scripts/mc.mjs stop || true
rm -rf run/world run/logs
node scripts/mc.mjs mods
node scripts/mc.mjs start; echo "exit=$?"
```

Expected: `start: up (pid N)` and `exit=0`. First boot generates a world and may take several minutes; the 600-second default timeout accommodates it.

If it fails, bisect — this is the moment the `--only` flag was built for:

```bash
node scripts/mc.mjs mods --only kubejs,architectury-api,rhino
node scripts/mc.mjs start
```

then widen by halves. Record what the bisect found in the boot document regardless of the outcome.

- [ ] **Step 2: Confirm RCON and the server's own view of itself**

```bash
node scripts/mc.mjs status
node scripts/mc.mjs cmd "list"
node scripts/mc.mjs cmd "datapack list"
```

Expected: `status: up ... rcon answering`; `There are 0 of a max of 20 players online`; a datapack list including the KubeJS-supplied `mc5e` data.

`list` first is not ceremony — trap #1 is that `execute as <offline player>` matches nothing and returns empty output with no error, indistinguishable from a missing function. Knowing who is online is what tells the two apart.

- [ ] **Step 3: Collect every WARN and ERROR from the cold start**

```bash
grep -nE "\[[^]]*/(WARN|ERROR)\]" run/logs/latest.log | sed 's/^/  /' > /tmp/mc5e-boot-lines.txt
wc -l < /tmp/mc5e-boot-lines.txt
```

Note the count. Task 28 automates the classification; this task records the raw material.

- [ ] **Step 4: Write the baseline boot record**

Create `docs/inventory/2026-08-20-baseline-boot.md` with, at minimum:

- The date, the mod count, the NeoForge and Minecraft versions.
- Time from `start` to RCON answering.
- The full WARN/ERROR list, each line classified by hand as **real** (something is broken), **benign** (a known and harmless mod complaint), or **unknown** (needs a decision). Unknowns are carried into Phase 4, not dropped.
- Anything that had to be bisected, and what the bisect proved.

This is the artifact Phase 4 diffs against. Without it, "the full pack produces 40 warnings" is a number with no meaning.

- [ ] **Step 5: Commit**

```bash
git add docs/inventory/2026-08-20-baseline-boot.md
git commit -m "docs: baseline boot record for the unchanged 57-mod pack"
```

## Task 17: Prove the harness through the new toolchain

**Files:** none created; this task is verification.

- [ ] **Step 1: Run the suite**

```bash
node scripts/mc.mjs test; echo "exit=$?"
```

Expected:

```
--- lint ---
lint: no Puffish categories registered — nothing to check
--- reload ---
Reloading!
--- function mc5e:test/run_all ---
mc5e: 5 passed, 0 failed
exit=0
```

Five, not zero. A `0 passed, 0 failed` result here means the load tag did not fire or `mc5e:test/init` did not load, and `evaluate()` will already have failed the run for it — that is the floor doing its job, not a bug in the harness.

- [ ] **Step 2: Prove the floor actually bites**

Temporarily raise it and confirm a green suite fails:

```bash
node scripts/mc.mjs test --min-assertions 99; echo "exit=$?"
```

Expected: `mc5e: 5 passed, 0 failed` followed by `mc5e: FAIL — only 5 assertion(s) ran, below the floor of 99` and `exit=1`.

A check that has never been seen to fail has not been tested.

- [ ] **Step 3: Prove `assert_eq` still detects a real failure**

```bash
node scripts/mc.mjs cmd "scoreboard players set \$h mc5e.harness 999"
node scripts/mc.mjs cmd "function mc5e:test/assert_eq {msg:\"deliberate\",holder:\"\$h\",obj:\"mc5e.harness\",val:\"1\"}"
node scripts/mc.mjs cmd "scoreboard players get \$test mc5e.test.fail"
```

Expected: the fail counter reads at least 1. Then re-run `node scripts/mc.mjs test` to reset the counters and confirm it returns to `5 passed, 0 failed`.

- [ ] **Step 4: Stop the server and record the result**

```bash
node scripts/mc.mjs stop
```

Append a short "Harness verification" section to `docs/inventory/2026-08-20-baseline-boot.md` recording the assertion count, that the floor was seen to fail, and that `assert_eq` was seen to detect a real mismatch.

- [ ] **Step 5: Commit**

```bash
git add docs/inventory/2026-08-20-baseline-boot.md
git commit -m "docs: harness verified through the Node toolchain"
```

**Phase 2 checkpoint.** The pack boots, RCON answers, the suite is green with a non-zero assertion count, and the floor has been seen to fail. Everything from here changes the mod list; this commit is the point to bisect back to.
---

# Phase 3 — Mod admission

Goal: no mod enters or remains in the pack without a record. The protocol applies retroactively to all 57 already present — they were chosen from documentation on 2026-08-02 and none has been validated in a running game.

Fields 2, 3, 4, 6, 7 and 8 are machine-checkable and become `mc.mjs audit`. Fields 1, 5 and 9 are judgment and are written by hand. Tasks 18–20 build the machine half; Tasks 21–23 write the judgment half at the depth §8.3 of the spec assigns each tier.

## Task 18: Read inside a jar

**Files:**
- Create: `scripts/lib/jar.mjs`
- Test: `scripts/test/jar.test.mjs`

Node ships `zlib.inflateRawSync`, which is the only hard part of reading a zip. The central directory is a fixed-layout walk.

- [ ] **Step 1: Write the failing test**

The test builds its own zip from a stored (uncompressed) entry so it depends on nothing downloaded, then reads a real jar from `run/mods/` if one is present.

Create `scripts/test/jar.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { listEntries, readEntry, parseModsToml, RUN_MODS_FOR_TEST } from '../lib/jar.mjs';

// Minimal zip builder: one deflated entry. Enough to exercise the reader
// without shipping a binary fixture into the repo.
function buildZip(name, contents) {
  const nameBuf = Buffer.from(name, 'utf8');
  const raw = Buffer.from(contents, 'utf8');
  const deflated = deflateRawSync(raw);

  const local = Buffer.alloc(30 + nameBuf.length);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(8, 8);            // deflate
  local.writeUInt32LE(deflated.length, 18);
  local.writeUInt32LE(raw.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  nameBuf.copy(local, 30);

  const central = Buffer.alloc(46 + nameBuf.length);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(deflated.length, 20);
  central.writeUInt32LE(raw.length, 24);
  central.writeUInt16LE(nameBuf.length, 28);
  central.writeUInt32LE(0, 42);         // local header offset
  nameBuf.copy(central, 46);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(central.length, 12);
  eocd.writeUInt32LE(local.length + deflated.length, 16);

  return Buffer.concat([local, deflated, central, eocd]);
}

const ZIP = buildZip('assets/x/lang/en_us.json', '{"item.x.sword":"Sword"}');

test('listEntries names every file in the archive', () => {
  assert.deepEqual(listEntries(ZIP).map(e => e.name), ['assets/x/lang/en_us.json']);
});

test('readEntry inflates a deflated entry back to its original bytes', () => {
  assert.equal(readEntry(ZIP, 'assets/x/lang/en_us.json').toString('utf8'), '{"item.x.sword":"Sword"}');
});

test('readEntry returns null for a name that is not present', () => {
  assert.equal(readEntry(ZIP, 'nope.txt'), null);
});

test('parseModsToml extracts the mod ids', () => {
  const toml = `
modLoader="javafml"
[[mods]]
modId="spell_engine"
version="1.9.15"
description='''
Multi-line
description here
'''
[[mods]]
modId="spell_engine_extra"
`;
  assert.deepEqual(parseModsToml(toml).modIds, ['spell_engine', 'spell_engine_extra']);
});

test('parseModsToml extracts required dependencies and ignores optional ones', () => {
  const toml = `
[[mods]]
modId="thing"

[[dependencies.thing]]
modId="neoforge"
type="required"

[[dependencies.thing]]
modId="architectury"
type="required"

[[dependencies.thing]]
modId="jei"
type="optional"
`;
  const parsed = parseModsToml(toml);
  assert.deepEqual(parsed.requiredDependencies.sort(), ['architectury', 'neoforge']);
  assert.deepEqual(parsed.optionalDependencies, ['jei']);
});

test('parseModsToml survives a triple-quoted block containing a bracket', () => {
  const toml = `
[[mods]]
modId="thing"
description='''
See [[dependencies]] for details
'''
`;
  assert.deepEqual(parseModsToml(toml).modIds, ['thing']);
});

test('reads a real jar from run/mods when one is present', { skip: !existsSync(RUN_MODS_FOR_TEST) }, () => {
  const jars = readdirSync(RUN_MODS_FOR_TEST).filter(f => f.endsWith('.jar'));
  assert.ok(jars.length > 0, 'run/mods has no jars — run: node scripts/mc.mjs mods');
  const buf = readFileSync(join(RUN_MODS_FOR_TEST, jars[0]));
  const names = listEntries(buf).map(e => e.name);
  assert.ok(names.includes('META-INF/neoforge.mods.toml') || names.includes('META-INF/mods.toml'),
    `${jars[0]} has no mods.toml — entries start: ${names.slice(0, 5).join(', ')}`);
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `node --test scripts/test/jar.test.mjs`
Expected: FAIL — `Cannot find module '../lib/jar.mjs'`.

- [ ] **Step 3: Write the module**

Create `scripts/lib/jar.mjs`:

```js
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
    if (buf.readUInt32LE(offset) !== CENTRAL_SIG) break;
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

// A targeted reader for neoforge.mods.toml, not a TOML parser. It needs three
// things — the mod ids the jar declares, its required dependencies, and its
// optional ones — and it has to survive triple-quoted description blocks, which
// routinely contain square brackets that would otherwise read as headers.
export function parseModsToml(text) {
  const modIds = [];
  const requiredDependencies = [];
  const optionalDependencies = [];

  let section = '';
  let inBlockString = false;
  let pendingDependency = null;

  const flush = () => {
    if (!pendingDependency?.modId) return;
    const list = pendingDependency.type === 'optional' ? optionalDependencies : requiredDependencies;
    if (!list.includes(pendingDependency.modId)) list.push(pendingDependency.modId);
    pendingDependency = null;
  };

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();

    const quoteCount = (line.match(/'''|"""/g) ?? []).length;
    if (inBlockString) { if (quoteCount % 2 === 1) inBlockString = false; continue; }
    if (quoteCount % 2 === 1) { inBlockString = true; continue; }

    const header = /^\[\[?([^\]]+)\]\]?$/.exec(line);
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

  return { modIds, requiredDependencies, optionalDependencies };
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
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test scripts/test/jar.test.mjs`
Expected: PASS, 7 tests (the last one runs because Task 10 populated `run/mods/`).

- [ ] **Step 5: Commit**

```bash
git add scripts/lib/jar.mjs scripts/test/jar.test.mjs
git commit -m "feat: dependency-free jar reader for mod inspection"
```

## Task 19: Modrinth queries and the `find` command

Field 4 is "the last release date of a **1.21.1 NeoForge** build specifically". Nothing else answers it, and the Embeddium case is exactly why: an actively developed project whose build for our target has not moved in nineteen months.

`find` is a small addition beyond the spec's §6.2 command list. Tasks 25 and 26 need to resolve about a dozen mods from names to project ids without guessing slugs, and Tasks 21–23 need the same query per mod. Twenty-five lines here removes hand-written URLs from the rest of the phase.

**Files:**
- Create: `scripts/lib/modrinth.mjs`
- Test: `scripts/test/modrinth.test.mjs`

- [ ] **Step 1: Write the failing test**

The version-filtering logic is pure and gets tested against fixtures; the network calls are not unit-tested.

Create `scripts/test/modrinth.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickTargetVersions, latestRelease, monthsSince, summarise } from '../lib/modrinth.mjs';

const VERSIONS = [
  { id: 'a', version_number: '0.8.12', loaders: ['neoforge'], game_versions: ['1.21.1'], date_published: '2026-07-06T00:00:00Z', version_type: 'release' },
  { id: 'b', version_number: '0.8.13-beta', loaders: ['neoforge'], game_versions: ['1.21.1'], date_published: '2026-08-07T00:00:00Z', version_type: 'beta' },
  { id: 'c', version_number: '0.9.0', loaders: ['neoforge'], game_versions: ['1.21.4'], date_published: '2026-08-10T00:00:00Z', version_type: 'release' },
  { id: 'd', version_number: '0.8.12', loaders: ['fabric'], game_versions: ['1.21.1'], date_published: '2026-07-06T00:00:00Z', version_type: 'release' },
];

test('pickTargetVersions keeps only neoforge builds for 1.21.1', () => {
  assert.deepEqual(pickTargetVersions(VERSIONS).map(v => v.id), ['a', 'b']);
});

test('latestRelease ignores betas', () => {
  assert.equal(latestRelease(pickTargetVersions(VERSIONS)).id, 'a');
});

test('latestRelease returns null when nothing targets us', () => {
  assert.equal(latestRelease(pickTargetVersions([VERSIONS[2], VERSIONS[3]])), null);
});

test('monthsSince measures whole months from a fixed reference', () => {
  assert.equal(monthsSince('2025-01-24T00:00:00Z', new Date('2026-08-20T00:00:00Z')), 18);
  assert.equal(monthsSince('2026-07-06T00:00:00Z', new Date('2026-08-20T00:00:00Z')), 1);
});

test('summarise flags a build older than twelve months on our target', () => {
  const stale = summarise('embeddium', [
    { id: 'x', version_number: '1.0.15', loaders: ['neoforge'], game_versions: ['1.21.1'], date_published: '2025-01-24T00:00:00Z', version_type: 'release' },
  ], new Date('2026-08-20T00:00:00Z'));
  assert.equal(stale.stale, true);
  assert.equal(stale.monthsOld, 18);
  assert.equal(stale.latest, '1.0.15');
});

test('summarise does not flag a current build', () => {
  const fresh = summarise('sodium', VERSIONS, new Date('2026-08-20T00:00:00Z'));
  assert.equal(fresh.stale, false);
  assert.equal(fresh.latest, '0.8.12');
});

test('summarise reports no target build rather than pretending it is fresh', () => {
  const none = summarise('noisium', [VERSIONS[2]], new Date('2026-08-20T00:00:00Z'));
  assert.equal(none.latest, null);
  assert.equal(none.stale, true);
  assert.match(none.note, /no 1\.21\.1 neoforge build/i);
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `node --test scripts/test/modrinth.test.mjs`
Expected: FAIL — `Cannot find module '../lib/modrinth.mjs'`.

- [ ] **Step 3: Write the module**

Create `scripts/lib/modrinth.mjs`:

```js
// Modrinth queries, scoped to one question: when did a 1.21.1 NeoForge build of
// this project last ship? "Actively maintained" and "maintained for us" are
// different facts, and only the second one matters here.
import { fetchJson } from './download.mjs';
import { LOADER, MINECRAFT_VERSION } from './paths.mjs';

const API = 'https://api.modrinth.com/v2';
const STALE_MONTHS = 12;

export function pickTargetVersions(versions) {
  return versions.filter(v =>
    (v.loaders ?? []).includes(LOADER) && (v.game_versions ?? []).includes(MINECRAFT_VERSION));
}

export function latestRelease(versions) {
  const releases = versions
    .filter(v => v.version_type === 'release')
    .sort((a, b) => new Date(b.date_published) - new Date(a.date_published));
  return releases[0] ?? null;
}

export function monthsSince(iso, now = new Date()) {
  const then = new Date(iso);
  return (now.getFullYear() - then.getFullYear()) * 12
    + (now.getMonth() - then.getMonth())
    - (now.getDate() < then.getDate() ? 1 : 0);
}

export function summarise(slug, versions, now = new Date()) {
  const target = pickTargetVersions(versions);
  const newest = latestRelease(target);

  if (!newest) {
    return {
      slug, latest: null, date: null, monthsOld: null, stale: true,
      note: `no 1.21.1 NeoForge build exists (${versions.length} version(s) for other targets)`,
      versionId: null,
    };
  }

  const monthsOld = monthsSince(newest.date_published, now);
  return {
    slug,
    latest: newest.version_number,
    versionId: newest.id,
    date: newest.date_published.slice(0, 10),
    monthsOld,
    stale: monthsOld > STALE_MONTHS,
    note: monthsOld > STALE_MONTHS ? `last 1.21.1 NeoForge build is ${monthsOld} months old` : '',
  };
}

export async function fetchVersions(idOrSlug) {
  return fetchJson(`${API}/project/${encodeURIComponent(idOrSlug)}/version`);
}

export async function fetchProject(idOrSlug) {
  return fetchJson(`${API}/project/${encodeURIComponent(idOrSlug)}`);
}

export async function search(query) {
  const facets = JSON.stringify([
    [`categories:${LOADER}`],
    [`versions:${MINECRAFT_VERSION}`],
    ['project_type:mod'],
  ]);
  const url = `${API}/search?query=${encodeURIComponent(query)}&facets=${encodeURIComponent(facets)}&limit=8`;
  return (await fetchJson(url)).hits;
}

export async function runFind(argv) {
  const query = argv.join(' ');
  if (!query) { console.error('usage: node scripts/mc.mjs find "<query>"'); return 2; }

  const hits = await search(query);
  if (!hits.length) { console.log(`find: nothing on Modrinth for "${query}" on ${LOADER} ${MINECRAFT_VERSION}`); return 1; }

  for (const hit of hits) {
    const summary = summarise(hit.slug, await fetchVersions(hit.project_id));
    const age = summary.date ? `${summary.date} (${summary.monthsOld}mo)` : 'NO 1.21.1 NEOFORGE BUILD';
    console.log(
      `${hit.slug.padEnd(28)} ${String(hit.project_id).padEnd(10)} ` +
      `${String(hit.downloads).padStart(10)} dl  ${age}${summary.stale ? '  [STALE]' : ''}`,
    );
    console.log(`  ${hit.title} — ${hit.description.slice(0, 100)}`);
  }
  console.log(
    '\nfind: downloads here are Modrinth-only and undercount by up to 6x for mods that ' +
    'also ship on CurseForge. Check both before deciding (protocol field 2).',
  );
  return 0;
}

export const run = runFind;
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test scripts/test/modrinth.test.mjs`
Expected: PASS, 7 tests.

- [ ] **Step 5: Confirm `find` reproduces the OQ-9 evidence against the live API**

```bash
node scripts/mc.mjs find "sodium"
node scripts/mc.mjs find "embeddium"
```

Expected: Sodium shows a 2026 date; Embeddium shows a 2025-01-24 date flagged `[STALE]`. If the live API disagrees with the spec's §8.5 table, the spec is out of date and the divergence must be recorded in the register — do not silently follow the newer data without writing down that it changed.

- [ ] **Step 6: Commit**

```bash
git add scripts/lib/modrinth.mjs scripts/test/modrinth.test.mjs
git commit -m "feat: Modrinth maintenance queries and the find command"
```

## Task 20: The register and `audit`

**Files:**
- Create: `scripts/lib/register.mjs`
- Create: `scripts/lib/audit.mjs`
- Create: `docs/mods/register.json` (skeleton)
- Test: `scripts/test/audit.test.mjs`

`register.md` is generated from `register.json`. The judgment fields are hand-written in the JSON; the machine fields are filled by `audit --write`; CI checks the markdown is current, the same pattern already used for `index.toml`.

- [ ] **Step 1: Write the failing test**

Create `scripts/test/audit.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkCoverage, checkDependencies, checkSetting, checkSideHeuristic, FORBIDDEN_VOCABULARY } from '../lib/audit.mjs';
import { renderMarkdown } from '../lib/register.mjs';

const ENTRIES = [
  { slug: 'spell-engine', name: 'Spell Engine', side: 'both' },
  { slug: 'artifacts', name: 'Artifacts', side: 'both' },
];

test('checkCoverage reports a mod with no register record', () => {
  const problems = checkCoverage(ENTRIES, { 'spell-engine': { verdict: 'admitted' } });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /artifacts/);
});

test('checkCoverage reports a record with no mod file', () => {
  const problems = checkCoverage(ENTRIES, {
    'spell-engine': { verdict: 'admitted' },
    artifacts: { verdict: 'admitted' },
    ghost: { verdict: 'admitted' },
  });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /ghost/);
});

test('checkCoverage accepts a fully covered pack', () => {
  assert.deepEqual(
    checkCoverage(ENTRIES, { 'spell-engine': { verdict: 'admitted' }, artifacts: { verdict: 'admitted' } }),
    [],
  );
});

test('checkDependencies flags a required dependency that is not in the pack', () => {
  const problems = checkDependencies(
    { slug: 'spell-engine', name: 'Spell Engine' },
    { requiredDependencies: ['neoforge', 'minecraft', 'architectury', 'owo'] },
    new Set(['architectury']),
  );
  assert.equal(problems.length, 1);
  assert.match(problems[0], /owo/);
});

test('checkDependencies ignores the neoforge and minecraft pseudo-dependencies', () => {
  assert.deepEqual(
    checkDependencies({ slug: 'x', name: 'X' }, { requiredDependencies: ['neoforge', 'minecraft'] }, new Set()),
    [],
  );
});

test('checkSetting finds firearm vocabulary in a lang blob', () => {
  const hits = checkSetting('{"item.merc.musket":"Flintlock Musket","item.merc.bullet":"Lead Bullet"}');
  assert.deepEqual(hits.sort(), ['bullet', 'flintlock', 'musket']);
});

test('checkSetting does not fire on innocent words that contain a term', () => {
  assert.deepEqual(checkSetting('{"item.x.gunpowder_pouch":"Gunpowder Pouch","block.x.rifling":"Rifling"}'), []);
});

test('checkSetting returns nothing for a clean lang blob', () => {
  assert.deepEqual(checkSetting('{"item.x.longsword":"Longsword","item.x.spell_book":"Spell Book"}'), []);
});

test('the forbidden vocabulary covers the OQ-8 terms', () => {
  for (const term of ['musket', 'pistol', 'rifle', 'gun', 'blunderbuss', 'firearm', 'bullet', 'cartridge']) {
    assert.ok(FORBIDDEN_VOCABULARY.includes(term), `${term} missing`);
  }
});

test('checkSideHeuristic questions a client mod that ships server data', () => {
  const problems = checkSideHeuristic({ slug: 'x', name: 'X', side: 'client' },
    ['assets/x/lang/en_us.json', 'data/x/recipe/thing.json', 'data/x/loot_table/thing.json']);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /data\//);
});

test('checkSideHeuristic accepts a client mod that ships only assets', () => {
  assert.deepEqual(
    checkSideHeuristic({ slug: 'x', name: 'X', side: 'client' }, ['assets/x/lang/en_us.json']),
    [],
  );
});

test('renderMarkdown emits one row per record with all nine fields', () => {
  const md = renderMarkdown({
    records: {
      'spell-engine': {
        name: 'Spell Engine', tier: 'A', need: 'spell system', platforms: 'both stores',
        loader: 'neoforge', maintenance: '2026-05-14', alternatives: 'none comparable',
        side: 'both, verified', setting: 'clean', dependencies: ['owo-lib'],
        verdict: 'admitted', verified: '2026-08-20',
      },
    },
  });
  assert.match(md, /Spell Engine/);
  assert.match(md, /admitted/);
  assert.match(md, /2026-08-20/);
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `node --test scripts/test/audit.test.mjs`
Expected: FAIL — `Cannot find module '../lib/audit.mjs'`.

- [ ] **Step 3: Write the register module**

Create `scripts/lib/register.mjs`:

```js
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

const cell = value => {
  if (value === null || value === undefined || value === '') return '—';
  return String(Array.isArray(value) ? value.join(', ') : value).replace(/\|/g, '\\|').replace(/\n/g, ' ');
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

`;

  const byTier = ['A', 'B', 'C'].map(tier => {
    const rows = records.filter(([, r]) => r.tier === tier);
    if (!rows.length) return '';
    return `## Tier ${tier} — ${TIERS[tier]} (${rows.length})

| Mod | 1. Need | 2. Platforms | 3. Loader | 4. Last 1.21.1 NeoForge | 5. Alternatives | 6. Side | 7. Setting | 8. Dependencies | 9. Verdict / verified |
|---|---|---|---|---|---|---|---|---|---|
${rows.map(([slug, r]) =>
  `| **${cell(r.name)}**<br>\`${slug}\` | ${cell(r.need)} | ${cell(r.platforms)} | ${cell(r.loader)} | ` +
  `${cell(r.maintenance)} | ${cell(r.alternatives)} | ${cell(r.side)} | ${cell(r.setting)} | ` +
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
```

- [ ] **Step 4: Write the audit module**

Create `scripts/lib/audit.mjs`:

```js
// The machine-checkable half of the admission protocol — fields 2, 3, 4, 6, 7
// and 8. Fields 1, 5 and 9 are judgment and live in register.json by hand.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { MODS_DIR, RUN_MODS_DIR } from './paths.mjs';
import { readModEntries } from './pwtoml.mjs';
import { fetchVersions, summarise } from './modrinth.mjs';
import { fetchJson } from './download.mjs';
import { listEntries, readLangText, readModsToml } from './jar.mjs';
import { readRegister, writeMarkdown, writeRegister } from './register.mjs';

// OQ-8's grep, generalised to every mod (protocol field 7). Word-bounded so
// "gunpowder" and "rifling" — both vanilla-adjacent and harmless — do not fire.
export const FORBIDDEN_VOCABULARY = [
  'musket', 'pistol', 'rifle', 'gun', 'blunderbuss', 'firearm', 'bullet', 'cartridge',
  'shotgun', 'revolver', 'flintlock', 'ammunition',
  'circuit', 'reactor', 'turbine', 'generator', 'battery', 'transistor', 'laser', 'plasma',
];

// Dependencies every mod declares and no mod ships.
const PSEUDO_DEPENDENCIES = new Set(['neoforge', 'forge', 'minecraft', 'java', 'fml']);

// Protocol field 2 is a dual-platform check and CurseForge's API needs a key.
// With CURSEFORGE_API_KEY set this is mechanical; without it the field is written
// as "not checked" rather than left blank, so an unchecked field can never be
// mistaken for a passed one. gameId 432 is Minecraft, classId 6 is Mods,
// modLoaderType 6 is NeoForge.
export async function checkCurseForge(name) {
  const key = process.env.CURSEFORGE_API_KEY;
  if (!key) return 'not checked — set CURSEFORGE_API_KEY to mechanise protocol field 2';
  try {
    const url = `https://api.curseforge.com/v1/mods/search?gameId=432&classId=6`
      + `&searchFilter=${encodeURIComponent(name)}&gameVersion=1.21.1&modLoaderType=6`;
    const hit = (await fetchJson(url, { headers: { 'x-api-key': key } })).data?.[0];
    return hit ? `${hit.slug}, ${hit.downloadCount} downloads` : 'no 1.21.1 NeoForge listing found';
  } catch (err) {
    return `lookup failed: ${err.message}`;
  }
}

export function checkCoverage(entries, records) {
  const problems = [];
  const recorded = new Set(Object.keys(records));

  for (const entry of entries) {
    if (!recorded.has(entry.slug)) {
      problems.push(`${entry.slug}: in mods/ but has no record in docs/mods/register.json`);
    }
  }
  for (const slug of recorded) {
    if (!entries.some(e => e.slug === slug)) {
      problems.push(`${slug}: has a register record but no mods/${slug}.pw.toml`);
    }
  }
  return problems;
}

export function checkDependencies(entry, modsToml, presentModIds) {
  if (!modsToml) return [];
  return modsToml.requiredDependencies
    .filter(id => !PSEUDO_DEPENDENCIES.has(id.toLowerCase()) && !presentModIds.has(id.toLowerCase()))
    .map(id => `${entry.slug}: requires mod id "${id}", which nothing in the pack provides`);
}

export function checkSetting(langText) {
  const lower = langText.toLowerCase();
  return FORBIDDEN_VOCABULARY.filter(term => new RegExp(`\\b${term}s?\\b`).test(lower));
}

export function checkSideHeuristic(entry, entryNames) {
  if (entry.side !== 'client') return [];
  const serverData = entryNames.filter(n => /^data\/[^/]+\/(recipe|loot_table|advancement|tags)\//.test(n));
  if (serverData.length === 0) return [];
  return [
    `${entry.slug}: declared side="client" but the jar ships ${serverData.length} server-side ` +
    `data/ file(s) (e.g. ${serverData[0]}) — confirm by hand; a wrong side value breaks every ` +
    `client install and is invisible to the headless server`,
  ];
}

async function inspectJar(entry) {
  try {
    const buf = await readFile(join(RUN_MODS_DIR, entry.filename));
    return { names: listEntries(buf).map(e => e.name), modsToml: readModsToml(buf), lang: readLangText(buf) };
  } catch (err) {
    if (err.code === 'ENOENT') return null;   // client-only, or `mods` not run yet
    throw err;
  }
}

export async function run(argv = []) {
  const write = argv.includes('--write');
  const skipNetwork = argv.includes('--offline');

  const entries = await readModEntries(MODS_DIR);
  const register = await readRegister();
  register.records ??= {};

  const problems = [...checkCoverage(entries, register.records)];
  const warnings = [];

  // Every mod id the pack provides, so dependency closure can be checked.
  const inspections = new Map();
  const presentModIds = new Set();
  for (const entry of entries) {
    const inspection = await inspectJar(entry);
    inspections.set(entry.slug, inspection);
    for (const id of inspection?.modsToml?.modIds ?? []) presentModIds.add(id.toLowerCase());
  }

  for (const entry of entries) {
    const record = register.records[entry.slug];
    const inspection = inspections.get(entry.slug);

    if (!inspection) {
      warnings.push(`${entry.slug}: jar not in run/mods/ (side=${entry.side}) — jar checks skipped`);
    } else {
      problems.push(...checkDependencies(entry, inspection.modsToml, presentModIds));
      problems.push(...checkSideHeuristic(entry, inspection.names));

      const hits = checkSetting(inspection.lang);
      if (hits.length) {
        problems.push(
          `${entry.slug}: setting-compliance hits in en_us.json — ${hits.join(', ')} ` +
          `(protocol field 7; medieval high fantasy only)`,
        );
      }
      if (record) record.settingChecked = hits.length ? hits.join(', ') : 'clean';
    }

    if (!skipNetwork && entry.modrinthId) {
      const summary = summarise(entry.slug, await fetchVersions(entry.modrinthId));
      if (record) {
        record.maintenance = summary.date ?? 'no 1.21.1 NeoForge build';
        record.maintenanceMonths = summary.monthsOld;
      }
      if (summary.stale) warnings.push(`${entry.slug}: ${summary.note}`);
      if (summary.versionId && entry.modrinthVersion && summary.versionId !== entry.modrinthVersion) {
        warnings.push(`${entry.slug}: pinned version is not the newest 1.21.1 NeoForge release (${summary.latest}, ${summary.date})`);
      }
    }

    if (!skipNetwork && record) record.curseforge = await checkCurseForge(entry.name);

    if (record && inspection?.modsToml) {
      record.dependencies = inspection.modsToml.requiredDependencies
        .filter(id => !PSEUDO_DEPENDENCIES.has(id.toLowerCase()));
      record.loader = 'neoforge (declared in META-INF/neoforge.mods.toml)';
    }
  }

  if (write) {
    await writeRegister(register);
    await writeMarkdown(register);
    console.log('audit: register.json updated and register.md regenerated');
  }

  for (const warning of warnings) console.warn(`audit: WARN ${warning}`);
  for (const problem of problems) console.error(`audit: FAIL ${problem}`);

  console.log(
    `audit: ${entries.length} mod(s), ${Object.keys(register.records).length} record(s), ` +
    `${problems.length} failure(s), ${warnings.length} warning(s)`,
  );
  return problems.length ? 1 : 0;
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `node --test scripts/test/audit.test.mjs`
Expected: PASS, 12 tests.

- [ ] **Step 6: Create the register skeleton**

```bash
mkdir -p docs/mods
printf '{\n  "records": {}\n}\n' > docs/mods/register.json
node scripts/mc.mjs audit --offline; echo "exit=$?"
```

Expected: 57 `audit: FAIL <slug>: in mods/ but has no record` lines and `exit=1`. That is correct — the protocol says nothing remains without a record, and right now nothing has one.

- [ ] **Step 7: Commit**

```bash
git add scripts/lib/register.mjs scripts/lib/audit.mjs scripts/test/audit.test.mjs docs/mods/register.json
git commit -m "feat: mod admission register and audit checks"
```
## Task 21: Tier C records — the libraries

Depth per §8.3: existence, version, and **which parent requires it**. No parent means cut.

The audit already computes the reverse: every jar's `META-INF/neoforge.mods.toml` declares what it requires, so parentage is derivable rather than guessed.

**Files:**
- Modify: `docs/mods/register.json`

- [ ] **Step 1: Compute the dependency graph and find the orphans**

```bash
node scripts/mc.mjs start
node -e '
import("./scripts/lib/pwtoml.mjs").then(async pw => {
  const { readFile, readdir } = await import("node:fs/promises");
  const jar = await import("./scripts/lib/jar.mjs");
  const entries = await pw.readModEntries("mods");
  const provides = new Map(), needs = new Map();
  for (const e of entries) {
    let buf; try { buf = await readFile(`run/mods/${e.filename}`); } catch { continue; }
    const t = jar.readModsToml(buf);
    if (!t) continue;
    for (const id of t.modIds) provides.set(id.toLowerCase(), e.slug);
    needs.set(e.slug, t.requiredDependencies.map(d => d.toLowerCase()));
  }
  const parents = new Map();
  for (const [slug, deps] of needs) for (const d of deps) {
    const owner = provides.get(d);
    if (owner && owner !== slug) parents.set(owner, [...(parents.get(owner) ?? []), slug]);
  }
  for (const e of entries) console.log(`${e.slug}\t${(parents.get(e.slug) ?? ["ORPHAN"]).join(",")}`);
});' | sort > /tmp/mc5e-parents.tsv
cat /tmp/mc5e-parents.tsv
```

Every mod with a jar in `run/mods/` gets a line. `ORPHAN` means nothing in the pack declares it as a required dependency — either it is content in its own right (Tier A or B) or it is a library with no parent and is a cut candidate.

- [ ] **Step 2: Write the Tier C records**

For each library in §8.3's Tier C list, add a record to `docs/mods/register.json`. The shape, using a real example — replace the values from Step 1's output and from `node scripts/mc.mjs find "<name>"`:

```json
{
  "records": {
    "architectury-api": {
      "name": "Architectury API",
      "tier": "C",
      "need": "dependency — required by simply-swords, better-combat",
      "parents": ["simply-swords", "better-combat"],
      "platforms": "Modrinth and CurseForge, both current",
      "loader": "neoforge (declared in META-INF/neoforge.mods.toml)",
      "maintenance": "",
      "alternatives": "none — a hard dependency, not a choice",
      "side": "both",
      "setting": "",
      "dependencies": [],
      "verdict": "admitted",
      "verified": "2026-08-20",
      "notes": ""
    }
  }
}
```

Leave `maintenance`, `setting`, `dependencies` and `loader` empty strings or absent — `audit --write` fills them. Write only the judgment fields: `need`, `parents`, `platforms`, `alternatives`, `verdict`, `verified`, `notes`.

- [ ] **Step 3: Resolve the seven mods present in no spec**

Seven mods are in `mods/` but appear nowhere in the foundation spec's §10. Verified 2026-08-20:

| Mod | In foundation spec §10 | In the mod-landscape research |
|---|---|---|
| Almanac · GottschCore · AzureLib Armor · Shield API · Structure Pool API | no | no |
| Artifacts · Pufferfish's Attributes | no | yes |

```bash
grep -in "Almanac\|GottschCore\|AzureLib\|Shield API\|Structure Pool\|Artifacts\|Pufferfish's Attributes"   docs/superpowers/specs/2026-08-02-mc5e-foundation-design.md docs/research/*.md
grep -iE "^(almanac|gottschcore|azurelib|shield-api|structure-pool|artifacts|pufferfish)" /tmp/mc5e-parents.tsv
```

Most will have a parent — they are library-shaped and almost certainly arrived as dependencies of Epic Knights, Simply Swords or Village Taverns. A parent means the record is `"need": "dependency — required by <parent>"` and the verdict is `admitted`. Done.

**For whatever is left as a true `ORPHAN`, the rule is split by what the mod is:**

- **A library** — nothing requires it, nobody chose it, and git keeps it. Cut it without asking:

  ```bash
  packwiz remove <slug>
  packwiz refresh
  ```

  Record the cut with `"verdict": "cut"` and a note saying nothing in the pack declares it as a dependency and no spec requires it.

- **A content mod** — `Artifacts` is the likely case, and possibly `Pufferfish's Attributes`. **Stop and ask the author before removing it.** These appear in the mod-landscape research, so they were probably a deliberate pick whose rationale never reached §10 — which is a documentation gap, not evidence that nobody wanted them. Present what the dependency graph found and what the mod contributes, and wait for a decision.

Do not admit an orphan on the grounds that it looks useful. §8.1 field 1 is explicit: no requirement means it is a dependency — name the parent — or it is cut. If one genuinely earns a place, that is a spec change, written down as one.

- [ ] **Step 4: Regenerate and check**

```bash
node scripts/mc.mjs audit --write
grep -c "^| \*\*" docs/mods/register.md
```

Expected: the Tier C count from §8.3 (~26, exact number decided by what Step 1 found), and no `audit: FAIL` lines mentioning a Tier C slug.

- [ ] **Step 5: Commit**

```bash
git add docs/mods/register.json docs/mods/register.md mods/ index.toml
git commit -m "docs: Tier C admission records — libraries and their parents"
```

## Task 22: Tier B records — infrastructure

Depth per §8.3: full protocol, no deep implementation review. The review here is maintenance status, known incompatibilities, and the alternatives sweep.

**Files:**
- Modify: `docs/mods/register.json`

- [ ] **Step 1: Pull maintenance data for every Tier B mod at once**

```bash
node scripts/mc.mjs audit 2>&1 | grep -E "WARN|FAIL" | tee /tmp/mc5e-audit-warnings.txt
```

Every `[STALE]` or "pinned version is not the newest" warning naming a Tier B mod is a decision to make now, not later. For each, either update the pin:

```bash
packwiz update <slug>
packwiz refresh
```

or record in the mod's `notes` field why the older pin is deliberate.

- [ ] **Step 2: Run the alternatives sweep for each Tier B mod**

For each of the mods in §8.3's Tier B list that is already in the pack:

```bash
node scripts/mc.mjs find "<what the mod does, in two or three words>"
```

e.g. `find "entity culling"`, `find "chunk pregeneration"`, `find "memory optimisation"`. Read the results for anything newer, more downloaded, or explicitly superseding the incumbent, then record the outcome in `alternatives` — including the reason the alternatives lost. An empty `alternatives` field is a protocol failure, not a shortcut: this field is what produced the Sodium decision and surfaced ScalableLux.

- [ ] **Step 3: Write the Tier B records**

Same JSON shape as Task 21. `need` cites the requirement in `docs/superpowers/specs/2026-08-02-mc5e-foundation-design.md` §10 that the mod serves; a mod serving no §10 requirement is a spec gap and gets a note saying which.

- [ ] **Step 4: Regenerate and check**

```bash
node scripts/mc.mjs audit --write
```

Expected: no `audit: FAIL` naming a Tier B slug.

- [ ] **Step 5: Commit**

```bash
git add docs/mods/register.json docs/mods/register.md mods/ index.toml
git commit -m "docs: Tier B admission records — infrastructure"
```

## Task 23: Tier A records — content, admission fields

Depth per §8.3 is the full protocol **including implementation review** — but the implementation half runs in **Task 30b**, after the pack has booted and the census exists. §8.3 says why itself: *"Tier A's implementation review and the Phase 4 inventory are the same effort, not two."* Doing it here means doing it blind against a pack that has never run, and then partly redoing it once there are real registry counts to read.

What stays here is the admission gate — need, platforms, alternatives, side, verdict. Nothing reaches Phase 4 unrecorded. What moves is only the question the census is better placed to answer.

Tier A is deliberately scoped to the ~25 mods §8.3 lists. Adding a mod to that list is a scope change, not a detail.

**Files:**
- Modify: `docs/mods/register.json`

- [ ] **Step 1: Run the alternatives sweep for each Tier A mod**

```bash
node scripts/mc.mjs find "<what the mod does, in two or three words>"
```

Same rule as Task 22: record what lost and why. An empty `alternatives` field is a protocol failure, not a shortcut — this is the field that produced the Sodium decision and surfaced ScalableLux.

- [ ] **Step 2: Write the Tier A admission records**

Same JSON shape as Task 21, with `"tier": "A"` and one extra field the other tiers do not carry — left empty here for Task 30b to fill:

```json
{
  "implementation": ""
}
```

`need` cites the requirement in `docs/superpowers/specs/2026-08-02-mc5e-foundation-design.md` §10 that the mod serves; a mod serving no §10 requirement is a spec gap and gets a note saying which. `platforms` quotes whatever `audit` wrote into the record's `curseforge` field.

`renderMarkdown` does not print `implementation`; it is read by Phase 5 when the inventory is written. Add a line to the generated header of `docs/mods/register.md` noting that Tier A records carry an `implementation` field visible only in the JSON.

- [ ] **Step 3: Regenerate, and confirm the whole pack is now covered**

```bash
node scripts/mc.mjs audit --write; echo "exit=$?"
```

Expected: `exit=0` and no `audit: FAIL` lines. Every mod in the pack now has a record. Warnings may remain — each one must be either actioned or explained in a `notes` field before Task 27 puts this in CI.

- [ ] **Step 4: Commit**

```bash
git add docs/mods/register.json docs/mods/register.md
git commit -m "docs: Tier A admission records"
```

## Task 24: OQ-8 — Mercenaries and Artificers, resolved by inspection

Resolved mechanically rather than by reading the project page, because a project page describes intent and an item registry describes what ships.

**Files:**
- Modify: `docs/mods/register.json`
- Modify: `docs/open-questions.md`

- [ ] **Step 1: Locate the project and check it targets us at all**

```bash
node scripts/mc.mjs find "mercenaries and artificers"
```

If there is no 1.21.1 NeoForge build, the question closes there: the mod is cut on field 3 or 4, not on field 7. Record which, and skip to Step 4.

- [ ] **Step 2: Fetch the jar without adding it to the pack**

```bash
mkdir -p run/.cache/inspect
node -e '
import("./scripts/lib/modrinth.mjs").then(async mr => {
  const { writeFile } = await import("node:fs/promises");
  const { fetchBuffer } = await import("./scripts/lib/download.mjs");
  const s = mr.summarise("mercenaries", await mr.fetchVersions(process.argv[1]));
  const v = (await mr.fetchVersions(process.argv[1])).find(x => x.id === s.versionId);
  console.log(`${v.version_number} ${v.date_published} ${v.files[0].filename}`);
  await writeFile("run/.cache/inspect/mercenaries.jar", await fetchBuffer(v.files[0].url));
});' <project-id-from-step-1>
```

Inspecting before installing is the point — a mod that fails field 7 never touches `mods/` or `index.toml`.

- [ ] **Step 3: Grep the item registry and lang file**

```bash
node -e '
import("./scripts/lib/jar.mjs").then(async jar => {
  const { readFile } = await import("node:fs/promises");
  const audit = await import("./scripts/lib/audit.mjs");
  const buf = await readFile("run/.cache/inspect/mercenaries.jar");
  const lang = jar.readLangText(buf);
  const hits = audit.checkSetting(lang);
  console.log("vocabulary hits:", hits.length ? hits.join(", ") : "none");
  const names = jar.listEntries(buf).map(e => e.name);
  console.log("item-ish paths:", names.filter(n => /\/(item|items)\//.test(n)).slice(0, 40).join("\n  "));
  for (const line of lang.split(",")) if (audit.FORBIDDEN_VOCABULARY.some(t => new RegExp(`\\b${t}s?\\b`, "i").test(line))) console.log("  HIT:", line.trim());
});'
```

- [ ] **Step 4: Record the verdict either way**

Hits mean the mod is cut. Clean means it is admitted under the full Tier A protocol — which means completing every field of Task 23's process for it before installing:

```bash
packwiz mr install <slug> -y
packwiz refresh
node scripts/mc.mjs mods
```

Either outcome closes the question. Add the record to `register.json` with `"verdict": "cut"` or `"admitted"`, and a `notes` field quoting the specific evidence — the vocabulary hits, or their absence and how many lang keys were scanned.

- [ ] **Step 5: Close OQ-8 in the open-questions document**

Rewrite the `## OQ-8 · Mercenaries and Artificers: firearms check 🟢` section: change the marker to ✅ CLOSED, add a **Resolved 2026-08-20** line stating the verdict, the method (jar item-registry and lang inspection, not the project description), and the evidence.

- [ ] **Step 6: Commit**

```bash
git add docs/mods/register.json docs/mods/register.md docs/open-questions.md mods/ index.toml
git commit -m "docs: close OQ-8 by jar inspection"
```

## Task 25: The rendering and performance stack — OQ-9's decisions, installed

§8.5 is already decided and evidenced. This task installs it and records the rejections, which matter as much as the admissions: a rejection with a written reason is what stops the same mod being reconsidered in six months.

**Files:**
- Create: `mods/*.pw.toml` for each addition
- Modify: `docs/mods/register.json`, `index.toml`

- [ ] **Step 1: Re-verify §8.5's evidence against the live API before acting on it**

```bash
for slug in sodium iris scalablelux immediatelyfast entityculling moreculling badoptimizations dynamic-fps chunky; do
  echo "=== $slug ==="
  node scripts/mc.mjs find "$slug" | head -4
done
```

The spec's table was verified on 2026-08-20. If any of these now shows no 1.21.1 NeoForge build or a `[STALE]` flag, stop and record the change — the decision was made on this evidence and a change to the evidence is a change to the decision.

- [ ] **Step 2: Install each one**

```bash
packwiz mr install sodium -y
packwiz mr install iris -y
packwiz mr install scalablelux -y
packwiz mr install immediatelyfast -y
packwiz mr install entityculling -y
packwiz mr install moreculling -y
packwiz mr install badoptimizations -y
packwiz mr install dynamic-fps -y
packwiz mr install chunky -y
packwiz refresh
```

If `packwiz mr install` cannot resolve a name, take the slug from Step 1's `find` output — `find` prints the exact slug and project id, so no slug needs guessing.

- [ ] **Step 3: Correct the `side` field on every new entry by hand**

packwiz takes `side` from Modrinth's client/server metadata, and trap #7 in `CLAUDE.md` is that this metadata is sometimes wrong — a server-only marking on something the client needs breaks every client install and is completely invisible to a headless server.

```bash
grep -H "^side" mods/{sodium,iris,scalablelux,immediatelyfast,entityculling,moreculling,badoptimizations,dynamic-fps,chunky}.pw.toml
```

Expected, per §8.5's table:

| Mod | `side` |
|---|---|
| sodium, iris, immediatelyfast, entityculling, moreculling, badoptimizations, dynamic-fps | `client` |
| scalablelux, chunky | `both` |

Edit any that disagree. ScalableLux is the one to be careful with — it is a light-engine port that operates on **both** sides, and marking it `client` would silently forgo the server-tick improvement that is half its value on a 50+ player server.

- [ ] **Step 4: Record the admissions**

Add a Tier B record for each, with:
- `need`: cites §8.5's row.
- `alternatives`: for Sodium specifically, records the Embeddium comparison — Embeddium's last 1.21.1 NeoForge build is 1.0.15 on 2025-01-24, based on Sodium 0.5.8, active branch `21.4/neoforge`; Sodium shipped 0.8.12 for the same target on 2026-07-06.
- `notes`: for Sodium, the fallback ladder — if Phase 4 client testing finds render breakage against playerAnimator, AzureLib Armor, Better Combat or Spell Engine effects, step down to Sodium 0.6.13 (2025-04-04), contemporaneous with those mods. **Not** Embeddium.

- [ ] **Step 5: Record the rejections and the deferral**

Add records with a non-`admitted` verdict, which `renderMarkdown` collects into its own section:

| Slug | Verdict | Reason to record |
|---|---|---|
| `embeddium` | `rejected` | Dead on our target — last 1.21.1 NeoForge build 2025-01-24, predating roughly half this pack's mod list |
| `noisium` | `rejected` | No 1.21.1 build exists, contradicting its listing in the foundation spec §10 |
| `threadtweak` | `rejected` | Fabric and Quilt only |
| `sodium-options-api` | `rejected` | Hard-incompatible with Sodium 0.8.12 |
| `reeses-sodium-options` | `rejected` | Hard-incompatible with Sodium 0.8.12 |
| `sodium-extra` | `rejected` | Embeddium-era, superseded by Iris |
| `monocle` | `rejected` | Embeddium-era, superseded by Iris |
| `distant-horizons` | `deferred` | A 1.21.1 NeoForge build exists and it suits a fantasy adventure pack, but it is version-coupled to Sodium and heavy. Revisit after inventory |
| `terrablender` | `deferred` | Its function is arbitrating between biome mods and the pack contains none. A worldgen hook with no benefit is boot risk without upside. Admit when the world-content decision lands |

`checkCoverage` reports a record with no `mods/<slug>.pw.toml` as a failure, so rejected records need to be excluded from that check. Add to `checkCoverage` in `scripts/lib/audit.mjs`:

```js
  for (const slug of recorded) {
    const record = records[slug];
    if (record.verdict && record.verdict !== 'admitted') continue;   // rejected and deferred mods are not in mods/ by design
    if (!entries.some(e => e.slug === slug)) {
      problems.push(`${slug}: has a register record but no mods/${slug}.pw.toml`);
    }
  }
```

And add the matching test to `scripts/test/audit.test.mjs`:

```js
test('checkCoverage does not demand a mod file for a rejected record', () => {
  assert.deepEqual(
    checkCoverage(ENTRIES, {
      'spell-engine': { verdict: 'admitted' },
      artifacts: { verdict: 'admitted' },
      embeddium: { verdict: 'rejected' },
      'distant-horizons': { verdict: 'deferred' },
    }),
    [],
  );
});
```

Run: `node --test scripts/test/audit.test.mjs`
Expected: PASS, 14 tests.

- [ ] **Step 6: Resolve and verify**

```bash
node scripts/mc.mjs mods
node scripts/mc.mjs audit --write; echo "exit=$?"
```

Expected: only ScalableLux and Chunky download to the server (the rest are `side = "client"` and are skipped), and `exit=0`.

- [ ] **Step 7: Commit**

```bash
git add mods/ index.toml docs/mods/ scripts/lib/audit.mjs scripts/test/audit.test.mjs
git commit -m "feat: rendering and performance stack — Sodium over Embeddium, ScalableLux added"
```

## Task 26: The content and world additions

§8.4's committed picks, at stock configuration: Lootr, FTB Quests, RPG Tweaks (Durability, Enchant Limiter, Hunger), Structory, Gazebos. Chunky arrived in Task 25.

**Files:**
- Create: `mods/*.pw.toml` for each addition
- Modify: `docs/mods/register.json`, `index.toml`

- [ ] **Step 1: Resolve every name to a slug before installing anything**

```bash
node scripts/mc.mjs find "lootr"
node scripts/mc.mjs find "ftb quests"
node scripts/mc.mjs find "rpg tweaks durability"
node scripts/mc.mjs find "enchantment limiter"
node scripts/mc.mjs find "structory"
node scripts/mc.mjs find "gazebos"
```

"RPG Tweaks (Durability, Enchant Limiter, Hunger)" in §8.4 names a family, not one mod — `find` says how many projects it actually is and whether each has a 1.21.1 NeoForge build. Record the resolved slug and project id for each before proceeding; if a member has no build for our target, it is cut on field 4 and the other members are unaffected.

- [ ] **Step 2: Run the full protocol on each before installing**

For each resolved slug, in this order — the order matters, because a mod that fails field 7 should never reach `mods/`:

1. **Field 3, loader.** `find` already filtered to NeoForge; confirm the version file agrees after download.
2. **Field 4, maintenance.** From the `find` output. Anything `[STALE]` needs a written reason to proceed.
3. **Field 5, alternatives.** `node scripts/mc.mjs find "<what it does>"` and record what lost.
4. **Field 7, setting compliance.** Fetch and grep before installing, using Task 24 Step 2 and Step 3's commands with this mod's project id. FTB Quests is the one to check carefully — the FTB family ships technology-flavoured content in places.
5. **Field 2, platforms.** Check the mod's CurseForge listing by hand and record what is there. Modrinth-only download figures undercount by up to 6×.

- [ ] **Step 3: Install what passed**

```bash
packwiz mr install <slug> -y     # once per admitted slug
packwiz refresh
node scripts/mc.mjs mods
```

- [ ] **Step 4: Let the audit find the transitive dependencies**

```bash
node scripts/mc.mjs audit; echo "exit=$?"
```

FTB Quests requires FTB Library and FTB Teams; Structory requires Cristel Lib, which is already in the pack. Expected: `audit: FAIL <slug>: requires mod id "<id>", which nothing in the pack provides` for each missing one. Install each, then give each its own Tier C record naming its parent — §8.1 field 8 says every transitive dependency gets a record.

Repeat until `audit` reports no dependency failures. A dependency chain that does not terminate is itself a finding worth recording.

- [ ] **Step 5: Correct `side` by hand on every new entry**

```bash
grep -H "^side" mods/{lootr,ftb-quests,structory,gazebos}.pw.toml
```

Same reason as Task 25 Step 3. These are all content mods and should be `both`; anything marked `client` or `server` needs justification in the record.

- [ ] **Step 6: Record TerraBlender's deferral explicitly**

Already added in Task 25 Step 5. Confirm it renders:

```bash
grep -A2 "terrablender" docs/mods/register.md
```

Expected: it appears under "Rejected and deferred" with the reason, not silently absent. §8.4 held it back deliberately and a deliberate hold that is not written down reads as an oversight later.

- [ ] **Step 7: Regenerate and verify a clean audit**

```bash
node scripts/mc.mjs audit --write; echo "exit=$?"
```

Expected: `exit=0`, every mod covered, warnings either actioned or explained.

- [ ] **Step 8: Commit**

```bash
git add mods/ index.toml docs/mods/
git commit -m "feat: Lootr, FTB Quests, RPG Tweaks, Structory, Gazebos"
```

## Task 27: Put the protocol in CI

The protocol is only a protocol if it fails a build. Until this task it is a discipline someone has to remember.

**Files:**
- Modify: `.github/workflows/packwiz.yml`

- [ ] **Step 1: Confirm the audit is green locally first**

```bash
node scripts/mc.mjs audit --write
git diff --exit-code docs/mods/register.md && echo "register.md is current"
node scripts/mc.mjs audit; echo "exit=$?"
```

Expected: `register.md is current` and `exit=0`. CI cannot pass a check that does not pass here.

- [ ] **Step 2: Add the audit steps**

Insert after the "Lint Puffish Skills trees" step in `.github/workflows/packwiz.yml`:

```yaml
      - name: Mod admission audit
        run: node scripts/mc.mjs audit

      - name: Verify the mod register is current
        run: |
          node scripts/mc.mjs audit --write
          git diff --exit-code docs/mods/register.md docs/mods/register.json \
            || (echo "::error::the mod register is stale — run 'node scripts/mc.mjs audit --write' and commit" && exit 1)
```

CI has no `run/mods/`, so the jar-dependent checks report `jar not in run/mods/ ... jar checks skipped` as warnings rather than failing. Coverage, register currency, and the Modrinth maintenance data all still run — the checks that catch a mod added without a record, which is the failure mode this is guarding.

- [ ] **Step 3: Verify the workflow parses**

```bash
node -e "const t=require('fs').readFileSync('.github/workflows/packwiz.yml','utf8'); const n=(t.match(/^      - name:/gm)||[]).length; console.log(n+' steps'); if(!t.includes('mc.mjs audit')) throw new Error('audit step missing')"
```

Expected: a step count and no error.

- [ ] **Step 4: Commit and push, then watch the build**

```bash
git add .github/workflows/packwiz.yml
git commit -m "ci: enforce the mod admission protocol"
git push
gh run watch
```

Expected: green. A red build here is the protocol working — read the failure rather than weakening the check.

**Phase 3 checkpoint.** Every mod in the pack has a written record, the machine-checkable fields are enforced by CI, OQ-8 and OQ-9 are resolved with evidence, and the pack has grown from 57 to roughly seventy mods.
---

# Phase 4 — The inventory pass

Goal: observation, not documentation. Split by what each party can actually see — the census reads what is on disk and what the server reports, the play pass sees everything the census structurally cannot.

## Task 28: Boot-log triage

**Files:**
- Create: `scripts/lib/logtriage.mjs`
- Test: `scripts/test/logtriage.test.mjs`

Task 16 collected the raw WARN/ERROR lines by hand. This makes the classification reproducible, so "the full pack produces 40 warnings" can be diffed against the baseline's number instead of being a fact with no comparison.

- [ ] **Step 1: Write the failing test**

Create `scripts/test/logtriage.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLogLine, signature, classify, triage } from '../lib/logtriage.mjs';

const WARN = '[12:04:31] [main/WARN] [net.minecraft.server/]: Missing required dependency: owo';
const ERROR = '[12:04:32] [Render thread/ERROR] [mixin/]: Mixin apply for mod sodium failed';
const INFO = '[12:04:33] [main/INFO] [minecraft/MinecraftServer]: Done (41.2s)! For help, type "help"';

test('parseLogLine extracts level, source and message', () => {
  const parsed = parseLogLine(WARN);
  assert.equal(parsed.level, 'WARN');
  assert.equal(parsed.thread, 'main');
  assert.equal(parsed.message, 'Missing required dependency: owo');
});

test('parseLogLine returns null for a line that is not a log record', () => {
  assert.equal(parseLogLine('\tat java.base/java.lang.Thread.run(Thread.java:1583)'), null);
});

test('parseLogLine reads INFO too, so callers can filter rather than the parser', () => {
  assert.equal(parseLogLine(INFO).level, 'INFO');
});

test('signature strips numbers and quoted values so repeats collapse', () => {
  const a = signature('Loaded 41 recipes for "minecraft:crafting"');
  const b = signature('Loaded 903 recipes for "spell_engine:crafting"');
  assert.equal(a, b);
});

test('classify marks a missing dependency as real', () => {
  const result = classify(parseLogLine(WARN));
  assert.equal(result.verdict, 'real');
  assert.match(result.reason, /dependency/i);
});

test('classify marks a failed mixin apply as real', () => {
  assert.equal(classify(parseLogLine(ERROR)).verdict, 'real');
});

test('classify marks a known-benign pattern as benign with a reason', () => {
  const line = parseLogLine('[12:00:00] [main/WARN] [mixin/]: Reference map \'x-refmap.json\' for x.mixins.json could not be read');
  const result = classify(line);
  assert.equal(result.verdict, 'benign');
  assert.ok(result.reason.length > 0, 'a benign verdict must say why');
});

test('classify falls through to unknown rather than guessing', () => {
  const line = parseLogLine('[12:00:00] [main/WARN] [thing/]: Something nobody has seen before');
  assert.equal(classify(line).verdict, 'unknown');
});

test('triage groups by signature and counts repeats', () => {
  const log = [WARN, WARN, ERROR, INFO].join('\n');
  const result = triage(log);
  assert.equal(result.real.length, 2);
  assert.equal(result.real.find(r => /dependency/.test(r.message)).count, 2);
  assert.equal(result.total, 3);
});

test('triage ignores INFO lines', () => {
  assert.equal(triage(INFO).total, 0);
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `node --test scripts/test/logtriage.test.mjs`
Expected: FAIL — `Cannot find module '../lib/logtriage.mjs'`.

- [ ] **Step 3: Write the module**

Create `scripts/lib/logtriage.mjs`:

```js
// Sort a boot log's WARN and ERROR lines into real problems, known-benign
// noise, and unknowns. The unknown bucket is the useful one: it is the list of
// things nobody has decided about yet, and it should shrink between passes
// rather than being ignored.

const LINE = /^\[[^\]]+\]\s*\[([^/\]]+)\/(TRACE|DEBUG|INFO|WARN|ERROR|FATAL)\]\s*\[([^\]]*)\]:\s*(.*)$/;

export function parseLogLine(line) {
  const match = LINE.exec(line);
  if (!match) return null;
  return { thread: match[1], level: match[2], source: match[3], message: match[4] };
}

// Collapse lines that differ only in numbers, quoted names, hex ids and paths,
// so "Loaded 41 recipes" and "Loaded 903 recipes" count as one entry.
export function signature(message) {
  return message
    .replace(/"[^"]*"|'[^']*'/g, '"…"')
    .replace(/\b0x[0-9a-fA-F]+\b/g, '0x…')
    .replace(/\b\d+(\.\d+)?\b/g, 'N')
    .replace(/[A-Za-z]:[\\/][^\s]+|\/[^\s]{4,}/g, '<path>')
    .trim();
}

// Ordered: the first match wins, so specific rules go above general ones.
const RULES = [
  { verdict: 'real', pattern: /missing required dependency|unable to (load|resolve)|failed to load|mixin apply .* failed|could not (find|load) mod|incompatible|crash|caught exception|registry (override|conflict)|duplicate registration/i,
    reason: 'a dependency, mixin, registry or load failure — the pack is not doing what it declares' },
  { verdict: 'benign', pattern: /reference map .* could not be read/i,
    reason: 'a dev-time refmap is absent from a release jar; mixins still apply by name' },
  { verdict: 'benign', pattern: /unknown recipe category|no data fixer registered|missing pack\.mcmeta|found (a )?non-vanilla/i,
    reason: 'routine modded-datapack complaint with no runtime effect' },
  { verdict: 'benign', pattern: /experimental|deprecated|will be removed in/i,
    reason: 'a forward-compatibility notice, not a current fault' },
  { verdict: 'benign', pattern: /can'?t keep up|running \d+ms behind|is not responding/i,
    reason: 'tick-lag notice during worldgen; expected on a cold start' },
];

export function classify(parsed) {
  if (!parsed || (parsed.level !== 'WARN' && parsed.level !== 'ERROR' && parsed.level !== 'FATAL')) {
    return { verdict: 'ignored', reason: '' };
  }
  for (const rule of RULES) {
    if (rule.pattern.test(parsed.message)) return { verdict: rule.verdict, reason: rule.reason };
  }
  return { verdict: 'unknown', reason: 'no rule matched — needs a decision, then a rule' };
}

export function triage(logText) {
  const buckets = { real: new Map(), benign: new Map(), unknown: new Map() };
  let total = 0;

  for (const raw of logText.split(/\r?\n/)) {
    const parsed = parseLogLine(raw);
    const { verdict, reason } = classify(parsed);
    if (verdict === 'ignored') continue;

    total++;
    const key = `${parsed.level}|${parsed.source}|${signature(parsed.message)}`;
    const bucket = buckets[verdict];
    const existing = bucket.get(key);
    if (existing) existing.count++;
    else bucket.set(key, { level: parsed.level, source: parsed.source, message: parsed.message, reason, count: 1 });
  }

  const sorted = map => [...map.values()].sort((a, b) => b.count - a.count);
  return { real: sorted(buckets.real), benign: sorted(buckets.benign), unknown: sorted(buckets.unknown), total };
}

export function renderTriage(result) {
  const section = (title, rows) =>
    `### ${title} (${rows.length} distinct, ${rows.reduce((n, r) => n + r.count, 0)} lines)\n\n` +
    (rows.length
      ? rows.map(r => `- \`${r.level}\` **${r.source || 'unknown source'}** ×${r.count}\n  - ${r.message}\n  - _${r.reason}_`).join('\n')
      : '_none_') + '\n\n';

  return `## Boot triage\n\n${result.total} WARN/ERROR line(s) total.\n\n` +
    section('Real problems', result.real) +
    section('Unknown — needs a decision', result.unknown) +
    section('Known benign', result.benign);
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test scripts/test/logtriage.test.mjs`
Expected: PASS, 10 tests.

- [ ] **Step 5: Commit**

```bash
git add scripts/lib/logtriage.mjs scripts/test/logtriage.test.mjs
git commit -m "feat: boot-log triage"
```

## Task 29: `census`

Four outputs per §9.1. Two are mechanical and this task produces them; two are judgment and Task 32 writes them from this task's output.

**Files:**
- Create: `scripts/lib/census.mjs`
- Test: `scripts/test/census.test.mjs`

- [ ] **Step 1: Write the failing test**

Create `scripts/test/census.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bucketDataPaths, countLangKeys, findOverlaps, OVERLAP_GROUPS } from '../lib/census.mjs';

test('bucketDataPaths counts entries per namespace and registry directory', () => {
  const buckets = bucketDataPaths([
    'data/paladins/spell_engine/spell/heal.json',
    'data/paladins/spell_engine/spell/smite.json',
    'data/paladins/loot_table/chest.json',
    'assets/paladins/lang/en_us.json',
    'META-INF/neoforge.mods.toml',
  ]);
  assert.deepEqual(buckets, { 'paladins/spell_engine': 2, 'paladins/loot_table': 1 });
});

test('bucketDataPaths ignores directory entries with no file', () => {
  assert.deepEqual(bucketDataPaths(['data/x/recipe/']), {});
});

test('countLangKeys separates items, blocks, entities and everything else', () => {
  const counts = countLangKeys('{"item.x.sword":"Sword","block.x.forge":"Forge","entity.x.imp":"Imp","x.gui.title":"T"}');
  assert.deepEqual(counts, { item: 1, block: 1, entity: 1, other: 1 });
});

test('countLangKeys tolerates an unparseable lang blob rather than throwing', () => {
  assert.deepEqual(countLangKeys('not json at all'), { item: 0, block: 0, entity: 0, other: 0 });
});

test('findOverlaps reports a group whose members are all present', () => {
  const overlaps = findOverlaps(new Set(['better-combat', 'critical-strike', 'spell-engine']));
  const attack = overlaps.find(o => o.job === 'attack handling');
  assert.ok(attack, 'attack handling overlap not reported');
  assert.deepEqual(attack.present.sort(), ['better-combat', 'critical-strike']);
});

test('findOverlaps stays silent when only one member of a group is present', () => {
  assert.deepEqual(findOverlaps(new Set(['better-combat'])), []);
});

test('the overlap groups cover the four the spec names', () => {
  const jobs = OVERLAP_GROUPS.map(g => g.job);
  for (const job of ['attribute system', 'attack handling', 'equipment slots', 'mob scaling']) {
    assert.ok(jobs.includes(job), `${job} missing from OVERLAP_GROUPS`);
  }
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `node --test scripts/test/census.test.mjs`
Expected: FAIL — `Cannot find module '../lib/census.mjs'`.

- [ ] **Step 3: Write the module**

Create `scripts/lib/census.mjs`:

```js
// Counts and named highlights per mod, so the inventory rests on numbers rather
// than assumptions about what seventy-odd mods contain.
//
// The counts are read from the jars, not from the running server: no vanilla or
// NeoForge command enumerates a registry, and a KubeJS script that did would be
// custom content in a pack whose whole point right now is having none. What the
// live server contributes is the log and a handful of probe commands.
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { MODS_DIR, RUN_MODS_DIR, RUN_DIR, DOCS_DIR } from './paths.mjs';
import { readModEntries } from './pwtoml.mjs';
import { listEntries, readLangText, readModsToml } from './jar.mjs';
import { triage, renderTriage } from './logtriage.mjs';
import { rconSend } from './rcon.mjs';

// Where mods compete for the same job. Expensive surprises live here — two mods
// scaling the same mob, or two attribute systems disagreeing about what a
// number means, do not announce themselves in a log.
export const OVERLAP_GROUPS = [
  { job: 'attribute system', members: ['pufferfishs-attributes', 'spell-power-attributes', 'mob-dice-attributes'] },
  { job: 'attack handling', members: ['better-combat', 'critical-strike', 'combat-roll'] },
  { job: 'equipment slots', members: ['accessories', 'jewelry', 'artifacts', 'relics'] },
  { job: 'mob scaling', members: ['dungeon-difficulty', 'mob-dice-attributes'] },
  { job: 'class trees', members: ['pufferfishs-skills', 'more-rpg-classes', 'rpg-series'] },
  { job: 'loot containers', members: ['lootr', 'dungeon-difficulty'] },
  { job: 'structures', members: ['structory', 'gazebos', 'village-taverns'] },
];

export function bucketDataPaths(names) {
  const buckets = {};
  for (const name of names) {
    const match = /^data\/([^/]+)\/([^/]+)\/.+[^/]$/.exec(name);
    if (!match) continue;
    const key = `${match[1]}/${match[2]}`;
    buckets[key] = (buckets[key] ?? 0) + 1;
  }
  return buckets;
}

export function countLangKeys(langText) {
  const counts = { item: 0, block: 0, entity: 0, other: 0 };
  const match = langText.match(/\{[\s\S]*\}/);
  if (!match) return counts;
  let parsed;
  try { parsed = JSON.parse(match[0]); } catch { return counts; }
  for (const key of Object.keys(parsed)) {
    if (key.startsWith('item.')) counts.item++;
    else if (key.startsWith('block.')) counts.block++;
    else if (key.startsWith('entity.')) counts.entity++;
    else counts.other++;
  }
  return counts;
}

export function findOverlaps(presentSlugs) {
  return OVERLAP_GROUPS
    .map(group => ({ job: group.job, present: group.members.filter(m => presentSlugs.has(m)) }))
    .filter(group => group.present.length > 1);
}

async function probe(command) {
  try { return (await rconSend(command)).trim(); } catch (err) { return `(unavailable: ${err.message})`; }
}

export async function run() {
  const entries = await readModEntries(MODS_DIR);
  const rows = [];

  for (const entry of entries) {
    let buf;
    try { buf = await readFile(join(RUN_MODS_DIR, entry.filename)); }
    catch { rows.push({ ...entry, skipped: 'jar not on the server (client-side)' }); continue; }

    const names = listEntries(buf).map(e => e.name);
    rows.push({
      ...entry,
      registries: bucketDataPaths(names),
      lang: countLangKeys(readLangText(buf)),
      modIds: readModsToml(buf)?.modIds ?? [],
    });
  }

  const overlaps = findOverlaps(new Set(entries.map(e => e.slug)));

  let logText = '';
  try { logText = await readFile(join(RUN_DIR, 'logs', 'latest.log'), 'utf8'); } catch {}
  const boot = triage(logText);

  const probes = {
    'datapack list': await probe('datapack list'),
    'list': await probe('list'),
    'seed': await probe('seed'),
    'forge/neoforge tags': await probe('neoforge tags minecraft:item'),
  };

  const totals = rows.reduce((acc, r) => {
    acc.items += r.lang?.item ?? 0;
    acc.blocks += r.lang?.block ?? 0;
    acc.entities += r.lang?.entity ?? 0;
    for (const [key, n] of Object.entries(r.registries ?? {})) {
      const registry = key.split('/')[1];
      acc.registries[registry] = (acc.registries[registry] ?? 0) + n;
    }
    return acc;
  }, { items: 0, blocks: 0, entities: 0, registries: {} });

  const md =
`# Registry census

<!-- GENERATED — regenerate with: node scripts/mc.mjs census
     Counts are read from the jars in run/mods/. Client-side jars are not on the
     server and are listed as skipped; the play pass is the cross-check for what
     they register. -->

Generated against ${entries.length} mod(s), ${rows.filter(r => !r.skipped).length} of them server-side.

## Totals

| | Count |
|---|---|
| Named items | ${totals.items} |
| Named blocks | ${totals.blocks} |
| Named entities | ${totals.entities} |
${Object.entries(totals.registries).sort((a, b) => b[1] - a[1]).map(([k, v]) => `| \`${k}\` entries | ${v} |`).join('\n')}

## Per mod

| Mod | Items | Blocks | Entities | Registry directories |
|---|---|---|---|---|
${rows.map(r => r.skipped
  ? `| ${r.name} | — | — | — | _${r.skipped}_ |`
  : `| ${r.name} | ${r.lang.item} | ${r.lang.block} | ${r.lang.entity} | ${Object.entries(r.registries).map(([k, v]) => `\`${k}\`×${v}`).join(' ') || '—'} |`).join('\n')}

## Overlap map

Where more than one mod competes for the same job.

${overlaps.length
  ? overlaps.map(o => `- **${o.job}** — ${o.present.map(s => `\`${s}\``).join(', ')}`).join('\n')
  : '_no groups have more than one member present_'}

Which mod actually wins each of these is a play-pass question, not a census one.

## Live probes

${Object.entries(probes).map(([cmd, out]) => `**\`${cmd}\`**\n\n\`\`\`\n${out}\n\`\`\`\n`).join('\n')}

${renderTriage(boot)}
`;

  const outPath = join(DOCS_DIR, 'inventory', 'census.md');
  await mkdir(join(DOCS_DIR, 'inventory'), { recursive: true });
  await writeFile(outPath, md);
  console.log(`census: wrote ${outPath} — ${totals.items} items, ${overlaps.length} overlap group(s), ${boot.total} WARN/ERROR line(s)`);
  return 0;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test scripts/test/census.test.mjs`
Expected: PASS, 7 tests.

- [ ] **Step 5: Commit**

```bash
git add scripts/lib/census.mjs scripts/test/census.test.mjs
git commit -m "feat: registry census"
```

## Task 30: Boot the full pack and run the census

**Files:**
- Create: `docs/inventory/census.md` (generated)

- [ ] **Step 1: Cold boot the full pack**

```bash
node scripts/mc.mjs stop || true
rm -rf run/world run/logs
node scripts/mc.mjs mods
node scripts/mc.mjs start; echo "exit=$?"
```

Expected: `exit=0`. If it fails, bisect against the Phase 2 baseline — that boot was green with 57 mods, so the cause is in what Phase 3 added:

```bash
node scripts/mc.mjs mods --only <the-57-baseline-slugs>
node scripts/mc.mjs start
```

then add the new mods back in halves. Record what the bisect found in the inventory regardless.

- [ ] **Step 2: Confirm the harness still passes with the full pack**

```bash
node scripts/mc.mjs test; echo "exit=$?"
```

Expected: `mc5e: 5 passed, 0 failed`, `exit=0`. A change here means a new mod is interfering with datapack function loading — a finding, and a significant one.

- [ ] **Step 3: Generate the census**

```bash
node scripts/mc.mjs census
```

Expected: `docs/inventory/census.md` written, with a non-zero item count and at least the overlap groups whose members are both in the pack.

- [ ] **Step 4: Diff the boot triage against the baseline**

```bash
grep -c "^- \`WARN\`\|^- \`ERROR\`" docs/inventory/census.md
```

Compare against Task 16's count in `docs/inventory/2026-08-20-baseline-boot.md`. Every new **real** line and every new **unknown** line is attributable to a Phase 3 addition. Resolve the real ones now; carry the unknowns into Task 32.

- [ ] **Step 5: Commit**

Unlike the raw dumps, `census.md` is committed — it is the evidence Task 32's judgment rests on, and `mc.mjs census` regenerates it.

```bash
git add docs/inventory/census.md
git commit -m "docs: registry census against the full pack"
```

## Task 30b: Tier A implementation review

Moved here from Phase 3. §8.3: *"Tier A's implementation review and the Phase 4 inventory are the same effort, not two: 'what does this mod actually give us' is the inventory question."* It now runs once, against a booted pack, with `docs/inventory/census.md` open beside it.

**Files:**
- Modify: `docs/mods/register.json`

- [ ] **Step 1: For each Tier A mod, inspect what it registers**

```bash
node -e '
const slug = process.argv[1];
import("./scripts/lib/pwtoml.mjs").then(async pw => {
  const { readFile } = await import("node:fs/promises");
  const jar = await import("./scripts/lib/jar.mjs");
  const e = (await pw.readModEntries("mods")).find(m => m.slug === slug);
  const buf = await readFile(`run/mods/${e.filename}`);
  const names = jar.listEntries(buf).map(n => n.name);
  const bucket = {};
  for (const n of names) {
    const m = /^data\/[^/]+\/([^/]+)\//.exec(n);
    if (m) bucket[m[1]] = (bucket[m[1]] ?? 0) + 1;
  }
  const lang = JSON.parse((jar.readLangText(buf).match(/\{[\s\S]*\}/) ?? ["{}"])[0]);
  const items = Object.keys(lang).filter(k => k.startsWith("item.") || k.startsWith("block."));
  console.log(`${e.name}`);
  console.log(`  registry dirs: ${JSON.stringify(bucket)}`);
  console.log(`  named items/blocks: ${items.length}`);
  console.log(`  sample: ${items.slice(0, 8).join(", ")}`);
  console.log(`  mods.toml: ${JSON.stringify(jar.readModsToml(buf))}`);
});' <slug>
```

Run once per Tier A slug. The `registry dirs` bucket names what the mod contributes — `spell`, `loot_table`, `recipe`, `structure`, `origins`, `worldgen` — and the count says how much.

- [ ] **Step 2: Inspect the configuration surface**

```bash
ls run/config/ | grep -i "<mod name fragment>"
```

Nothing is tuned in this pass — §3 of the spec is explicit that stock defaults are the point. What is recorded is *what could be tuned*, because that is what Layer 2 will have to work with.

- [ ] **Step 3: Cross-check against the census**

```bash
grep -A1 "| <Mod name> |" docs/inventory/census.md
```

The census already counted this mod's items, blocks, entities and registry directories. Where the jar inspection and the census disagree, the census is measuring the same jars through different code — a disagreement is a bug in one of them and worth two minutes to resolve, not a rounding difference to wave through.

- [ ] **Step 4: Fill each Tier A record's `implementation` field**

```json
{
  "implementation": "Registers 41 spells under data/paladins/spell_engine/spell/. Hooks Spell Engine's caster interface and Spell Power Attributes. Config surface: run/config/paladins-and-priests.json5 (spell costs, cooldowns). Competes with More RPG Classes for the same class-name space — see the overlap map."
}
```

Three things per mod, in this order: **what it registers** (from Step 1's buckets and the census), **what it hooks** (from `mods.toml` dependencies plus the overlap map), and **its configuration surface** (from Step 2). Nothing is tuned — §3 of the spec makes stock defaults the point of this pass. What is recorded is *what could be tuned*, because that is what Layer 2 will have to work with.

- [ ] **Step 5: Regenerate and commit**

```bash
node scripts/mc.mjs audit --write; echo "exit=$?"
git add docs/mods/register.json docs/mods/register.md
git commit -m "docs: Tier A implementation review against the booted pack"
```

Expected: `exit=0`. Task 32's 5e gap map cites these fields, so an empty `implementation` on a Tier A mod leaves a gap-map row with no evidence behind it.

## Task 31a: The smoke gate — human, and it gates

Human, and not skippable. `CLAUDE.md` is explicit: the suite verifies functions, not seams — it cannot exercise mod event dispatch, client jar delivery, loot grants or attribute application, and four of this project's real bugs were found only by a human playing against a green suite.

This half is small and it gates, because it is the only thing that can catch a wrong `side` value. That is trap #7: a wrong `side` breaks every client install and is completely invisible to the headless server, and it has already cost this project once. If it is wrong, Phase 3's mod list is wrong, and finding that out after the inventory is written means rewriting the inventory.

**Files:**
- Create: `docs/inventory/play-pass.md`

- [ ] **Step 1: Build the client instance**

```bash
node scripts/mc.mjs client
packwiz serve
```

Then follow the printed Prism instructions in a second terminal. `packwiz serve` must stay running while the instance launches. Set the instance's memory to 6G — the headless server is using 6G of the machine's 63G at the same time.

- [ ] **Step 2: Hand the author the smoke check and wait**

Roughly fifteen minutes. Four questions, and nothing downstream proceeds until they are answered:

1. Does the instance **install** — does `packwiz-installer` resolve and download the whole list without error?
2. Does it **launch** to the main menu, with no mod erroring on load?
3. Does it **join** the local server, and does the server accept the connection without a version or mod-list mismatch?
4. Is any mod **missing** on the client that should be there, or present that should not be? This is the `side` check.

- [ ] **Step 3: Act on the answer before going further**

A failure here is a Phase 3 defect, not a Phase 4 finding. Fix the `side` value in the offending `mods/*.pw.toml`, `packwiz refresh`, re-export, and repeat Step 2. Record every correction in the mod's register record — Modrinth's metadata said one thing and the jar said another, and that disagreement is worth keeping.

- [ ] **Step 4: Open the play-pass document and commit**

Create `docs/inventory/play-pass.md` with a "Smoke gate" section recording what was observed, including any `side` correction made.

```bash
git add docs/inventory/play-pass.md mods/ index.toml docs/mods/
git commit -m "docs: client smoke gate passed"
```

## Task 31b: The depth pass — human, unhurried

Runs while Task 32's mechanical sections are being drafted. Nothing blocks on it until Task 32 is revised.

**Files:**
- Modify: `docs/inventory/play-pass.md`

- [ ] **Step 1: Hand the author the depth checklist**

Do not attempt to answer these from the census or from mod documentation, and do not report any of them as verified without a human having seen it.

1. **Neo Origins.** With our content parked, what appears at character creation — an empty selector, a default origin, or nothing at all?
2. **Pufferfish's Skills.** With `categories: []`, is there a skill screen at all, and what does it say?
3. **Class content.** Cast one ability from each class family — RPG Series and More RPG Classes. What is actually in them? How are they accessed — a keybind, a spellbook item, a hotbar?
4. **Combat feel.** Better Combat, Combat Roll and Critical Strike stacked at stock configuration. Do they compose or fight each other?
5. **Is there anything to do?** World and encounter content is still an empty column in the foundation spec. Walk somewhere. Is there content, or is it vanilla terrain with modded items in it?
6. **Anything unexpected.** Especially anything the census reported that is not there, or that is there and the census missed.

- [ ] **Step 2: Write down what they report, verbatim where it matters**

Add one section per item to `docs/inventory/play-pass.md`, recording what was observed rather than what was expected. Where the census and the play pass disagree, trust the human and note the disagreement — that is the cross-check §11 of the spec relies on for client-registered content the census structurally undercounts.

- [ ] **Step 3: Commit**

```bash
git add docs/inventory/play-pass.md
git commit -m "docs: play pass observations"
```

---

# Phase 5 — Deliverables

## Task 32: The inventory document

**Files:**
- Create: `docs/inventory/2026-08-20-mod-inventory.md`

This is the artifact the whole plan exists to produce. The census and the play pass are its evidence; this is where the judgment goes.

**Steps 1–3 run while Task 31b is still in the author's hands** — they need only the census, `register.json` and the Task 30b implementation fields. Step 4 needs the depth pass, so it waits, and Steps 2 and 3 are revised against whatever the depth pass contradicts before the commit in Step 5.

- [ ] **Step 1: Assemble the mechanical sections**

Write `docs/inventory/2026-08-20-mod-inventory.md` opening with:

- **Boot health.** From `docs/inventory/census.md`'s triage section plus the baseline diff from Task 30 Step 4. Real problems, their status, and the unknowns still outstanding.
- **Registry census summary.** The totals table, plus the five or six per-mod rows that were surprising in either direction. Link to `census.md` for the full table rather than duplicating it.

- [ ] **Step 2: Write the overlap map**

`census.md` names which groups have more than one member present. This section says what that *means*, and it is the section where expensive surprises are cheapest to find:

- Pufferfish's Attributes vs Spell Power Attributes vs the vanilla attribute system — do they define compatible numbers, or three scales that disagree?
- Better Combat vs Critical Strike on attack handling — which one resolves a hit, and does the other still fire?
- Accessories vs Jewelry vs Artifacts vs Relics on equipment slots — one slot system or four?
- Dungeon Difficulty vs Mob Dice Attributes, both scaling mobs — additive, multiplicative, or one silently winning?

For each, state what was observed, what remains unknown, and what it would cost to find out. An honest "unknown, and here is how to check" is worth more than a guess.

- [ ] **Step 3: Write the 5e gap map**

The section that determines whether the races plan resumes. For each subsystem Layer 2 claims to own, one row:

| Subsystem | A mod already provides it | Partially | Not touched | Evidence |
|---|---|---|---|---|
| Races | | | | |
| Classes | | | | |
| Spells | | | | |
| Rest | | | | |
| Death | | | | |
| AC | | | | |
| Saving throws | | | | |
| Skills | | | | |
| Proficiency | | | | |

Every row cites its evidence — a census count, a Tier A record's `implementation` field, or a play-pass observation. A row with no evidence is an assumption, and assumptions are what this whole phase exists to replace.

- [ ] **Step 4: Write the revised next steps**

Explicitly re-rank what is queued, and answer three questions in writing:

1. Does `docs/superpowers/plans/2026-08-03-phb-races.md` resume as written, get rewritten, or get shelved? The plan is paused at Task 1 and Phase 5 decides its fate on evidence.
2. Which of OQ-1 through OQ-7 and OQ-10 through OQ-13 has the inventory answered, and which has it made urgent? OQ-2 (world and creature content) is the one most likely to have moved — play-pass item 6 speaks directly to it.
3. What is the next thing to build, and what is the evidence for it?

- [ ] **Step 5: Commit**

```bash
git add docs/inventory/2026-08-20-mod-inventory.md
git commit -m "docs: mod inventory — boot health, census, overlaps, 5e gap map"
```

## Task 33: Close OQ-9 and correct the foundation spec

**Files:**
- Modify: `docs/open-questions.md`
- Modify: `docs/superpowers/specs/2026-08-02-mc5e-foundation-design.md`

- [ ] **Step 1: Close OQ-9**

Rewrite `## OQ-9 · Sodium or Embeddium 🟢` to ✅ CLOSED with a **Resolved 2026-08-20** line recording:

- **Sodium**, not Embeddium.
- The evidence: Sodium 0.8.12 for 1.21.1 NeoForge on 2026-07-06; Embeddium 1.0.15 for the same target on 2025-01-24, based on Sodium 0.5.8, active branch `21.4/neoforge`.
- The pack evidence: ATM10 ships Embeddium because it was assembled in 2024, before Sodium had a NeoForge build; ATM: To The Sky replaced Embeddium and Monocle with Sodium in 2.0.0.
- The fallback ladder: Sodium 0.6.13 (2025-04-04) if Task 31 found render breakage, **not** Embeddium.
- Whether Task 31 actually found any.

OQ-8 was closed in Task 24.

- [ ] **Step 2: Correct §10 of the foundation spec**

Three corrections, each verified in Phase 3:

- **Remove Noisium.** It is listed there and no 1.21.1 build exists.
- **Add ScalableLux** as a light-engine row. The spec has no light-engine entry at all; ScalableLux is the maintained Starlight port, NeoForge 1.21.1, and operates on both sides — for a 50+ player server that is a server-tick improvement, not only a client one.
- **Add Iris** to the shaders row, noting the small deliberate divergence: the foundation spec puts shaders out of scope, and Iris is added without a shaderpack so the capability exists without the pack shipping one.

- [ ] **Step 3: Add the §11 divergence register rows**

One row each, with rationale:

| Divergence | Rationale |
|---|---|
| Embeddium evaluated and rejected on maintenance grounds | Its 1.21.1 NeoForge build predates roughly half the pack's mod list |
| Noisium removed from the stack | No 1.21.1 build exists |
| ScalableLux added; the spec had no light engine | Maintained Starlight port, both sides, server-tick benefit |
| Iris added despite shaders being out of scope | Capability without a shipped shaderpack |
| `config/` copied into `run/` rather than linked | Linking lets ~70 mods write generated defaults into the tracked tree, where packwiz indexes them and ships them to clients |
| The load tag retargeted to `mc5e:test/init` rather than parked | Parking it leaves the test objectives undeclared, and an undeclared objective makes `assert_eq` no-op silently — a green suite with zero assertions |
| `docs/mods/register.md` generated from `register.json` | Parsing hand-written markdown to enforce the machine fields would be fragile, and the fragility shows up as a check that quietly stops checking |

Add any further divergence Phase 3 or 4 produced — a mod cut, a mod substituted, a `side` value overridden against Modrinth's metadata.

- [ ] **Step 4: Commit**

```bash
git add docs/open-questions.md docs/superpowers/specs/2026-08-02-mc5e-foundation-design.md
git commit -m "docs: close OQ-9, correct the foundation spec stack and divergence register"
```

## Task 34: Rewrite the handoff

**Files:**
- Modify: `docs/NEXT-SESSION.md`

The current version points at `/Users/kianalikhani/Development/Minecraft/mc5e` and instructs execution of a 13-task races plan whose fate Task 32 has just decided.

- [ ] **Step 1: Rewrite it**

Replace the whole file with:

- **What is proven.** The pack boots; the toolchain runs on Windows, macOS and Linux; every mod carries an admission record enforced by CI; the harness self-test passes with a floor. Cite the commits.
- **What was found.** A three-line summary of the inventory's gap map and overlap map, linking to `docs/inventory/2026-08-20-mod-inventory.md`.
- **What is next.** Task 32 Step 4's answer, not a restatement of the old plan.
- **The state of the parked layer.** Where it is, how to unpark it, and what must be restored alongside it — `load.json`, `config/puffish_skills/config.json`, `run_all.mcfunction`, and the assertion floor in `scripts/lib/test.mjs`, which must rise when the content suites come back.
- **Environment.** Windows, Node 20, Java 21, packwiz on PATH; `node scripts/mc.mjs setup` bootstraps `run/` from empty on any machine. No macOS paths.

- [ ] **Step 2: Verify no stale references survive anywhere**

```bash
grep -rn "kianalikhani\|/Users/\|mc\.sh\|python3" docs/*.md CLAUDE.md README.md 2>/dev/null | grep -v "docs/superpowers/"
```

Expected: no output. Hits inside `docs/superpowers/specs/` and `docs/superpowers/plans/` are historical records of decisions and are left alone.

- [ ] **Step 3: Full verification before handing off**

```bash
node --test scripts/test/
node scripts/mc.mjs lint
node scripts/mc.mjs audit
packwiz refresh && git diff --exit-code index.toml
node scripts/mc.mjs start && node scripts/mc.mjs test && node scripts/mc.mjs stop
```

Expected: every one green, and `mc5e: 5 passed, 0 failed` from the last.

- [ ] **Step 4: Commit**

```bash
git add docs/NEXT-SESSION.md
git commit -m "docs: rewrite the handoff on inventory evidence"
```

---

## Definition of done

- [ ] The pack boots at pure mod defaults with no 5e content loaded.
- [ ] `node scripts/mc.mjs setup` bootstraps `run/` from empty on Windows, macOS and Linux; no bash, no Python.
- [ ] `node --test scripts/test/` is green, and CI runs it.
- [ ] `node scripts/mc.mjs test` reports 5 passed, 0 failed, and the assertion floor has been seen to fail when raised.
- [ ] Every mod in `mods/` has a record in `docs/mods/register.json`; `audit` exits 0; CI enforces both.
- [ ] OQ-8 and OQ-9 are closed with recorded evidence.
- [ ] `docs/inventory/2026-08-20-mod-inventory.md` exists with all four sections, each citing evidence.
- [ ] The Task 31a smoke gate was passed **by a human** before Task 32 was written, and any `side` correction it forced is recorded.
- [ ] The Task 31b depth pass was performed **by a human**, and nothing in the inventory is claimed as verified in-game that was not.
- [ ] Every Tier A record has a non-empty `implementation` field, written in Task 30b against the booted pack.
- [ ] Every true-orphan library was cut; every true-orphan content mod was decided by the author, not automatically.
- [ ] `docs/NEXT-SESSION.md` answers what is next, on evidence.
- [ ] `parked/README.md` records every parked path and how to unpark.
