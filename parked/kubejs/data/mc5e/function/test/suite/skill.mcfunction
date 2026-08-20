# Skill checks: d20 + governing ability mod + proficiency (once) or
# expertise (proficiency added twice). DEX 16 (+3), level 5 (prof +3).
function mc5e:test/subject
scoreboard players set @e[tag=mc5e_test_t] mc5e.made 1
scoreboard players set @e[tag=mc5e_test_t] mc5e.dex 16
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_mods
scoreboard players set @e[tag=mc5e_test_t] mc5e.level 5
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_prof

# Each case asserts the EXACT bonus over the d20 roll, not a 20-wide band a
# check falls in (see Harness finding: a band that wide lets an
# expertise-adds-proficiency-once bug pass roughly 85% of the time).

# Not proficient: bonus is the mod alone, +3.
scoreboard players set @e[tag=mc5e_test_t] mc5e.sk.ste 0
execute as @e[tag=mc5e_test_t] run function mc5e:check/skill {mod:"mc5e.dex_mod",skill:"mc5e.sk.ste",dc:15}
scoreboard players operation @e[tag=mc5e_test_t] mc5e.tmp = @e[tag=mc5e_test_t] mc5e.total
scoreboard players operation @e[tag=mc5e_test_t] mc5e.tmp -= @e[tag=mc5e_test_t] mc5e.d20
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.tmp",val:3,msg:"non-proficient Stealth bonus is exactly +3 (mod only)"}

# Proficient: bonus is mod + prof, +6.
scoreboard players set @e[tag=mc5e_test_t] mc5e.sk.ste 1
execute as @e[tag=mc5e_test_t] run function mc5e:check/skill {mod:"mc5e.dex_mod",skill:"mc5e.sk.ste",dc:15}
scoreboard players operation @e[tag=mc5e_test_t] mc5e.tmp = @e[tag=mc5e_test_t] mc5e.total
scoreboard players operation @e[tag=mc5e_test_t] mc5e.tmp -= @e[tag=mc5e_test_t] mc5e.d20
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.tmp",val:6,msg:"proficient Stealth bonus is exactly +6 (mod +3, prof +3)"}

# Expertise doubles proficiency: bonus is mod + 2*prof, +9.
scoreboard players set @e[tag=mc5e_test_t] mc5e.sk.ste 2
execute as @e[tag=mc5e_test_t] run function mc5e:check/skill {mod:"mc5e.dex_mod",skill:"mc5e.sk.ste",dc:15}
scoreboard players operation @e[tag=mc5e_test_t] mc5e.tmp = @e[tag=mc5e_test_t] mc5e.total
scoreboard players operation @e[tag=mc5e_test_t] mc5e.tmp -= @e[tag=mc5e_test_t] mc5e.d20
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.tmp",val:9,msg:"expertise Stealth bonus is exactly +9 (mod +3, prof x2 = +6)"}

function mc5e:test/subject_end
