# A real roll must land in 1..20. We cannot assert an exact value, so a
# bounds probe records whether the result fell in range.
function mc5e:test/subject
execute as @e[tag=mc5e_test_t] run function mc5e:dice/d20
scoreboard players set $range mc5e.d20 0
execute if score @e[tag=mc5e_test_t,limit=1] mc5e.d20 matches 1..20 run scoreboard players set $range mc5e.d20 1
function mc5e:test/assert_eq {holder:"$range",obj:"mc5e.d20",val:1,msg:"d20 result within 1..20"}

# Advantage keeps the higher die. Pre-seed both, run only the compare step.
scoreboard players set @e[tag=mc5e_test_t] mc5e.d20 7
scoreboard players set @e[tag=mc5e_test_t] mc5e.d20b 15
execute as @e[tag=mc5e_test_t] run function mc5e:dice/keep_high
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.d20",val:15,msg:"advantage keeps higher (7,15)"}

scoreboard players set @e[tag=mc5e_test_t] mc5e.d20 18
scoreboard players set @e[tag=mc5e_test_t] mc5e.d20b 4
execute as @e[tag=mc5e_test_t] run function mc5e:dice/keep_high
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.d20",val:18,msg:"advantage keeps higher (18,4)"}

# Disadvantage keeps the lower die.
scoreboard players set @e[tag=mc5e_test_t] mc5e.d20 7
scoreboard players set @e[tag=mc5e_test_t] mc5e.d20b 15
execute as @e[tag=mc5e_test_t] run function mc5e:dice/keep_low
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.d20",val:7,msg:"disadvantage keeps lower (7,15)"}

scoreboard players set @e[tag=mc5e_test_t] mc5e.d20 18
scoreboard players set @e[tag=mc5e_test_t] mc5e.d20b 4
execute as @e[tag=mc5e_test_t] run function mc5e:dice/keep_low
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.d20",val:4,msg:"disadvantage keeps lower (18,4)"}

# Equal dice must be stable under both.
scoreboard players set @e[tag=mc5e_test_t] mc5e.d20 11
scoreboard players set @e[tag=mc5e_test_t] mc5e.d20b 11
execute as @e[tag=mc5e_test_t] run function mc5e:dice/keep_high
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.d20",val:11,msg:"advantage with equal dice"}

function mc5e:test/subject_end
