# Handoff — next mc5e session

Written 2026-08-21, at the Phase 3 checkpoint of the pack baseline and mod audit plan.
This replaces the previous handoff, which predated Phases 2 and 3.

**Project one-liner:** mc5e is a Minecraft modpack implementing D&D 5e as faithfully as the
engine allows — medieval high fantasy, no technology. NeoForge, Minecraft 1.21.1 pinned.
Built for 2–5 player parties, running on 50+ player servers.

---

## What to do, in order

1. **Walk the open questions one at a time.** `docs/open-questions.md` holds 18 entries;
   OQ-8 is closed, so 17 are open. Each is self-contained and readable cold. Five of them
   (OQ-14 … OQ-18) came out of the Phase 3 mod audit and have never been discussed.
   One question per message, wait for the answer — working agreement #3 in `CLAUDE.md`,
   and several of this project's better decisions came out of exactly that rhythm.
2. **Then continue the plan** at Task 28, in
   `docs/superpowers/plans/2026-08-20-pack-baseline-and-mod-audit.md`.
   Phase 4 is the inventory pass: Task 28 boot-log triage, 29 `census`, 30 boot the full
   pack, 30b the Tier A implementation review, then the two human gates.

---

## State at this checkpoint — all verified, not assumed

```
branch   pack-baseline-and-mod-audit, pushed, in sync with origin
PR       TechGardenCode/mc5e#1
suite    node --test scripts/test/   ->  259 pass / 0 fail / 0 skipped
audit    node scripts/mc.mjs audit   ->  73 mods, 85 records, 0 failures, exit 0
pack     73 mods (was 55 at the start of Phase 3)
```

Phases 0–3 are complete: the custom 5e layer is parked, the bash and Python tooling is
replaced by zero-dependency Node under `scripts/`, the pack boots, and every mod in the
pack has a written admission record.

`docs/mods/register.md` is the deliverable — generated from `register.json`, never edited
by hand. It renders every record's reasoning, and carries a **Human verification required**
index at the top.

---

## Blocked on a human with a Minecraft client

**22 records carry a `humanVerification` entry.** That index is generated from a structured
field rather than a text search, so a record worded unusually cannot drop out of it
silently. Read it at the top of `docs/mods/register.md`.

The two that matter most, because a decision already rests on them:

- **`simply-tooltips`** — its `side` was changed from `client` to `both` by reasoning from
  jar contents, never observed, and Simply Swords' own manifest declares that dependency
  `side = "CLIENT"`, which directly contradicts the change. This currently ships to every
  client. `CLAUDE.md` trap #7 in both directions.
- **`spark`** — has never been run. §7's performance budget is unverified by the one
  instrument §10 names for verifying it, which means every performance claim in the
  register is unmeasured.

Task 31a (install the client export into Prism, launch, join, check the mod list) **gates
Phase 5**. Task 31b (actually play it) does not. Neither can be done without a human.

---

## Known-red and deliberately deferred — do not "fix" these

- **CI fails at `Verify index is current`.** Almost certainly line endings: the working
  tree is CRLF on Windows, the runner checks out LF, packwiz hashes file contents, so the
  index disagrees across platforms. The author has explicitly chosen to ignore this.
- **Every CI step below that one now carries `if: always()`.** Before that guard was added
  on 2026-08-21, the failing index step was silently skipping the Puffish lint,
  **`packwiz mr export`, and the mrpack artifact upload** — so CI had not built the
  artifact a player installs, and a broken export would have looked identical to a missing
  one. If `packwiz mr export` now fails, that failure is **newly visible, not newly
  caused**, and the fix is not to remove the guard.
- **`lint` prints "no Puffish categories registered — nothing to check".** Deliberate, and
  deliberately distinct from a clean pass, because the Puffish tree is parked.
- **`gh` is not installed on this machine.** CI results must be read off the PR.

---

## Carried work, small and specific

- **`mods` aborts on a missing CurseForge jar rather than listing them.** Three FTB mods
  are CurseForge-sourced and carry no download URL — packwiz's standard representation,
  since CurseForge's terms bar redistributing direct links. `mods.mjs` never prunes them,
  but a fresh clone missing all three is told about **one at a time**, three failed runs,
  with nothing saying where to get them. Aggregate them into one error naming each
  project-id and file-id.
- **Task 33 owes §12 an "attunement" line item.** The Artifacts attunement question is
  recorded in §11 and in the `artifacts` record, but an implementer working from §12's
  list has no trigger to go read §11.
- **Foundation §10/§11 still call Mercenaries and Artificers a candidate**, and §11 lacks
  §8.5's mandated Embeddium divergence row. Both contradict `docs/open-questions.md` and
  the register. Task 33 territory.
- **`durability-tweaks` and `hunger-tweaks` cross the 12-month stale line on 2026-09-01.**

---

## How this project fails

Read `CLAUDE.md`'s numbered trap list — all **14** entries. Two were added during Phase 3:

- **#13 — Modrinth's API dependency metadata can disagree with the jar's own manifest, and
  the jar is what NeoForge enforces.** This cost a false statement in the permanent
  register. Read the jar, not the project page.
- **#14 — `packwiz cf add` can silently rewrite an unrelated existing mod entry** from
  Modrinth to CurseForge. Run `git status` after every one and read what it touched.

The governing principle, and it has earned its place: **things in this stack fail quietly
and every failure looks like success. Assume silence is failure until proven otherwise.**

Phase 3 found five Criticals, four of them inside code the plan supplied verbatim — a regex
that silently emptied 4 of 56 jars, dependency types inverting "incompatible" into
"required", a mod with 52 real builds reported as having none, and its mirror image. Every
one was invisible to fixtures and appeared only when the code met the real pack.

Three habits that did the catching, worth keeping:

1. **Verify against reality, not fixtures.** Run it over the actual 73 jars.
2. **A test that passes with its feature deleted is not a test.** Three tests in Phase 3
   had names that were false claims about coverage.
3. **Write the counter-evidence.** A record presenting only what supports its conclusion is
   an argument, not a record. Where you reasoned rather than observed, say so.

---

## Where to read more

| Doc | For |
|---|---|
| `docs/open-questions.md` | 18 questions, 17 open. Start here. |
| `docs/superpowers/plans/2026-08-20-pack-baseline-and-mod-audit.md` | The plan. Resume at Task 28. |
| `docs/mods/register.md` | Every mod's admission record, and the human-verification index. |
| `docs/superpowers/specs/2026-08-02-mc5e-foundation-design.md` | The design. §10 requirements, §11 divergence register. |
| `docs/inventory/2026-08-20-baseline-boot.md` | The 57-mod baseline boot, with all 66 WARN/ERROR lines verbatim. |
| `docs/testing.md` | Test harness detail. |
