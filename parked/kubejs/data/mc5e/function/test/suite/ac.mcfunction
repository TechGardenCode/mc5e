# AC = 10 + DEX mod + armour bonus. AC drives the vanilla armour attribute
# rather than gating a to-hit roll (Minecraft hits always land).
function mc5e:test/subject

# Unarmoured, DEX 10 (+0): AC 10
scoreboard players set @e[tag=mc5e_test_t] mc5e.dex 10
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_mods
scoreboard players set @e[tag=mc5e_test_t] mc5e.armor_b 0
execute as @e[tag=mc5e_test_t] run function mc5e:ac/recalc
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.ac",val:10,msg:"unarmoured DEX 10 -> AC 10"}

# Unarmoured, DEX 16 (+3): AC 13
scoreboard players set @e[tag=mc5e_test_t] mc5e.dex 16
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_mods
scoreboard players set @e[tag=mc5e_test_t] mc5e.armor_b 0
execute as @e[tag=mc5e_test_t] run function mc5e:ac/recalc
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.ac",val:13,msg:"unarmoured DEX 16 -> AC 13"}

# Chain mail (armour bonus 6), DEX 16 (+3): AC 19
scoreboard players set @e[tag=mc5e_test_t] mc5e.armor_b 6
execute as @e[tag=mc5e_test_t] run function mc5e:ac/recalc
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.ac",val:19,msg:"armour 6 + DEX 16 -> AC 19"}

# Negative DEX reduces AC: DEX 6 (-2), no armour: AC 8
scoreboard players set @e[tag=mc5e_test_t] mc5e.dex 6
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_mods
scoreboard players set @e[tag=mc5e_test_t] mc5e.armor_b 0
execute as @e[tag=mc5e_test_t] run function mc5e:ac/recalc
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.ac",val:8,msg:"DEX 6 -> AC 8"}

function mc5e:test/subject_end
