# Relock half of Action Surge — see l1_style_lock.mcfunction for the general
# MIN-operation reasoning.
#
# mc5e.surge is granted only by this node — flat reset. mc5e.level floors to
# 1 (l1's contribution, which this node requires and does not itself grant).
scoreboard players set @s mc5e.surge 0
scoreboard players operation @s mc5e.level < $one mc5e.const
function mc5e:core/derive_prof
