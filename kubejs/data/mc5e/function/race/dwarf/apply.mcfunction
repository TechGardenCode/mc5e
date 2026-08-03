# Dwarf race — datapack half of the boundary: numeric character state only.
#
# Continuous traits (darkvision, Dwarven Resilience/poison immunity, the
# 25ft-vs-30ft movement-speed reduction) are Neo Origins powers granted by
# the mc5e:dwarf origin (config/originpacks/mc5e/) — NOT duplicated here.
# See that pack's dwarf.json for the confirmed content-pack layout/schema.
#
# Idempotency guard: this is triggered by the mc5e:dwarf origin's
# dwarf_ability_scores power on Neo Origins' GAINED event, which fires
# whenever this power transitions from inactive to active for the player.
# That is not provably a strict pick-once signal (e.g. login reconciliation
# could in principle re-grant already-active powers) — root-cause fix is to
# make the +2 CON idempotent here, once, rather than trust every caller.
execute if score @s mc5e.race matches 1 run return 0

scoreboard players set @s mc5e.race 1

# +2 Constitution
scoreboard players add @s mc5e.con 2
function mc5e:core/derive_mods

# CON change affects nothing in AC, but keep derived state consistent
function mc5e:ac/recalc
