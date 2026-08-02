# Constants for integer division. Scoreboard /= requires a score, not a literal.
scoreboard objectives add mc5e.const dummy "mc5e constants"
scoreboard players set $two mc5e.const 2
scoreboard players set $four mc5e.const 4

# Test counters
scoreboard objectives add mc5e.test.pass dummy "mc5e tests passed"
scoreboard objectives add mc5e.test.fail dummy "mc5e tests failed"

# Ability scores (raw, 1-30)
scoreboard objectives add mc5e.str dummy "Strength"
scoreboard objectives add mc5e.dex dummy "Dexterity"
scoreboard objectives add mc5e.con dummy "Constitution"
scoreboard objectives add mc5e.int dummy "Intelligence"
scoreboard objectives add mc5e.wis dummy "Wisdom"
scoreboard objectives add mc5e.cha dummy "Charisma"

# Derived modifiers
scoreboard objectives add mc5e.str_mod dummy "STR mod"
scoreboard objectives add mc5e.dex_mod dummy "DEX mod"
scoreboard objectives add mc5e.con_mod dummy "CON mod"
scoreboard objectives add mc5e.int_mod dummy "INT mod"
scoreboard objectives add mc5e.wis_mod dummy "WIS mod"
scoreboard objectives add mc5e.cha_mod dummy "CHA mod"

# Character level and proficiency
scoreboard objectives add mc5e.level dummy "Level"
scoreboard objectives add mc5e.prof dummy "Proficiency"

# Dice
scoreboard objectives add mc5e.d20 dummy "d20"
scoreboard objectives add mc5e.d20b dummy "d20 second die"

# Check resolution
scoreboard objectives add mc5e.total dummy "Check total"
scoreboard objectives add mc5e.dc dummy "Difficulty class"
scoreboard objectives add mc5e.result dummy "Check result"
scoreboard objectives add mc5e.tmp dummy "scratch"

tellraw @a {"text":"[mc5e] datapack loaded","color":"gray"}
