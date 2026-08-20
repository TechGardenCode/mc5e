# parked/

The custom 5e layer, moved off the load path on 2026-08-20 so the pack boots at
pure mod defaults for the baseline and inventory pass. Nothing here is deleted —
`git log --follow` on any file still shows its full history.

Why moving and not commenting: KubeJS always loads `data/`, so a datapack cannot
be disabled in place. It has to leave the tree.

| Parked path | Original path |
|---|---|
| `parked/kubejs/data/mc5e/function/{ac,check,class,core,creation,dice,race}/` | `kubejs/data/mc5e/function/` |
| `parked/kubejs/data/mc5e/function/init.mcfunction` | `kubejs/data/mc5e/function/init.mcfunction` |
| `parked/kubejs/data/mc5e/loot_table/` | `kubejs/data/mc5e/loot_table/` |
| `parked/kubejs/data/mc5e/function/test/suite/*.mcfunction` | `kubejs/data/mc5e/function/test/suite/` |
| `parked/config/originpacks/mc5e/` | `config/originpacks/mc5e/` |
| `parked/config/puffish_skills/categories/fighter/` | `config/puffish_skills/categories/fighter/` |
| `parked/scripts/check_puffish_tree.py` | `scripts/check_puffish_tree.py` |

## What stayed behind, and why

`kubejs/data/mc5e/function/test/` — `assert_eq`, `begin`, `end`, `fail`,
`subject`, `subject_end`, `run_all` — is harness infrastructure with no 5e logic
in it. It stays so that the cumulative-assertion integrity check (`CLAUDE.md`
trap #2) keeps its meaning through the baseline, and so Phase 4 has somewhere to
write throwaway probes. It is exercised by `test/suite/harness.mcfunction`, which
tests the harness against itself.

The load tag was **retargeted**, not parked. It now points at `mc5e:test/init`,
which declares only `mc5e.test.pass`, `mc5e.test.fail` and `mc5e.harness`.
Parking it outright would leave those objectives undeclared, and an undeclared
objective makes `assert_eq` no-op silently — a green suite with zero assertions.

## Unparking

`git mv` the tree back, restore `load.json` to `{"values": ["mc5e:init"]}`,
restore `config/puffish_skills/config.json`'s `categories` array, and restore
`run_all.mcfunction`'s suite list from git history.
