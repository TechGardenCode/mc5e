# Constants for integer division. Scoreboard /= requires a score, not a literal.
scoreboard objectives add mc5e.const dummy "mc5e constants"
scoreboard players set $two mc5e.const 2
scoreboard players set $four mc5e.const 4

# Test counters
scoreboard objectives add mc5e.test.pass dummy "mc5e tests passed"
scoreboard objectives add mc5e.test.fail dummy "mc5e tests failed"

tellraw @a {"text":"[mc5e] datapack loaded","color":"gray"}
