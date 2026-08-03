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
#
# Important 4 fix — keyed on mc5e.race.dwarf (this race's own flag), not the
# shared mc5e.race enum. See apply.mcfunction's REVOCATION CONTRACT note:
# this is what makes revocation compose when a second race's GAINED fires
# before this race's LOST — mc5e.race may already read a different race's
# id by the time this runs, but mc5e.race.dwarf still correctly reflects
# whether THIS race's bonus is still outstanding.
execute unless score @s mc5e.race.dwarf matches 1 run return 0

# -2 Constitution (undoes the +2 from apply.mcfunction)
scoreboard players remove @s mc5e.con 2
scoreboard players set @s mc5e.race.dwarf 0
# Only clear the shared enum if it still says "dwarf" — if another race's
# GAINED already claimed it (the exact ordering hazard this guard protects
# against), leave that race's id alone; do not stomp it back to 0.
execute if score @s mc5e.race matches 1 run scoreboard players set @s mc5e.race 0
function mc5e:core/derive_mods

# CON change affects nothing in AC, but keep derived state consistent
function mc5e:ac/recalc
