function mc5e:core/derive_mods
scoreboard players set @s mc5e.level 1
function mc5e:core/derive_prof
scoreboard players set @s mc5e.armor_b 0
function mc5e:ac/recalc
scoreboard players set @s mc5e.made 1
tellraw @s [{"text":"[mc5e] Character created.","color":"green"}]
