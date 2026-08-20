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

# This function is on #minecraft:load, so it runs on every reload — including
# the one triggered by RCON `reload`. That command's own response
# ('Reloading!') only acknowledges that a reload has *started*; it returns
# before the reload finishes. Counting each run here gives scripts/lib/test.mjs
# an externally observable "the reload actually completed" signal: it can poll
# this counter and wait for it to move past its pre-reload value instead of
# trusting the RCON response. See CLAUDE.md's traps list.
scoreboard objectives add mc5e.reloads dummy "reload completion counter"
scoreboard players add $test mc5e.reloads 1

tellraw @a {"text":"[mc5e] test harness loaded (5e layer parked)","color":"gray"}
