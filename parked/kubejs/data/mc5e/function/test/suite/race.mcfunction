# Race pipeline vertical slice: Dwarf.
#
# This only exercises the datapack half of the boundary — mc5e:race/dwarf/apply,
# which owns numeric character state (ability scores) and the race enum.
# Continuous traits (darkvision, poison immunity, movement speed) are Neo
# Origins powers granted by the mc5e:dwarf origin in config/originpacks/mc5e/;
# they have no scoreboard-observable state and are not exercised here — see
# that pack for the confirmed layout/schema notes and Task 10's report for
# server-side registration evidence.
function mc5e:test/subject

# Dwarf grants +2 CON. Starting from CON 12 (+1), expect CON 14 (+2).
execute as @e[tag=mc5e_test_t] run function mc5e:creation/start
execute as @e[tag=mc5e_test_t] run function mc5e:creation/set_score {abil:"mc5e.con",v:12}
execute as @e[tag=mc5e_test_t] run function mc5e:race/dwarf/apply
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.con",val:14,msg:"dwarf grants +2 CON"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.con_mod",val:2,msg:"CON 14 -> mod +2 after racial bonus"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.race",val:1,msg:"race set to dwarf"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.race.dwarf",val:1,msg:"dwarf's own revocation flag is set"}

# Switching away must revert exactly what apply granted, or the bonus is
# stranded forever (found live: nothing else resets mc5e.race, and
# creation/start never touches it either). This exercises the datapack-side
# revoke.mcfunction directly, which IS server-side verifiable. It does NOT
# verify that Neo Origins' LOST event actually calls this function on a real
# origin switch — that requires a live connected player (Neo Origins'
# origin/class layers attach to ServerPlayer only; this marker-entity
# subject cannot hold origin data or receive /neoorigins set), same
# limitation already documented in task-10-report.md for the GAINED side.
execute as @e[tag=mc5e_test_t] run function mc5e:race/dwarf/revoke
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.con",val:12,msg:"leaving dwarf reverts CON to base"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.con_mod",val:1,msg:"CON 12 -> mod +1 after racial bonus reverted"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.race",val:0,msg:"race cleared after leaving dwarf"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.race.dwarf",val:0,msg:"dwarf's own revocation flag is cleared"}

# Important 4 composition regression: Neo Origins' applyOriginPowers diffs
# old-vs-new powers per race independently, with no ordering guarantee
# between two different races' events. Simulate a future second race's
# GAINED firing BEFORE this race's LOST by hand-setting the shared enum to
# "some other race" (2) before revoking Dwarf. A guard keyed on the shared
# mc5e.race enum (the pre-fix behaviour) would read "not dwarf" and no-op,
# stranding the +2 CON forever. The fixed guard is keyed on mc5e.race.dwarf,
# which nothing else can stomp, so the bonus must still revert — and the
# enum, already claimed by the other race, must NOT be stomped back to 0.
execute as @e[tag=mc5e_test_t] run function mc5e:race/dwarf/apply
scoreboard players set @e[tag=mc5e_test_t] mc5e.race 2
execute as @e[tag=mc5e_test_t] run function mc5e:race/dwarf/revoke
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.con",val:12,msg:"dwarf's CON bonus reverts even when another race's GAINED already claimed mc5e.race (composition fix)"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.race.dwarf",val:0,msg:"dwarf's own flag still clears in the composition scenario"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.race",val:2,msg:"the other race's enum value is NOT stomped back to 0 by dwarf's revoke"}

function mc5e:test/subject_end
