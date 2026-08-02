# d20 + ability modifier, plus proficiency if proficient in this save.
# The proficiency flag arrives as a macro int, so it is staged through a
# scratch score rather than a predicate — no predicate file needed.
function mc5e:dice/d20
scoreboard players operation @s mc5e.total = @s mc5e.d20
$scoreboard players operation @s mc5e.total += @s $(mod)
$scoreboard players set @s mc5e.tmp $(prof)
execute if score @s mc5e.tmp matches 1 run scoreboard players operation @s mc5e.total += @s mc5e.prof
$scoreboard players set @s mc5e.dc $(dc)
function mc5e:check/resolve
