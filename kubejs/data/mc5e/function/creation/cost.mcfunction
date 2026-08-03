# Cumulative point-buy cost. 14 and 15 are non-linear per RAW.
# Important 7 fix: the return value lives in its OWN objective, mc5e.cost_ret,
# not the shared mc5e.tmp scratch (which ac/recalc and check/save also use
# for unrelated local scratch — safe only by accident of no call ordering
# between them today). mc5e.cost_ret is left at -1 for out-of-range input,
# which callers treat as invalid.
$scoreboard players set @s mc5e.tmp2 $(v)
scoreboard players set @s mc5e.cost_ret -1
execute if score @s mc5e.tmp2 matches 8 run scoreboard players set @s mc5e.cost_ret 0
execute if score @s mc5e.tmp2 matches 9 run scoreboard players set @s mc5e.cost_ret 1
execute if score @s mc5e.tmp2 matches 10 run scoreboard players set @s mc5e.cost_ret 2
execute if score @s mc5e.tmp2 matches 11 run scoreboard players set @s mc5e.cost_ret 3
execute if score @s mc5e.tmp2 matches 12 run scoreboard players set @s mc5e.cost_ret 4
execute if score @s mc5e.tmp2 matches 13 run scoreboard players set @s mc5e.cost_ret 5
execute if score @s mc5e.tmp2 matches 14 run scoreboard players set @s mc5e.cost_ret 7
execute if score @s mc5e.tmp2 matches 15 run scoreboard players set @s mc5e.cost_ret 9
