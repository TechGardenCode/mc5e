# Fighter level 1 — Fighting Style. Grants the Fighter class flag and the
# base one-attack Attack action; the actual style pick (Archery, Defense,
# etc.) has no scoreboard-observable state yet and is deferred to Plan 4+.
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
#   `puffish_skills:command` reward: `"loot give @s loot
#   mc5e:class/fighter/champion_strike"`. That loot table
#   (kubejs/data/mc5e/loot_table/class/fighter/champion_strike.json) has ONE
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
# ============================================================================
scoreboard players set @s mc5e.class 1
scoreboard players set @s mc5e.attacks 1
tellraw @s [{"text":"[mc5e] ","color":"gold"},{"text":"Fighter: choose a Fighting Style in the skill tree.","color":"white"}]
