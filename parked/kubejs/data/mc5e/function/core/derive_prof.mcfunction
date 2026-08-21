# prof = 2 + (level - 1) / 4
scoreboard players operation @s mc5e.prof = @s mc5e.level
scoreboard players remove @s mc5e.prof 1
scoreboard players operation @s mc5e.prof /= $four mc5e.const
scoreboard players add @s mc5e.prof 2
