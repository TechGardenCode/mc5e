# 5e: meeting the DC succeeds. total >= dc.
scoreboard players set @s mc5e.result 0
execute if score @s mc5e.total >= @s mc5e.dc run scoreboard players set @s mc5e.result 1
