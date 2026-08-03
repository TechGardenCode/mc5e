# Kills any leftover test subject and summons a fresh one, tagged
# mc5e_test_t. Killing first (not just at the end) means a suite that
# fails partway through still leaves a clean slate for the next run.
#
# A marker entity stands in for @s because `execute as` can only bind
# to a real entity — not a fake scoreboard player like $t (`$` is not a
# legal character in the entity/player-name selector grammar).
kill @e[tag=mc5e_test_t]
summon minecraft:marker ~ ~ ~ {Tags:["mc5e_test_t"]}
