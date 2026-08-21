# Cost of the requested value. -1 means out of range.
$function mc5e:creation/cost {v:$(v)}
scoreboard players operation @s mc5e.newcost = @s mc5e.cost_ret

execute if score @s mc5e.newcost matches ..-1 run tellraw @s [{"text":"[mc5e] Score must be 8-15.","color":"red"}]
execute if score @s mc5e.newcost matches ..-1 run return 0

# Available = current budget + whatever this ability already cost.
scoreboard players operation @s mc5e.avail = @s mc5e.points
$scoreboard players operation @s mc5e.avail += @s $(abil).sp

execute if score @s mc5e.newcost > @s mc5e.avail run tellraw @s [{"text":"[mc5e] Not enough points.","color":"red"}]
execute if score @s mc5e.newcost > @s mc5e.avail run return 0

# Apply: set the score, record its cost, deduct from budget.
$scoreboard players set @s $(abil) $(v)
$scoreboard players operation @s $(abil).sp = @s mc5e.newcost
scoreboard players operation @s mc5e.points = @s mc5e.avail
scoreboard players operation @s mc5e.points -= @s mc5e.newcost
