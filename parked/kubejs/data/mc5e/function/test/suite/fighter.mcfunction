# Class pipeline vertical slice: Fighter levels 1-5 via Puffish's Skills.
#
# This exercises only the datapack half of the boundary — the
# mc5e:class/fighter/* functions that a Puffish command reward calls when a
# tree node unlocks. The tree itself (config/puffish_skills/categories/fighter/)
# is not exercised here because Puffish's category/skill/reward pipeline runs
# entirely client-triggered through a real ServerPlayer GUI interaction; a
# marker entity cannot open a skill tree screen or hold Puffish player data,
# same limitation documented for Neo Origins in Task 10's report. See
# class/fighter/l1_style.mcfunction for the confirmed Puffish schema, and
# scripts/check_puffish_tree.py for a JSON-level check this harness
# structurally cannot express (whether a tree node has a reward at all —
# see that script's docstring for why).
function mc5e:test/subject

# --- Fighting Style + Second Wind (level 1) ---
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l1_style
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.class",val:1,msg:"Fighting Style sets class to fighter"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.attacks",val:1,msg:"Fighting Style grants the base 1 attack"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.second_wind",val:1,msg:"Fighting Style also grants 1 Second Wind use"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.level",val:1,msg:"Fighting Style advances character level to 1 (Critical 1 fix)"}

# --- Extra Attack at level 5 sets attacks to 2 ---
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l5_extra
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.attacks",val:2,msg:"Extra Attack grants 2 attacks"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.level",val:5,msg:"Extra Attack advances character level to 5 (Critical 1 fix)"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.prof",val:3,msg:"level 5 must yield proficiency +3, not the +2 a stuck mc5e.level would give (Critical 1 regression guard)"}

# Regression: l1_style must NEVER stomp Extra Attack back to 1. Puffish's
# per-definition reward re-fire order across a category is a plain HashMap
# (SkillDefinitionsConfig collects with Collectors.toMap, not
# LinkedHashMap) — not guaranteed insertion order — so l1_style re-firing
# after l5_extra on some resync pass is a real, not hypothetical, scenario.
# This is why l1_style uses `scoreboard players operation ... mc5e.attacks >
# $one mc5e.const` (max) instead of a flat `set` — see that file's
# ITERATION-ORDER HAZARD note.
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l1_style
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.attacks",val:2,msg:"l1_style re-fire does not stomp Extra Attack (iteration-order hazard fix)"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.class",val:1,msg:"Fighting Style is idempotent"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.second_wind",val:1,msg:"Second Wind grant is idempotent"}

# --- Action Surge grants one use ---
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l2_surge
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.surge",val:1,msg:"Action Surge grants 1 use"}

# Applying a feature twice must not stack — Puffish re-fires a reward's
# unlock_command on every server reload and player rejoin, because the
# fire-count cache CommandReward keeps is in-memory only and is not persisted
# across a restart, only the unlocked/locked skill state is.
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l5_extra
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.attacks",val:2,msg:"Extra Attack is idempotent"}
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l2_surge
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.surge",val:1,msg:"Action Surge is idempotent"}

# --- Martial Archetype: Champion — harvested-item idempotency guard ---
# Can't observe the actual `loot give` result here (a marker entity has no
# player inventory to give into), but the guard flag that will matter once
# respec ships IS server-observable and IS tested: it must latch on first
# fire and hold on re-fire, exactly the shape the reward re-fire risk takes.
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l3_champion
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.champ_item",val:1,msg:"Champion harvest guard latches on first grant"}
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l3_champion
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.champ_item",val:1,msg:"Champion harvest guard is idempotent on re-fire"}

# --- Ability Score Improvement (level 4) — real, not a stub ---
scoreboard players set @e[tag=mc5e_test_t] mc5e.str 13
scoreboard players set @e[tag=mc5e_test_t] mc5e.dex 11
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l4_asi
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.asi_pts",val:2,msg:"ASI grants 2 pending points"}

execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/asi_spend {abil:"mc5e.str"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.str",val:14,msg:"asi_spend raises the target ability score by 1"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.str_mod",val:2,msg:"asi_spend recomputes the modifier via core/derive_mods (13->14 crosses +1 to +2)"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.asi_pts",val:1,msg:"asi_spend consumes 1 pending point"}

# Regression: re-firing l4_asi (simulating Puffish's guaranteed reload
# re-fire) must NOT reset points already spent back to 2 — a flat `set`
# here would silently undo the player's choice on every reload.
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l4_asi
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.asi_pts",val:1,msg:"l4_asi re-fire preserves already-spent progress (does not reset to 2)"}

execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/asi_spend {abil:"mc5e.dex"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.dex",val:12,msg:"asi_spend works on a second, different ability score"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.dex_mod",val:1,msg:"asi_spend recomputes the second ability's modifier too (11->12 crosses 0 to +1)"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.asi_pts",val:0,msg:"both ASI points spent"}

# Overspend guard: no points left, asi_spend must be a safe no-op.
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/asi_spend {abil:"mc5e.dex"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.dex",val:12,msg:"asi_spend with 0 points left does not change the ability score"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.asi_pts",val:0,msg:"asi_spend with 0 points left does not go negative"}

# --- Important 5: ASI caps at 20 and refuses a typo without spending a point ---
scoreboard players set @e[tag=mc5e_test_t] mc5e.asi_pts 1
scoreboard players set @e[tag=mc5e_test_t] mc5e.str 20
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/asi_spend {abil:"mc5e.str"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.str",val:20,msg:"asi_spend refuses to raise an ability score past the 5e cap of 20"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.asi_pts",val:1,msg:"asi_spend does not consume a point when capped"}

execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/asi_spend {abil:"mc5e.stir"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.asi_pts",val:1,msg:"asi_spend with an unrecognised ability objective does not consume a point (typo guard)"}

# --- Important 4 (class half): lock_command composes via MIN-operation,
# the mirror of the MAX-operation already proven for unlock above ---

# Relock only the leaf (Extra Attack). attacks/level must fall back to the
# tier below it (l1's baseline), not to zero — l1/l2 stay unlocked.
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l5_extra_lock
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.attacks",val:1,msg:"relocking Extra Attack alone reverts attacks to l1's baseline"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.level",val:4,msg:"relocking Extra Attack alone reverts level to the tier below it"}

# Re-grant Extra Attack, then relock the whole spine together (a full respec
# cascade), firing the leaf's lock BEFORE the root's — an order that would
# break a naive flat `set` but must not break MIN-operation.
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l5_extra
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l5_extra_lock
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l2_surge_lock
execute as @e[tag=mc5e_test_t] run function mc5e:class/fighter/l1_style_lock
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.attacks",val:0,msg:"full-spine relock composes to 0 regardless of fire order (MIN-operation)"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.level",val:0,msg:"full-spine relock drives level back to 0"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.class",val:0,msg:"relocking Fighting Style clears the class flag"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.second_wind",val:0,msg:"relocking Fighting Style clears Second Wind"}
function mc5e:test/assert_eq {holder:"@e[tag=mc5e_test_t,limit=1]",obj:"mc5e.surge",val:0,msg:"relocking Action Surge clears the surge use"}

function mc5e:test/subject_end
