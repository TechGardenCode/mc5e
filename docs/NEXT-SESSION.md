# Handoff prompt — next mc5e session

Copy everything below the line into a new session.

---

I'm building **mc5e**, a Minecraft modpack implementing D&D 5th Edition as faithfully as the engine allows. Medieval high fantasy, no technology. NeoForge, Minecraft 1.21.1 pinned.

Repo: `/Users/kianalikhani/Development/Minecraft/mc5e`

**This session executes an already-approved plan.** Don't re-brainstorm it. Design and planning are done and committed; the job is implementation.

## Three rules

1. **Always use a git worktree for implementation work.** Invoke `superpowers:using-git-worktrees` before touching code. Never implement on `main`.
2. **Always use the superpowers skills** — `subagent-driven-development` to execute, `systematic-debugging` for bugs, `verification-before-completion` before any success claim.
3. **Ask me questions one at a time.** One per message, wait for the answer.

Also in `CLAUDE.md`, which loads automatically. Read it — its "Traps that have already cost time" section is nine real bugs, not boilerplate.

## What to do

1. Read `docs/superpowers/plans/2026-08-03-phb-races.md` — the plan, 13 tasks.
2. Read `docs/superpowers/specs/2026-08-03-phb-races-design.md` — the spec behind it.
3. Create a worktree.
4. Execute with `superpowers:subagent-driven-development`, fresh subagent per task, review between each.

**Start with Task 1, Step 1: boot the server and record the baseline assertion total.** Every later task states its delta against that number, and static counting gives the wrong answer because some assertions sit behind conditionals.

## What the plan builds

All nine PHB races with subraces, as a two-screen Neo Origins wizard — `mc5e:race` (9 entries) then `mc5e:heritage` (19 entries, each filtered to its parent race). Plus the saving-throw advantage and proficiency primitives four races need, an origin-pack lint, and a UI theme styled to look like vanilla.

Tasks 1–7 build the machinery and two races. **Task 8 is a hard stop for human verification.** Tasks 9–13 author the remaining seven races.

## What already exists and is proven

- **5e resolution layer** in `kubejs/data/mc5e/` — six ability scores, modifiers, proficiency, d20 with advantage/disadvantage, saving throws, 18 skill checks with expertise, AC as damage reduction, point-buy creation
- **A 57-mod packwiz pack** on NeoForge 1.21.1 that boots clean
- **Dwarf** via Neo Origins, full gain→lose→regain lifecycle verified through the real GUI
- **Fighter levels 1–5** via Pufferfish's Skills — level-gated JSON firing datapack functions, no Java
- 91 `assert_eq` calls, run with `node scripts/mc.mjs test`

## Three things in the plan that are NOT confirmed

Each has a probe step before anything scales on it. Do not skip them.

1. **`ConditionedOrigin`'s wrapper field name** (Task 3, Step 3). Recovered `OriginCondition`'s fields from bytecode but not the wrapper's. **This one has a stop-and-report gate** — the entire two-screen design rests on it, and the fallback is a flat 14-entry list, which is my call, not yours.
2. **The UI theme declaration path** (Task 6, Step 1). The `ui_themes` folder and the field list are confirmed; which file declares a theme active is not.
3. **Breath weapon power fields** (Task 12, Step 1). Build one and confirm it loads before writing the other nine.

Several individual power types also carry verify-against-schema commands at their point of use — `sneaky`, `enhanced_vision`, `size_scaling`, `modify_damage`'s `damage_type`.

## Testing

```
node scripts/mc.mjs start          # boot, waits for RCON
node scripts/mc.mjs test           # lint + reload + suite; exits non-zero on failure
node scripts/mc.mjs cmd "<cmd>"    # one command, NO leading slash
node scripts/mc.mjs stop
```

`kubejs/` is linked into the server — a junction on Windows, a symlink
elsewhere — so edits apply on `/reload`.

**The suite verifies functions, not seams.** It calls datapack functions directly, so it cannot exercise mod event dispatch, client-side jar delivery, or attribute application through a real player. Four of the foundation's real bugs were found only by a human playing the game, every one against a green suite.

**Never claim in-game verification you couldn't perform.** Task 8 exists because I have to do it, not you. I have a Prism Launcher instance and will connect when you ask.

## The traps most likely to bite this plan

Full list in `CLAUDE.md`. The three that apply hardest here:

1. **`assert_eq` silently no-ops on an unknown objective** — neither pass nor fail increments. A red step run before objectives are declared reports a **false green**. The cumulative total is the integrity check: a total that doesn't match the task's stated delta is a failure even at 0 failed.
2. **Macro `$` prefix is per-line and fatal.** A line gets `$` only if it contains `$(...)`. A prefixed line without one throws at **load** time, so the function never loads and its assertions vanish silently.
3. **A missing revoke fails completely silently** — no error, no log line, no test failure. It just leaves stats wrong forever. Every apply gets its revoke in the same commit; `scripts/check_origins.py` (built in Task 7) enforces the pairing.

## Open questions this plan deliberately does not touch

`docs/open-questions.md` has 13. Four are referenced by deferred traits: **OQ-10** (equipment restriction), **OQ-11** (skill proficiency gating crafting), **OQ-13** (beasts and pets), plus the unbuilt rest cycle and spell list.

**OQ-10 and OQ-13 should be resolved before the class plans**, not after — weapon and armour proficiency defines most 5e classes, and Beast Master is an entire subclass identity.

## Relevant commits

```
bc3b73f  docs: PHB races implementation plan
04fb423  docs: record OQ-13 beasts and pets, uncut Speak with Small Beasts
8dc6b17  docs: record OQ-10 to OQ-12, move seven traits from cut to deferred
800c98b  docs: PHB races design spec
354a423  Merge foundation: 5e resolution layer, 57-mod pack, race and class pipelines
```
