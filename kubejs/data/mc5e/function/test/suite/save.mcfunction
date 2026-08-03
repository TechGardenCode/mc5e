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

# Important 3 guard: an uninitialised character (mc5e.made never set) must
# not resolve a check at all — not even a trivially-winnable one. DC 1 vs a
# d20 (always >=1) plus mod 0 would succeed on every roll if the guard were
# missing or bypassed. Pre-seed a sentinel (a fresh marker has NO score for
# mc5e.result at all — `matches 0..0` against an absent score fails the
# same way a real 0 would, so asserting a plain 0 here can't tell "refused"
# apart from "never touched"); the guard must leave it untouched.
scoreboard players set @e[tag=mc5e_test_t] mc5e.result -1
execute as @e[tag=mc5e_test_t] run function mc5e:check/save {mod:"mc5e.dex_mod",dc:1,prof:0}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.result",val:-1,msg:"an uninitialised character cannot resolve a save (mc5e.made guard)"}
scoreboard players set @e[tag=mc5e_test_t] mc5e.made 1

# A full save's exact bonus (not just a band it falls in — see Harness
# finding: a band 20 wide lets an expertise-adds-proficiency-once bug pass
# ~85% of the time). With DEX mod +3 and prof +2, the bonus over the d20
# must be exactly +5.
scoreboard players set @e[tag=mc5e_test_t] mc5e.dex 16
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_mods
scoreboard players set @e[tag=mc5e_test_t] mc5e.level 1
execute as @e[tag=mc5e_test_t] run function mc5e:core/derive_prof
execute as @e[tag=mc5e_test_t] run function mc5e:check/save {mod:"mc5e.dex_mod",dc:15,prof:1}
scoreboard players operation @e[tag=mc5e_test_t] mc5e.tmp = @e[tag=mc5e_test_t] mc5e.total
scoreboard players operation @e[tag=mc5e_test_t] mc5e.tmp -= @e[tag=mc5e_test_t] mc5e.d20
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.tmp",val:5,msg:"proficient DEX save bonus is exactly +5 (mod +3, prof +2)"}

# Without proficiency the bonus is exactly the mod alone, +3.
execute as @e[tag=mc5e_test_t] run function mc5e:check/save {mod:"mc5e.dex_mod",dc:15,prof:0}
scoreboard players operation @e[tag=mc5e_test_t] mc5e.tmp = @e[tag=mc5e_test_t] mc5e.total
scoreboard players operation @e[tag=mc5e_test_t] mc5e.tmp -= @e[tag=mc5e_test_t] mc5e.d20
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.tmp",val:3,msg:"non-proficient save bonus is exactly +3 (mod only)"}

function mc5e:test/subject_end
