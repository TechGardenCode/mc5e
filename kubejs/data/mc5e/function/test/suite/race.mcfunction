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

function mc5e:test/subject_end
