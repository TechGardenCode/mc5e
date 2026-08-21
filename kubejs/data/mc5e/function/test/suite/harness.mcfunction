# The harness testing itself. Five counted assertions, and the count matters: it
# is the floor that `mc.mjs test --min-assertions` enforces, which is the only
# defence against assertions vanishing silently (CLAUDE.md trap #2).
#
# Five counted, from six assert_eq calls: the deliberate failure below is rolled
# back, so it contributes to neither total. The floor counts the runtime
# scoreboard totals (pass + fail), not call sites in this file.

# --- 1. assert_eq matches an equal value, and increments pass by exactly 1 ---
scoreboard players set $h mc5e.harness 7
scoreboard players operation $psnap mc5e.harness = $test mc5e.test.pass
function mc5e:test/assert_eq {msg:"assert_eq matches an equal value",holder:"$h",obj:"mc5e.harness",val:"7"}
scoreboard players operation $pdelta mc5e.harness = $test mc5e.test.pass
scoreboard players operation $pdelta mc5e.harness -= $psnap mc5e.harness
function mc5e:test/assert_eq {msg:"a passing assert_eq increments mc5e.test.pass by exactly 1",holder:"$pdelta",obj:"mc5e.harness",val:"1"}

# --- 2. assert_eq fails on an unequal value ---
# This deliberately provokes a failure, so it snapshots mc5e.test.fail, measures
# the delta, and restores the snapshot before asserting. Without the restore the
# self-test would report itself red. A restore (not a reset to 0) so that a real
# failure earlier in the run survives.
#
# Do NOT insert an assertion between the provocation and the restore. The restore
# overwrites mc5e.test.fail wholesale, so a real failure raised inside that window
# would be erased with no error and no trace — trap #2 by another route.
scoreboard players operation $fsnap mc5e.harness = $test mc5e.test.fail
function mc5e:test/assert_eq {msg:"(deliberate failure - harness self-test, ignore)",holder:"$h",obj:"mc5e.harness",val:"8"}
scoreboard players operation $fdelta mc5e.harness = $test mc5e.test.fail
scoreboard players operation $fdelta mc5e.harness -= $fsnap mc5e.harness
scoreboard players operation $test mc5e.test.fail = $fsnap mc5e.harness
function mc5e:test/assert_eq {msg:"a failing assert_eq increments mc5e.test.fail by exactly 1",holder:"$fdelta",obj:"mc5e.harness",val:"1"}

# --- 3. The marker-entity subject lifecycle ---
# Counted by iteration rather than `execute store result ... if entity`, because
# a store whose condition fails is trap #9 territory: it looks like a 0 and it
# looks like a skipped write, and the two are indistinguishable afterwards.
function mc5e:test/subject
scoreboard players set $cnt mc5e.harness 0
execute as @e[tag=mc5e_test_t] run scoreboard players add $cnt mc5e.harness 1
function mc5e:test/assert_eq {msg:"test/subject leaves exactly one marker",holder:"$cnt",obj:"mc5e.harness",val:"1"}

function mc5e:test/subject_end
scoreboard players set $cnt mc5e.harness 0
execute as @e[tag=mc5e_test_t] run scoreboard players add $cnt mc5e.harness 1
function mc5e:test/assert_eq {msg:"test/subject_end removes the marker",holder:"$cnt",obj:"mc5e.harness",val:"0"}
