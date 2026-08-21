# Extra Attack: 2 attacks per Attack action. Set, never add — this may re-fire.
scoreboard players set @s mc5e.attacks 2

# Level 5 — max, not set, same reload/re-fire reasoning as l1_style.mcfunction.
scoreboard players operation @s mc5e.level > $five mc5e.const
function mc5e:core/derive_prof
