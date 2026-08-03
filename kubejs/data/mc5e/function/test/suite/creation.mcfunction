# Point-buy character creation: cost table, apply/deduct, refund on
# re-assignment, overspend rejection, and out-of-range rejection.
function mc5e:test/subject

# Fresh start: all 8s, 27 points.
execute as @e[tag=mc5e_test_t] run function mc5e:creation/start
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.points",val:27,msg:"creation starts with 27 points"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.str",val:8,msg:"creation starts STR at 8"}

# Cost table, including the non-linear top end. Reads mc5e.cost_ret, cost()'s
# own dedicated return objective (Important 7 fix) — not mc5e.tmp.
execute as @e[tag=mc5e_test_t] run function mc5e:creation/cost {v:8}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.cost_ret",val:0,msg:"score 8 costs 0"}
execute as @e[tag=mc5e_test_t] run function mc5e:creation/cost {v:13}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.cost_ret",val:5,msg:"score 13 costs 5"}
execute as @e[tag=mc5e_test_t] run function mc5e:creation/cost {v:14}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.cost_ret",val:7,msg:"score 14 costs 7 (non-linear)"}
execute as @e[tag=mc5e_test_t] run function mc5e:creation/cost {v:15}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.cost_ret",val:9,msg:"score 15 costs 9 (non-linear)"}

# Buying STR 15 costs 9, leaving 18.
execute as @e[tag=mc5e_test_t] run function mc5e:creation/start
execute as @e[tag=mc5e_test_t] run function mc5e:creation/set_score {abil:"mc5e.str",v:15}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.str",val:15,msg:"set STR to 15"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.points",val:18,msg:"27 - 9 = 18 points left"}

# Re-assigning the same ability refunds the previous spend rather than
# double-charging: STR 15 -> 13 should leave 27 - 5 = 22.
execute as @e[tag=mc5e_test_t] run function mc5e:creation/set_score {abil:"mc5e.str",v:13}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.str",val:13,msg:"re-assign STR to 13"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.points",val:22,msg:"re-assign refunds prior spend"}

# Overspend is rejected and leaves state untouched.
execute as @e[tag=mc5e_test_t] run function mc5e:creation/start
execute as @e[tag=mc5e_test_t] run function mc5e:creation/set_score {abil:"mc5e.str",v:15}
execute as @e[tag=mc5e_test_t] run function mc5e:creation/set_score {abil:"mc5e.dex",v:15}
execute as @e[tag=mc5e_test_t] run function mc5e:creation/set_score {abil:"mc5e.con",v:15}
execute as @e[tag=mc5e_test_t] run function mc5e:creation/set_score {abil:"mc5e.int",v:15}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.int",val:8,msg:"4th 15 rejected: only 27 points"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.points",val:0,msg:"budget exactly spent on three 15s"}

# Out-of-range values are rejected.
execute as @e[tag=mc5e_test_t] run function mc5e:creation/start
execute as @e[tag=mc5e_test_t] run function mc5e:creation/set_score {abil:"mc5e.str",v:16}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.str",val:8,msg:"score 16 rejected (max 15)"}
execute as @e[tag=mc5e_test_t] run function mc5e:creation/set_score {abil:"mc5e.str",v:7}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.str",val:8,msg:"score 7 rejected (min 8)"}

function mc5e:test/subject_end
