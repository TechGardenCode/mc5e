# CLAUDE.md — mc5e

A Minecraft modpack implementing D&D 5th Edition as faithfully as the engine allows. Medieval high fantasy, no technology.

## Working agreements — these are not optional

**1. Always use a git worktree for implementation work.** Invoke `superpowers:using-git-worktrees` before touching code. Never implement on `main`. Design, research, and planning can happen in the main checkout; anything that writes code gets an isolated workspace.

**2. Always use the superpowers skills.** `brainstorming` before any creative work, `writing-plans` before implementation, `subagent-driven-development` or `executing-plans` to execute, `systematic-debugging` for bugs. If a skill plausibly applies, use it — don't reason your way past it.

**3. Ask questions one at a time.** One question per message, wait for the answer. Several architectural decisions in this project came directly out of that back-and-forth — dropping spell slots in favour of Spell Engine's native cost system, the challenge-value XP decay model, catching a silently truncated mod list. A session that batches questions or assumes answers loses that, and the assumptions are usually wrong in ways that only surface much later.

## Hard constraints — never violate

- **Minecraft 1.21.1, pinned.** Not 1.21.2+, not 26.x. The current Minecraft release is 26.2 and has essentially none of the RPG mod ecosystem; 1.21.1 is where it lives.
- **NeoForge.** Reject Fabric-only mods — several important ones ship 1.21.1 for Fabric only.
- **Medieval high fantasy only.** No electricity, RF/FE energy, oil, chemistry-as-industry, firearms, computers, space. Mechanical and clockwork are fine.
- **Nothing recomputes per tick.** Derived values compute on change. A resolve-time check costs at most one `/random`, two scoreboard reads, one comparison.
- **Scoreboard objective names ≤ 16 characters.**
- **5e logic lives in datapacks/KubeJS, never mod-specific config**, wherever there's a choice. That's what survives the eventual 26.x migration.
- **Diverge from 5e deliberately, never silently.** Every departure gets a row in the spec's §11 divergence register with its rationale.

## Layout

The repo root **is** the Minecraft instance root (packwiz convention).

```
pack.toml · index.toml · mods/*.pw.toml    packwiz — jars are NEVER committed
kubejs/data/mc5e/                          our 5e datapack (KubeJS data/ always loads)
config/puffish_skills/categories/          class trees — empty; the fighter tree is parked
config/originpacks/                        race definitions (Neo Origins) — empty; mc5e/ is parked
parked/                                    the 5e layer, off the load path — see parked/README.md
scripts/mc.mjs, scripts/lib/               test server control (zero-dependency Node)
run/                                       gitignored local server
docs/                                      spec, plans, open questions, handoff
```

## Testing

```
node scripts/mc.mjs setup      # bootstrap run/ (once, idempotent)
node scripts/mc.mjs mods       # resolve mods/*.pw.toml into run/mods/
node scripts/mc.mjs start      # boot headless server, wait for RCON
node scripts/mc.mjs test       # lint + reload + suite; exits non-zero on failure
node scripts/mc.mjs cmd "<cmd>"  # one command, NO leading slash
node scripts/mc.mjs stop
node --test scripts/test/      # unit tests for the tooling itself
```

`kubejs/` is linked into the server — a junction on Windows, a symlink elsewhere —
so edits apply on `/reload`. `config/` is **copied** into `run/config/` on every
`start` instead, so the seventy-odd mods writing their generated defaults cannot
pollute the tracked tree or ship to clients through `index.toml`.

**The suite verifies functions, not seams.** It calls datapack functions directly, so it cannot exercise mod event dispatch, client-side jar delivery, loot grants, or attribute application. Four of this project's real bugs were found only by a human playing the game, every one against a green suite. **Plan a human verification step for anything touching a mod boundary — ask, don't assume.** Never claim in-game verification you couldn't perform.

## Traps that have already cost time

1. **`execute as <offline player>`** matches nothing, runs zero times, returns **empty output with no error** — identical to a missing function. Run `node scripts/mc.mjs cmd "list"` first.
2. **`assert_eq` silently no-ops on an unknown objective.** Declare objectives before the red step, or it reports a false green. **The cumulative assertion total is the integrity check** — a low total at 0 failures means assertions vanished.
3. **Macro `$` prefix is per-line and fatal.** `$` only on lines containing `$(...)`. A prefixed line without one throws `Macro without variables` at *load* time, so the function never loads and its assertions disappear silently.
4. **`execute as $t` is invalid** — `$` isn't legal in the entity-selector grammar. Tests use a marker entity: `function mc5e:test/subject`, address `@e[tag=mc5e_test_t]`, close with `subject_end`.
5. **Scoreboard `/=` is `Mth.floorDiv`, not truncation.**
6. **Attribute IDs keep the `generic.` prefix** on 1.21.1 — `minecraft:generic.armor`. Dropped in 1.21.2, so most current examples are wrong here.
7. **Mod `side` values come from Modrinth metadata and are sometimes wrong.** A server-only marking on something client mods depend on breaks every client install and is invisible to a headless server.
8. **Run `packwiz refresh` after adding files** or CI fails on a stale `index.toml`.
9. **`execute store result score … run <cmd that can fail>` silently stores 0** rather than skipping the write. Combined with traps 1 and 2, note the pattern: Minecraft's command layer fails quietly in several places, and every one of them looks like success. Assume silence is failure until proven otherwise.
10. **A green suite with a low assertion total is a failure, not a pass.** `mc.mjs
    test` enforces a floor (`MIN_ASSERTIONS` in `scripts/lib/test.mjs`) for
    exactly this reason. Raise the floor when you add assertions; never lower it
    to make a run green.
11. **RCON `reload` returns `Reloading!` the instant the reload *starts*, not
    when it finishes** — observed directly on a real boot: the response landed
    immediately, but the datapack didn't actually finish reloading for
    ~770ms. Dispatching the suite off that response risks running it against
    the previous datapack. `mc.mjs test` instead waits on `mc5e.reloads`, a
    counter incremented by `mc5e:test/init` on `#minecraft:load` (which fires
    on every reload), and polls until it advances past its pre-reload value.
12. **`java` on PATH may be a launcher shim, not the JVM.** Observed directly:
    Oracle's `javapath\java.exe` on Windows spawns the real JDK as a *child*
    process instead of exec'ing into it, so the pid `spawn('java', ...)`
    hands back is the shim's, not the server's — and the shim's child gets
    its own console window regardless of `windowsHide`. `start` resolves the
    real binary first (`JAVA_HOME`, else `java`'s own reported `java.home`)
    and spawns that absolute path, so the tracked pid is always the JVM.
13. **Modrinth's API dependency metadata can disagree with the jar's own
    manifest, and the jar is what NeoForge enforces.** Observed directly:
    Modrinth's version API reports Spell Engine 1.10.0 as requiring Curios
    API (project `vvuO3ImH`, `dependency_type: "required"`), but
    `META-INF/neoforge.mods.toml` inside
    `spell_engine-neoforge-1.10.0+1.21.1.jar` declares `curios` with
    `type = "optional"`. Acting on the metadata produced a false statement
    in the permanent mod register, which had to be retracted. Trap #7
    already covers Modrinth `side` values being wrong; this is the same
    source wrong in a different field. Read the jar, not the project page.
14. **`packwiz cf add` can silently rewrite an UNRELATED existing mod entry
    from Modrinth to CurseForge.** Observed during Task 26: adding FTB
    Quests also rewrote `mods/architectury-api.pw.toml`, which nobody had
    asked it to touch, from a Modrinth entry (`[download] url` +
    `[update.modrinth]`) into a url-less `mode = "metadata:curseforge"`
    entry with `[update.curseforge]`. packwiz said nothing, and nothing
    broke: the mod still resolves, it has just left Modrinth, lost its
    direct download url, and now needs packwiz-installer's CurseForge path
    on every client for a jar that never needed it. It was caught and
    reverted only because someone read `git status` afterwards and noticed
    a second file modified. **Run `git status` after every `packwiz cf add`
    and inspect everything it touched beyond the mod you asked for.**

## Where to read more

| Doc | For |
|---|---|
| `docs/superpowers/specs/2026-08-02-mc5e-foundation-design.md` | The design. §11 is the divergence register. |
| `docs/open-questions.md` | Nine open questions, each self-contained |
| `docs/NEXT-SESSION.md` | Handoff: what's proven, what's next |
| `docs/testing.md` | Test harness detail |
| `docs/research/2026-08-02-mod-landscape.md` | Mod landscape. Long, partly superseded — header says where. |
