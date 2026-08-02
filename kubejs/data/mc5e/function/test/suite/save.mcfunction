# resolve() is the deterministic core: total >= dc succeeds.
function mc5e:test/subject
scoreboard players set @e[tag=mc5e_test_t] mc5e.total 15
scoreboard players set @e[tag=mc5e_test_t] mc5e.dc 15
execute as @e[tag=mc5e_test_t] run function mc5e:check/resolve
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.result",val:1,msg:"total 15 vs DC 15 succeeds (ties win)"}

scoreboard players set @e[tag=mc5e_test_t] mc5e.total 14
scoreboard players set @e[tag=mc5e_test_t] mc5e.dc 15
execute as @e[tag=mc5e_test_t] run function mc5e:check/resolve
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.result",val:0,msg:"total 14 vs DC 15 fails"}

scoreboard players set @e[tag=mc5e_test_t] mc5e.total 30
scoreboard players set @e[tag=mc5e_test_t] mc5e.dc 10
execute as @e[tag=mc5e_test_t] run function mc5e:check/resolve
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.result",val:1,msg:"total 30 vs DC 10 succeeds"}

# A full save always lands in a knowable band. With DEX mod +3, prof +2,
# and a d20 of 1..20, total must be 6..25.
scoreboard players set @e[tag=mc5e_test_t] mc5e.dex 16
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_mods
scoreboard players set @e[tag=mc5e_test_t] mc5e.level 1
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_prof
execute as @e[tag=mc5e_test_t] run function mc5e:check/save {mod:"mc5e.dex_mod",dc:15,prof:1}
scoreboard players set $band mc5e.total 0
execute if score @e[tag=mc5e_test_t,limit=1] mc5e.total matches 6..25 run scoreboard players set $band mc5e.total 1
function mc5e:test/assert_eq {holder:"$band",obj:"mc5e.total",val:1,msg:"DEX save total within 6..25"}

# Without proficiency the band drops by 2, to 4..23.
execute as @e[tag=mc5e_test_t] run function mc5e:check/save {mod:"mc5e.dex_mod",dc:15,prof:0}
scoreboard players set $band mc5e.total 0
execute if score @e[tag=mc5e_test_t,limit=1] mc5e.total matches 4..23 run scoreboard players set $band mc5e.total 1
function mc5e:test/assert_eq {holder:"$band",obj:"mc5e.total",val:1,msg:"non-proficient save total within 4..23"}

function mc5e:test/subject_end
