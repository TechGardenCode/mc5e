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
# Puffish's Skills config schema (categories/definitions/skills/connections
# JSON, reward types, the unlock_command re-fire hazard, the RPG-Series
# harvest pattern, the HashMap iteration-order hazard, and reusability
# warnings for classes 2-12) — moved to docs/puffish-skills-schema.md per
# the final review's Reusability finding. Read that before authoring the
# next class's tree.
scoreboard players set @s mc5e.class 1
# Max, not set — see ITERATION-ORDER HAZARD above. Never regress this to a
# flat `set`; it will silently undo Extra Attack on some fraction of reloads.
scoreboard players operation @s mc5e.attacks > $one mc5e.const
scoreboard players set @s mc5e.second_wind 1

# Character level tracks the spine (Critical 1 fix — mc5e.level previously
# only got set once, at creation, to 1, and never again; a fresh Fighter
# with the tree's starting_points could buy the whole level 1-5 spine and
# still resolve every check at level-1 proficiency). Max, not set, for the
# same reload/re-fire reason as mc5e.attacks above — this node's baseline is
# level 1, never let a re-fire regress a higher level already reached.
scoreboard players operation @s mc5e.level > $one mc5e.const
function mc5e:core/derive_prof

tellraw @s [{"text":"[mc5e] ","color":"gold"},{"text":"Fighter: choose a Fighting Style in the skill tree.","color":"white"}]
