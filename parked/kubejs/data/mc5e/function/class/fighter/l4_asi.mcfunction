# Ability Score Improvement (level 4 branch, ASI side). Real 5e mechanic,
# not a stub: grants 2 pending points, spent one at a time via
# class/fighter/asi_spend {abil:"mc5e.str"} (or dex/con/int/wis/cha) — run it
# twice on the same ability for +2, or on two different abilities for
# +1/+1. This is honestly a partial implementation: there is no in-game
# chooser UI, only a command a player (or, until player-facing commands
# exist, an admin on their behalf) runs per point. What IS real: the score
# actually changes, mc5e:core/derive_mods and mc5e:ac/recalc actually
# recompute, exactly the machinery point-buy character creation already
# uses. required_spent_points/cost still gate reaching this node itself —
# only the "spend 2 points across your abilities" step is a command instead
# of a screen.
#
# Idempotency: a flat `scoreboard players set @s mc5e.asi_pts 2` here would
# be WRONG, unlike l1_style/l2_surge/l5_extra — Puffish's guaranteed re-fire
# on reload/relog would silently erase any points the player already spent
# by resetting the pool back to 2. mc5e.asi_given is a separate one-time
# grant flag so the re-fire is a genuine no-op once granted, and progress
# already spent via asi_spend survives every reload.
execute if score @s mc5e.asi_given matches 1 run return 0
scoreboard players set @s mc5e.asi_given 1
scoreboard players set @s mc5e.asi_pts 2

# Level 4 — max, not set (see l1_style.mcfunction).
scoreboard players operation @s mc5e.level > $four mc5e.const
function mc5e:core/derive_prof

tellraw @s [{"text":"[mc5e] ","color":"gold"},{"text":"Ability Score Improvement: 2 points to allocate. Run /function mc5e:class/fighter/asi_spend {abil:\"mc5e.str\"} (or dex/con/int/wis/cha) once per point.","color":"white"}]
