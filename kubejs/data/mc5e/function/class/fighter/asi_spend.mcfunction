# Spend 1 pending Ability Score Improvement point on one ability score.
# Params: abil — the raw ability objective name, e.g. "mc5e.str".
# No-op if no points remain (unset or 0 both fail the `1..` match, so a
# player who never unlocked l4_asi can't call this either).
execute unless score @s mc5e.asi_pts matches 1.. run return 0
$scoreboard players add @s $(abil) 1
scoreboard players remove @s mc5e.asi_pts 1
function mc5e:core/derive_mods
function mc5e:ac/recalc
