# d20 + ability modifier, plus proficiency if proficient in this save.
# The proficiency flag arrives as a macro int, so it is staged through a
# scratch score rather than a predicate — no predicate file needed.
#
# Important 3 guard: refuse to resolve for a character that was never
# created. mc5e.made is set by creation/finish and never read anywhere
# before this fix — an uninitialised player has every raw score at 0, which
# derives to -5 modifiers, AC 5, and prof 1 (see core/derive_prof.mcfunction:
# floorDiv(-1,4) at level 0): valid-LOOKING numbers a check would otherwise
# resolve silently instead of surfacing the real problem.
execute unless score @s mc5e.made matches 1 run tellraw @s [{"text":"[mc5e] No character created — run mc5e:creation/start first.","color":"red"}]
execute unless score @s mc5e.made matches 1 run return 0

function mc5e:dice/d20
scoreboard players operation @s mc5e.total = @s mc5e.d20
$scoreboard players operation @s mc5e.total += @s $(mod)
$scoreboard players set @s mc5e.tmp $(prof)
execute if score @s mc5e.tmp matches 1 run scoreboard players operation @s mc5e.total += @s mc5e.prof
$scoreboard players set @s mc5e.dc $(dc)
function mc5e:check/resolve
