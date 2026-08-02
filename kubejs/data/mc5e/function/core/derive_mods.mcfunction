# mod = (score + 10) / 2 - 10
# Adding 10 first keeps the dividend positive across scores 1-30, so
# integer truncation equals floor and negative modifiers come out right.

scoreboard players operation @s mc5e.str_mod = @s mc5e.str
scoreboard players add @s mc5e.str_mod 10
scoreboard players operation @s mc5e.str_mod /= $two mc5e.const
scoreboard players remove @s mc5e.str_mod 10

scoreboard players operation @s mc5e.dex_mod = @s mc5e.dex
scoreboard players add @s mc5e.dex_mod 10
scoreboard players operation @s mc5e.dex_mod /= $two mc5e.const
scoreboard players remove @s mc5e.dex_mod 10

scoreboard players operation @s mc5e.con_mod = @s mc5e.con
scoreboard players add @s mc5e.con_mod 10
scoreboard players operation @s mc5e.con_mod /= $two mc5e.const
scoreboard players remove @s mc5e.con_mod 10

scoreboard players operation @s mc5e.int_mod = @s mc5e.int
scoreboard players add @s mc5e.int_mod 10
scoreboard players operation @s mc5e.int_mod /= $two mc5e.const
scoreboard players remove @s mc5e.int_mod 10

scoreboard players operation @s mc5e.wis_mod = @s mc5e.wis
scoreboard players add @s mc5e.wis_mod 10
scoreboard players operation @s mc5e.wis_mod /= $two mc5e.const
scoreboard players remove @s mc5e.wis_mod 10

scoreboard players operation @s mc5e.cha_mod = @s mc5e.cha
scoreboard players add @s mc5e.cha_mod 10
scoreboard players operation @s mc5e.cha_mod /= $two mc5e.const
scoreboard players remove @s mc5e.cha_mod 10
