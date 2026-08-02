# Skill checks: d20 + governing ability mod + proficiency (once) or
# expertise (proficiency added twice). DEX 16 (+3), level 5 (prof +3).
function mc5e:test/subject
scoreboard players set @e[tag=mc5e_test_t] mc5e.dex 16
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_mods
scoreboard players set @e[tag=mc5e_test_t] mc5e.level 5
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_prof

# Not proficient: total = d20 + 3, so 4..23.
scoreboard players set @e[tag=mc5e_test_t] mc5e.sk.ste 0
execute as @e[tag=mc5e_test_t] run function mc5e:check/skill {mod:"mc5e.dex_mod",skill:"mc5e.sk.ste",dc:15}
scoreboard players set $band mc5e.total 0
execute if score @e[tag=mc5e_test_t,limit=1] mc5e.total matches 4..23 run scoreboard players set $band mc5e.total 1
function mc5e:test/assert_eq {holder:"$band",obj:"mc5e.total",val:1,msg:"non-proficient Stealth within 4..23"}

# Proficient: total = d20 + 3 + 3, so 7..26.
scoreboard players set @e[tag=mc5e_test_t] mc5e.sk.ste 1
execute as @e[tag=mc5e_test_t] run function mc5e:check/skill {mod:"mc5e.dex_mod",skill:"mc5e.sk.ste",dc:15}
scoreboard players set $band mc5e.total 0
execute if score @e[tag=mc5e_test_t,limit=1] mc5e.total matches 7..26 run scoreboard players set $band mc5e.total 1
function mc5e:test/assert_eq {holder:"$band",obj:"mc5e.total",val:1,msg:"proficient Stealth within 7..26"}

# Expertise doubles proficiency: total = d20 + 3 + 6, so 10..29.
scoreboard players set @e[tag=mc5e_test_t] mc5e.sk.ste 2
execute as @e[tag=mc5e_test_t] run function mc5e:check/skill {mod:"mc5e.dex_mod",skill:"mc5e.sk.ste",dc:15}
scoreboard players set $band mc5e.total 0
execute if score @e[tag=mc5e_test_t,limit=1] mc5e.total matches 10..29 run scoreboard players set $band mc5e.total 1
function mc5e:test/assert_eq {holder:"$band",obj:"mc5e.total",val:1,msg:"expertise Stealth within 10..29"}

function mc5e:test/subject_end
