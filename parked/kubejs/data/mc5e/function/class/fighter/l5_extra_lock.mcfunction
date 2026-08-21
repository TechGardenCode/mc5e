# Relock half of Extra Attack — see l1_style_lock.mcfunction for the general
# MIN-operation reasoning.
#
# mc5e.attacks floors to 1 (l1's base attack — l5 requires l1 and does not
# touch this baseline) and mc5e.level floors to 4 (the level-4 tier, l5's
# prerequisite). l5 is a spine leaf, so relocking it alone (the common
# single-node respec case: keep everything else, undo just Extra Attack) is
# fully and deterministically correct with no other node needing to fire.
scoreboard players operation @s mc5e.attacks < $one mc5e.const
scoreboard players operation @s mc5e.level < $four mc5e.const
function mc5e:core/derive_prof
