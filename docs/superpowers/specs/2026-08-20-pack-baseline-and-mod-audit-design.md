# mc5e — Pack Baseline and Mod Audit

**Date:** 2026-08-20
**Status:** Approved, pre-implementation
**Supersedes as immediate priority:** `docs/superpowers/plans/2026-08-03-phb-races.md` (paused, not cancelled)

## 1. Why this exists

The repo's documentation is well ahead of its artifact. There is a foundation spec, a races spec, a 13-task plan to author nine races with nineteen subraces, and thirteen open questions — standing on a 57-mod pack that, as far as this repository can prove, has never been launched. `run/` does not exist. The handoff document points at `/Users/kianalikhani/...`; work has moved to Windows, and the bash + Python harness has never executed on this platform.

Every mod in `mods/` was selected from documentation on 2026-08-02 and none has been validated in a running game. Every Layer 2 design decision was made against mod behaviour nobody has observed.

This spec covers the step back: park the custom 5e layer, replace the tooling with something platform-agnostic, validate every mod under a written admission protocol, boot the pack at stock configuration, and take inventory of what we actually have before authoring anything further.

## 2. Goals

1. A pack that boots on this machine, on any machine, at pure mod defaults.
2. Tooling that runs on Windows, macOS and Linux without a shell or Python dependency.
3. Every mod in the pack — existing and new — carrying a written admission record.
4. A mod inventory grounded in observation, not documentation.
5. A revised, evidence-based answer to "what should we build next."

## 3. Non-goals

- Authoring any 5e content. The custom layer is parked, not extended.
- Resolving the world and encounter content decision (deferred by the foundation spec).
- Tuning any mod's configuration. Stock defaults are the point of this pass.
- Resolving OQ-7 (Apotheosis), OQ-10 through OQ-13, or the rest cycle and death questions.

## 4. Phasing

| Phase | Work | Rationale |
|---|---|---|
| 0 | Park the custom layer | The pack must boot as pure mod defaults |
| 1 | Node tooling and server bootstrap | Nothing runs on this machine today |
| 2 | Boot the existing 57 mods, unchanged | Known-good bisect point |
| 3 | Mod admission protocol: audit the 57, admit the new set | Every mod validated before inventory |
| 4 | Boot again; headless census plus human play pass | Observation, not documentation |
| 5 | Inventory document and revised next steps | Replaces the current handoff |

Phase 2 costs one extra boot. It buys the difference between a Phase 4 failure with fifteen suspects and one with seventy-two.

## 5. Phase 0 — parking the custom layer

KubeJS always loads `data/`, so disabling by comment is not available. Parking means moving files off the load path.

Everything moves to `parked/` at the repository root, added to `.packwizignore`, with a `README.md` recording each item's original path and the reason it is parked.

| Item | Original path |
|---|---|
| The 5e resolution layer and Fighter loot table — everything under `kubejs/data/mc5e/` **except** `function/test/` | `kubejs/data/mc5e/{ac,check,class,core,creation,dice,race}/`, `init.mcfunction`, `loot_table/` |
| The nine content test suites, 91 assertions | `kubejs/data/mc5e/function/test/suite/` |
| Load-tag pointing at `mc5e:init` | `kubejs/data/minecraft/tags/function/load.json` |
| Dwarf origin pack | `config/originpacks/mc5e/` |
| Fighter skill tree | `config/puffish_skills/categories/fighter/` |
| Puffish category registration | `config/puffish_skills/config.json` → `"categories": []` |
| Puffish tree lint | `scripts/check_puffish_tree.py` (superseded by the Node rewrite) |

The load tag must move with the rest. Left behind, it references a function that no longer loads.

Nothing is deleted. Git history retains all of it regardless.

**The test harness stays alive.** `test/assert_eq`, `test/begin`, `test/end`, `test/subject`, `test/subject_end` and `test/run_all` remain in `kubejs/data/mc5e/function/test/`, with the content suites parked and replaced by a self-test suite: `assert_eq` passes on equal values, fails on unequal, and both counters increment. This preserves the cumulative-assertion integrity check that `CLAUDE.md` identifies as the only defence against silently vanishing assertions, and gives Phase 4 somewhere to write throwaway probes. The harness contains no 5e logic.

## 6. Phase 1 — tooling

### 6.1 Decision

All shell and Python tooling is replaced by Node. Rationale:

- `mc.sh` invokes `python3`, which does not exist on Windows — only `python` and `py`.
- It runs `./run.sh`; the NeoForge installer emits `run.bat` on Windows.
- `run/kubejs` is a symlink back to `kubejs/`, which requires Developer Mode or administrator rights on Windows. A junction does not.
- Process control is `nohup`, PID files, `kill -0`, and matching the Java process by a baked-in marker string — all POSIX-shaped.
- bash itself is an unstated dependency, satisfied here only because Git Bash happens to be installed.

Node removes both the shell and the Python dependency, which no other option does. It is also already the project's scripting language by way of KubeJS, so contributors learn one language rather than three.

### 6.2 Shape

`scripts/mc.mjs`, Node 20, no npm dependencies.

| Command | Behaviour |
|---|---|
| `setup` | Bootstrap `run/` from empty: fetch and hash-verify the NeoForge 21.1.248 installer, `--installServer`, write `eula.txt` and `server.properties` with RCON enabled, link `kubejs/` and `config/` in — junction on Windows, symlink elsewhere. Idempotent. |
| `mods` | Read `mods/*.pw.toml`, download to `run/mods/`, verify sha512, skip `side = "client"`, prune jars no longer in the list. `--only <list>` for bisecting. |
| `start` | Detached spawn, PID tracking, wait for RCON to answer. |
| `stop` · `status` | |
| `cmd "<command>"` | One RCON command, no leading slash. |
| `test` | Lints, then reload, then the suite. Exit code is authoritative, read from the `mc5e.test.pass` / `mc5e.test.fail` scoreboards — not chat output, which goes nowhere on a headless server. |
| `lint` | Replaces `check_puffish_tree.py`. Discovers all Puffish categories; no-ops cleanly when none are registered. |
| `audit` | The mod admission checks. Specified in §8.2. |
| `census` | The registry census. Specified in §9.1. |
| `client` | `packwiz mr export`, plus the Prism import instructions. |

Two support modules, roughly sixty lines each:

- `scripts/lib/rcon.mjs` — the RCON protocol over `net.Socket`. Four fields; no package required.
- `scripts/lib/pwtoml.mjs` — packwiz's `.pw.toml` shape only. Not a general TOML parser.

### 6.3 Mod delivery

All 57 current mods are Modrinth-sourced and carry a direct `[download] url` plus a sha512 in their `.pw.toml`. The downloader is therefore exact, and the Java `packwiz-installer` bootstrap is unnecessary.

**Known limitation.** CurseForge-sourced packwiz entries often carry no direct URL, and the foundation spec warns that a tier of Spell Engine partner mods is CurseForge-exclusive. If Phase 3 admits such a mod, it needs a manual jar drop or a CurseForge API path. This is flagged, not solved.

### 6.4 Client delivery

A Prism instance pointed at `packwiz-installer` against a local `packwiz serve`, so it updates itself on each launch. The alternative — exporting a `.mrpack` and re-importing per change — is a snapshot, and Phase 3 and 4 will change the mod list repeatedly.

### 6.5 CI

`.github/workflows/packwiz.yml`: add `setup-node`, replace `python3 scripts/check_puffish_tree.py` with `node scripts/mc.mjs lint`, add `node scripts/mc.mjs audit`. The Go and packwiz steps are unchanged. Windows was never covered by CI; it now is, because the tooling is platform-neutral rather than because a Windows runner was added.

## 7. Phase 2 — baseline boot

Boot the existing 57 mods with the custom layer parked and no additions. Acceptance:

- Server reaches `Done`.
- RCON answers.
- `mc.mjs test` returns green on the harness self-test with a non-zero assertion total.
- Every `ERROR` and `WARN` in the log is recorded, classified, and carried into Phase 4's boot triage.

A failure here is bisected with `mc.mjs mods --only`. This is the last point at which the mod list is small enough for that to be cheap.

## 8. Phase 3 — mod admission

### 8.1 The protocol

No mod enters or remains in the pack without a record in `docs/mods/register.md`. Nine fields:

1. **Need.** Which requirement in the foundation spec it serves. No requirement means it is a dependency — name the parent — or it is cut.
2. **Dual-platform check.** Modrinth *and* CurseForge. The foundation research found Modrinth-only sweeps undercount downloads by up to 6× and miss an entire tier of CurseForge-exclusive partner mods.
3. **Loader confirmed explicitly,** read from the version file. Several RPG mods ship 1.21.1 for Fabric only.
4. **Maintenance on our target.** The last release date of a **1.21.1 NeoForge** build specifically. Anything older than twelve months on our target is flagged. Embeddium is the case that motivates this field: 2,642 commits, an active `21.4/neoforge` branch, and a 1.21.1 build that has not moved since 2025-01-24. "Actively maintained" and "maintained for us" are different facts.
5. **Alternatives sweep.** What else does this job, what is newer, what superseded it — recorded with the reason the alternatives lost. This field produced the Sodium decision and surfaced ScalableLux.
6. **Side, verified by hand** through jar inspection rather than Modrinth metadata. Trap #7 in `CLAUDE.md` is a wrong `side` value that broke every client install and was invisible to the headless server.
7. **Setting compliance,** checked against the jar's item registry and `assets/*/lang/en_us.json` rather than the store description. This is the OQ-8 firearms method generalised to every mod.
8. **Dependency closure.** What it drags in. Every transitive dependency gets its own record.
9. **Verdict and verification date.** Admitted, rejected, or deferred — and when it was checked, so staleness is visible later.

The protocol applies **retroactively to all 57 mods already in the pack.** They were selected from documentation and never validated. Three of them — Almanac, GottschCore, Artifacts — are present with no explanation in any spec.

### 8.2 Mechanisation

Fields 2, 3, 4, 6, 7 and 8 are machine-checkable. `mc.mjs audit` reads every `mods/*.pw.toml` and reports:

- Last 1.21.1 NeoForge release date per project, from the Modrinth and CurseForge APIs.
- Staleness flags at the twelve-month threshold.
- Declared `side` diffed against jar contents.
- Declared dependencies diffed against what is present in the pack.
- Orphans: mods that nothing depends on and no register entry justifies.
- Setting-compliance grep over each jar's lang file for `musket|pistol|rifle|gun|blunderbuss|firearm|bullet|cartridge` and the equivalent technology terms.

It runs in CI, so the protocol is a failing build rather than a discipline someone has to remember.

Fields 1, 5 and 9 are judgment and are written by hand.

### 8.3 Tiering

The pack after Phase 3 is roughly seventy mods. Uniform depth across all of them would be weeks, most of it spent on Cloth Config. Counts below are approximate and the tier assignment of any individual mod is settled when its record is written; what is fixed is the *depth* each tier receives.

| Tier | Scope | Depth | Approx. count |
|---|---|---|---|
| **A — content** | RPG Series ×8, More RPG Classes ×5, Spell Engine, Neo Origins, Puffish Skills, Better Combat, Combat Roll, Critical Strike, Simply Swords, Epic Knights, Lootr, Dungeon Difficulty, Mob Dice Attributes, Village Taverns, Structory, Gazebos, FTB Quests, RPG Tweaks | Full protocol **including implementation review** — what it registers, its configuration surface, which systems it hooks | ~25 |
| **B — infrastructure** | Sodium, Iris, ScalableLux, Lithium, ModernFix, FerriteCore, ServerCore, Clumps, Packet Fixer, Let Me Despawn, Spark, Chunky, KubeJS, Cristel Lib, the client FPS set | Full protocol, no deep implementation review. The review is maintenance status, known incompatibilities, alternatives sweep | ~19 |
| **C — libraries** | Architectury, owo-lib, Cloth Config, Rhino, Kotlin for Forge, Bundle API, Shield API, Ranged Weapon API, playerAnimator, AzureLib Armor, Structure Pool API, Forgified Fabric API, Fzzy Config, Almanac, GottschCore, Artifacts, Pufferfish's Attributes, Simply Tooltips | Existence, version, and **which parent requires it**. No parent means cut | remainder, ~26 |

Tier A's implementation review and the Phase 4 inventory are the same effort, not two. "What does this mod actually give us" is the inventory question.

### 8.4 Additions

Committed picks from the foundation spec, at stock configuration:

Lootr · FTB Quests · RPG Tweaks (Durability, Enchant Limiter, Hunger) · Chunky · Structory · Gazebos

**Held back: TerraBlender.** Its function is arbitrating between biome mods and the pack contains none. A worldgen hook with no benefit is boot risk without upside. It is admitted when the world-content decision lands.

### 8.5 OQ-9 resolved — the rendering stack

**Sodium, not Embeddium.** Verified 2026-08-20 against the Modrinth API:

| | Last 1.21.1 NeoForge build |
|---|---|
| Sodium | **0.8.12, 2026-07-06** (beta 0.8.13, 2026-08-07) |
| Embeddium | **1.0.15, 2025-01-24** |

Embeddium's active branch is `21.4/neoforge` and it is based on Sodium 0.5.8. Its 1.21.1 build predates roughly half of this pack's mod list. Sodium's own 0.8.12 release notes state that new or updated modpacks should use the latest Sodium and compatible mods. The pack evidence agrees: ATM10 ships Embeddium because it was assembled in 2024, before Sodium had any NeoForge build, and its sibling ATM: To The Sky replaced Embeddium and Monocle with Sodium in 2.0.0.

Final stack:

| Layer | Mod | Side | Status |
|---|---|---|---|
| Renderer | Sodium 0.8.12 | client | Add |
| Shaders | Iris | client | Add; no shaderpack ships |
| Light engine | **ScalableLux** | both | Add — absent from the foundation spec |
| Client FPS | ImmediatelyFast · EntityCulling · More Culling · BadOptimizations · Dynamic FPS | client | Add |
| Server | FerriteCore · ModernFix · Lithium · ServerCore · Clumps · Packet Fixer · Let Me Despawn · Spark | both/server | Present |
| Pre-gen | Chunky | both | Add |

**ScalableLux** is the maintained Starlight light-engine port (NeoForge 1.21.1, updated 2026-08-16) and operates on both sides. The foundation spec has no light-engine entry at all. For a 50+ player server this is a server-tick improvement, not only a client one.

**Excluded because they would break the build:** Sodium Options API and Reese's Sodium Options, both hard-incompatible with Sodium 0.8.12; Sodium Extras and Monocle, Embeddium-era and superseded by Iris.

**Dropped from the foundation spec:** Noisium — no 1.21.1 build exists, contradicting its listing there. ThreadTweak — confirmed Fabric and Quilt only. Embeddium — dead on our target.

**Deferred:** Distant Horizons. A 1.21.1 NeoForge build exists and it would suit a fantasy adventure pack, but it is version-coupled to Sodium and heavy. Revisit after inventory.

**Fallback ladder.** If Phase 4 client testing finds render breakage against playerAnimator, AzureLib Armor, Better Combat or Spell Engine effects, step down to Sodium 0.6.13 (2025-04-04), contemporaneous with those mods. Not Embeddium.

The foundation spec's §11 divergence register gains a row recording that Embeddium was evaluated and rejected on maintenance grounds.

### 8.6 OQ-8 resolved by inspection — Mercenaries and Artificers

Resolved mechanically rather than by reading the project page. Download the jar; read `assets/*/lang/en_us.json` and the item registry; grep for firearm vocabulary. Hits mean the mod is cut and the decision is recorded. Clean means it is admitted under the full Tier A protocol. Either outcome closes the question.

## 9. Phase 4 — the inventory pass

Split by what each party can actually observe.

### 9.1 Headless census

`mc.mjs census`, so it is reproducible rather than a one-time artifact. Four outputs:

1. **Boot triage.** Every `WARN` and `ERROR` from a cold start, sorted into real problems, known-benign noise, and unknowns. Missing dependencies, mixin conflicts, registry overrides.
2. **Registry census.** Counts and named highlights per mod: items, spells (Spell Engine registers these as datapack entries), attributes, origins and powers, Puffish categories, structures, entity types, loot tables. Numbers in place of assumptions about what sixty-odd mods contain.
3. **Overlap map.** Where mods compete for the same job — Pufferfish's Attributes against Spell Power against the vanilla attribute system; Better Combat against Critical Strike on attack handling; Accessories against Jewelry on slots; Dungeon Difficulty against Mob Dice Attributes, both scaling mobs. Expensive surprises live here.
4. **5e gap map.** For each subsystem Layer 2 claims to own — races, classes, spells, rest, death, AC, saving throws, skills, proficiency — does a mod already provide it, partially provide it, or not touch it. This is the section that determines whether the races plan resumes.

Raw dumps are not committed. `mc.mjs census` regenerates them.

### 9.2 Play pass

Human, written as a checklist rather than "go look around":

- The client installs and launches with every mod delivered.
- What Neo Origins and Puffish Skills present with our content parked — an empty selector, or nothing at all.
- One ability cast from each class family; what the RPG Series and More RPG Classes mods actually contain.
- How Better Combat, Combat Roll and Critical Strike feel stacked at stock configuration.
- Whether there is anything to do, given that world and encounter content remains an empty column.

The suite verifies functions, not seams. It cannot exercise mod event dispatch, client jar delivery, loot grants or attribute application. Four of this project's real bugs were found only by a human playing against a green suite. Nothing in Phase 4 is claimed as verified in-game unless it was.

## 10. Phase 5 — deliverables

| Artifact | Contents |
|---|---|
| `docs/mods/register.md` | One admission record per mod, all seventy-plus |
| `docs/inventory/2026-08-20-mod-inventory.md` | Boot health, registry census, overlap map, 5e gap map, play notes |
| `docs/NEXT-SESSION.md` | Rewritten. The current version points at a macOS path and a plan we may not run |
| `docs/open-questions.md` | OQ-8 and OQ-9 closed with recorded answers |
| Foundation spec §10 and §11 | Corrected: Noisium removed, ScalableLux added, Embeddium divergence recorded |

The inventory closes with a **revised next steps** section that explicitly re-ranks what is queued: whether the thirteen-task races plan resumes as written, is rewritten, or is shelved — and which open questions the inventory has answered or made urgent.

## 11. Risks

| Risk | Mitigation |
|---|---|
| Phase 2 boot fails | `mc.mjs mods --only <list>` bisect. Built in Phase 1 precisely for this |
| Census undercounts client-registered content | The play pass is the cross-check; where counts look wrong, trust the human |
| Client install breaks on wrong `side` metadata | Trap #7, already cost this project once. Field 6 of the protocol exists for it |
| Sodium 0.8.x is a rewrite; our mods are 2024–2025 vintage | Documented fallback to Sodium 0.6.13. Client-side only, so it cannot affect Phases 2–3 |
| Tier A review expands without bound | Tier A is scoped to the ~25 mods listed in §8.3. Additions to that list are a scope change, not a detail |
| A CurseForge-exclusive mod is admitted | §6.3's limitation. Manual jar drop; not solved by the downloader |
| The harness is rewritten immediately before it must prove the pack | Phase 2 proves the harness against the existing, unchanged mod list before anything is added |

## 12. Deliberately untouched

`docs/open-questions.md` retains OQ-1 through OQ-7 and OQ-10 through OQ-13. The world and encounter content decision remains deferred. The races plan is paused at Task 1 and is not cancelled — Phase 5 decides its fate on evidence.
