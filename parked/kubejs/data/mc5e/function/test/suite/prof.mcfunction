# 5e proficiency tiers: 1-4 = +2, 5-8 = +3, 9-12 = +4, 13-16 = +5, 17-20 = +6
function mc5e:test/subject
scoreboard players set @e[tag=mc5e_test_t] mc5e.level 1
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_prof
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.prof",val:2,msg:"level 1 -> prof +2"}

scoreboard players set @e[tag=mc5e_test_t] mc5e.level 4
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_prof
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.prof",val:2,msg:"level 4 -> prof +2"}

scoreboard players set @e[tag=mc5e_test_t] mc5e.level 5
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_prof
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.prof",val:3,msg:"level 5 -> prof +3"}

scoreboard players set @e[tag=mc5e_test_t] mc5e.level 9
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_prof
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.prof",val:4,msg:"level 9 -> prof +4"}

scoreboard players set @e[tag=mc5e_test_t] mc5e.level 13
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_prof
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.prof",val:5,msg:"level 13 -> prof +5"}

scoreboard players set @e[tag=mc5e_test_t] mc5e.level 20
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_prof
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.prof",val:6,msg:"level 20 -> prof +6"}

function mc5e:test/subject_end
