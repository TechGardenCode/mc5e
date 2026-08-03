# Constants for integer division, and for the max/min-operation guards below
# (scoreboard `/=`, `>`, `<` all require a score operand, not a literal).
scoreboard objectives add mc5e.const dummy "mc5e constants"
scoreboard players set $zero mc5e.const 0
scoreboard players set $one mc5e.const 1
scoreboard players set $two mc5e.const 2
scoreboard players set $three mc5e.const 3
scoreboard players set $four mc5e.const 4
scoreboard players set $five mc5e.const 5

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

# Point-buy cost() return value — deliberately its OWN objective, not
# mc5e.tmp, even though it is only ever read immediately after cost() runs.
# mc5e.tmp is reused as local scratch inside several unrelated functions
# (ac/recalc, check/save); sharing it here would make the cost()->set_score
# cross-function contract fragile to a future call landing between the
# write and the read. See creation/cost.mcfunction + creation/set_score.mcfunction.
scoreboard objectives add mc5e.cost_ret dummy "cost() return value"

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

# Character creation
scoreboard objectives add mc5e.points dummy "Point buy budget"
scoreboard objectives add mc5e.made dummy "Character created"
scoreboard objectives add mc5e.tmp2 dummy "scratch 2"
scoreboard objectives add mc5e.newcost dummy "New cost"
scoreboard objectives add mc5e.avail dummy "Available points"
scoreboard objectives add mc5e.str.sp dummy "STR spend"
scoreboard objectives add mc5e.dex.sp dummy "DEX spend"
scoreboard objectives add mc5e.con.sp dummy "CON spend"
scoreboard objectives add mc5e.int.sp dummy "INT spend"
scoreboard objectives add mc5e.wis.sp dummy "WIS spend"
scoreboard objectives add mc5e.cha.sp dummy "CHA spend"

# Race: 0 unset, 1 dwarf. Later races extend this enum. mc5e.race is
# informational display state only — revocation guards key off each race's
# own flag (mc5e.race.<name> below), not this shared enum, so a second
# race's GAINED firing before this race's LOST can't make this race's
# revoke silently no-op. See race/dwarf/apply.mcfunction + revoke.mcfunction.
scoreboard objectives add mc5e.race dummy "Race"
scoreboard objectives add mc5e.race.dwarf dummy "Currently dwarf"

# Class: 0 unset, 1 fighter. Later classes extend this enum.
scoreboard objectives add mc5e.class dummy "Class"
scoreboard objectives add mc5e.surge dummy "Action Surge uses"
scoreboard objectives add mc5e.attacks dummy "Attacks per action"
scoreboard objectives add mc5e.second_wind dummy "Second Wind uses"

# Fighter Martial Archetype (Champion): idempotency guard for the harvested-
# item reward — see class/fighter/l3_champion.mcfunction.
scoreboard objectives add mc5e.champ_item dummy "Champion item granted"

# Fighter ASI at level 4: a pending-allocation counter, spent one point at a
# time via class/fighter/asi_spend. asi_given is a separate one-time grant
# guard so a Puffish re-fire never resets points the player already spent —
# see class/fighter/l4_asi.mcfunction.
scoreboard objectives add mc5e.asi_pts dummy "Pending ASI points"
scoreboard objectives add mc5e.asi_given dummy "ASI already granted"

tellraw @a {"text":"[mc5e] datapack loaded","color":"gray"}
