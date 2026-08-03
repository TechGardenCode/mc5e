# Martial Archetype: Champion. Grants a real harvested Rogues & Warriors
# ability — see class/fighter/l1_style.mcfunction for the confirmed
# loot-table mechanism and the idempotency caveat this guard exists for.
#
# `loot give` is not naturally idempotent (a fresh item every call), unlike
# a scoreboard `set`. Today this guard is inert — Puffish's one-shot
# `command` reward only fires on a genuine 0->1 unlock and does not re-fire
# on reload (confirmed live). It earns its keep the day a respec ships:
# lock->unlock IS a fresh 0->1 transition, and without this flag it would
# hand out a second sword.
execute if score @s mc5e.champ_item matches 1 run return 0
scoreboard players set @s mc5e.champ_item 1
loot give @s loot mc5e:class/fighter/champion_strike
