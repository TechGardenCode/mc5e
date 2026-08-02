# Cumulative point-buy cost. 14 and 15 are non-linear per RAW.
# mc5e.tmp is left at -1 for out-of-range input, which callers treat as invalid.
$scoreboard players set @s mc5e.tmp2 $(v)
scoreboard players set @s mc5e.tmp -1
execute if score @s mc5e.tmp2 matches 8 run scoreboard players set @s mc5e.tmp 0
execute if score @s mc5e.tmp2 matches 9 run scoreboard players set @s mc5e.tmp 1
execute if score @s mc5e.tmp2 matches 10 run scoreboard players set @s mc5e.tmp 2
execute if score @s mc5e.tmp2 matches 11 run scoreboard players set @s mc5e.tmp 3
execute if score @s mc5e.tmp2 matches 12 run scoreboard players set @s mc5e.tmp 4
execute if score @s mc5e.tmp2 matches 13 run scoreboard players set @s mc5e.tmp 5
execute if score @s mc5e.tmp2 matches 14 run scoreboard players set @s mc5e.tmp 7
execute if score @s mc5e.tmp2 matches 15 run scoreboard players set @s mc5e.tmp 9
