# Boundary cases across the full range. The naive (score-10)/2 formula
# breaks below 10 because integer division truncates toward zero.
#
# derive_mods operates on @s, which `execute as` can only bind to a real
# entity — not a fake scoreboard player like $t (`$` is not a legal
# character in the entity/player-name selector grammar). This suite
# summons a throwaway marker entity to stand in for @s.
kill @e[tag=mc5e_test_t]
summon minecraft:marker ~ ~ ~ {Tags:["mc5e_test_t"]}
scoreboard players set @e[tag=mc5e_test_t] mc5e.str 10
scoreboard players set @e[tag=mc5e_test_t] mc5e.dex 9
scoreboard players set @e[tag=mc5e_test_t] mc5e.con 8
scoreboard players set @e[tag=mc5e_test_t] mc5e.int 7
scoreboard players set @e[tag=mc5e_test_t] mc5e.wis 20
scoreboard players set @e[tag=mc5e_test_t] mc5e.cha 3
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_mods

function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.str_mod",val:0,msg:"score 10 -> mod 0"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.dex_mod",val:-1,msg:"score 9 -> mod -1"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.con_mod",val:-1,msg:"score 8 -> mod -1"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.int_mod",val:-2,msg:"score 7 -> mod -2"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.wis_mod",val:5,msg:"score 20 -> mod +5"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.cha_mod",val:-4,msg:"score 3 -> mod -4"}

kill @e[tag=mc5e_test_t]
