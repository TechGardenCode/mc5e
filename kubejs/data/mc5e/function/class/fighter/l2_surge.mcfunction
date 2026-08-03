# Action Surge: 1 use, restored on a short rest. Set, never add — the
# Puffish unlock_command reward that calls this re-fires on reload/relog/
# respec (see class/fighter/l1_style.mcfunction for the confirmed mechanism).
scoreboard players set @s mc5e.surge 1

# Level 2 — max, not set, same reload/re-fire reasoning as l1_style.
scoreboard players operation @s mc5e.level > $two mc5e.const
function mc5e:core/derive_prof
