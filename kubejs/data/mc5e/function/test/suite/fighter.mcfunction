# Class pipeline vertical slice: Fighter levels 1-5 via Puffish's Skills.
#
# This exercises only the datapack half of the boundary — the
# mc5e:class/fighter/* functions that a Puffish command reward calls when a
# tree node unlocks. The tree itself (config/puffish_skills/categories/fighter/)
# is not exercised here because Puffish's category/skill/reward pipeline runs
# entirely client-triggered through a real ServerPlayer GUI interaction; a
# marker entity cannot open a skill tree screen or hold Puffish player data,
# same limitation documented for Neo Origins in Task 10's report. See that
# category's JSON for the confirmed schema notes, and this suite's sibling
# function class/fighter/l1_style.mcfunction for a written record of the
# schema derived from the mod's source.
function mc5e:test/subject

# Extra Attack at level 5 sets attacks to 2.
scoreboard players set @e[tag=mc5e_test_t] mc5e.attacks 1
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l5_extra
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.attacks",val:2,msg:"Extra Attack grants 2 attacks"}

# Action Surge grants one use.
scoreboard players set @e[tag=mc5e_test_t] mc5e.surge 0
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l2_surge
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.surge",val:1,msg:"Action Surge grants 1 use"}

# Applying a feature twice must not stack — Puffish re-fires a reward's
# unlock_command on every server reload and player rejoin, because the
# fire-count cache CommandReward keeps is in-memory only and is not persisted
# across a restart, only the unlocked/locked skill state is. See
# class/fighter/l1_style.mcfunction for the confirmed source evidence.
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l5_extra
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.attacks",val:2,msg:"Extra Attack is idempotent"}
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l2_surge
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.surge",val:1,msg:"Action Surge is idempotent"}

function mc5e:test/subject_end
