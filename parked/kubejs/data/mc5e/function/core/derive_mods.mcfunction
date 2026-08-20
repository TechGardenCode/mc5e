# mod = (score + 10) / 2 - 10
# Scoreboard `/=` is vanilla's Mth.floorDiv — it FLOORS, it does not
# truncate toward zero (confirmed against source; the plan text asserted
# truncation, which is wrong). Floor division already gives the correct 5e
# modifier for negative dividends on its own (e.g. score 9: (9-10)/2 =
# floor(-0.5) = -1, the right answer), so the +10 offset below is not
# load-bearing for correctness under real semantics — it is kept because it
# reads clearly and costs nothing, not because it "fixes" truncation.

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
