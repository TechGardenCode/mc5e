# Handoff prompt — next mc5e session

Copy everything below the line into a new session.

---

I'm building **mc5e**, a Minecraft modpack that implements D&D 5th Edition as faithfully as the engine allows. Medieval high fantasy, no technology. The foundation is built and merged; I want to continue from that baseline.

Repo: `/Users/kianalikhani/Development/Minecraft/mc5e`

## Three rules for this project

1. **Always use a git worktree for implementation work.** Invoke `superpowers:using-git-worktrees` before touching code. Never implement on `main`.
2. **Always use the superpowers skills** — `brainstorming` before creative work, `writing-plans` before implementation, `subagent-driven-development` to execute, `systematic-debugging` for bugs.
3. **Ask me questions one at a time.** One per message, wait for my answer.

These are also in `CLAUDE.md`, which you should have loaded automatically.

## Read these first, in order

1. `README.md` — vision and hard constraints
2. `docs/superpowers/specs/2026-08-02-mc5e-foundation-design.md` — the design spec. §11 is a **divergence register** recording every deliberate departure from 5e with its rationale. Keep it updated; the rule is "diverge deliberately, never silently."
3. `docs/open-questions.md` — nine open questions, each self-contained, with status tiers
4. `docs/superpowers/plans/2026-08-02-foundation-resolution-layer.md` — the completed plan, useful as a worked example of the task/verification format

Do **not** read the whole `docs/research/` file unless you need mod-landscape detail; it's 500+ lines and partly superseded (its header says where).

## What exists and is proven

- **5e resolution layer** as a vanilla datapack in `kubejs/data/mc5e/` — six ability scores, modifiers, proficiency, d20 with advantage/disadvantage, saving throws, 18 skill checks with expertise, AC as damage reduction, point-buy character creation
- **A 57-mod packwiz pack** on NeoForge 1.21.1 that boots clean and does not perturb any of the above
- **Races**: Dwarf via Neo Origins, full gain→lose→regain lifecycle verified through the real GUI
- **Classes**: Fighter levels 1–5 via Pufferfish's Skills — level-gated JSON firing datapack functions, **no Java** — including harvesting real abilities out of the RPG Series mods into a granted weapon
- ~72+ assertions, run with `scripts/mc.sh test`

The central architectural claim is **proven**: a 5e class feature table is Puffish JSON calling datapack functions. Authoring the remaining classes is content work, not a Java project.

## Platform constraints — do not violate these

- **Minecraft 1.21.1, pinned.** Not 1.21.2+, not 26.x. The current Minecraft release is 26.2 and has essentially none of the RPG mod ecosystem. 1.21.1 is the modded-RPG LTS.
- **NeoForge.** Reject Fabric-only mods — several key ones ship 1.21.1 for Fabric only.
- **Medieval high fantasy only.** No electricity, RF/FE energy, oil, chemistry-as-industry, firearms, computers, space. Mechanical/clockwork is fine.
- **Nothing recomputes per tick.** Derived values compute on change. A resolve-time check costs at most one `/random`, two scoreboard reads, one comparison.
- **Scoreboard objective names ≤ 16 characters.**
- **Portability:** 5e logic lives in datapacks/KubeJS, never mod-specific config, wherever there's a choice. This is what survives the eventual 26.x migration.

## How to test

A headless NeoForge server lives in `run/` (gitignored). See `docs/testing.md`.

```
scripts/mc.sh start          # boot, waits for RCON
scripts/mc.sh test           # reload + suite; prints "mc5e: N passed, M failed"; exits non-zero on failure
scripts/mc.sh cmd "<cmd>"    # one command, NO leading slash
scripts/mc.sh stop
```

The repo's `kubejs/` is symlinked into the server, so edits apply on `/reload`.

## Gotchas that cost real time last session — do not rediscover these

1. **`execute as <offline player>` matches nothing, runs zero times, and returns EMPTY output with no error** — byte-identical to a missing function. Always `scripts/mc.sh cmd "list"` first. I once diagnosed a phantom regression this way.
2. **`assert_eq` silently no-ops on an unknown objective** — neither pass nor fail increments. So a red step run before objectives are declared reports a *false green*. **The cumulative assertion total is the integrity check**, not a nicety: a low total at 0 failures means assertions vanished.
3. **Macro `$` prefix is per-line and fatal if wrong.** A line gets `$` only if it contains a `$(...)` substitution. A prefixed line without one throws `Macro without variables` at **load** time — the function never loads and its assertions silently vanish.
4. **`execute as $t` is invalid syntax.** `$` isn't legal in the entity-selector grammar. Test suites use a marker entity: open with `function mc5e:test/subject`, address `@e[tag=mc5e_test_t]`, close with `subject_end`.
5. **Scoreboard `/=` is `Mth.floorDiv`, not truncation.** (Earlier comments claiming truncation were wrong and have been corrected.)
6. **Attribute IDs keep the `generic.` prefix on 1.21.1** — `minecraft:generic.armor`. Dropped in 1.21.2, so most modern examples are wrong here.
7. **packwiz conventions: the repo root IS the Minecraft instance root.** `mods/` holds `.pw.toml` metadata; jars are never committed. Run `packwiz refresh` after adding files or CI fails on a stale `index.toml`.
8. **Mod `side` values come from Modrinth metadata and are sometimes wrong for how a mod is actually used.** A server-only marking on something client mods depend on breaks every client install and is invisible to a headless server.

## The harness's real limitation — please respect it

The automated suite verifies **functions**, not **seams**. It calls datapack functions directly, so it cannot exercise mod event dispatch, client-side jar delivery, loot grants, or attribute application.

Four of the foundation's real bugs were found only by a human playing the game: a client-side jar marked server-only, an origin trigger that never fired, a race bonus that never reverted, and skill-tree nodes wired to nothing. Every one passed a green suite.

**Plan for a human verification step on anything touching a mod boundary.** I have a Prism Launcher instance and will connect to test; ask me. Don't claim in-game verification you couldn't perform.

## The biggest open risk

**Revocation.** Races key revocation on a shared enum that provably fails once there are two races; classes had no `lock_command` path at all. The foundation's final fix pass addressed both, but the harness structurally cannot fire the events that would prove it. Any plan that adds races, classes, or respec must treat this as a first-class concern.

## What I want to do next

Candidate plans, roughly in dependency order:

| Plan | Scope | Blocked by |
|---|---|---|
| Progression | CV-weighted XP with level-relative decay; 18 skill proficiencies fed by deeds | — |
| Rest cycle | campfire short rest; home / paid inn / bedroll long rest | OQ-4, OQ-5 |
| Remaining 8 races | repeats the proven Neo Origins pattern | — |
| Remaining 11 classes | repeats the proven Puffish pattern; largest content job | — |
| Death & resurrection | 5e death saves vs Minecraft respawn | **OQ-1, undesigned** |
| World & creatures | dungeons, bosses; IceAndFire **Community Edition** (the original caps at 1.20.1) | **OQ-2, undecided** |
| Loot & magic items | Apotheosis tuning, 5e rarity tiers, attunement | OQ-7 |
| 5e spell list | authoring spells as Spell Engine JSON | — |

**Start by helping me decide which to do next**, then brainstorm it into a spec and plan. Two known gaps to fold in wherever they fit: there are **zero saving-throw proficiency objectives** (18 exist for skills, none for saves), and the AC attribute-apply path has only manual test coverage.

Use the superpowers brainstorming skill before planning. Ask me questions one at a time — the foundation session's design decisions came out of exactly that, and several of my answers changed the architecture.
