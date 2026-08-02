# d20 + governing ability modifier, plus proficiency bonus once if
# proficient (flag 1 or 2), plus a second time if expertise (flag 2).
# Two separate conditional adds — not a multiply — because expertise
# doubles the proficiency bonus, not the whole total.
function mc5e:dice/d20
scoreboard players operation @s mc5e.total = @s mc5e.d20
$scoreboard players operation @s mc5e.total += @s $(mod)
$execute if score @s $(skill) matches 1.. run scoreboard players operation @s mc5e.total += @s mc5e.prof
$execute if score @s $(skill) matches 2 run scoreboard players operation @s mc5e.total += @s mc5e.prof
$scoreboard players set @s mc5e.dc $(dc)
function mc5e:check/resolve
