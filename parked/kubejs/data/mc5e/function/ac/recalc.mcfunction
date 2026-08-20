# AC = 10 + DEX mod + armour bonus
scoreboard players set @s mc5e.ac 10
scoreboard players operation @s mc5e.ac += @s mc5e.dex_mod
scoreboard players operation @s mc5e.ac += @s mc5e.armor_b

# Map onto vanilla armour points: AC 10 -> 0 points, each AC above 10 -> 1 point.
# Clamp at 0 so a low-DEX character is never given negative armour.
scoreboard players operation @s mc5e.tmp = @s mc5e.ac
scoreboard players remove @s mc5e.tmp 10
execute if score @s mc5e.tmp matches ..0 run scoreboard players set @s mc5e.tmp 0

# 1.21.1 uses the generic. prefix; it was dropped in 1.21.2.
execute store result storage mc5e:ac points int 1 run scoreboard players get @s mc5e.tmp
function mc5e:ac/apply with storage mc5e:ac
