# Relock half of Fighting Style — Important 4 fix (class-side revocation was
# entirely unwired: no node had a lock_command at all).
#
# mc5e.class and mc5e.second_wind are granted ONLY by this node, so a flat
# reset is unconditionally correct. mc5e.attacks and mc5e.level are each
# granted by MULTIPLE spine nodes (l1 + l5 for attacks; every spine node for
# level) via max-operation on unlock — reverting them here uses the mirror
# MIN-operation against this node's OWN floor (0, since l1 is the tree
# root). This composes correctly regardless of relock order or which other
# spine nodes relock in the same respec pass: min() across any subset/order
# of {this node's floor, other relocking nodes' floors} always lands on the
# true minimum, the same way max() on unlock always lands on the true
# maximum. See l5_extra_lock.mcfunction for the other half of the pair and
# test/suite/fighter.mcfunction for a same-pass, order-varied proof.
scoreboard players set @s mc5e.class 0
scoreboard players set @s mc5e.second_wind 0
scoreboard players operation @s mc5e.attacks < $zero mc5e.const
scoreboard players operation @s mc5e.level < $zero mc5e.const
function mc5e:core/derive_prof
