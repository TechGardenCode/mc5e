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

# Skill proficiency flags: 0 = none, 1 = proficient, 2 = expertise
scoreboard objectives add mc5e.sk.ath dummy "Athletics"
scoreboard objectives add mc5e.sk.acr dummy "Acrobatics"
scoreboard objectives add mc5e.sk.sle dummy "Sleight of Hand"
scoreboard objectives add mc5e.sk.ste dummy "Stealth"
scoreboard objectives add mc5e.sk.arc dummy "Arcana"
scoreboard objectives add mc5e.sk.his dummy "History"
scoreboard objectives add mc5e.sk.inv dummy "Investigation"
scoreboard objectives add mc5e.sk.nat dummy "Nature"
scoreboard objectives add mc5e.sk.rel dummy "Religion"
scoreboard objectives add mc5e.sk.ani dummy "Animal Handling"
scoreboard objectives add mc5e.sk.ins dummy "Insight"
scoreboard objectives add mc5e.sk.med dummy "Medicine"
scoreboard objectives add mc5e.sk.per dummy "Perception"
scoreboard objectives add mc5e.sk.sur dummy "Survival"
scoreboard objectives add mc5e.sk.dec dummy "Deception"
scoreboard objectives add mc5e.sk.itm dummy "Intimidation"
scoreboard objectives add mc5e.sk.prf dummy "Performance"
scoreboard objectives add mc5e.sk.psu dummy "Persuasion"

# Armour class
scoreboard objectives add mc5e.ac dummy "Armor Class"
scoreboard objectives add mc5e.armor_b dummy "Armor bonus"

tellraw @a {"text":"[mc5e] datapack loaded","color":"gray"}
