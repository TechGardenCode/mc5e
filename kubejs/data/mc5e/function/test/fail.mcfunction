scoreboard players add $test mc5e.test.fail 1
$tellraw @a [{"text":"[FAIL] ","color":"red"},{"text":"$(msg) — got ","color":"white"},{"score":{"name":"$(holder)","objective":"$(obj)"},"color":"yellow"}]
