# Spend 1 pending Ability Score Improvement point on one ability score.
# Params: abil — the raw ability objective name, e.g. "mc5e.str".
# No-op if no points remain (unset or 0 both fail the `1..` match, so a
# player who never unlocked l4_asi can't call this either).
execute unless score @s mc5e.asi_pts matches 1.. run return 0

# Validate $(abil) BEFORE touching the point pool. An unrecognised objective
# name (a typo) makes `scoreboard players operation ... = ... $(abil)` fail
# with "Unknown scoreboard objective" and leave the destination UNCHANGED —
# confirmed live; this is unlike `execute store result score ... run
# scoreboard players get ...`, where a failed inner command still stores 0,
# which would defeat a sentinel check. A sentinel surviving in mc5e.tmp
# means $(abil) was bad — bail without spending the point. (Previously: the
# bad `add` errored on its own line but the point was consumed anyway on
# the next line regardless.)
scoreboard players set @s mc5e.tmp -999999
$scoreboard players operation @s mc5e.tmp = @s $(abil)
execute if score @s mc5e.tmp matches -999999 run return 0

# 5e: ability scores cap at 20 without magic items/feats we don't model yet.
# Refuse (no point spent) once already at the cap instead of over-capping.
execute if score @s mc5e.tmp matches 20.. run return 0

$scoreboard players add @s $(abil) 1
scoreboard players remove @s mc5e.asi_pts 1
function mc5e:core/derive_mods
function mc5e:ac/recalc
