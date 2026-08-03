# Fighter level 1 — Fighting Style AND Second Wind (5e grants both at level
# 1; there's no separate tree node for Second Wind, same as this file
# doesn't get a separate node for the Fighting Style pick itself — see
# below). Grants the Fighter class flag, the base one-attack Attack action,
# and 1 Second Wind use. The actual Fighting Style pick (Archery, Defense,
# etc.) and Second Wind's heal-cast action have no scoreboard-observable
# state yet and are deferred to Plan 4+ — this only grants the *resource*
# (mc5e.second_wind = 1 use available), exactly like Action Surge
# (l2_surge.mcfunction) only grants the resource and not the action itself.
# That is a deliberate, consistent scope line, not an oversight specific to
# Second Wind: neither ability's actual bonus-action activation exists yet,
# because that needs the short-rest cycle (Plan 3, blocked on OQ-4/OQ-5).
#
# ============================================================================
# Puffish's Skills config schema — confirmed from source, not guessed
# ============================================================================
# No shipped reference tree was available: "Skill Tree (RPG Series)" is NOT
# installed in run/mods/ (checked every jar — rogues-and-warriors, wizards,
# paladins-and-priests, archers, berserker/witcher/forcemaster-rpg-class, and
# more-rpg-library all ship class *content* — items, attributes, Spell Engine
# spells — with zero puffish_skills data of their own). The online editor at
# puffish.net/skillsmod/editor/ only round-trips JSON it already has open; it
# doesn't expose the schema either. So this was derived by decompiling
# puffish_skills-0.18.3-1.21-neoforge.jar and then confirmed line-for-line
# against the mod's real source at github.com/pufmat/skillsmod (branch
# `1.21`, e.g. Common/src/main/java/net/puffish/skillsmod/config/**), which
# matches the docs at puffish.net/skillsmod/docs/creators/configuration/.
#
# WHERE THE TREE LIVES (this is the part the docs don't spell out):
# Puffish has two independent loaders (SkillsMod.loadModConfig /
# .loadPackConfig):
#   1. File-based, via NeoForge's `config/` dir. Read at server start AND on
#      every `/reload` (SkillsMod$EventListener.onServerReload calls
#      loadModConfig again). Categories declared here get a namespace FIXED
#      to the mod id "puffish_skills" — NOT this pack's namespace — because
#      loadModConfig calls loadCategories(reader, modConfig, SkillsAPI.MOD_ID, ...).
#      This is the route this project uses, matching the brief's path:
#        config/puffish_skills/config.json                      <- top-level
#          { "version": 3, "show_warnings": true, "categories": ["fighter"] }
#        config/puffish_skills/categories/fighter/category.json
#        config/puffish_skills/categories/fighter/definitions.json
#        config/puffish_skills/categories/fighter/skills.json
#        config/puffish_skills/categories/fighter/connections.json
#      The registered category id ends up "puffish_skills:fighter" (confirmed
#      server-side — see task-11-report.md).
#   2. Data-pack-based (PackConfigReader), for `data/<namespace>/puffish_skills/
#      config.json` + sibling `categories/<id>/...` shipped inside a mod jar or
#      datapack — this IS namespaced per-mod. None of the installed RPG Series
#      mods use this route (confirmed empty by unzip -l).
#
# category.json (GeneralConfig): required `title` (text — plain JSON string
#   is valid literal text), `icon` ({"type":"item"|"effect"|"texture","data":{...}}),
#   `background` (a plain Identifier string is legal — defaults to a 16x16
#   tiled texture). Optional: description, extra_description, unlocked_by_default
#   (default true), starting_points (default 0), spent_points_limit (default
#   unlimited), exclusive_root, erase_on_death.
#
# definitions.json: map of definition-id -> skill definition. Required:
#   title, icon. Optional with defaults: frame (default advancement "task"
#   frame if omitted entirely), size (1), rewards ([]), cost (1),
#   required_skills (1 — # of connected *normal* neighbors that must be
#   unlocked), required_points (0 — unspent point balance needed),
#   required_spent_points (0 — total points ALREADY spent in this category,
#   category-wide, needed before this becomes purchasable — this is the field
#   the brief names for spine gating), required_exclusions (1 — # of connected
#   *exclusive* neighbors that must be unlocked before this one locks out
#   permanently), required_mods ([]).
#
# skills.json: map of skill-id -> {"x":int,"y":int,"definition":"<definition-id>",
#   "root":bool (optional, default false — a root skill is "Available" with no
#   connection needed)}.
#
# connections.json: {"normal":{"bidirectional":[[a,b],...],"unidirectional":[...]},
#   "exclusive":{...same shape...}}. A normal connection makes a skill
#   "Available" once a connected neighbor unlocks (or if it's root). An
#   exclusive connection makes a skill permanently "Excluded" the moment any
#   one connected exclusive-neighbor unlocks — this is how a 5e "pick one"
#   branch (Martial Archetype, ASI-or-feat) is modeled: mutually-exclusive
#   definitions wired with pairwise exclusive connections.
#
# reward type "puffish_skills:command" (net.puffish.skillsmod.reward.builtin.
#   CommandReward), data: {"command": "<str>"} fires once, immediately, not
#   revocable — for granting things that can't be taken back (e.g. `give`).
#   {"unlock_command": "<str>", "lock_command": "<str>"} fire on the
#   unlock/lock transition and are the recommended pair for anything that can
#   be altered or revoked (a scoreboard set, in our case).
#
#   CRITICAL — confirmed from CommandReward.update()/counts: the per-player
#   fire count CommandReward tracks to know whether to fire unlock_command is
#   an in-memory HashMap<UUID,Integer>, NOT persisted. The unlocked/locked
#   skill state on disk IS persisted. So on every server restart, every
#   `/reload` (onServerReload hides then reloads then re-updates all online
#   players' categories), and every player rejoin (onPlayerJoin ->
#   updateAllCategories), the cache starts back at 0 while the persisted
#   target count is still 1 for an already-unlocked skill — so unlock_command
#   FIRES AGAIN. This is exactly the re-fire the brief warns about, confirmed
#   from source rather than assumed. Every function this reward calls MUST
#   set, never add — see l2_surge.mcfunction and l5_extra.mcfunction.
#
# CONFIRMED "isAction" gate on the one-shot `command` variant (as opposed to
#   unlock_command/lock_command): SkillsMod.unlockSkill() -> tryUnlockSkill()
#   -> updateSkillRewards(..., isUnlock=true) -> RewardUpdateContextImpl(...,
#   isAction=true) only on a genuine 0->1 unlock transition (GUI click, or
#   the admin `/puffish_skills skills unlock` command — both go through the
#   same tryUnlockSkill path). Reload/rejoin resync (updateAllCategories) does
#   NOT go through this path, so `command` correctly does NOT re-fire on
#   reload — verified live: 3 items granted stayed at 3 across a `/reload`.
#   This is Puffish's OWN idempotency mechanism for the non-revocable
#   `command` type, complementary to (not a replacement for) making our own
#   functions idempotent for `unlock_command`/`lock_command`.
#
# HARVEST PATTERN — confirmed working, no Java: l3_champion's definition
#   (config/puffish_skills/categories/fighter/definitions.json) adds a second
#   `puffish_skills:command` reward: `"function mc5e:class/fighter/l3_champion"`
#   (see that file — it wraps the loot grant in an idempotency guard, below).
#   That function calls a loot table
#   (kubejs/data/mc5e/loot_table/class/fighter/champion_strike.json) with ONE
#   entry: minecraft:iron_sword with the `more_rpg_classes:bind_spell_from_pools`
#   loot function (registered by the already-installed more-rpg-library mod)
#   pulling from the `#rogues:spell_book/warrior` tag (shipped by
#   rogues-and-warriors: mortal_strike, throw, throw_net, charge, shout,
#   last_stand). Unlocking l3_champion live against a real connected player
#   (BGxArrow) reproducibly granted an iron sword carrying a real, randomly
#   selected Rogues & Warriors ability via the `spell_engine:spell_container`
#   data component (e.g. `{access:"MAGIC",spell_ids:["rpg_series:swift_strikes",
#   "rogues:mortal_strike"]}`) — a genuine RPG-Series ability, harvested as a
#   tree reward, entirely through JSON + a 15-line loot table. No mod jar in
#   this pack ships a puffish_skills category directly (confirmed by `unzip
#   -l` on every RPG Series jar — none contain a puffish_skills/ folder), so
#   this loot-table indirection is *the* pattern for harvesting their content
#   as rewards: point a `command` reward at `/loot give @s loot <our table>`,
#   and let the loot table's item functions (bind_spell_from_pools and
#   whatever else more-rpg-library/spell_engine expose) do the harvesting.
#
#   CAVEAT, found in review round 1 — `loot give` is NOT naturally
#   idempotent: it manufactures a brand-new item stack every call, unlike a
#   scoreboard `set`. The one-shot `command` reward type's own isAction gate
#   (above) protects today (no re-fire on reload/rejoin), but a *respec*
#   (planned) is a genuine lock->unlock cycle = a genuine second 0->1
#   transition = a second real item. l3_champion.mcfunction wraps the loot
#   give in its own scoreboard guard (mc5e.champ_item) for exactly that
#   future case. **Any class reward that `give`s or `loot give`s a unique
#   item needs this same guard — it will not save you for free.**
#
# ITERATION-ORDER HAZARD, found in review round 1 — SkillDefinitionsConfig.parse
#   collects definitions with `Collectors.toMap(...)` (plain HashMap, NOT
#   LinkedHashMap), so `category.definitions().getAll()` — what
#   updateAllCategories() walks on every reload/rejoin — has NO guaranteed
#   order across a category's nodes. Two unlock_command rewards that both
#   unconditionally `set` the SAME objective to DIFFERENT target values (as
#   l1_style and l5_extra both did to mc5e.attacks, 1 vs 2) race on every
#   resync: whichever fires last during that pass wins, and which one that
#   is is a HashMap bucket-order accident, not a contract. Confirmed this
#   happened to resolve correctly by luck in round-1 testing, which is
#   exactly why it needed fixing rather than trusting it: l1_style now uses
#   `scoreboard players operation @s mc5e.attacks > $one mc5e.const` (max,
#   not set) so it only ever RAISES attacks to its own baseline and can
#   never stomp a higher tier's value regardless of resync order. This
#   only had to be fixed at the lowest tier because there are exactly two
#   tiers today (1 and 2 attacks). A third escalating tier (e.g. a
#   hypothetical level-11 "3 attacks") would reintroduce the same race
#   between the 2nd and 3rd tiers and needs the same max-operation
#   treatment, not a flat `set`.
#
# REUSABILITY WARNING for classes 2-12 — the spine's required_spent_points
#   gating (0/1/2/3/4 for l1/l2/l3-tier/l4-tier/l5) only works because this
#   tree is CLOSED: exactly one purchasable node exists at every point tier,
#   so "points spent so far" and "which spine level you've reached" are the
#   same number. connections.json wires every l3/l4/l5 node directly to
#   l2_surge (a hub, not a drawn-out spine) specifically so a player can't
#   accidentally buy two same-tier branch nodes and desync that count from
#   what an *exclusive* connection alone would still allow — the
#   required_spent_points value is what actually blocks it, exclusivity only
#   locks out siblings AFTER one is bought. If a future class adds an
#   OPTIONAL side node (a node not required to reach the next tier, e.g. an
#   extra utility pick that costs a point but isn't on the critical path),
#   every required_spent_points value downstream of it must be re-derived —
#   "spent so far" no longer equals "spine level reached" once an optional
#   sink for points exists. There is no guard against this today; the next
#   author has to notice it themselves.
# ============================================================================
scoreboard players set @s mc5e.class 1
# Max, not set — see ITERATION-ORDER HAZARD above. Never regress this to a
# flat `set`; it will silently undo Extra Attack on some fraction of reloads.
scoreboard players operation @s mc5e.attacks > $one mc5e.const
scoreboard players set @s mc5e.second_wind 1
tellraw @s [{"text":"[mc5e] ","color":"gold"},{"text":"Fighter: choose a Fighting Style in the skill tree.","color":"white"}]
