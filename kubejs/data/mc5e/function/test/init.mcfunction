# Harness objectives only. No 5e state is declared here — the 5e init is in
# parked/kubejs/data/mc5e/function/init.mcfunction.
#
# This file exists because CLAUDE.md trap #2 is that assert_eq silently no-ops
# against an undeclared objective: parking the 5e init without replacing these
# three declarations would produce a green suite with zero assertions, which is
# indistinguishable from a passing one.
#
# Objective names stay <= 16 characters.
scoreboard objectives add mc5e.test.pass dummy "mc5e tests passed"
scoreboard objectives add mc5e.test.fail dummy "mc5e tests failed"
scoreboard objectives add mc5e.harness dummy "harness self-test scratch"

tellraw @a {"text":"[mc5e] test harness loaded (5e layer parked)","color":"gray"}
