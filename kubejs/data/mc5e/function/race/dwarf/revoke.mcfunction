# Dwarf race — revocation half of the gained/lost contract. Exact inverse of
# apply.mcfunction. Triggered by the mc5e:dwarf origin's
# dwarf_ability_scores_lost power on Neo Origins' LOST event, which fires
# whenever the paired dwarf_ability_scores power transitions from active to
# inactive for the player (switching to any other origin — another mc5e race
# or an unrelated one — or losing the origin outright).
#
# Guard: only revert if this entity is actually currently marked as dwarf.
# Makes this safe to call more than once (LOST, like GAINED, is not provably
# fire-once — see apply.mcfunction) and a no-op if ever misfired for an
# entity that was never actually granted the bonus.
execute unless score @s mc5e.race matches 1 run return 0

# -2 Constitution (undoes the +2 from apply.mcfunction)
scoreboard players remove @s mc5e.con 2
scoreboard players set @s mc5e.race 0
function mc5e:core/derive_mods

# CON change affects nothing in AC, but keep derived state consistent
function mc5e:ac/recalc
