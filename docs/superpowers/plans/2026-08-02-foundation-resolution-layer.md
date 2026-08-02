# mc5e Foundation & Resolution Layer — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a bootable NeoForge 1.21.1 modpack with a working D&D 5e resolution layer — ability scores, point-buy creation, d20 rolls, saving throws, skill checks, and AC — proven end-to-end by one playable race and one class.

**Architecture:** The pack follows [packwiz](https://github.com/packwiz/packwiz) conventions — the repo root is the Minecraft instance root, and `mods/` holds TOML metadata rather than jars, so the pack is diffable in git. The 5e rules live in `kubejs/data/mc5e/`, built on scoreboards, `/random`, and macro functions. **Tasks 1–8 depend on no mod except KubeJS** and are pure vanilla command logic. Tasks 9–11 build the real pack and prove the datapack integrates with Pufferfish's Skills and Neo Origins. This ordering front-loads fast, deterministic work and defers mod-integration risk to the end.

**Tech Stack:** Minecraft Java 1.21.1 · NeoForge · packwiz · KubeJS · mcfunction with macro functions.

## Global Constraints

- **Minecraft version: 1.21.1, pinned.** Never target 1.21.2+, 1.21.11, or 26.x. Verified 2026-08-02: the RPG mod ecosystem exists only on 1.21.1.
- **Mod loader: NeoForge.** Reject Fabric-only mods.
- **Datapack format: 48.** Directories are **singular** — `data/mc5e/function/`, not `functions/`. The plural form was renamed in format 48.
- **Attribute IDs use the `generic.` prefix** — `minecraft:generic.armor`. The prefix was dropped in 1.21.2; do not use the short form.
- **Setting: medieval high fantasy only.** No electricity, RF/FE energy, oil, chemistry-as-industry, firearms, computers, or space. Mechanical/clockwork is permitted.
- **Performance budget (hard):** nothing recomputes per tick. Derived values are computed on change only. A check at resolve time costs at most one `/random`, two scoreboard reads, and one comparison. If a check needs more than two cached reads, precompute instead.
- **Scoreboard objective names stay ≤ 16 characters.**
- **Portability rule:** 5e logic goes in the datapack, never in mod-specific config, wherever a choice exists. This is what survives the eventual 26.x migration.
- **Ability score modifier formula:** `mod = (score + 10) / 2 - 10`. Integer division truncates toward zero, so the naive `(score - 10) / 2` is wrong for scores below 10. This form is correct across the full 1–30 range.
- **Proficiency bonus formula:** `prof = 2 + (level - 1) / 4`.

- **Macro-function `$` prefix is per-line, and a wrong one is fatal at load time.**
  A line gets the leading `$` **only if it contains a `$(...)` substitution**. A
  `$`-prefixed line with no substitution throws
  `IllegalArgumentException: Macro without variables`, which fails the whole
  function at **load** — so its assertions silently vanish and the suite reports a
  misleadingly clean total. Lines without a substitution are ordinary commands and
  must have no prefix.

- **Test suites operate on a marker entity, never a fake player.** `execute as $t` is
  invalid Minecraft syntax — `$` is not legal in the entity-selector grammar, so
  `execute as` cannot bind `@s` to a fake scoreboard player. Every function under
  `core/`, `dice/`, `check/`, `ac/`, `creation/`, `race/` and `class/` operates on
  `@s`, so its tests need a real entity. **Every test suite must open with
  `function mc5e:test/subject` and close with `function mc5e:test/subject_end`**,
  and address the subject as `@e[tag=mc5e_test_t]` (or
  `@e[tag=mc5e_test_t,limit=1]` as an `assert_eq` holder). Worked example:
  `kubejs/data/mc5e/function/test/suite/mods.mcfunction`, committed in Task 2.
  Holders used only with `scoreboard players set` and `assert_eq` — `$band`,
  `$range` — are fine as fake players and need no entity.

- **The expected pass count is the integrity check, not a nicety.** `assert_eq`
  **silently no-ops when its objective does not exist** — neither pass nor fail
  increments, so a suite asserting against a misspelled or not-yet-declared
  objective reports a clean `N passed, 0 failed, exit 0`. A red step can
  therefore show a **false green**. Two consequences, both mandatory: declare
  objectives in `init.mcfunction` **before** running the red step, and treat any
  deviation from a task's stated cumulative total (6, 12, 18, 23, 26, 30, 44, 47,
  51) as a failure even when 0 failed — a low total means assertions vanished.

## Blocked work — not in this plan

Two open questions gate later work and are deliberately excluded (see `docs/open-questions.md`):
- **OQ-1 (death and resurrection)** — undesigned. Nothing here touches death handling.
- **OQ-2 (world and creature content)** — undecided. No dungeon, structure, or creature mods are installed in Task 9.

---

## File Structure

**This follows packwiz conventions, not a bespoke layout.** Reference implementations: [Create Astral](https://github.com/Laskyyy/Create-Astral) and [Fabulously Optimized](https://github.com/Fabulously-Optimized/fabulously-optimized), both packwiz-based and actively maintained.

Two conventions drive everything below:

1. **The repo root is the Minecraft instance root.** `mods/`, `config/`, and `kubejs/` mirror the real game directory. There is no wrapper `pack/` folder.
2. **Jars are never committed.** `mods/` holds `.pw.toml` metadata files — name, side, hash, and update source. packwiz resolves and downloads the actual jars. This is what makes the pack diffable and reviewable in git.

Our 5e datapack lives in **`kubejs/data/`**, which per the [KubeJS wiki](https://kubejs.com/wiki/folder-structure/data) *"acts just like the data folder inside of a datapack — however, it will always load"* and reloads with `/reload`. KubeJS is already a required mod, so this costs no new dependency and needs no `pack.mcmeta`.

```
/
├── pack.toml                           # Task 9 — packwiz pack manifest
├── index.toml                          # Task 9 — generated by `packwiz refresh`, committed
├── .packwizignore                      # Task 9
├── mods/                               # Task 9 — *.pw.toml metadata only, no jars
├── config/
│   ├── originpacks/mc5e/               # Task 10 — Neo Origins content pack
│   └── puffish_skills/categories/      # Task 11 — class trees
├── .github/workflows/packwiz.yml       # Task 9 — CI build
├── docs/                               # existing — spec, research, plans
└── kubejs/
    └── data/
        ├── minecraft/tags/function/
        │   └── load.json                    # Task 1 — runs init on load
        └── mc5e/function/
            ├── init.mcfunction              # Task 1 — objectives + constants
            ├── core/
            │   ├── derive_mods.mcfunction   # Task 2
            │   └── derive_prof.mcfunction   # Task 3
            ├── dice/
            │   ├── d20.mcfunction           # Task 4
            │   ├── keep_high.mcfunction     # Task 4
            │   ├── keep_low.mcfunction      # Task 4
            │   ├── d20_adv.mcfunction       # Task 4
            │   └── d20_dis.mcfunction       # Task 4
            ├── check/
            │   ├── resolve.mcfunction       # Task 5
            │   ├── save.mcfunction          # Task 5 (macro)
            │   └── skill.mcfunction         # Task 6 (macro)
            ├── ac/
            │   ├── recalc.mcfunction        # Task 7
            │   └── apply.mcfunction         # Task 7 (macro)
            ├── creation/
            │   ├── start.mcfunction         # Task 8
            │   ├── cost.mcfunction          # Task 8 (macro)
            │   ├── set_score.mcfunction     # Task 8 (macro)
            │   └── finish.mcfunction        # Task 8
            ├── race/dwarf/
            │   └── apply.mcfunction         # Task 10
            ├── class/fighter/
            │   ├── l1_style.mcfunction      # Task 11
            │   ├── l2_surge.mcfunction      # Task 11
            │   └── l5_extra.mcfunction      # Task 11
            └── test/
                ├── run_all.mcfunction       # Task 1
                ├── begin.mcfunction         # Task 1
                ├── end.mcfunction           # Task 1
                ├── assert_eq.mcfunction     # Task 1 (macro)
                ├── fail.mcfunction          # Task 1 (macro)
                └── suite/
                    ├── mods.mcfunction      # Task 2
                    ├── prof.mcfunction      # Task 3
                    ├── dice.mcfunction      # Task 4
                    ├── save.mcfunction      # Task 5
                    ├── skill.mcfunction     # Task 6
                    ├── ac.mcfunction        # Task 7
                    ├── creation.mcfunction  # Task 8
                    ├── race.mcfunction      # Task 10
                    └── fighter.mcfunction   # Task 11
```

**Responsibility split:** `core/` derives cached values and runs only on change. `dice/` and `check/` are the resolve-time hot path. `creation/` runs once per character. `test/` is the harness plus one suite file per subsystem — suites stay separate so a failing subsystem is obvious from the output.

---

## How to run the tests

Every task is verified the same way.

**Tasks 1–8 need no mods**, but they do need KubeJS, since `kubejs/data/` is what loads our functions. So the test server runs NeoForge with exactly one mod until Task 9 adds the rest.

Set up once:

```bash
# 1.21.1 server with the NeoForge installer, plus KubeJS only.
mkdir -p ~/mc5e-test && cd ~/mc5e-test
echo "eula=true" > eula.txt
# Install NeoForge for 1.21.1, then drop the KubeJS jar into mods/
java -Xmx2G -jar server.jar nogui
```

Symlink the repo's `kubejs/` directory into the server so edits apply without copying:

```bash
ln -sfn /Users/kianalikhani/Development/Minecraft/mc5e/kubejs ~/mc5e-test/kubejs
```

In the server console (or in-game as an op):

```
/reload
/function mc5e:test/run_all
```

Expected output on success: `[mc5e] PASS <n>/<n>`. Any failure prints a red `[FAIL] <message>` line before the summary.

---

## Task 1: Datapack skeleton and test harness

Nothing can be test-driven until there is a way to assert. This task builds the harness first, and its own deliverable is a green run with zero tests registered.

**Files:**
- Create: `kubejs/data/minecraft/tags/function/load.json`
- Create: `kubejs/data/mc5e/function/init.mcfunction`
- Create: `kubejs/data/mc5e/function/test/run_all.mcfunction`
- Create: `kubejs/data/mc5e/function/test/begin.mcfunction`
- Create: `kubejs/data/mc5e/function/test/end.mcfunction`
- Create: `kubejs/data/mc5e/function/test/assert_eq.mcfunction`
- Create: `kubejs/data/mc5e/function/test/fail.mcfunction`
- Create: `.gitignore`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - Objective `mc5e.const` holding constants on fake players `$two` (=2) and `$four` (=4).
  - Objectives `mc5e.test.pass` and `mc5e.test.fail`, counted on fake player `$test`.
  - `mc5e:test/assert_eq` — macro function. Params: `holder` (string, scoreboard holder name), `obj` (string, objective name), `val` (int, expected value), `msg` (string, failure description). Increments pass or calls fail.
  - `mc5e:test/run_all` — entry point. Later tasks each append one `function mc5e:test/suite/<name>` line.

- [ ] **Step 1: Wire init to run on load**

No `pack.mcmeta` is needed — `kubejs/data/` always loads and is not a standalone datapack.

`kubejs/data/minecraft/tags/function/load.json`:

```json
{
  "values": ["mc5e:init"]
}
```

- [ ] **Step 2: Create init with constants**

`kubejs/data/mc5e/function/init.mcfunction`:

```mcfunction
# Constants for integer division. Scoreboard /= requires a score, not a literal.
scoreboard objectives add mc5e.const dummy "mc5e constants"
scoreboard players set $two mc5e.const 2
scoreboard players set $four mc5e.const 4

# Test counters
scoreboard objectives add mc5e.test.pass dummy "mc5e tests passed"
scoreboard objectives add mc5e.test.fail dummy "mc5e tests failed"

tellraw @a {"text":"[mc5e] datapack loaded","color":"gray"}
```

- [ ] **Step 3: Create the assertion helper**

`kubejs/data/mc5e/function/test/assert_eq.mcfunction`:

```mcfunction
$execute if score $(holder) $(obj) matches $(val)..$(val) run scoreboard players add $test mc5e.test.pass 1
$execute unless score $(holder) $(obj) matches $(val)..$(val) run function mc5e:test/fail {msg:"$(msg)",obj:"$(obj)",holder:"$(holder)"}
```

`kubejs/data/mc5e/function/test/fail.mcfunction`:

```mcfunction
scoreboard players add $test mc5e.test.fail 1
$tellraw @a [{"text":"[FAIL] ","color":"red"},{"text":"$(msg) — got ","color":"white"},{"score":{"name":"$(holder)","objective":"$(obj)"},"color":"yellow"}]
```

- [ ] **Step 4: Create begin, end, and the runner**

`kubejs/data/mc5e/function/test/begin.mcfunction`:

```mcfunction
scoreboard players set $test mc5e.test.pass 0
scoreboard players set $test mc5e.test.fail 0
```

`kubejs/data/mc5e/function/test/end.mcfunction`:

```mcfunction
execute if score $test mc5e.test.fail matches 0 run tellraw @a [{"text":"[mc5e] PASS ","color":"green"},{"score":{"name":"$test","objective":"mc5e.test.pass"},"color":"green"}]
execute unless score $test mc5e.test.fail matches 0 run tellraw @a [{"text":"[mc5e] FAILED ","color":"red"},{"score":{"name":"$test","objective":"mc5e.test.fail"},"color":"red"},{"text":" of ","color":"white"},{"score":{"name":"$test","objective":"mc5e.test.pass"},"color":"white"}]
```

`kubejs/data/mc5e/function/test/run_all.mcfunction`:

```mcfunction
function mc5e:test/begin
function mc5e:test/end
```

- [ ] **Step 5: Create .gitignore**

`.gitignore`:

```
# Resolved jars are never committed — packwiz fetches them from mods/*.pw.toml,
# and those .pw.toml files ARE tracked. Only the binaries are ignored.
*.jar
*.mrpack

# Local test server
/run/
```

- [ ] **Step 6: Verify the harness runs green**

Run in the server console:

```
/reload
/function mc5e:test/run_all
```

Expected: `[mc5e] PASS 0`. Zero tests registered, zero failures — the harness works.

- [ ] **Step 7: Verify the harness can actually fail**

This is the important half. A harness that cannot report failure is worthless. Run:

```
/scoreboard objectives add mc5e.tmp dummy
/scoreboard players set $probe mc5e.tmp 5
/function mc5e:test/assert_eq {holder:"$probe",obj:"mc5e.tmp",val:99,msg:"deliberate failure"}
```

Expected: a red `[FAIL] deliberate failure — got 5` line. Then clean up:

```
/scoreboard objectives remove mc5e.tmp
```

- [ ] **Step 8: Commit**

```bash
git add kubejs/ .gitignore
git commit -m "feat: datapack skeleton and mcfunction test harness"
```

---

## Task 2: Ability scores and modifier derivation

**Files:**
- Modify: `kubejs/data/mc5e/function/init.mcfunction`
- Create: `kubejs/data/mc5e/function/core/derive_mods.mcfunction`
- Create: `kubejs/data/mc5e/function/test/suite/mods.mcfunction`
- Modify: `kubejs/data/mc5e/function/test/run_all.mcfunction`

**Interfaces:**
- Consumes: `mc5e.const` `$two` from Task 1; `mc5e:test/assert_eq` from Task 1.
- Produces:
  - Score objectives `mc5e.str`, `mc5e.dex`, `mc5e.con`, `mc5e.int`, `mc5e.wis`, `mc5e.cha` (raw scores, 1–30).
  - Modifier objectives `mc5e.str_mod`, `mc5e.dex_mod`, `mc5e.con_mod`, `mc5e.int_mod`, `mc5e.wis_mod`, `mc5e.cha_mod`.
  - `mc5e:core/derive_mods` — recomputes all six modifiers for `@s`. **Callers must invoke this after any score change.** Never called per tick.

- [ ] **Step 1: Write the failing test**

`kubejs/data/mc5e/function/test/suite/mods.mcfunction`:

```mcfunction
# Boundary cases across the full range. The naive (score-10)/2 formula
# breaks below 10 because integer division truncates toward zero.
scoreboard players set @e[tag=mc5e_test_t] mc5e.str 10
scoreboard players set @e[tag=mc5e_test_t] mc5e.dex 9
scoreboard players set @e[tag=mc5e_test_t] mc5e.con 8
scoreboard players set @e[tag=mc5e_test_t] mc5e.int 7
scoreboard players set @e[tag=mc5e_test_t] mc5e.wis 20
scoreboard players set @e[tag=mc5e_test_t] mc5e.cha 3
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_mods

function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.str_mod",val:0,msg:"score 10 -> mod 0"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.dex_mod",val:-1,msg:"score 9 -> mod -1"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.con_mod",val:-1,msg:"score 8 -> mod -1"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.int_mod",val:-2,msg:"score 7 -> mod -2"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.wis_mod",val:5,msg:"score 20 -> mod +5"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.cha_mod",val:-4,msg:"score 3 -> mod -4"}
```

Register it in `run_all.mcfunction`:

```mcfunction
function mc5e:test/begin
function mc5e:test/suite/mods
function mc5e:test/end
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```
/reload
/function mc5e:test/run_all
```

Expected: FAIL. The `mc5e.str` objective does not exist yet and `mc5e:core/derive_mods` is undefined, so `/reload` will report an unknown-function error for the suite.

- [ ] **Step 3: Add objectives to init**

Append to `kubejs/data/mc5e/function/init.mcfunction`, before the `tellraw` line:

```mcfunction
# Ability scores (raw, 1-30)
scoreboard objectives add mc5e.str dummy "Strength"
scoreboard objectives add mc5e.dex dummy "Dexterity"
scoreboard objectives add mc5e.con dummy "Constitution"
scoreboard objectives add mc5e.int dummy "Intelligence"
scoreboard objectives add mc5e.wis dummy "Wisdom"
scoreboard objectives add mc5e.cha dummy "Charisma"

# Derived modifiers
scoreboard objectives add mc5e.str_mod dummy "STR mod"
scoreboard objectives add mc5e.dex_mod dummy "DEX mod"
scoreboard objectives add mc5e.con_mod dummy "CON mod"
scoreboard objectives add mc5e.int_mod dummy "INT mod"
scoreboard objectives add mc5e.wis_mod dummy "WIS mod"
scoreboard objectives add mc5e.cha_mod dummy "CHA mod"
```

- [ ] **Step 4: Implement modifier derivation**

`kubejs/data/mc5e/function/core/derive_mods.mcfunction`:

```mcfunction
# mod = (score + 10) / 2 - 10
# Adding 10 first keeps the dividend positive across scores 1-30, so
# integer truncation equals floor and negative modifiers come out right.

scoreboard players operation @s mc5e.str_mod = @s mc5e.str
scoreboard players add @s mc5e.str_mod 10
scoreboard players operation @s mc5e.str_mod /= $two mc5e.const
scoreboard players remove @s mc5e.str_mod 10

scoreboard players operation @s mc5e.dex_mod = @s mc5e.dex
scoreboard players add @s mc5e.dex_mod 10
scoreboard players operation @s mc5e.dex_mod /= $two mc5e.const
scoreboard players remove @s mc5e.dex_mod 10

scoreboard players operation @s mc5e.con_mod = @s mc5e.con
scoreboard players add @s mc5e.con_mod 10
scoreboard players operation @s mc5e.con_mod /= $two mc5e.const
scoreboard players remove @s mc5e.con_mod 10

scoreboard players operation @s mc5e.int_mod = @s mc5e.int
scoreboard players add @s mc5e.int_mod 10
scoreboard players operation @s mc5e.int_mod /= $two mc5e.const
scoreboard players remove @s mc5e.int_mod 10

scoreboard players operation @s mc5e.wis_mod = @s mc5e.wis
scoreboard players add @s mc5e.wis_mod 10
scoreboard players operation @s mc5e.wis_mod /= $two mc5e.const
scoreboard players remove @s mc5e.wis_mod 10

scoreboard players operation @s mc5e.cha_mod = @s mc5e.cha
scoreboard players add @s mc5e.cha_mod 10
scoreboard players operation @s mc5e.cha_mod /= $two mc5e.const
scoreboard players remove @s mc5e.cha_mod 10
```

- [ ] **Step 5: Run test to verify it passes**

Run:

```
/reload
/function mc5e:test/run_all
```

Expected: `[mc5e] PASS 6`.

- [ ] **Step 6: Commit**

```bash
git add kubejs/ config/
git commit -m "feat: ability scores and modifier derivation"
```

---

## Task 3: Proficiency bonus derivation

**Files:**
- Modify: `kubejs/data/mc5e/function/init.mcfunction`
- Create: `kubejs/data/mc5e/function/core/derive_prof.mcfunction`
- Create: `kubejs/data/mc5e/function/test/suite/prof.mcfunction`
- Modify: `kubejs/data/mc5e/function/test/run_all.mcfunction`

**Interfaces:**
- Consumes: `mc5e.const` `$four` from Task 1.
- Produces:
  - Objective `mc5e.level` (character level, 1–20).
  - Objective `mc5e.prof` (proficiency bonus, +2 to +6).
  - `mc5e:core/derive_prof` — recomputes `mc5e.prof` for `@s` from `mc5e.level`. Call on level change only.

- [ ] **Step 1: Write the failing test**

`kubejs/data/mc5e/function/test/suite/prof.mcfunction`:

```mcfunction
# 5e proficiency tiers: 1-4 = +2, 5-8 = +3, 9-12 = +4, 13-16 = +5, 17-20 = +6
scoreboard players set @e[tag=mc5e_test_t] mc5e.level 1
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_prof
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.prof",val:2,msg:"level 1 -> prof +2"}

scoreboard players set @e[tag=mc5e_test_t] mc5e.level 4
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_prof
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.prof",val:2,msg:"level 4 -> prof +2"}

scoreboard players set @e[tag=mc5e_test_t] mc5e.level 5
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_prof
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.prof",val:3,msg:"level 5 -> prof +3"}

scoreboard players set @e[tag=mc5e_test_t] mc5e.level 9
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_prof
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.prof",val:4,msg:"level 9 -> prof +4"}

scoreboard players set @e[tag=mc5e_test_t] mc5e.level 13
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_prof
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.prof",val:5,msg:"level 13 -> prof +5"}

scoreboard players set @e[tag=mc5e_test_t] mc5e.level 20
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_prof
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.prof",val:6,msg:"level 20 -> prof +6"}
```

Register in `run_all.mcfunction`:

```mcfunction
function mc5e:test/begin
function mc5e:test/suite/mods
function mc5e:test/suite/prof
function mc5e:test/end
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```
/reload
/function mc5e:test/run_all
```

Expected: FAIL — `mc5e:core/derive_prof` is undefined.

- [ ] **Step 3: Add objectives to init**

Append to `init.mcfunction` before the `tellraw` line:

```mcfunction
# Character level and proficiency
scoreboard objectives add mc5e.level dummy "Level"
scoreboard objectives add mc5e.prof dummy "Proficiency"
```

- [ ] **Step 4: Implement proficiency derivation**

`kubejs/data/mc5e/function/core/derive_prof.mcfunction`:

```mcfunction
# prof = 2 + (level - 1) / 4
scoreboard players operation @s mc5e.prof = @s mc5e.level
scoreboard players remove @s mc5e.prof 1
scoreboard players operation @s mc5e.prof /= $four mc5e.const
scoreboard players add @s mc5e.prof 2
```

- [ ] **Step 5: Run test to verify it passes**

Run:

```
/reload
/function mc5e:test/run_all
```

Expected: `[mc5e] PASS 12`.

- [ ] **Step 6: Commit**

```bash
git add kubejs/ config/
git commit -m "feat: proficiency bonus derivation"
```

---

## Task 4: d20 rolls with advantage and disadvantage

**Files:**
- Modify: `kubejs/data/mc5e/function/init.mcfunction`
- Create: `kubejs/data/mc5e/function/dice/d20.mcfunction`
- Create: `kubejs/data/mc5e/function/dice/d20_adv.mcfunction`
- Create: `kubejs/data/mc5e/function/dice/d20_dis.mcfunction`
- Create: `kubejs/data/mc5e/function/test/suite/dice.mcfunction`
- Modify: `kubejs/data/mc5e/function/test/run_all.mcfunction`

**Interfaces:**
- Consumes: nothing beyond Task 1's harness.
- Produces:
  - Objective `mc5e.d20` — the roll result for `@s`, always 1–20.
  - Objective `mc5e.d20b` — scratch space for the second die. Not meaningful after the call.
  - `mc5e:dice/d20` — rolls once into `mc5e.d20` for `@s`.
  - `mc5e:dice/d20_adv` — rolls twice, keeps the higher, into `mc5e.d20`.
  - `mc5e:dice/d20_dis` — rolls twice, keeps the lower, into `mc5e.d20`.

**Note on testing randomness:** we cannot assert an exact roll. Instead we assert the result lies in range, and for advantage/disadvantage we verify the *selection* logic deterministically by pre-seeding both dice and calling only the comparison step. The comparison is the part that can actually be wrong.

- [ ] **Step 1: Write the failing test**

`kubejs/data/mc5e/function/test/suite/dice.mcfunction`:

```mcfunction
# A real roll must land in 1..20. We cannot assert an exact value, so a
# bounds probe records whether the result fell in range.
execute as @e[tag=mc5e_test_t] run function mc5e:dice/d20
scoreboard players set $range mc5e.d20 0
execute if score @e[tag=mc5e_test_t,limit=1] mc5e.d20 matches 1..20 run scoreboard players set $range mc5e.d20 1
function mc5e:test/assert_eq {holder:"$range",obj:"mc5e.d20",val:1,msg:"d20 result within 1..20"}

# Advantage keeps the higher die. Pre-seed both, run only the compare step.
scoreboard players set @e[tag=mc5e_test_t] mc5e.d20 7
scoreboard players set @e[tag=mc5e_test_t] mc5e.d20b 15
execute as @e[tag=mc5e_test_t] run function mc5e:dice/keep_high
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.d20",val:15,msg:"advantage keeps higher (7,15)"}

scoreboard players set @e[tag=mc5e_test_t] mc5e.d20 18
scoreboard players set @e[tag=mc5e_test_t] mc5e.d20b 4
execute as @e[tag=mc5e_test_t] run function mc5e:dice/keep_high
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.d20",val:18,msg:"advantage keeps higher (18,4)"}

# Disadvantage keeps the lower die.
scoreboard players set @e[tag=mc5e_test_t] mc5e.d20 7
scoreboard players set @e[tag=mc5e_test_t] mc5e.d20b 15
execute as @e[tag=mc5e_test_t] run function mc5e:dice/keep_low
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.d20",val:7,msg:"disadvantage keeps lower (7,15)"}

scoreboard players set @e[tag=mc5e_test_t] mc5e.d20 18
scoreboard players set @e[tag=mc5e_test_t] mc5e.d20b 4
execute as @e[tag=mc5e_test_t] run function mc5e:dice/keep_low
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.d20",val:4,msg:"disadvantage keeps lower (18,4)"}

# Equal dice must be stable under both.
scoreboard players set @e[tag=mc5e_test_t] mc5e.d20 11
scoreboard players set @e[tag=mc5e_test_t] mc5e.d20b 11
execute as @e[tag=mc5e_test_t] run function mc5e:dice/keep_high
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.d20",val:11,msg:"advantage with equal dice"}
```

Register in `run_all.mcfunction`:

```mcfunction
function mc5e:test/begin
function mc5e:test/suite/mods
function mc5e:test/suite/prof
function mc5e:test/suite/dice
function mc5e:test/end
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```
/reload
/function mc5e:test/run_all
```

Expected: FAIL — `mc5e:dice/d20`, `mc5e:dice/keep_high`, and `mc5e:dice/keep_low` are undefined.

- [ ] **Step 3: Add objectives to init**

Append to `init.mcfunction` before the `tellraw` line:

```mcfunction
# Dice
scoreboard objectives add mc5e.d20 dummy "d20"
scoreboard objectives add mc5e.d20b dummy "d20 second die"
```

- [ ] **Step 4: Implement the dice functions**

`kubejs/data/mc5e/function/dice/d20.mcfunction`:

```mcfunction
execute store result score @s mc5e.d20 run random value 1..20
```

`kubejs/data/mc5e/function/dice/keep_high.mcfunction`:

```mcfunction
execute if score @s mc5e.d20b > @s mc5e.d20 run scoreboard players operation @s mc5e.d20 = @s mc5e.d20b
```

`kubejs/data/mc5e/function/dice/keep_low.mcfunction`:

```mcfunction
execute if score @s mc5e.d20b < @s mc5e.d20 run scoreboard players operation @s mc5e.d20 = @s mc5e.d20b
```

`kubejs/data/mc5e/function/dice/d20_adv.mcfunction`:

```mcfunction
execute store result score @s mc5e.d20 run random value 1..20
execute store result score @s mc5e.d20b run random value 1..20
function mc5e:dice/keep_high
```

`kubejs/data/mc5e/function/dice/d20_dis.mcfunction`:

```mcfunction
execute store result score @s mc5e.d20 run random value 1..20
execute store result score @s mc5e.d20b run random value 1..20
function mc5e:dice/keep_low
```

- [ ] **Step 5: Run test to verify it passes**

Run:

```
/reload
/function mc5e:test/run_all
```

Expected: `[mc5e] PASS 18`.

- [ ] **Step 6: Sanity-check randomness by hand**

Run `/execute as @p run function mc5e:dice/d20` ten times, checking `/scoreboard players get @p mc5e.d20` between runs. Confirm the values vary and stay within 1–20. A stuck value means `execute store result` is misbound.

- [ ] **Step 7: Commit**

```bash
git add kubejs/ config/
git commit -m "feat: d20 rolls with advantage and disadvantage"
```

---

## Task 5: Saving throws

**Files:**
- Modify: `kubejs/data/mc5e/function/init.mcfunction`
- Create: `kubejs/data/mc5e/function/check/save.mcfunction`
- Create: `kubejs/data/mc5e/function/check/resolve.mcfunction`
- Create: `kubejs/data/mc5e/function/test/suite/save.mcfunction`
- Modify: `kubejs/data/mc5e/function/test/run_all.mcfunction`

**Interfaces:**
- Consumes: `mc5e.d20` (Task 4), `mc5e.prof` (Task 3), the `*_mod` objectives (Task 2).
- Produces:
  - Objective `mc5e.total` — the computed check total (`d20 + mod + prof if proficient`).
  - Objective `mc5e.dc` — the DC being tested against.
  - Objective `mc5e.result` — `1` on success, `0` on failure.
  - `mc5e:check/resolve` — compares `mc5e.total` against `mc5e.dc` for `@s`, writes `mc5e.result`. Deterministic, no dice.
  - `mc5e:check/save` — macro. Params: `mod` (string, a `*_mod` objective name, e.g. `mc5e.dex_mod`), `dc` (int), `prof` (int, `1` if proficient in this save else `0`). Rolls, totals, resolves.

- [ ] **Step 1: Write the failing test**

`kubejs/data/mc5e/function/test/suite/save.mcfunction`:

```mcfunction
# resolve() is the deterministic core: total >= dc succeeds.
scoreboard players set @e[tag=mc5e_test_t] mc5e.total 15
scoreboard players set @e[tag=mc5e_test_t] mc5e.dc 15
execute as @e[tag=mc5e_test_t] run function mc5e:check/resolve
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.result",val:1,msg:"total 15 vs DC 15 succeeds (ties win)"}

scoreboard players set @e[tag=mc5e_test_t] mc5e.total 14
scoreboard players set @e[tag=mc5e_test_t] mc5e.dc 15
execute as @e[tag=mc5e_test_t] run function mc5e:check/resolve
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.result",val:0,msg:"total 14 vs DC 15 fails"}

scoreboard players set @e[tag=mc5e_test_t] mc5e.total 30
scoreboard players set @e[tag=mc5e_test_t] mc5e.dc 10
execute as @e[tag=mc5e_test_t] run function mc5e:check/resolve
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.result",val:1,msg:"total 30 vs DC 10 succeeds"}

# A full save always lands in a knowable band. With DEX mod +3, prof +2,
# and a d20 of 1..20, total must be 6..25.
scoreboard players set @e[tag=mc5e_test_t] mc5e.dex 16
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_mods
scoreboard players set @e[tag=mc5e_test_t] mc5e.level 1
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_prof
execute as @e[tag=mc5e_test_t] run function mc5e:check/save {mod:"mc5e.dex_mod",dc:15,prof:1}
scoreboard players set $band mc5e.total 0
execute if score @e[tag=mc5e_test_t,limit=1] mc5e.total matches 6..25 run scoreboard players set $band mc5e.total 1
function mc5e:test/assert_eq {holder:"$band",obj:"mc5e.total",val:1,msg:"DEX save total within 6..25"}

# Without proficiency the band drops by 2, to 4..23.
execute as @e[tag=mc5e_test_t] run function mc5e:check/save {mod:"mc5e.dex_mod",dc:15,prof:0}
scoreboard players set $band mc5e.total 0
execute if score @e[tag=mc5e_test_t,limit=1] mc5e.total matches 4..23 run scoreboard players set $band mc5e.total 1
function mc5e:test/assert_eq {holder:"$band",obj:"mc5e.total",val:1,msg:"non-proficient save total within 4..23"}
```

Register in `run_all.mcfunction`:

```mcfunction
function mc5e:test/begin
function mc5e:test/suite/mods
function mc5e:test/suite/prof
function mc5e:test/suite/dice
function mc5e:test/suite/save
function mc5e:test/end
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```
/reload
/function mc5e:test/run_all
```

Expected: FAIL — `mc5e:check/resolve` and `mc5e:check/save` are undefined.

- [ ] **Step 3: Add objectives to init**

Append to `init.mcfunction` before the `tellraw` line:

```mcfunction
# Check resolution
scoreboard objectives add mc5e.total dummy "Check total"
scoreboard objectives add mc5e.dc dummy "Difficulty class"
scoreboard objectives add mc5e.result dummy "Check result"
```

- [ ] **Step 4: Implement resolve and save**

`kubejs/data/mc5e/function/check/resolve.mcfunction`:

```mcfunction
# 5e: meeting the DC succeeds. total >= dc.
scoreboard players set @s mc5e.result 0
execute if score @s mc5e.total >= @s mc5e.dc run scoreboard players set @s mc5e.result 1
```

`kubejs/data/mc5e/function/check/save.mcfunction`:

```mcfunction
# d20 + ability modifier, plus proficiency if proficient in this save.
# The proficiency flag arrives as a macro int, so it is staged through a
# scratch score rather than a predicate — no predicate file needed.
function mc5e:dice/d20
scoreboard players operation @s mc5e.total = @s mc5e.d20
$scoreboard players operation @s mc5e.total += @s $(mod)
$scoreboard players set @s mc5e.tmp $(prof)
execute if score @s mc5e.tmp matches 1 run scoreboard players operation @s mc5e.total += @s mc5e.prof
$scoreboard players set @s mc5e.dc $(dc)
function mc5e:check/resolve
```

Only lines containing a `$(...)` substitution need the leading `$`. Lines without one are ordinary commands.

Add the scratch objective to `init.mcfunction`:

```mcfunction
scoreboard objectives add mc5e.tmp dummy "scratch"
```

- [ ] **Step 5: Run test to verify it passes**

Run:

```
/reload
/function mc5e:test/run_all
```

Expected: `[mc5e] PASS 23`.

- [ ] **Step 6: Commit**

```bash
git add kubejs/ config/
git commit -m "feat: saving throws with proficiency"
```

---

## Task 6: Skill checks

**Files:**
- Modify: `kubejs/data/mc5e/function/init.mcfunction`
- Create: `kubejs/data/mc5e/function/check/skill.mcfunction`
- Create: `kubejs/data/mc5e/function/test/suite/skill.mcfunction`
- Modify: `kubejs/data/mc5e/function/test/run_all.mcfunction`

**Interfaces:**
- Consumes: `mc5e:check/save`'s pattern, `mc5e:check/resolve` (Task 5), modifiers (Task 2), `mc5e.prof` (Task 3).
- Produces:
  - Eighteen proficiency-flag objectives, one per 5e skill, named `mc5e.sk.<skill>` — values `0` (not proficient), `1` (proficient), `2` (expertise, double proficiency).
  - `mc5e:check/skill` — macro. Params: `mod` (string, governing ability's `*_mod` objective), `skill` (string, the `mc5e.sk.*` objective), `dc` (int). Rolls, applies proficiency or expertise, resolves.

**The 18 skills and their governing abilities** (author these exactly):

| Skill | Objective | Ability |
|---|---|---|
| Athletics | `mc5e.sk.ath` | STR |
| Acrobatics | `mc5e.sk.acr` | DEX |
| Sleight of Hand | `mc5e.sk.sle` | DEX |
| Stealth | `mc5e.sk.ste` | DEX |
| Arcana | `mc5e.sk.arc` | INT |
| History | `mc5e.sk.his` | INT |
| Investigation | `mc5e.sk.inv` | INT |
| Nature | `mc5e.sk.nat` | INT |
| Religion | `mc5e.sk.rel` | INT |
| Animal Handling | `mc5e.sk.ani` | WIS |
| Insight | `mc5e.sk.ins` | WIS |
| Medicine | `mc5e.sk.med` | WIS |
| Perception | `mc5e.sk.per` | WIS |
| Survival | `mc5e.sk.sur` | WIS |
| Deception | `mc5e.sk.dec` | CHA |
| Intimidation | `mc5e.sk.itm` | CHA |
| Performance | `mc5e.sk.prf` | CHA |
| Persuasion | `mc5e.sk.psu` | CHA |

- [ ] **Step 1: Write the failing test**

`kubejs/data/mc5e/function/test/suite/skill.mcfunction`:

```mcfunction
# Setup: DEX 16 (+3), level 5 (prof +3).
scoreboard players set @e[tag=mc5e_test_t] mc5e.dex 16
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_mods
scoreboard players set @e[tag=mc5e_test_t] mc5e.level 5
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_prof

# Not proficient: total = d20 + 3, so 4..23.
scoreboard players set @e[tag=mc5e_test_t] mc5e.sk.ste 0
execute as @e[tag=mc5e_test_t] run function mc5e:check/skill {mod:"mc5e.dex_mod",skill:"mc5e.sk.ste",dc:15}
scoreboard players set $band mc5e.total 0
execute if score @e[tag=mc5e_test_t,limit=1] mc5e.total matches 4..23 run scoreboard players set $band mc5e.total 1
function mc5e:test/assert_eq {holder:"$band",obj:"mc5e.total",val:1,msg:"non-proficient Stealth within 4..23"}

# Proficient: total = d20 + 3 + 3, so 7..26.
scoreboard players set @e[tag=mc5e_test_t] mc5e.sk.ste 1
execute as @e[tag=mc5e_test_t] run function mc5e:check/skill {mod:"mc5e.dex_mod",skill:"mc5e.sk.ste",dc:15}
scoreboard players set $band mc5e.total 0
execute if score @e[tag=mc5e_test_t,limit=1] mc5e.total matches 7..26 run scoreboard players set $band mc5e.total 1
function mc5e:test/assert_eq {holder:"$band",obj:"mc5e.total",val:1,msg:"proficient Stealth within 7..26"}

# Expertise doubles proficiency: total = d20 + 3 + 6, so 10..29.
scoreboard players set @e[tag=mc5e_test_t] mc5e.sk.ste 2
execute as @e[tag=mc5e_test_t] run function mc5e:check/skill {mod:"mc5e.dex_mod",skill:"mc5e.sk.ste",dc:15}
scoreboard players set $band mc5e.total 0
execute if score @e[tag=mc5e_test_t,limit=1] mc5e.total matches 10..29 run scoreboard players set $band mc5e.total 1
function mc5e:test/assert_eq {holder:"$band",obj:"mc5e.total",val:1,msg:"expertise Stealth within 10..29"}
```

Register in `run_all.mcfunction` after the `save` suite:

```mcfunction
function mc5e:test/suite/skill
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```
/reload
/function mc5e:test/run_all
```

Expected: FAIL — `mc5e:check/skill` is undefined.

- [ ] **Step 3: Add the 18 skill objectives to init**

Append to `init.mcfunction` before the `tellraw` line:

```mcfunction
# Skill proficiency flags: 0 = none, 1 = proficient, 2 = expertise
scoreboard objectives add mc5e.sk.ath dummy "Athletics"
scoreboard objectives add mc5e.sk.acr dummy "Acrobatics"
scoreboard objectives add mc5e.sk.sle dummy "Sleight of Hand"
scoreboard objectives add mc5e.sk.ste dummy "Stealth"
scoreboard objectives add mc5e.sk.arc dummy "Arcana"
scoreboard objectives add mc5e.sk.his dummy "History"
scoreboard objectives add mc5e.sk.inv dummy "Investigation"
scoreboard objectives add mc5e.sk.nat dummy "Nature"
scoreboard objectives add mc5e.sk.rel dummy "Religion"
scoreboard objectives add mc5e.sk.ani dummy "Animal Handling"
scoreboard objectives add mc5e.sk.ins dummy "Insight"
scoreboard objectives add mc5e.sk.med dummy "Medicine"
scoreboard objectives add mc5e.sk.per dummy "Perception"
scoreboard objectives add mc5e.sk.sur dummy "Survival"
scoreboard objectives add mc5e.sk.dec dummy "Deception"
scoreboard objectives add mc5e.sk.itm dummy "Intimidation"
scoreboard objectives add mc5e.sk.prf dummy "Performance"
scoreboard objectives add mc5e.sk.psu dummy "Persuasion"
```

- [ ] **Step 4: Implement the skill check**

`kubejs/data/mc5e/function/check/skill.mcfunction`:

```mcfunction
function mc5e:dice/d20
scoreboard players operation @s mc5e.total = @s mc5e.d20
$scoreboard players operation @s mc5e.total += @s $(mod)
$execute if score @s $(skill) matches 1.. run scoreboard players operation @s mc5e.total += @s mc5e.prof
$execute if score @s $(skill) matches 2 run scoreboard players operation @s mc5e.total += @s mc5e.prof
$scoreboard players set @s mc5e.dc $(dc)
function mc5e:check/resolve
```

The two conditional lines are deliberate: proficiency adds once at value 1 or 2, and expertise adds a second time only at 2. This is how 5e expertise works — double the proficiency bonus, not double the total.

- [ ] **Step 5: Run test to verify it passes**

Run:

```
/reload
/function mc5e:test/run_all
```

Expected: `[mc5e] PASS 26`.

- [ ] **Step 6: Commit**

```bash
git add kubejs/ config/
git commit -m "feat: skill checks with proficiency and expertise"
```

---

## Task 7: AC as damage reduction

**Files:**
- Modify: `kubejs/data/mc5e/function/init.mcfunction`
- Create: `kubejs/data/mc5e/function/ac/recalc.mcfunction`
- Create: `kubejs/data/mc5e/function/ac/apply.mcfunction`
- Create: `kubejs/data/mc5e/function/test/suite/ac.mcfunction`
- Modify: `kubejs/data/mc5e/function/test/run_all.mcfunction`

**Interfaces:**
- Consumes: `mc5e.dex_mod` (Task 2).
- Produces:
  - Objective `mc5e.ac` — computed armour class.
  - Objective `mc5e.armor_b` — the armour bonus contributed by worn gear, set by callers before recalc.
  - `mc5e:ac/recalc` — computes `mc5e.ac = 10 + dex_mod + armor_b` for `@s` and applies it to the vanilla armour attribute. Call on equipment change or DEX change only, never per tick.

**Design note:** the spec chose AC as damage reduction rather than an attack-roll target, so AC maps onto `minecraft:generic.armor`. Vanilla armour points cap at 30 and each point is ~4% reduction. AC 10 (unarmoured, DEX 0) maps to 0 armour points so an unarmoured character takes full damage; each point of AC above 10 grants one armour point.

- [ ] **Step 1: Write the failing test**

`kubejs/data/mc5e/function/test/suite/ac.mcfunction`:

```mcfunction
# Unarmoured, DEX 10 (+0): AC 10
scoreboard players set @e[tag=mc5e_test_t] mc5e.dex 10
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_mods
scoreboard players set @e[tag=mc5e_test_t] mc5e.armor_b 0
execute as @e[tag=mc5e_test_t] run function mc5e:ac/recalc
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.ac",val:10,msg:"unarmoured DEX 10 -> AC 10"}

# Unarmoured, DEX 16 (+3): AC 13
scoreboard players set @e[tag=mc5e_test_t] mc5e.dex 16
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_mods
scoreboard players set @e[tag=mc5e_test_t] mc5e.armor_b 0
execute as @e[tag=mc5e_test_t] run function mc5e:ac/recalc
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.ac",val:13,msg:"unarmoured DEX 16 -> AC 13"}

# Chain mail (armour bonus 6), DEX 16 (+3): AC 19
scoreboard players set @e[tag=mc5e_test_t] mc5e.armor_b 6
execute as @e[tag=mc5e_test_t] run function mc5e:ac/recalc
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.ac",val:19,msg:"armour 6 + DEX 16 -> AC 19"}

# Negative DEX reduces AC: DEX 6 (-2), no armour: AC 8
scoreboard players set @e[tag=mc5e_test_t] mc5e.dex 6
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_mods
scoreboard players set @e[tag=mc5e_test_t] mc5e.armor_b 0
execute as @e[tag=mc5e_test_t] run function mc5e:ac/recalc
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.ac",val:8,msg:"DEX 6 -> AC 8"}
```

Register in `run_all.mcfunction` after the `skill` suite:

```mcfunction
function mc5e:test/suite/ac
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```
/reload
/function mc5e:test/run_all
```

Expected: FAIL — `mc5e:ac/recalc` is undefined.

- [ ] **Step 3: Add objectives to init**

Append to `init.mcfunction` before the `tellraw` line:

```mcfunction
# Armour class
scoreboard objectives add mc5e.ac dummy "Armor Class"
scoreboard objectives add mc5e.armor_b dummy "Armor bonus"
```

- [ ] **Step 4: Implement AC recalculation**

`attribute ... base set` takes a literal value, not a score, so applying AC needs a macro function fed from NBT storage.

`kubejs/data/mc5e/function/ac/apply.mcfunction`:

```mcfunction
$attribute @s minecraft:generic.armor base set $(points)
```

`kubejs/data/mc5e/function/ac/recalc.mcfunction`:

```mcfunction
# AC = 10 + DEX mod + armour bonus
scoreboard players set @s mc5e.ac 10
scoreboard players operation @s mc5e.ac += @s mc5e.dex_mod
scoreboard players operation @s mc5e.ac += @s mc5e.armor_b

# Map onto vanilla armour points: AC 10 -> 0 points, each AC above 10 -> 1 point.
# Clamp at 0 so a low-DEX character is never given negative armour.
scoreboard players operation @s mc5e.tmp = @s mc5e.ac
scoreboard players remove @s mc5e.tmp 10
execute if score @s mc5e.tmp matches ..0 run scoreboard players set @s mc5e.tmp 0

# 1.21.1 uses the generic. prefix; it was dropped in 1.21.2.
execute store result storage mc5e:ac points int 1 run scoreboard players get @s mc5e.tmp
function mc5e:ac/apply with storage mc5e:ac
```

- [ ] **Step 5: Run test to verify it passes**

Run:

```
/reload
/function mc5e:test/run_all
```

Expected: `[mc5e] PASS 30`.

- [ ] **Step 6: Verify the attribute actually applies in-game**

The scoreboard tests confirm the arithmetic; this confirms the attribute binding. As an op, in-game:

```
/scoreboard players set @s mc5e.dex 16
/execute as @s run function mc5e:core/derive_mods
/scoreboard players set @s mc5e.armor_b 6
/execute as @s run function mc5e:ac/recalc
/attribute @s minecraft:generic.armor get
```

Expected: `9` (AC 19 minus the 10 baseline). The armour bar should show 4.5 icons.

- [ ] **Step 7: Commit**

```bash
git add kubejs/ config/
git commit -m "feat: AC computation mapped to vanilla armor attribute"
```

---

## Task 8: Point-buy character creation

**Files:**
- Modify: `kubejs/data/mc5e/function/init.mcfunction`
- Create: `kubejs/data/mc5e/function/creation/start.mcfunction`
- Create: `kubejs/data/mc5e/function/creation/set_score.mcfunction`
- Create: `kubejs/data/mc5e/function/creation/cost.mcfunction`
- Create: `kubejs/data/mc5e/function/creation/finish.mcfunction`
- Create: `kubejs/data/mc5e/function/test/suite/creation.mcfunction`
- Modify: `kubejs/data/mc5e/function/test/run_all.mcfunction`

**Interfaces:**
- Consumes: ability objectives (Task 2), `mc5e:core/derive_mods` (Task 2), `mc5e:ac/recalc` (Task 7).
- Produces:
  - Objective `mc5e.points` — remaining point-buy budget, starts at 27.
  - Objective `mc5e.made` — `0` before creation, `1` after.
  - `mc5e:creation/start` — resets all six scores to 8 and the budget to 27 for `@s`.
  - `mc5e:creation/cost` — macro. Param: `v` (int, target score 8–15). Writes the *cumulative* point cost of that score into `mc5e.tmp` for `@s`.
  - `mc5e:creation/set_score` — macro. Params: `abil` (string, an ability objective like `mc5e.str`), `v` (int, 8–15). Validates budget, applies, deducts. Rejects out-of-range values and overspend without changing state.
  - `mc5e:creation/finish` — derives modifiers, recalcs AC, sets `mc5e.made` to 1.

**5e point-buy cost table** (cumulative cost of buying up from 8):

| Score | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 |
|---|---|---|---|---|---|---|---|---|
| Cost | 0 | 1 | 2 | 3 | 4 | 5 | 7 | 9 |

Costs 14 and 15 break the linear pattern — that is correct RAW, not a typo.

- [ ] **Step 1: Write the failing test**

`kubejs/data/mc5e/function/test/suite/creation.mcfunction`:

```mcfunction
# Fresh start: all 8s, 27 points.
execute as @e[tag=mc5e_test_t] run function mc5e:creation/start
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.points",val:27,msg:"creation starts with 27 points"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.str",val:8,msg:"creation starts STR at 8"}

# Cost table, including the non-linear top end.
execute as @e[tag=mc5e_test_t] run function mc5e:creation/cost {v:8}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.tmp",val:0,msg:"score 8 costs 0"}
execute as @e[tag=mc5e_test_t] run function mc5e:creation/cost {v:13}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.tmp",val:5,msg:"score 13 costs 5"}
execute as @e[tag=mc5e_test_t] run function mc5e:creation/cost {v:14}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.tmp",val:7,msg:"score 14 costs 7 (non-linear)"}
execute as @e[tag=mc5e_test_t] run function mc5e:creation/cost {v:15}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.tmp",val:9,msg:"score 15 costs 9 (non-linear)"}

# Buying STR 15 costs 9, leaving 18.
execute as @e[tag=mc5e_test_t] run function mc5e:creation/start
execute as @e[tag=mc5e_test_t] run function mc5e:creation/set_score {abil:"mc5e.str",v:15}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.str",val:15,msg:"set STR to 15"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.points",val:18,msg:"27 - 9 = 18 points left"}

# Re-assigning the same ability refunds the previous spend rather than
# double-charging: STR 15 -> 13 should leave 27 - 5 = 22.
execute as @e[tag=mc5e_test_t] run function mc5e:creation/set_score {abil:"mc5e.str",v:13}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.str",val:13,msg:"re-assign STR to 13"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.points",val:22,msg:"re-assign refunds prior spend"}

# Overspend is rejected and leaves state untouched.
execute as @e[tag=mc5e_test_t] run function mc5e:creation/start
execute as @e[tag=mc5e_test_t] run function mc5e:creation/set_score {abil:"mc5e.str",v:15}
execute as @e[tag=mc5e_test_t] run function mc5e:creation/set_score {abil:"mc5e.dex",v:15}
execute as @e[tag=mc5e_test_t] run function mc5e:creation/set_score {abil:"mc5e.con",v:15}
execute as @e[tag=mc5e_test_t] run function mc5e:creation/set_score {abil:"mc5e.int",v:15}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.int",val:8,msg:"4th 15 rejected: only 27 points"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.points",val:0,msg:"budget exactly spent on three 15s"}

# Out-of-range values are rejected.
execute as @e[tag=mc5e_test_t] run function mc5e:creation/start
execute as @e[tag=mc5e_test_t] run function mc5e:creation/set_score {abil:"mc5e.str",v:16}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.str",val:8,msg:"score 16 rejected (max 15)"}
execute as @e[tag=mc5e_test_t] run function mc5e:creation/set_score {abil:"mc5e.str",v:7}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.str",val:8,msg:"score 7 rejected (min 8)"}
```

Register in `run_all.mcfunction` after the `ac` suite:

```mcfunction
function mc5e:test/suite/creation
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```
/reload
/function mc5e:test/run_all
```

Expected: FAIL — the creation functions are undefined.

- [ ] **Step 3: Add objectives to init**

Append to `init.mcfunction` before the `tellraw` line:

```mcfunction
# Character creation
scoreboard objectives add mc5e.points dummy "Point buy budget"
scoreboard objectives add mc5e.made dummy "Character created"
```

- [ ] **Step 4: Implement the cost table**

`kubejs/data/mc5e/function/creation/cost.mcfunction`:

```mcfunction
# Cumulative point-buy cost. 14 and 15 are non-linear per RAW.
# mc5e.tmp is left at -1 for out-of-range input, which callers treat as invalid.
$scoreboard players set @s mc5e.tmp2 $(v)
scoreboard players set @s mc5e.tmp -1
execute if score @s mc5e.tmp2 matches 8 run scoreboard players set @s mc5e.tmp 0
execute if score @s mc5e.tmp2 matches 9 run scoreboard players set @s mc5e.tmp 1
execute if score @s mc5e.tmp2 matches 10 run scoreboard players set @s mc5e.tmp 2
execute if score @s mc5e.tmp2 matches 11 run scoreboard players set @s mc5e.tmp 3
execute if score @s mc5e.tmp2 matches 12 run scoreboard players set @s mc5e.tmp 4
execute if score @s mc5e.tmp2 matches 13 run scoreboard players set @s mc5e.tmp 5
execute if score @s mc5e.tmp2 matches 14 run scoreboard players set @s mc5e.tmp 7
execute if score @s mc5e.tmp2 matches 15 run scoreboard players set @s mc5e.tmp 9
```

Add `mc5e.tmp2` to `init.mcfunction`:

```mcfunction
scoreboard objectives add mc5e.tmp2 dummy "scratch 2"
```

- [ ] **Step 5: Implement start, set_score, and finish**

`kubejs/data/mc5e/function/creation/start.mcfunction`:

```mcfunction
scoreboard players set @s mc5e.str 8
scoreboard players set @s mc5e.dex 8
scoreboard players set @s mc5e.con 8
scoreboard players set @s mc5e.int 8
scoreboard players set @s mc5e.wis 8
scoreboard players set @s mc5e.cha 8
scoreboard players set @s mc5e.points 27
scoreboard players set @s mc5e.made 0
tellraw @s [{"text":"[mc5e] ","color":"gold"},{"text":"Point buy: 27 points, all scores at 8. Range 8-15.","color":"white"}]
```

`kubejs/data/mc5e/function/creation/set_score.mcfunction`.

**Design note:** re-assigning an ability must refund its previous spend rather than double-charge. Rather than recompute the old cost, each ability stores what it already cost in a companion `.sp` objective — one read instead of a nested macro call.

```mcfunction
# Cost of the requested value. -1 means out of range.
$function mc5e:creation/cost {v:$(v)}
scoreboard players operation @s mc5e.newcost = @s mc5e.tmp

execute if score @s mc5e.newcost matches ..-1 run tellraw @s [{"text":"[mc5e] Score must be 8-15.","color":"red"}]
execute if score @s mc5e.newcost matches ..-1 run return 0

# Available = current budget + whatever this ability already cost.
scoreboard players operation @s mc5e.avail = @s mc5e.points
$scoreboard players operation @s mc5e.avail += @s $(abil).sp

execute if score @s mc5e.newcost > @s mc5e.avail run tellraw @s [{"text":"[mc5e] Not enough points.","color":"red"}]
execute if score @s mc5e.newcost > @s mc5e.avail run return 0

# Apply: set the score, record its cost, deduct from budget.
$scoreboard players set @s $(abil) $(v)
$scoreboard players operation @s $(abil).sp = @s mc5e.newcost
scoreboard players operation @s mc5e.points = @s mc5e.avail
scoreboard players operation @s mc5e.points -= @s mc5e.newcost
```

This requires a per-ability spend objective. Add all six to `init.mcfunction`:

```mcfunction
scoreboard objectives add mc5e.str.sp dummy "STR spend"
scoreboard objectives add mc5e.dex.sp dummy "DEX spend"
scoreboard objectives add mc5e.con.sp dummy "CON spend"
scoreboard objectives add mc5e.int.sp dummy "INT spend"
scoreboard objectives add mc5e.wis.sp dummy "WIS spend"
scoreboard objectives add mc5e.cha.sp dummy "CHA spend"
scoreboard objectives add mc5e.newcost dummy "New cost"
scoreboard objectives add mc5e.avail dummy "Available points"
```

And `start.mcfunction` must zero them:

```mcfunction
scoreboard players set @s mc5e.str.sp 0
scoreboard players set @s mc5e.dex.sp 0
scoreboard players set @s mc5e.con.sp 0
scoreboard players set @s mc5e.int.sp 0
scoreboard players set @s mc5e.wis.sp 0
scoreboard players set @s mc5e.cha.sp 0
```

`kubejs/data/mc5e/function/creation/finish.mcfunction`:

```mcfunction
function mc5e:core/derive_mods
scoreboard players set @s mc5e.level 1
function mc5e:core/derive_prof
scoreboard players set @s mc5e.armor_b 0
function mc5e:ac/recalc
scoreboard players set @s mc5e.made 1
tellraw @s [{"text":"[mc5e] Character created.","color":"green"}]
```

- [ ] **Step 6: Run test to verify it passes**

Run:

```
/reload
/function mc5e:test/run_all
```

Expected: `[mc5e] PASS 44`.

- [ ] **Step 7: Walk through creation manually**

As an op, in-game:

```
/function mc5e:creation/start
/function mc5e:creation/set_score {abil:"mc5e.str",v:15}
/function mc5e:creation/set_score {abil:"mc5e.con",v:14}
/function mc5e:creation/set_score {abil:"mc5e.dex",v:13}
/scoreboard players get @s mc5e.points
```

Expected: `27 - 9 - 7 - 5 = 6` points remaining. Then `/function mc5e:creation/finish` and confirm `mc5e.str_mod` is `2`.

- [ ] **Step 8: Commit**

```bash
git add kubejs/ config/
git commit -m "feat: point-buy character creation with 5e cost table"
```

---

## Task 9: Mod stack assembly with packwiz

Everything to this point runs on NeoForge with KubeJS alone. This task builds the real pack.

**Tooling decision: [packwiz](https://github.com/packwiz/packwiz).** It is the de-facto standard for git-based modpack development — TOML metadata per mod, hash-verified, jars never committed. Reference packs using it: [Create Astral](https://github.com/Laskyyy/Create-Astral) and [Fabulously Optimized](https://github.com/Fabulously-Optimized/fabulously-optimized). Its most recent commit adds NeoForge 26.1+ support, which matters for our eventual migration.

*Considered and rejected:* [Pakku](https://github.com/juraj-hrivnak/Pakku) is more actively developed and targets CurseForge and Modrinth simultaneously, but has a fraction of the ecosystem and no large reference packs to copy patterns from.

**Files:**
- Create: `pack.toml`, `index.toml` (generated), `.packwizignore`
- Create: `mods/*.pw.toml` — one per mod, generated by `packwiz mr add`
- Create: `.github/workflows/packwiz.yml`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: a reproducible pack definition and a server that boots clean with the datapack loaded.

**Scope note:** per OQ-2, **no dungeon, structure, or creature mods are installed.** Core engine only.

- [ ] **Step 1: Install packwiz**

```bash
go install github.com/packwiz/packwiz@latest
packwiz --version
```

If Go is unavailable, download a release binary from the [packwiz releases page](https://github.com/packwiz/packwiz/releases) and put it on `PATH`.

- [ ] **Step 2: Initialise the pack at the repo root**

Run from the repository root — the repo root *is* the instance root:

```bash
packwiz init --name mc5e --author "Tech Garden" --version 0.1.0 \
  --mc-version 1.21.1 --modloader neoforge
```

Expected: creates `pack.toml` and `index.toml`. Confirm `pack.toml` contains:

```toml
name = "mc5e"
version = "0.1.0"
pack-format = "packwiz:1.1.0"

[versions]
minecraft = "1.21.1"
neoforge = "..."
```

**If it writes any Minecraft version other than 1.21.1, stop and fix it** — the pinned version is a global constraint.

- [ ] **Step 3: Add the core engine mods**

Each command resolves the mod from Modrinth and writes a `mods/<slug>.pw.toml`:

```bash
packwiz mr add skills                 # Pufferfish's Skills — class trees
packwiz mr add attributes             # Pufferfish's Attributes
packwiz mr add neo-origins            # race system
packwiz mr add spell-engine           # spellcasting framework
packwiz mr add spell-power            # Spell Engine dependency
packwiz mr add runes                  # Spell Engine dependency
packwiz mr add accessories            # attunement slots — NOT curios
packwiz mr add forgified-fabric-api   # RPG Series hard dependency
packwiz mr add cloth-config           # Spell Engine dependency
packwiz mr add playeranimator         # Spell Engine dependency
packwiz mr add kubejs                 # scripting glue + our datapack host
```

packwiz prompts to add required dependencies automatically — accept them. **If any command reports no 1.21.1 NeoForge build, stop and report which mod.** That is a real finding about the stack, not a tooling problem; do not relax the version to work around it.

- [ ] **Step 4: Add combat and performance mods**

```bash
packwiz mr add better-combat
packwiz mr add combat-roll
packwiz mr add critical-strike
packwiz mr add ferrite-core
packwiz mr add lithium
packwiz mr add modernfix
packwiz mr add servercore
packwiz mr add lmd                    # Let Me Despawn
packwiz mr add clumps                 # XP orb merging — required, not optional
packwiz mr add packet-fixer
packwiz mr add spark
packwiz mr add cristel-lib            # structure spacing config
```

- [ ] **Step 5: Create .packwizignore and refresh the index**

`.packwizignore` keeps repo documentation out of the exported pack:

```
docs/
.github/
README.md
.gitignore
```

Then regenerate the index:

```bash
packwiz refresh
```

Expected: `index.toml` lists every `mods/*.pw.toml` plus every file under `config/` and `kubejs/`, each with a sha256. **`index.toml` is committed** — it is the lockfile.

- [ ] **Step 6: Verify the pack definition is complete and reproducible**

```bash
grep -c '\[\[files\]\]' index.toml
ls mods/*.pw.toml | wc -l
git status --short
```

Expected: 23 `.pw.toml` files, an index referencing all of them, and **no `.jar` files staged**. A staged jar means `.gitignore` is wrong.

- [ ] **Step 7: Install the pack into the test server**

```bash
packwiz serve
```

Then in a second shell, from the test server directory, run the packwiz installer bootstrap against `http://localhost:8080/pack.toml`. Alternatively export and install manually:

```bash
packwiz mr export
```

Expected: `mc5e-0.1.0.mrpack`, installable by any Modrinth-compatible launcher.

- [ ] **Step 8: Boot the server**

Start the server with the full mod set.

Expected: reaches `Done (Ns)!` with no crash. Missing-dependency errors name the missing mod — `packwiz mr add` it and re-run `packwiz refresh`.

- [ ] **Step 9: Verify the datapack still works under the full stack**

In the server console:

```
/reload
/function mc5e:test/run_all
```

Expected: `[mc5e] PASS 44` — **the same count as with KubeJS alone.** A drop here means a mod is interfering with scoreboards or attributes, which is exactly what this step exists to catch.

- [ ] **Step 10: Capture a performance baseline**

With the server running and one player connected:

```
/spark tps
/spark healthreport
```

Record the output in the commit message. Every later performance claim is measured against this.

- [ ] **Step 11: Add CI**

`.github/workflows/packwiz.yml` — validates the pack definition on every push, so a broken `index.toml` or an unresolvable mod is caught before anyone clones it:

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

      - uses: actions/setup-go@v5
        with:
          go-version: "1.22"

      - name: Install packwiz
        run: go install github.com/packwiz/packwiz@latest

      - name: Verify index is current
        run: |
          packwiz refresh
          git diff --exit-code index.toml \
            || (echo "::error::index.toml is stale — run 'packwiz refresh' and commit" && exit 1)

      - name: Export Modrinth pack
        run: packwiz mr export

      - uses: actions/upload-artifact@v4
        with:
          name: mc5e-mrpack
          path: "*.mrpack"
```

- [ ] **Step 12: Commit**

```bash
git add pack.toml index.toml .packwizignore mods/ .github/
git commit -m "feat: packwiz pack definition, NeoForge 1.21.1, 23 mods"
```

---


## Task 10: Vertical slice — Dwarf race via Neo Origins

**Files:**
- Create: `kubejs/data/mc5e/function/race/dwarf/apply.mcfunction`
- Create: `config/originpacks/mc5e/` (Neo Origins content pack — exact layout confirmed at implementation time from the mod's own docs)

**Interfaces:**
- Consumes: `mc5e:core/derive_mods` (Task 2), `mc5e:ac/recalc` (Task 7).
- Produces:
  - Objective `mc5e.race` — `0` unset, `1` dwarf. Later races extend this enum.
  - `mc5e:race/dwarf/apply` — applies Dwarf racial traits to `@s`.

**5e Dwarf traits to implement:**

| Trait | Implementation |
|---|---|
| +2 Constitution | `mc5e.con += 2`, then re-derive modifiers |
| Darkvision 60ft | Permanent night vision effect, no particles |
| Dwarven Resilience | Poison resistance |
| Speed 25ft (slower) | Movement speed attribute reduced ~10% |

- [ ] **Step 1: Read Neo Origins' content pack format**

Before writing anything, confirm the expected directory layout and power JSON schema. Neo Origins loads packs from `config/originpacks/`. Consult the mod's documentation and its 21 built-in origins as worked examples.

Record the confirmed layout as a comment at the top of the origin JSON so the next 8 races don't require re-derivation.

- [ ] **Step 2: Write the failing test**

`kubejs/data/mc5e/function/test/suite/race.mcfunction`:

```mcfunction
# Dwarf grants +2 CON. Starting from CON 12 (+1), expect CON 14 (+2).
execute as @e[tag=mc5e_test_t] run function mc5e:creation/start
execute as @e[tag=mc5e_test_t] run function mc5e:creation/set_score {abil:"mc5e.con",v:12}
execute as @e[tag=mc5e_test_t] run function mc5e:race/dwarf/apply
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.con",val:14,msg:"dwarf grants +2 CON"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.con_mod",val:2,msg:"CON 14 -> mod +2 after racial bonus"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.race",val:1,msg:"race set to dwarf"}
```

Register in `run_all.mcfunction`:

```mcfunction
function mc5e:test/suite/race
```

- [ ] **Step 3: Run test to verify it fails**

Run:

```
/reload
/function mc5e:test/run_all
```

Expected: FAIL — `mc5e:race/dwarf/apply` is undefined.

- [ ] **Step 4: Add the race objective to init**

Append to `init.mcfunction`:

```mcfunction
scoreboard objectives add mc5e.race dummy "Race"
```

- [ ] **Step 5: Implement the Dwarf trait function**

`kubejs/data/mc5e/function/race/dwarf/apply.mcfunction`:

```mcfunction
scoreboard players set @s mc5e.race 1

# +2 Constitution
scoreboard players add @s mc5e.con 2
function mc5e:core/derive_mods

# Darkvision 60ft — hidden, ambient, effectively permanent
effect give @s minecraft:night_vision infinite 0 true

# Dwarven Resilience — advantage vs poison, modelled as resistance
effect give @s minecraft:poison_resistance infinite 0 true

# Speed 25ft vs the standard 30ft
attribute @s minecraft:generic.movement_speed base set 0.09

# CON change affects nothing in AC, but keep derived state consistent
function mc5e:ac/recalc
```

**Verify at implementation time:** `minecraft:poison_resistance` is not a vanilla effect ID. Vanilla has no poison-immunity effect, so this trait must be implemented either as a Neo Origins power (preferred — it is exactly what the power system is for) or by clearing the poison effect on application. Resolve this before writing the line, and prefer the Origins power.

- [ ] **Step 6: Author the Dwarf origin for Neo Origins**

Create the origin in `config/originpacks/mc5e/` using the layout confirmed in Step 1. It should grant the darkvision, poison resistance, and movement-speed traits as Origins powers, and call `mc5e:race/dwarf/apply` for the ability-score change that the datapack owns.

**Boundary rule:** Origins owns *continuous* traits (vision, resistances, speed). The datapack owns *numeric character state* (ability scores). Do not implement the same trait in both.

- [ ] **Step 7: Run test to verify it passes**

Run:

```
/reload
/function mc5e:test/run_all
```

Expected: `[mc5e] PASS 47`.

- [ ] **Step 8: Verify in-game**

Join the server, select the Dwarf origin, and confirm: night vision is active, movement is visibly slower than a Human origin, and `/scoreboard players get @s mc5e.con_mod` reflects the +2.

Then confirm hot-reload works — edit the origin JSON, run `/reload`, and verify the change applies without a server restart. This is the workflow every remaining race will be authored with, so it is worth proving now.

- [ ] **Step 9: Commit**

```bash
git add kubejs/ config/
git commit -m "feat: Dwarf race via Neo Origins, proving the race pipeline"
```

---

## Task 11: Vertical slice — Fighter levels 1–5 via Pufferfish's Skills

This is the task that proves the spec's core architectural claim: that a 5e class feature table can be expressed as Puffish JSON calling datapack functions, with no Java.

**Files:**
- Create: `config/puffish_skills/categories/fighter/` (category, definitions, skills — exact layout confirmed at implementation time)
- Create: `kubejs/data/mc5e/function/class/fighter/l1_style.mcfunction`
- Create: `kubejs/data/mc5e/function/class/fighter/l2_surge.mcfunction`
- Create: `kubejs/data/mc5e/function/class/fighter/l5_extra.mcfunction`
- Create: `kubejs/data/mc5e/function/test/suite/fighter.mcfunction`

**Interfaces:**
- Consumes: `mc5e.level` (Task 3), `mc5e:core/derive_prof` (Task 3).
- Produces:
  - Objective `mc5e.class` — `0` unset, `1` fighter.
  - Objective `mc5e.surge` — Action Surge uses remaining.
  - Objective `mc5e.attacks` — number of attacks per Attack action.

**Fighter features, levels 1–5** (5e):

| Level | Feature | Implementation |
|---|---|---|
| 1 | Fighting Style | Player picks one; grants a passive |
| 1 | Second Wind | Self-heal, 1 use, short rest |
| 2 | Action Surge | 1 extra action, 1 use, short rest |
| 3 | Martial Archetype | Subclass choice — a Puffish branch point |
| 4 | ASI or Feat | Puffish branch point |
| 5 | Extra Attack | `mc5e.attacks` = 2 |

- [ ] **Step 1: Read the Puffish Skills config format**

Before writing anything, confirm the category/definition/skill JSON schema and the exact syntax of the `command` reward type and `required_spent_points` gating. Two sources: the mod's [online editor](https://puffish.net/skillsmod/editor/), and **Skill Tree (RPG Series)** — a shipped 1.2M-download tree built on Puffish that is the closest available reference implementation.

- [ ] **Step 2: Write the failing test**

`kubejs/data/mc5e/function/test/suite/fighter.mcfunction`:

```mcfunction
# Extra Attack at level 5 sets attacks to 2.
scoreboard players set @e[tag=mc5e_test_t] mc5e.attacks 1
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l5_extra
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.attacks",val:2,msg:"Extra Attack grants 2 attacks"}

# Action Surge grants one use.
scoreboard players set @e[tag=mc5e_test_t] mc5e.surge 0
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l2_surge
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.surge",val:1,msg:"Action Surge grants 1 use"}

# Applying a feature twice must not stack — Puffish can re-fire a reward
# on relog or respec, so features must be idempotent.
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l5_extra
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.attacks",val:2,msg:"Extra Attack is idempotent"}
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l2_surge
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.surge",val:1,msg:"Action Surge is idempotent"}
```

Register in `run_all.mcfunction`:

```mcfunction
function mc5e:test/suite/fighter
```

- [ ] **Step 3: Run test to verify it fails**

Run:

```
/reload
/function mc5e:test/run_all
```

Expected: FAIL — the fighter functions are undefined.

- [ ] **Step 4: Add objectives to init**

Append to `init.mcfunction`:

```mcfunction
scoreboard objectives add mc5e.class dummy "Class"
scoreboard objectives add mc5e.surge dummy "Action Surge uses"
scoreboard objectives add mc5e.attacks dummy "Attacks per action"
```

- [ ] **Step 5: Implement the feature functions**

All feature functions must be **idempotent** — set values, never increment — because Puffish may re-fire a reward on relog or respec.

`kubejs/data/mc5e/function/class/fighter/l5_extra.mcfunction`:

```mcfunction
# Extra Attack: 2 attacks per Attack action. Set, never add — this may re-fire.
scoreboard players set @s mc5e.attacks 2
```

`kubejs/data/mc5e/function/class/fighter/l2_surge.mcfunction`:

```mcfunction
# Action Surge: 1 use, restored on a short rest.
scoreboard players set @s mc5e.surge 1
```

`kubejs/data/mc5e/function/class/fighter/l1_style.mcfunction`:

```mcfunction
scoreboard players set @s mc5e.class 1
scoreboard players set @s mc5e.attacks 1
tellraw @s [{"text":"[mc5e] ","color":"gold"},{"text":"Fighter: choose a Fighting Style in the skill tree.","color":"white"}]
```

- [ ] **Step 6: Author the Fighter tree in Puffish**

Build the category with the spine-and-branches structure from the spec:
- **Spine (auto-granted):** level 1 Fighting Style entry, level 2 Action Surge, level 5 Extra Attack — each gated by `required_spent_points` matching its level and firing a `command` reward calling the matching `mc5e:class/fighter/*` function.
- **Branches (real choice):** Martial Archetype at 3, ASI-or-feat at 4.

- [ ] **Step 7: Run test to verify it passes**

Run:

```
/reload
/function mc5e:test/run_all
```

Expected: `[mc5e] PASS 51`.

- [ ] **Step 8: Verify the full pipeline in-game**

This is the architectural proof. Join the server as a Dwarf, open the Fighter tree, and spend points to level 5. Confirm:

```
/scoreboard players get @s mc5e.attacks
/scoreboard players get @s mc5e.surge
```

Expected: `2` and `1`, set by Puffish firing datapack functions with no Java involved.

Then relog and re-check both values. **If they changed, a feature function is not idempotent** — fix it before committing, because the same bug would affect all 12 classes.

- [ ] **Step 9: Commit**

```bash
git add kubejs/ config/
git commit -m "feat: Fighter levels 1-5 via Puffish, proving the class pipeline"
```

---

## Definition of Done

- [ ] `/function mc5e:test/run_all` reports `[mc5e] PASS 51` with zero failures, on the full mod stack
- [ ] The server boots clean on NeoForge 1.21.1 with all 23 mods
- [ ] A player can create a character with point buy, pick Dwarf, level a Fighter to 5, and see every derived value correct
- [ ] Feature functions are idempotent across a relog
- [ ] A `/spark healthreport` baseline is recorded
- [ ] `packwiz refresh` produces no diff — `index.toml` is current
- [ ] `packwiz mr export` produces an installable `.mrpack`
- [ ] **No `.jar` files are tracked in git** — the pack is defined by metadata alone
- [ ] CI passes on a clean clone

---

## What this plan deliberately excludes

Each of these is a follow-on plan, not an omission:

| Excluded | Why | Next plan |
|---|---|---|
| CV-weighted XP and decay | Independent subsystem, needs its own test surface | Plan 2 — Progression |
| Skill proficiency gain from deeds | Depends on Plan 2's event hooks | Plan 2 |
| Short and long rest cycle | Needs OQ-4 and OQ-5 answered | Plan 3 |
| The other 11 classes | Repeats Task 11's pattern at volume | Plans 4+ |
| The other 8 races | Repeats Task 10's pattern | Plan 5 |
| Death and resurrection | **OQ-1 unresolved** | Blocked |
| Dungeons, structures, creatures | **OQ-2 unresolved** | Blocked |
| Apotheosis and loot tuning | Depends on OQ-7 | Plan 6 |
| Spell Engine 5e spell authoring | Large content job, needs the class layer first | Plan 7 |
