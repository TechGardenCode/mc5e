# Pufferfish's Skills config schema — reference notes

Moved here from `kubejs/data/mc5e/function/class/fighter/l1_style.mcfunction`
per the Reusability finding in the final whole-branch review: these notes
were genuinely good and source-verified, but no author of class #2 would
think to open the Fighter tree's level-1 function to find them.

No shipped reference tree was available: "Skill Tree (RPG Series)" is NOT
installed in `run/mods/` (checked every jar — rogues-and-warriors, wizards,
paladins-and-priests, archers, berserker/witcher/forcemaster-rpg-class, and
more-rpg-library all ship class *content* — items, attributes, Spell Engine
spells — with zero puffish_skills data of their own). The online editor at
puffish.net/skillsmod/editor/ only round-trips JSON it already has open; it
doesn't expose the schema either. So this was derived by decompiling
`puffish_skills-0.18.3-1.21-neoforge.jar` and then confirmed line-for-line
against the mod's real source at github.com/pufmat/skillsmod (branch `1.21`,
e.g. `Common/src/main/java/net/puffish/skillsmod/config/**`), which matches
the docs at puffish.net/skillsmod/docs/creators/configuration/.

## Where the tree lives

Puffish has two independent loaders (`SkillsMod.loadModConfig` /
`.loadPackConfig`):

1. **File-based**, via NeoForge's `config/` dir. Read at server start AND on
   every `/reload` (`SkillsMod$EventListener.onServerReload` calls
   `loadModConfig` again). Categories declared here get a namespace FIXED to
   the mod id `puffish_skills` — NOT this pack's namespace — because
   `loadModConfig` calls `loadCategories(reader, modConfig, SkillsAPI.MOD_ID, ...)`.
   **This is the route this project uses:**
   ```
   config/puffish_skills/config.json                      <- top-level
     { "version": 3, "show_warnings": true, "categories": ["fighter"] }
   config/puffish_skills/categories/fighter/category.json
   config/puffish_skills/categories/fighter/definitions.json
   config/puffish_skills/categories/fighter/skills.json
   config/puffish_skills/categories/fighter/connections.json
   ```
   The registered category id ends up `puffish_skills:fighter` (confirmed
   server-side). `config.json`'s `categories` array is also the source of
   truth the tree lint (`scripts/lib/lint.mjs`, invoked as `node scripts/mc.mjs
   lint`) reads to discover every category to lint — add a class here or it
   silently stops being checked.

   **Currently parked:** the Fighter tree above was moved to
   `parked/config/puffish_skills/categories/fighter/` on 2026-08-20 so the
   pack boots at pure mod defaults for the baseline and inventory pass (see
   `parked/README.md`). The live `config/puffish_skills/config.json` today
   has `"categories": []` and `config/puffish_skills/categories/` is empty.
   The schema and every finding below describe the parked tree as it was
   built and verified; nothing here is invalidated by the parking, and
   `parked/README.md` has the steps to restore it.
2. **Data-pack-based** (`PackConfigReader`), for
   `data/<namespace>/puffish_skills/config.json` + sibling
   `categories/<id>/...` shipped inside a mod jar or datapack — this IS
   namespaced per-mod. None of the installed RPG Series mods use this route
   (confirmed empty by `unzip -l`).

## File formats

**category.json** (`GeneralConfig`): required `title` (text — plain JSON
string is valid literal text), `icon`
(`{"type":"item"|"effect"|"texture","data":{...}}`), `background` (a plain
Identifier string is legal — defaults to a 16x16 tiled texture). Optional:
`description`, `extra_description`, `unlocked_by_default` (default `true`),
`starting_points` (default `0`), `spent_points_limit` (default unlimited),
`exclusive_root`, `erase_on_death`.

**definitions.json**: map of definition-id -> skill definition. Required:
`title`, `icon`. Optional with defaults: `frame` (default advancement "task"
frame if omitted entirely), `size` (1), `rewards` (`[]`), `cost` (1),
`required_skills` (1 — # of connected *normal* neighbors that must be
unlocked), `required_points` (0 — unspent point balance needed),
`required_spent_points` (0 — total points ALREADY spent in this category,
category-wide, needed before this becomes purchasable — this is the field
that gates spine progression), `required_exclusions` (1 — # of connected
*exclusive* neighbors that must be unlocked before this one locks out
permanently), `required_mods` (`[]`).

**skills.json**: map of skill-id ->
`{"x":int,"y":int,"definition":"<definition-id>","root":bool}` (`root`
optional, default `false` — a root skill is "Available" with no connection
needed).

**connections.json**:
`{"normal":{"bidirectional":[[a,b],...],"unidirectional":[...]},"exclusive":{...same shape...}}`.
A normal connection makes a skill "Available" once a connected neighbor
unlocks (or if it's root). An exclusive connection makes a skill permanently
"Excluded" the moment any one connected exclusive-neighbor unlocks — this is
how a 5e "pick one" branch (Martial Archetype, ASI-or-feat) is modeled:
mutually-exclusive definitions wired with pairwise exclusive connections.

## Reward types

**`puffish_skills:command`** (`net.puffish.skillsmod.reward.builtin.CommandReward`)
has two mutually exclusive data shapes:

- `{"command": "<str>"}` — fires once, immediately, **not revocable**. There
  is no lock counterpart for this shape at all; Puffish's own reward
  pipeline never calls anything on this variant when a skill is relocked.
  For granting things that genuinely can't be taken back (e.g. `give`, or —
  by the same logic — anything whose reversal needs more state than a flag,
  like Ability Score Improvement's actual point allocation).
- `{"unlock_command": "<str>", "lock_command": "<str>"}` — fire on the
  unlock/lock transition respectively. The recommended pair for anything
  that can be cleanly altered or reverted (a scoreboard `set`, in our case).
  **If a node needs to support respec, it MUST use this shape, not plain
  `command`** — converting a `command`-type reward to this shape later is a
  real migration (the node's JSON reward block changes shape), not a
  one-line addition.

**CRITICAL** — confirmed from `CommandReward.update()`/counts: the
per-player fire count `CommandReward` tracks to know whether to fire
`unlock_command` is an in-memory `HashMap<UUID,Integer>`, NOT persisted. The
unlocked/locked skill state on disk IS persisted. So on every server
restart, every `/reload` (`onServerReload` hides then reloads then
re-updates all online players' categories), and every player rejoin
(`onPlayerJoin -> updateAllCategories`), the cache starts back at 0 while the
persisted target count is still 1 for an already-unlocked skill — so
`unlock_command` **FIRES AGAIN**. Every function an `unlock_command` reward
calls MUST be idempotent — `set`, never `add`, for anything that can only
be granted once (see `l2_surge.mcfunction`), and a MAX-operation (`scoreboard
players operation @s <obj> > $<n> mc5e.const`) instead of a flat `set` for
any objective that more than one tier's node can independently raise (see
`l1_style.mcfunction`'s attacks/level lines and the Iteration-order hazard
section below).

**CONFIRMED "isAction" gate** on the one-shot `command` variant (as opposed
to `unlock_command`/`lock_command`): `SkillsMod.unlockSkill()` ->
`tryUnlockSkill()` -> `updateSkillRewards(..., isUnlock=true)` ->
`RewardUpdateContextImpl(..., isAction=true)` only on a genuine 0->1 unlock
transition (GUI click, or the admin `/puffish_skills skills unlock` command
— both go through the same `tryUnlockSkill` path). Reload/rejoin resync
(`updateAllCategories`) does NOT go through this path, so `command`
correctly does NOT re-fire on reload — verified live: 3 items granted stayed
at 3 across a `/reload`. This is Puffish's OWN idempotency mechanism for the
non-revocable `command` type, complementary to (not a replacement for)
making `unlock_command`/`lock_command` functions idempotent yourselves.

## Harvest pattern (harvesting RPG Series content as tree rewards)

Confirmed working, no Java: `l3_champion`'s definition
(`config/puffish_skills/categories/fighter/definitions.json`) adds a second
`puffish_skills:command` reward: `"function mc5e:class/fighter/l3_champion"`
(see that file — it wraps the loot grant in an idempotency guard). That
function calls a loot table
(`kubejs/data/mc5e/loot_table/class/fighter/champion_strike.json`) with ONE
entry: `minecraft:iron_sword` with the `more_rpg_classes:bind_spell_from_pools`
loot function (registered by the already-installed more-rpg-library mod)
pulling from the `#rogues:spell_book/warrior` tag (shipped by
rogues-and-warriors: mortal_strike, throw, throw_net, charge, shout,
last_stand). Unlocking `l3_champion` live against a real connected player
reproducibly granted an iron sword carrying a real, randomly selected
Rogues & Warriors ability via the `spell_engine:spell_container` data
component — a genuine RPG-Series ability, harvested as a tree reward,
entirely through JSON + a 15-line loot table. No mod jar in this pack ships
a `puffish_skills` category directly (confirmed by `unzip -l` on every RPG
Series jar — none contain a `puffish_skills/` folder), so this loot-table
indirection is *the* pattern for harvesting their content as rewards: point
a `command` reward at `/loot give @s loot <our table>`, and let the loot
table's item functions (`bind_spell_from_pools` and whatever else
more-rpg-library/spell_engine expose) do the harvesting.

**CAVEAT**, found in Task 11 review round 1 — `loot give` is NOT naturally
idempotent: it manufactures a brand-new item stack every call, unlike a
scoreboard `set`. The one-shot `command` reward type's own isAction gate
(above) protects today (no re-fire on reload/rejoin), but a respec is a
genuine lock->unlock cycle = a genuine second 0->1 transition = a second
real item. `l3_champion.mcfunction` wraps the loot give in its own
scoreboard guard (`mc5e.champ_item`) for exactly that future case. **Any
class reward that `give`s or `loot give`s a unique item needs this same
guard — it will not save you for free.**

## Iteration-order hazard

Found in Task 11 review round 1 — `SkillDefinitionsConfig.parse` collects
definitions with `Collectors.toMap(...)` (plain `HashMap`, NOT
`LinkedHashMap`), so `category.definitions().getAll()` — what
`updateAllCategories()` walks on every reload/rejoin — has NO guaranteed
order across a category's nodes. Two `unlock_command` rewards that both
unconditionally `set` the SAME objective to DIFFERENT target values (as
`l1_style` and `l5_extra` both did to `mc5e.attacks`, 1 vs 2) race on every
resync: whichever fires last during that pass wins, and which one that is is
a HashMap bucket-order accident, not a contract.

Fixed with a MAX-operation
(`scoreboard players operation @s mc5e.attacks > $one mc5e.const`) instead
of a flat `set`, so a node only ever RAISES the objective to its own
baseline and can never stomp a higher tier's value regardless of resync
order. The same treatment was applied to `mc5e.level` for the Critical 1 fix
(final review) — every spine node maxes level up to its own tier.

**The mirror problem exists for `lock_command` (relock/respec)** — the
Important 4 fix (final review) added `lock_command` to the three
`unlock_command`-capable spine nodes (`l1_style`, `l2_surge`, `l5_extra`),
each using a MIN-operation (`scoreboard players operation @s <obj> < $<n>
mc5e.const`) against its own floor value, the mirror of the MAX pattern
above. This composes correctly regardless of relock order or which subset of
nodes relock together — see `l1_style_lock.mcfunction` for the reasoning and
`test/suite/fighter.mcfunction` for an order-varied proof. **`l3_champion`
and `l4_asi` deliberately do NOT get a `lock_command`** — both use the
plain, non-revocable `command` reward shape by design (a granted item can't
be cleanly "un-given"; ASI's actual point allocation isn't tracked
per-source, so there's nothing correct to revert to). If a future respec
needs either of those revocable, that requires new state (which ability
got which ASI point; how to handle an already-used/moved unique item), not
just a JSON reward-shape change — flagged, not solved, here.

## Reusability warning for classes 2-12

The Fighter spine's `required_spent_points` gating (0/1/2/3/4 for
l1/l2/l3-tier/l4-tier/l5) only works because this tree is CLOSED: exactly
one purchasable node exists at every point tier, so "points spent so far"
and "which spine level you've reached" are the same number.
`connections.json` wires every l3/l4/l5 node directly to `l2_surge` (a hub,
not a drawn-out spine) specifically so a player can't accidentally buy two
same-tier branch nodes and desync that count from what an *exclusive*
connection alone would still allow — the `required_spent_points` value is
what actually blocks it, exclusivity only locks out siblings AFTER one is
bought. If a future class adds an OPTIONAL side node (a node not required to
reach the next tier, e.g. an extra utility pick that costs a point but isn't
on the critical path), every `required_spent_points` value downstream of it
must be re-derived — "spent so far" no longer equals "spine level reached"
once an optional sink for points exists. There is no guard against this
today; the next author has to notice it themselves.

**`starting_points`** (final review, Critical 1): the Fighter category
originally shipped `starting_points: 5` — exactly enough to buy the entire
five-node spine at character creation, before any actual levelling exists.
Reduced to `1` (enough for just the level-1 node) so a fresh character can't
buy their way to level 5 with no play in between. This is a stopgap, not a
real fix: nothing in this vertical slice grants MORE points as a character
actually levels up (§6.1's XP/CV system is unbuilt), so a Fighter is
currently capped at the level-1 node until that lands. Flagged for whichever
plan builds the levelling → points pipeline.

## Known gap: saving-throw proficiencies

Eighteen skill-proficiency objectives exist (`mc5e.sk.*`, one per 5e skill),
fed by `check/skill.mcfunction`. **There is no equivalent for saving-throw
proficiency.** 5e grants two save proficiencies per class (Fighter:
STR + CON) and `check/save.mcfunction` already accepts a `prof` macro
parameter exactly like `check/skill.mcfunction` does — but nothing populates
it from character state; every call site so far has hardcoded the flag
literally. There is nowhere for "this Fighter is proficient in STR saves" to
live yet (no `mc5e.sv.str`-shaped objectives, no tree node that would set
one). Not implemented here — flagged so the next plan that builds save
proficiency into a class tree doesn't have to rediscover the gap.
