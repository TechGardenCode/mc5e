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

1. `git mv` the trees back to the original paths in the table above.
2. Restore `kubejs/data/minecraft/tags/function/load.json` to
   `{"values": ["mc5e:init"]}`.
3. Set `config/puffish_skills/config.json`'s `categories` back to `["fighter"]`.
4. **Append** the nine content-suite calls to `run_all.mcfunction`. Take them from
   `git show 5e414a6~1:kubejs/data/mc5e/function/test/run_all.mcfunction` — but do
   not check that file out over the current one. The historical version predates
   `test/suite/harness.mcfunction` and does not call it, so overwriting would drop
   the harness self-test, and with it the assertion floor that exists to stop
   assertions vanishing silently. Keep the harness call and add the nine beside it.
5. Delete `kubejs/data/mc5e/function/test/init.mcfunction`, or fold its three
   objective declarations into the restored `mc5e:init`. Once step 2 repoints the
   load tag, nothing calls it, and leaving two init functions around invites the
   next reader to wonder which one is live.

Note for anyone running `parked/scripts/check_puffish_tree.py`: pass the category
directory explicitly, e.g.

```
python parked/scripts/check_puffish_tree.py parked/config/puffish_skills/categories/fighter
```

Its zero-argument mode derives the repo root from `__file__`'s grandparent, which
resolved correctly at `scripts/` but now resolves to `parked/`, so a bare
invocation looks for `parked/config/puffish_skills/config.json` and raises
`FileNotFoundError`.
