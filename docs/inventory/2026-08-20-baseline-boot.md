# Baseline boot record — unchanged 57-mod pack

Date: 2026-08-20
Minecraft: 1.21.1
NeoForge: 21.1.248
Mod count: 57 total (56 server-side, 1 client-only skipped by the toolchain) — `mods/*.pw.toml` count confirms 57.
Toolchain: `node scripts/mc.mjs` (Phase 1 zero-dependency Node tooling).

This is a **genuine cold start**: `run/world` and `run/logs` were deleted before booting (Step 1 of Task 16), so this run is not the accidental boot that happened earlier under a buggy test. No bisect was required — the unchanged pack booted clean on the first attempt.

## Boot outcome

The server booted successfully, generated a fresh world, and RCON came up.

```
$ node scripts/mc.mjs mods
mods: 56 server-side (0 downloaded, 56 already present), 0 pruned, 1 client-only skipped

$ node scripts/mc.mjs start
start: pid 113912, waiting for RCON (up to 600s)
start: up (pid 113912)
exit=0
```

**Time to RCON: ~28 seconds**, not the "several minutes" the task's cold-start warning anticipated. Evidence from `run/logs/latest.log`:

- First log line: `16:23:25.937`
- `Done (5.813s)!`: `16:23:52.747`
- RCON listener started: `16:23:52.753`
- First RCON client connected (our `status`/`mods` check): `16:23:53.741`
- ModernFix's own instrumentation: `[ModernFix/]: Dedicated server took 28.436 seconds to load`

So process-launch-to-RCON-answering is ~28s, matching ModernFix's self-reported figure almost exactly. World generation was trivial (`Preparing spawn area` → `Time elapsed: 2003 ms`), which is why this was fast despite being a true cold start with no pre-existing world.

No bisection was needed — reported here per the task's instruction to record bisect activity "regardless of the outcome": there was none, because Step 1 succeeded outright.

## Step 2: RCON and the server's own view of itself

```
$ node scripts/mc.mjs status
status: up (pid 113912), rcon answering

$ node scripts/mc.mjs cmd "list"
There are 0 of a max of 20 players online:

$ node scripts/mc.mjs cmd "datapack list"
There are 6 data pack(s) enabled: [vanilla (built-in)], [fabric (Fabric mod)], [berserker_rpg:berserker_armory_compat (built-in: Berserker)], [archers_expansion:archers_expansion_armory_compat (built-in: Archers Expansion)], [forcemaster_rpg:forcemaster_armory_compat (built-in: Forcemaster)], [mod_data]
There are no more data packs available
```

### Does `datapack list` show the KubeJS-supplied `mc5e` data?

**No — not by name.** There is no `mc5e`-named entry in `datapack list`; the KubeJS-authored data folder (`kubejs/data/mc5e/...`) is folded into the generic `mod_data` umbrella pack, the same one that carries every other mod's bundled data. `datapack list` alone cannot be used as proof the harness datapack loaded.

However, the data **is** genuinely loaded and functional — confirmed two ways:

1. The startup log shows KubeJS validating it directly: `[KubeJS Startup/]: Validated 10 files in kubejs/data/ in 5ms`.
2. Direct proof by execution — running one of the harness's own functions succeeds:
   ```
   $ node scripts/mc.mjs cmd "function mc5e:test/init"
   Running function mc5e:test/init
   ```
   A missing/unloaded datapack would fail this with "Unknown function" rather than executing it.

**Conclusion for later tasks:** `datapack list` is not a usable signal for "is mc5e loaded" — it will never show an `mc5e` line even when everything is working, because NeoForge/KubeJS fold mod-provided data into `mod_data`. A loaded-function probe (e.g. `function mc5e:test/init`) is the reliable check.

### `reload` — verbatim response and timing

```
$ node scripts/mc.mjs cmd "reload"
Reloading!
```

Wall-clock: the RCON round trip for this command took **~938ms** end to end. But the log shows the true reload work is not done when that response is sent:

- `[Rcon: Reloading!]` is logged at `16:24:32.556` — this is the moment the RCON response text is generated/sent.
- The actual resource reload continues for **~770ms after that**: loot table re-validation (the same known `elemental_wizards_rpg`/`spell_engine:scroll` errors reproduce deterministically), the `berserker_rpg:berserker_spell_book` recipe error reproduces, NeoOrigins re-runs its compatibility summary, and only then:
  - `16:24:33.326` — `Reloaded with no KubeJS errors!`
  - `16:24:33.327` — `Server resource reload complete!`

**Conclusion for later tasks: the `reload` response text ("Reloading!") is an acknowledgment that the reload was *started*, not a completion signal, and it is sent before the reload finishes.** A later task that wants to detect a failed reload from the RCON response alone cannot do so — `"Reloading!"` comes back unconditionally and immediately; success/failure of the reload itself is only observable in the log stream afterward (e.g. `Reloaded with no KubeJS errors!` vs. an error variant), not in the RCON response body. This is an important constraint to carry forward — nobody had observed this before this task.

The reload also served as independent confirmation of the "real" errors below: it reproduced the exact same 15 real error/warn lines (6 loot-table parse errors, 9 downstream loot-table validation warnings, 1 recipe parse error) with no new ones, which is evidence those are deterministic, reproducible defects rather than boot-order flukes.

## Step 3: WARN/ERROR from the cold start

**The plan's literal grep pattern does not match this log format and returns a false 0.** The plan step 3 command is:

```
grep -nE "\[(WARN|ERROR)\]" run/logs/latest.log
```

This log's actual format is `[thread-name/LEVEL]` (e.g. `[Worker-Main-3/ERROR]`, `[main/WARN]`), not a bracket containing only the level. The literal pattern matches zero lines — this is a false negative, not evidence of a clean log, and it would be a serious mistake to report "0 warnings" on the strength of it. The corrected pattern used throughout this record is:

```
grep -nE "/(WARN|ERROR)\]" run/logs/latest.log
```

**This should be fixed in the plan/tooling before Task 28 automates classification, or the automated classifier will silently report 0 every time.**

### Counts

The log file accumulates everything from process launch through every RCON command issued during this session. To keep "cold start" meaningful, the WARN/ERROR lines are split at the point our first post-boot RCON command was issued:

| Region | Lines | WARN/ERROR count |
|---|---|---|
| Cold start (process launch through `Done` and immediately after, before any RCON command) | 1–451 | **66** |
| Our deliberate `reload` test (Step 2's "also worth capturing" question, not part of Step 1's boot) | 452–end | 17 |

**The cold-start count is 66.** The 17 reload-time lines are discussed above (Step 2) as corroboration, not counted as part of the boot baseline.

### Classification (66 cold-start lines)

**Summary: 18 real, 37 benign, 11 unknown.**

#### Real (18) — something is broken

| Count | Pattern | Notes |
|---|---|---|
| 2 | `Entity archers_expansion:alter_ego has no attributes` / `Entity archers_expansion:spell_polar_bear has no attributes` | Matches the task's pre-registered known issue. Entities defined with no attribute set — will misbehave or NPE if spawned. |
| 6 | `Couldn't parse element ... elemental_wizards_rpg:spell_scrolls/* - Unknown registry key ... spell_engine:scroll` | Matches the task's pre-registered known issue: `elemental_wizards_rpg` loot tables reference `spell_engine:scroll`, an item that does not exist in this modlist. |
| 9 | `Found loot table element validation problem in {...elemental_wizards_rpg:chests/*}` / `{...spell_scrolls/expert}` — `Unknown loot table called elemental_wizards_rpg:spell_scrolls/*` | Downstream of the same missing-item root cause — chest loot tables reference the now-broken spell-scroll sub-tables. |
| 1 | `Parsing error loading recipe berserker_rpg:berserker_spell_book: ... Unknown registry key ... berserker_rpg:berserker_spell_book` | Matches the task's pre-registered known issue: `berserker_rpg` recipe referencing a missing item. |

All 18 reproduced identically and deterministically on the explicit `reload` test (see Step 2 above), reinforcing that these are genuine, stable mod defects rather than boot-order artifacts.

#### Benign (37) — known, harmless mod complaints

| Count | Pattern | Why benign |
|---|---|---|
| 2 | `JarSelector: Attempted to select a dependency jar for JarJar...` (bundle-api, shield_api) | Standard NeoForge jar-in-jar duplicate-dependency resolution notice; informational. |
| 15 | `Reference map '...' for ...mixins.json could not be read` (openpartiesandclaims x2, accessories x2, clumps x1, ferritecore x9, one with empty refmap on modernfix/lithium interplay) | Message text explicitly says "if this is a development environment you can ignore this message" — this is the standard, extremely common Mixin refmap-not-found notice seen across most modpacks; does not affect mixin application at runtime (refmaps are a remapping optimization, not a requirement in a non-obfuscated/SRG dev-adjacent environment). |
| 2 | `Static binding violation: PRIVATE @Overwrite method ... cannot reduce visibility ... visibility will be upgraded` (modernfix) | ModernFix's own compatibility shim auto-correcting a visibility mismatch; explicitly self-resolving, not a failure. |
| 2 | `Method overwrite conflict for ... skipping method` (lithium vs. modernfix, twice) | Known, intentional interaction between two performance mods where one detects and skips a duplicate optimization; documented behavior of both mods. |
| 1 | `oshi.driver.windows.perfmon.PerfmonDisabled: Invalid registry value type ...` | Windows performance-counter registry quirk in the OSHI system-info library (used for hardware detection); does not affect Minecraft. |
| 1 | `KubeJS: Plugin ...BuiltinKubeJSClientPlugin does not load on server side, skipping` | Expected — a client-only KubeJS plugin correctly declining to load on a dedicated server. |
| 2 | `Assets URL '...' uses unexpected schema` (x2, `.mcassetsroot` for both assets and data) | Common, cosmetic NeoForge/vanilla resource-pack path-format warning; well-known, no functional effect. |
| 5 | `NeoOrigins: [2.0-legacy] power type '...' is deprecated — remap to '...'` | NeoOrigins' own forward-compat shim flagging legacy power types it still fully supports; functions today, just flagged for future migration. |
| 1 | `NeoOrigins: [CompatB] Compatibility summary — pack reload:` | Informational header only. |
| 1 | `ModernFix: Initial datapack load took 3.339 s` | Performance instrumentation, not a problem report. |
| 4 | `SERVER IS RUNNING IN OFFLINE/INSECURE MODE!` and the three related online-mode explanatory lines | Intentional — this is a headless local test server with `online-mode=false` by design. |
| 1 | `ModernFix: Dedicated server took 28.436 seconds to load` | Performance instrumentation, matches our own timing measurement. |

#### Unknown (11) — carried into Phase 4, not dropped

| Count | Pattern | Why unclassified |
|---|---|---|
| 3 | `RuntimeDistCleaner: Attempted to load class net/minecraft/client/Minecraft for invalid dist DEDICATED_SERVER` + `Error loading class: net/minecraft/client/Minecraft` + `@Mixin target net.minecraft.client.Minecraft was not found shield_api.mixins.json:client.MinecraftClientMixin from mod shield_api` | Looks like the common "mod ships a client mixin inside a shared/common mixin config, correctly rejected by the dist cleaner on a dedicated server" pattern, which is usually harmless — but shields are plausibly relevant to the 5e combat layer and this is only an inference, not verified against actual shield behavior in-game. Not confident enough to call benign outright. |
| 1 | `Error loading class: com/alien/common/util/AlienPredicates (ClassNotFoundException)` | Origin mod unclear from the line alone; no context for whether this affects any loaded feature. |
| 2 | `xaero.pac.OpenPartiesAndClaims: The configured primary party system "argonauts_guilds" isn't registered!` / `The configured permission system "prometheus" isn't registered!` | OpenPartiesAndClaims' own config references integrations ("argonauts_guilds", "prometheus") for mods that are not in this pack's mod list. Unclear whether this is a harmless fallback-to-default or a sign the party/claims config was authored against a different mod list and needs updating. |
| 5 | `Entity BlockAttachedEntity: Block-attached entity at invalid position: BlockPos{...}` (5 distinct coordinates, all during spawn-chunk generation) | Not part of the task's pre-registered known-issue set — this is new. Happened only during fresh world generation (all five timestamps fall inside the `Preparing spawn area` window), so it may be a one-off structure-placement artifact of this particular seed/spawn rather than a systemic defect. Needs a decision: reproduce on a second cold start, or treat as generation noise. |

## Files changed

- `docs/inventory/2026-08-20-baseline-boot.md` (this file, new)

## What surprised me

1. **The plan's own Step 3 grep pattern is broken** — `\[(WARN|ERROR)\]` matches zero lines against the real log format (`[thread/LEVEL]`, not `[LEVEL]` alone). Anyone following the plan literally would report "0 warnings, 0 errors" on a log that actually has 66. This needs fixing before Task 28 automates it.
2. **`datapack list` cannot prove the mc5e harness data loaded** — it never names `mc5e`; KubeJS's data folder is folded into the generic `mod_data` pack alongside every other mod. Proof requires running a known function instead.
2b. Boot was much faster than warned (~28s, not "several minutes") — worth knowing for anyone budgeting CI time later, though this may not hold once the world has more to generate.
3. **`reload`'s RCON response fires before the reload work is done** — `"Reloading!"` comes back ~770ms before the log shows the reload actually finished (`Reloaded with no KubeJS errors!`). A later task cannot infer reload success/failure from the RCON response text alone.
4. **Five `Block-attached entity at invalid position` errors appeared** that are not in the task's pre-registered known-issue list, only during fresh world generation. This is new territory for Phase 4 to resolve, not a repeat of anything already catalogued.
5. The three pre-registered known issues (elemental_wizards_rpg's `spell_engine:scroll`, the archers_expansion no-attribute entities, the berserker_rpg missing-item recipe) all reproduced exactly as described, including reproducing identically on an explicit `reload` — good confirmation these are stable, real defects rather than intermittent noise.

## Harness verification (Task 17)

Date: 2026-08-20. Same worktree, same 57-mod pack, a fresh warm start of the
same `run/` server (`node scripts/mc.mjs start` → `start: up (pid 117708)`).
Nothing here changes code; the whole point is to watch the harness's own safety
checks fail on purpose. A check that has never been seen to fail has not been
tested.

Trap #1 guard first — `node scripts/mc.mjs cmd "list"` returned
`There are 0 of a max of 20 players online:` with exit 0, so RCON was genuinely
answering and later empty-looking responses could not be confused with a dead
socket.

### 1. The suite is green, with a real assertion count

```
$ node scripts/mc.mjs test; echo "exit=$?"
--- lint ---
lint: no Puffish categories registered — nothing to check
--- reload ---
Reloading!

--- function mc5e:test/run_all ---
Running function mc5e:test/run_all

mc5e: 5 passed, 0 failed
exit=0
```

**Assertion count: 5 passed, 0 failed — total 5.** Five, not zero, which is the
number that matters: `0 passed, 0 failed` would mean the `#minecraft:load` tag
never fired or `mc5e:test/init` never loaded, and every `assert_eq` would have
been no-opping against undeclared objectives (trap #2).

*Difference from the task brief's predicted output, recorded because the brief
predicted it exactly:* the real output carries two lines the brief's block does
not — the RCON echo `Running function mc5e:test/run_all`, and a blank line after
each RCON response (the response text already ends in a newline and `console.log`
adds another). Purely cosmetic; the counts and the exit code match. Noted only so
nobody later reads the extra lines as a change in behaviour.

### 2. The assertion floor was seen to fail

```
$ node scripts/mc.mjs test --min-assertions 99; echo "exit=$?"
--- lint ---
lint: no Puffish categories registered — nothing to check
--- reload ---
Reloading!

--- function mc5e:test/run_all ---
Running function mc5e:test/run_all

mc5e: 5 passed, 0 failed
mc5e: FAIL — only 5 assertion(s) ran, below the floor of 99 — assertions vanished. An undeclared objective makes assert_eq no-op silently, and a macro line without $(...) stops its whole function loading
exit=1
```

**The floor bites.** A suite reporting `5 passed, 0 failed` — which on its own
reads as an unambiguous pass — was still driven to `exit=1` purely by the
assertion count being below the floor. This is trap #10 (a green suite with a
low assertion total is a failure, not a pass) demonstrated rather than asserted.

The failure reason printed in full is longer than the brief quoted; the brief
quotes it up to `below the floor of 99` and stops. The remainder is the
explanatory tail `evaluate()` always appends. Not a discrepancy in behaviour.

**Extra check, not in the brief.** `--min-assertions` is only useful if a
malformed value cannot silently disable the floor (`total < NaN` is always
false). Verified directly:

```
$ node scripts/mc.mjs test --min-assertions; echo "exit=$?"
mc5e: test failed: mc5e: --min-assertions given with no usable value
exit=1
```

It throws before the reload, rather than defaulting to an unenforceable floor.

### 3. `assert_eq` was seen to detect a real mismatch

`mc5e.harness` is a real declared objective (`kubejs/data/mc5e/function/test/init.mcfunction`
declares `mc5e.test.pass`, `mc5e.test.fail`, `mc5e.harness`, `mc5e.reloads`), so
this exercises the detection path rather than the silent-no-op path:

```
$ node scripts/mc.mjs cmd "scoreboard players get $test mc5e.test.fail"
$test has 0 [mc5e tests failed]

$ node scripts/mc.mjs cmd "scoreboard players set $h mc5e.harness 999"
Set [harness self-test scratch] for $h to 999

$ node scripts/mc.mjs cmd "function mc5e:test/assert_eq {msg:\"deliberate\",holder:\"$h\",obj:\"mc5e.harness\",val:\"1\"}"
Running function mc5e:test/assert_eq

$ node scripts/mc.mjs cmd "scoreboard players get $test mc5e.test.fail"
$test has 1 [mc5e tests failed]
```

The counter was read **before** the provocation as well as after — 0 → 1 — so
the increment is attributable to this mismatch and not to a pre-existing dirty
counter. `assert_eq` detects a genuine 999-vs-1 mismatch and records it.

Re-running the suite reset the counters as designed:

```
$ node scripts/mc.mjs test; echo "exit=$?"
--- lint ---
lint: no Puffish categories registered — nothing to check
--- reload ---
Reloading!

--- function mc5e:test/run_all ---
Running function mc5e:test/run_all

mc5e: 5 passed, 0 failed
exit=0
```

### 4. Server stopped

```
$ node scripts/mc.mjs stop; echo "exit=$?"
stop: stopped
exit=0

$ node scripts/mc.mjs status; echo "status exit=$?"
status: down
status exit=1
```

`stop` was confirmed by a follow-up `status` rather than trusted on its own
output — the same "silence is not success" discipline the rest of this record
follows.

### Verification summary

| Claim | Evidence | Verdict |
|---|---|---|
| Suite green through the Node toolchain | `mc5e: 5 passed, 0 failed`, `exit=0` | Yes |
| Assertion count non-zero | 5 (pass) + 0 (fail) = 5 | Yes |
| The floor was **seen** to fail | `--min-assertions 99` → `exit=1` on an otherwise-green run | Yes |
| A malformed floor value cannot disable the floor | `--min-assertions` with no value → throws, `exit=1` | Yes |
| `assert_eq` was **seen** to detect a real mismatch | `mc5e.test.fail` 0 → 1 on a deliberate 999-vs-1 | Yes |

Every expected outcome in the Task 17 brief was observed. The only differences
from the brief's predicted text are the two cosmetic output lines in §1 and the
truncated failure message in §2, both noted above; no count, exit code, or
behaviour differed.

### Finding: stale `scripts/mc.sh` references remain in docs

`scripts/mc.sh` was deleted in Task 15, but a repo-wide grep (excluding `run/`
and `.git/`) still finds it referenced in four files:

| File | Refs | Status |
|---|---|---|
| `docs/superpowers/plans/2026-08-03-phb-races.md` | 56 | **Stale** — instructs the reader to run a command that no longer exists |
| `docs/superpowers/specs/2026-08-03-phb-races-design.md` | 1 | **Stale** — `mc.sh test` described as the wiring point for a check script |
| `docs/superpowers/plans/2026-08-20-pack-baseline-and-mod-audit.md` | 4 | Intentional — these are the lines describing the deletion itself |
| `docs/superpowers/specs/2026-08-20-pack-baseline-and-mod-audit-design.md` | 1 | Intentional — the rationale for the rewrite |

`CLAUDE.md`, `docs/testing.md` and `docs/NEXT-SESSION.md` are clean; the migration
covered the live docs. The two stale files belong to the parked PHB-races work, so
this is not blocking anything today — but whoever unparks that layer will follow a
plan whose every test command is a `command not found`. Left unfixed here because
Task 17 creates no code and editing another phase's plan is out of its scope;
recorded so it is not rediscovered from scratch.

## Files changed (Task 17)

- `docs/inventory/2026-08-20-baseline-boot.md` (this section appended; no code changed)

## Appendix A — verbatim WARN/ERROR capture (second cold boot, 2026-08-20)

**Read this first: these are not the lines the classification table above was
built from.** Task 16 wrote its raw capture to `/tmp` and never committed it;
`run/logs` is deleted and regenerated on every boot and `run/` is gitignored, so
the original log no longer exists anywhere. This appendix is a **second
observation** — a fresh cold boot of the same unchanged 57-mod pack, captured
verbatim so that Phase 4 (Tasks 28 and 30) has something a diff can actually be
run against. A pattern-group table with counts cannot catch a genuinely new
warning that hides inside an existing category, nor count drift within a
pattern; a verbatim list can.

The classification table above is left exactly as Task 16 wrote it. This
appendix is additive: it reports what the second boot produced and reconciles it
against those numbers.

### How it was captured

```
$ node scripts/mc.mjs status          # status: down (exit 1)
$ rm -rf run/world run/logs           # run/mods and run/libraries untouched
$ node scripts/mc.mjs mods
mods: 56 server-side (0 downloaded, 56 already present), 0 pruned, 1 client-only skipped

$ node scripts/mc.mjs start
start: pid 103964, waiting for RCON (up to 600s)
start: up (pid 103964)
exit=0

$ grep -nE "\[[^]]*/(WARN|ERROR)\]" run/logs/latest.log > <scratchpad>/boot2-warnerr.txt
$ wc -l < <scratchpad>/boot2-warnerr.txt
66
```

The grep pattern is the corrected one (commit `6d8f20a`); the plan's original
`\[(WARN|ERROR)\]` matches zero lines against this log's `[thread/LEVEL]` format
and would have reported a false clean boot. **A count of 0 from this grep must be
read as "the pattern broke", never as "the boot was clean."**

The capture was taken **before any RCON command was issued** other than the
liveness probe `start` performs itself, so every line below belongs to the cold
start. The whole log was 441 lines; the last log line is the RCON probe
disconnecting.

Boot facts for this run, for comparison with the first boot recorded above:

| | First boot (Task 16) | This boot |
|---|---|---|
| Time to RCON | ~28 s | ~24.5 s (`18:19:26.467` launch → `18:19:49.794` RCON listener) |
| `Done (...)` | 5.813 s | 4.588 s |
| ModernFix self-report | 28.436 s | 25.05 s |
| Spawn generation | 2003 ms | 1637 ms |
| WARN/ERROR lines | 66 | 66 |

`run/server.properties` pins `level-seed=mc5e`, so world generation is
deterministic between cold boots — relevant to the block-attached-entity lines
below.

### The 66 lines, verbatim

Line numbers are `grep -n` output from *this* log and are not stable across
boots; neither are the timestamps or the absolute paths. See "Diffing this in
Phase 4" below for the normalisation that has to happen first.

```
64:[20Aug2026 18:19:27.783] [main/WARN] [net.neoforged.jarjar.selection.JarSelector/]: Attempted to select a dependency jar for JarJar which was passed in as source: bundleapi. Using Mod File: C:\Users\kians\Development\minecraft\mc5e\.claude\worktrees\pack-baseline\run\mods\bundle-api-neoforge-1.1.0.jar
65:[20Aug2026 18:19:27.783] [main/WARN] [net.neoforged.jarjar.selection.JarSelector/]: Attempted to select a dependency jar for JarJar which was passed in as source: shield_api. Using Mod File: C:\Users\kians\Development\minecraft\mc5e\.claude\worktrees\pack-baseline\run\mods\shield_api-neoforge-2.2.0.jar
251:[20Aug2026 18:19:29.746] [main/WARN] [mixin/]: Reference map 'openpartiesandclaims.refmap.json' for openpartiesandclaims.mixins.json could not be read. If this is a development environment you can ignore this message
252:[20Aug2026 18:19:29.746] [main/WARN] [mixin/]: Reference map 'openpartiesandclaims.refmap.json' for openpartiesandclaims.create.mixins.json could not be read. If this is a development environment you can ignore this message
255:[20Aug2026 18:19:30.053] [main/WARN] [mixin/]: Reference map '' for accessories-common.mixins.json could not be read. If this is a development environment you can ignore this message
256:[20Aug2026 18:19:30.054] [main/WARN] [mixin/]: Reference map '' for accessories-forge.mixins.json could not be read. If this is a development environment you can ignore this message
262:[20Aug2026 18:19:30.087] [main/WARN] [mixin/]: Reference map 'clumps.refmap.json' for clumps.mixins.json could not be read. If this is a development environment you can ignore this message
263:[20Aug2026 18:19:30.111] [main/WARN] [mixin/]: Reference map '${refmap_target}refmap.json' for ferritecore.predicates.mixin.json could not be read. If this is a development environment you can ignore this message
264:[20Aug2026 18:19:30.112] [main/WARN] [mixin/]: Reference map '${refmap_target}refmap.json' for ferritecore.fastmap.mixin.json could not be read. If this is a development environment you can ignore this message
265:[20Aug2026 18:19:30.112] [main/WARN] [mixin/]: Reference map '${refmap_target}refmap.json' for ferritecore.mrl.mixin.json could not be read. If this is a development environment you can ignore this message
266:[20Aug2026 18:19:30.113] [main/WARN] [mixin/]: Reference map '${refmap_target}refmap.json' for ferritecore.dedupmultipart.mixin.json could not be read. If this is a development environment you can ignore this message
267:[20Aug2026 18:19:30.113] [main/WARN] [mixin/]: Reference map '${refmap_target}refmap.json' for ferritecore.blockstatecache.mixin.json could not be read. If this is a development environment you can ignore this message
268:[20Aug2026 18:19:30.114] [main/WARN] [mixin/]: Reference map '${refmap_target}refmap.json' for ferritecore.dedupbakedquad.mixin.json could not be read. If this is a development environment you can ignore this message
269:[20Aug2026 18:19:30.115] [main/WARN] [mixin/]: Reference map '${refmap_target}refmap.json' for ferritecore.threaddetec.mixin.json could not be read. If this is a development environment you can ignore this message
270:[20Aug2026 18:19:30.115] [main/WARN] [mixin/]: Reference map '${refmap_target}refmap.json' for ferritecore.modelsides.mixin.json could not be read. If this is a development environment you can ignore this message
271:[20Aug2026 18:19:30.116] [main/WARN] [mixin/]: Reference map '${refmap_target}refmap.json' for ferritecore.datacomponents.mixin.json could not be read. If this is a development environment you can ignore this message
272:[20Aug2026 18:19:30.116] [main/WARN] [mixin/]: Reference map '${refmap_target}refmap.json' for ferritecore.accessors.mixin.json could not be read. If this is a development environment you can ignore this message
274:[20Aug2026 18:19:30.989] [main/ERROR] [net.neoforged.fml.common.asm.RuntimeDistCleaner/DISTXFORM]: Attempted to load class net/minecraft/client/Minecraft for invalid dist DEDICATED_SERVER
275:[20Aug2026 18:19:31.014] [main/WARN] [mixin/]: Error loading class: net/minecraft/client/Minecraft (java.lang.RuntimeException: Attempted to load class net/minecraft/client/Minecraft for invalid dist DEDICATED_SERVER)
276:[20Aug2026 18:19:31.015] [main/WARN] [mixin/]: @Mixin target net.minecraft.client.Minecraft was not found shield_api.mixins.json:client.MinecraftClientMixin from mod shield_api
277:[20Aug2026 18:19:31.095] [main/WARN] [mixin/]: Error loading class: com/alien/common/util/AlienPredicates (java.lang.ClassNotFoundException: com.alien.common.util.AlienPredicates)
279:[20Aug2026 18:19:31.602] [main/WARN] [mixin/]: Static binding violation: PRIVATE @Overwrite method decoratedId in modernfix-modernfix.mixins.json:perf.tag_id_caching.TagOrElementLocationMixin from mod modernfix cannot reduce visibiliy of PUBLIC target method, visibility will be upgraded.
280:[20Aug2026 18:19:32.420] [main/WARN] [oshi.driver.windows.perfmon.PerfmonDisabled/]: Invalid registry value type detected for PerfOS counters. Should be REG_DWORD. Ignoring: HKEY_LOCAL_MACHINE\SYSTEM\CurrentControlSet\Services\PerfOS\Performance\Disable Performance Counters.
282:[20Aug2026 18:19:35.014] [main/WARN] [mixin/]: Method overwrite conflict for getTemperature in lithium.mixins.json:world.temperature_cache.BiomeMixin from mod lithium, previously written by org.embeddedt.modernfix.common.mixin.perf.remove_biome_temperature_cache.BiomeMixin. Skipping method.
294:[20Aug2026 18:19:38.963] [modloading-worker-0/WARN] [KubeJS/]: Plugin dev.latvian.mods.kubejs.plugin.builtin.BuiltinKubeJSClientPlugin does not load on server side, skipping
335:[20Aug2026 18:19:41.599] [modloading-sync-worker/ERROR] [net.minecraft.Util/]: Entity archers_expansion:alter_ego has no attributes
336:[20Aug2026 18:19:41.599] [modloading-sync-worker/ERROR] [net.minecraft.Util/]: Entity archers_expansion:spell_polar_bear has no attributes
340:[20Aug2026 18:19:42.150] [main/WARN] [net.minecraft.server.packs.VanillaPackResourcesBuilder/]: Assets URL 'union:/C:/Users/kians/Development/minecraft/mc5e/.claude/worktrees/pack-baseline/run/libraries/net/minecraft/server/1.21.1-20240808.144430/server-1.21.1-20240808.144430-srg.jar%23173!/assets/.mcassetsroot' uses unexpected schema
341:[20Aug2026 18:19:42.150] [main/WARN] [net.minecraft.server.packs.VanillaPackResourcesBuilder/]: Assets URL 'union:/C:/Users/kians/Development/minecraft/mc5e/.claude/worktrees/pack-baseline/run/libraries/net/minecraft/server/1.21.1-20240808.144430/server-1.21.1-20240808.144430-srg.jar%23173!/data/.mcassetsroot' uses unexpected schema
353:[20Aug2026 18:19:43.414] [Worker-Main-3/ERROR] [net.minecraft.world.level.storage.loot.LootDataType/]: Couldn't parse element ResourceKey[minecraft:root / minecraft:loot_table]:elemental_wizards_rpg:spell_scrolls/beginner_wind - Unknown registry key in ResourceKey[minecraft:root / minecraft:item]: spell_engine:scroll; Unknown registry key in ResourceKey[minecraft:root / minecraft:item]: spell_engine:scroll; Unknown registry key in ResourceKey[minecraft:root / minecraft:item]: spell_engine:scroll
354:[20Aug2026 18:19:43.439] [Worker-Main-3/ERROR] [net.minecraft.world.level.storage.loot.LootDataType/]: Couldn't parse element ResourceKey[minecraft:root / minecraft:loot_table]:elemental_wizards_rpg:spell_scrolls/expert_wind - Unknown registry key in ResourceKey[minecraft:root / minecraft:item]: spell_engine:scroll; Unknown registry key in ResourceKey[minecraft:root / minecraft:item]: spell_engine:scroll; Unknown registry key in ResourceKey[minecraft:root / minecraft:item]: spell_engine:scroll
355:[20Aug2026 18:19:43.457] [Worker-Main-3/ERROR] [net.minecraft.world.level.storage.loot.LootDataType/]: Couldn't parse element ResourceKey[minecraft:root / minecraft:loot_table]:elemental_wizards_rpg:spell_scrolls/beginner_earth - Unknown registry key in ResourceKey[minecraft:root / minecraft:item]: spell_engine:scroll; Unknown registry key in ResourceKey[minecraft:root / minecraft:item]: spell_engine:scroll; Unknown registry key in ResourceKey[minecraft:root / minecraft:item]: spell_engine:scroll
356:[20Aug2026 18:19:43.481] [Worker-Main-3/ERROR] [net.minecraft.world.level.storage.loot.LootDataType/]: Couldn't parse element ResourceKey[minecraft:root / minecraft:loot_table]:elemental_wizards_rpg:spell_scrolls/beginner_water - Unknown registry key in ResourceKey[minecraft:root / minecraft:item]: spell_engine:scroll; Unknown registry key in ResourceKey[minecraft:root / minecraft:item]: spell_engine:scroll; Unknown registry key in ResourceKey[minecraft:root / minecraft:item]: spell_engine:scroll
357:[20Aug2026 18:19:43.489] [Worker-Main-3/ERROR] [net.minecraft.world.level.storage.loot.LootDataType/]: Couldn't parse element ResourceKey[minecraft:root / minecraft:loot_table]:elemental_wizards_rpg:spell_scrolls/expert_earth - Unknown registry key in ResourceKey[minecraft:root / minecraft:item]: spell_engine:scroll; Unknown registry key in ResourceKey[minecraft:root / minecraft:item]: spell_engine:scroll; Unknown registry key in ResourceKey[minecraft:root / minecraft:item]: spell_engine:scroll
358:[20Aug2026 18:19:43.506] [Worker-Main-3/ERROR] [net.minecraft.world.level.storage.loot.LootDataType/]: Couldn't parse element ResourceKey[minecraft:root / minecraft:loot_table]:elemental_wizards_rpg:spell_scrolls/expert_water - Unknown registry key in ResourceKey[minecraft:root / minecraft:item]: spell_engine:scroll; Unknown registry key in ResourceKey[minecraft:root / minecraft:item]: spell_engine:scroll; Unknown registry key in ResourceKey[minecraft:root / minecraft:item]: spell_engine:scroll
359:[20Aug2026 18:19:43.539] [Worker-Main-3/WARN] [net.minecraft.server.ReloadableServerRegistries/]: Found loot table element validation problem in {minecraft:loot_table:elemental_wizards_rpg:chests/wind_tower}.pools[0].entries[0]: Unknown loot table called elemental_wizards_rpg:spell_scrolls/expert_wind
360:[20Aug2026 18:19:43.539] [Worker-Main-3/WARN] [net.minecraft.server.ReloadableServerRegistries/]: Found loot table element validation problem in {minecraft:loot_table:elemental_wizards_rpg:chests/water_tower}.pools[0].entries[0]: Unknown loot table called elemental_wizards_rpg:spell_scrolls/expert_water
361:[20Aug2026 18:19:43.539] [Worker-Main-3/WARN] [net.minecraft.server.ReloadableServerRegistries/]: Found loot table element validation problem in {minecraft:loot_table:elemental_wizards_rpg:spell_scrolls/expert}.pools[0].entries[0]: Unknown loot table called elemental_wizards_rpg:spell_scrolls/expert_earth
362:[20Aug2026 18:19:43.539] [Worker-Main-3/WARN] [net.minecraft.server.ReloadableServerRegistries/]: Found loot table element validation problem in {minecraft:loot_table:elemental_wizards_rpg:chests/wind_monolith}.pools[0].entries[0]: Unknown loot table called elemental_wizards_rpg:spell_scrolls/beginner_wind
363:[20Aug2026 18:19:43.539] [Worker-Main-3/WARN] [net.minecraft.server.ReloadableServerRegistries/]: Found loot table element validation problem in {minecraft:loot_table:elemental_wizards_rpg:spell_scrolls/expert}.pools[0].entries[1]: Unknown loot table called elemental_wizards_rpg:spell_scrolls/expert_water
364:[20Aug2026 18:19:43.539] [Worker-Main-3/WARN] [net.minecraft.server.ReloadableServerRegistries/]: Found loot table element validation problem in {minecraft:loot_table:elemental_wizards_rpg:chests/earth_tower}.pools[0].entries[0]: Unknown loot table called elemental_wizards_rpg:spell_scrolls/expert_earth
365:[20Aug2026 18:19:43.539] [Worker-Main-3/WARN] [net.minecraft.server.ReloadableServerRegistries/]: Found loot table element validation problem in {minecraft:loot_table:elemental_wizards_rpg:spell_scrolls/expert}.pools[0].entries[2]: Unknown loot table called elemental_wizards_rpg:spell_scrolls/expert_wind
366:[20Aug2026 18:19:43.539] [Worker-Main-3/WARN] [net.minecraft.server.ReloadableServerRegistries/]: Found loot table element validation problem in {minecraft:loot_table:elemental_wizards_rpg:chests/water_monolith}.pools[0].entries[0]: Unknown loot table called elemental_wizards_rpg:spell_scrolls/beginner_water
367:[20Aug2026 18:19:43.539] [Worker-Main-3/WARN] [net.minecraft.server.ReloadableServerRegistries/]: Found loot table element validation problem in {minecraft:loot_table:elemental_wizards_rpg:chests/earth_monolith}.pools[0].entries[0]: Unknown loot table called elemental_wizards_rpg:spell_scrolls/beginner_earth
368:[20Aug2026 18:19:43.937] [Worker-Main-6/WARN] [mixin/]: Static binding violation: PRIVATE @Overwrite method elementOrTag in modernfix-modernfix.mixins.json:perf.tag_id_caching.TagEntryMixin from mod modernfix cannot reduce visibiliy of PUBLIC target method, visibility will be upgraded.
369:[20Aug2026 18:19:44.451] [main/ERROR] [net.minecraft.world.item.crafting.RecipeManager/]: Parsing error loading recipe berserker_rpg:berserker_spell_book: com.google.gson.JsonParseException: Unknown registry key in ResourceKey[minecraft:root / minecraft:item]: berserker_rpg:berserker_spell_book
372:[20Aug2026 18:19:44.708] [main/WARN] [com.cyberday1.neoorigins.NeoOrigins/]: [2.0-legacy] power type 'neoorigins:natural_regen_modifier' is deprecated — remap to 'neoorigins:action_on_event' (first seen on power 'neoorigins:vampire_slow_regen')
373:[20Aug2026 18:19:44.708] [main/WARN] [com.cyberday1.neoorigins.NeoOrigins/]: [2.0-legacy] power type 'neoorigins:night_vision' is deprecated — remap to 'neoorigins:persistent_effect' (first seen on power 'neoorigins:automaton_night_optics')
374:[20Aug2026 18:19:44.719] [main/WARN] [com.cyberday1.neoorigins.NeoOrigins/]: [2.0-legacy] power type 'neoorigins:damage_in_water' is deprecated — remap to 'neoorigins:condition_passive' (first seen on power 'neoorigins:enderian_water_damage')
375:[20Aug2026 18:19:44.757] [main/WARN] [com.cyberday1.neoorigins.NeoOrigins/]: [2.0-legacy] power type 'neoorigins:food_restriction' is deprecated — remap to 'neoorigins:action_on_event' (first seen on power 'neoorigins:skeleton_diet')
376:[20Aug2026 18:19:44.758] [main/WARN] [com.cyberday1.neoorigins.NeoOrigins/]: [2.0-legacy] power type 'neoorigins:repulse' is deprecated — remap to 'neoorigins:active_ability' (first seen on power 'neoorigins:gravity_mage_repulse')
378:[20Aug2026 18:19:44.803] [main/WARN] [com.cyberday1.neoorigins.NeoOrigins/]: [CompatB] Compatibility summary — pack reload:
388:[20Aug2026 18:19:44.960] [main/WARN] [ModernFix/]: Initial datapack load took 2.765 s
395:[20Aug2026 18:19:45.190] [Server thread/WARN] [net.minecraft.server.dedicated.DedicatedServer/]: **** SERVER IS RUNNING IN OFFLINE/INSECURE MODE!
396:[20Aug2026 18:19:45.190] [Server thread/WARN] [net.minecraft.server.dedicated.DedicatedServer/]: The server will make no attempt to authenticate usernames. Beware.
397:[20Aug2026 18:19:45.190] [Server thread/WARN] [net.minecraft.server.dedicated.DedicatedServer/]: While this makes the game possible to play without internet access, it also opens up the ability for hackers to connect with any username they choose.
398:[20Aug2026 18:19:45.190] [Server thread/WARN] [net.minecraft.server.dedicated.DedicatedServer/]: To change this, set "online-mode" to "true" in the server.properties file.
412:[20Aug2026 18:19:45.950] [Server thread/WARN] [xaero.pac.OpenPartiesAndClaims/]: The configured primary party system "argonauts_guilds" isn't registered!
416:[20Aug2026 18:19:45.950] [Server thread/WARN] [xaero.pac.OpenPartiesAndClaims/]: The configured permission system "prometheus" isn't registered!
419:[20Aug2026 18:19:46.259] [Server thread/WARN] [mixin/]: Method overwrite conflict for removeIf in lithium.mixins.json:collections.chunk_tickets.SortedArraySetMixin from mod lithium, previously written by org.embeddedt.modernfix.common.mixin.bugfix.paper_chunk_patches.SortedArraySetMixin. Skipping method.
425:[20Aug2026 18:19:49.603] [Worker-Main-14/ERROR] [net.minecraft.world.entity.decoration.BlockAttachedEntity/]: Block-attached entity at invalid position: BlockPos{x=-57, y=58, z=17}
426:[20Aug2026 18:19:49.609] [Worker-Main-14/ERROR] [net.minecraft.world.entity.decoration.BlockAttachedEntity/]: Block-attached entity at invalid position: BlockPos{x=-57, y=59, z=17}
427:[20Aug2026 18:19:49.609] [Worker-Main-14/ERROR] [net.minecraft.world.entity.decoration.BlockAttachedEntity/]: Block-attached entity at invalid position: BlockPos{x=-56, y=60, z=17}
428:[20Aug2026 18:19:49.609] [Worker-Main-14/ERROR] [net.minecraft.world.entity.decoration.BlockAttachedEntity/]: Block-attached entity at invalid position: BlockPos{x=-53, y=57, z=18}
429:[20Aug2026 18:19:49.610] [Worker-Main-14/ERROR] [net.minecraft.world.entity.decoration.BlockAttachedEntity/]: Block-attached entity at invalid position: BlockPos{x=-55, y=59, z=17}
439:[20Aug2026 18:19:49.905] [Server thread/WARN] [ModernFix/]: Dedicated server took 25.05 seconds to load
```

### Reconciliation against the first boot's 66 lines

**The count is 66 again, and every pattern group matches its recorded count
exactly.** Group-by-group, counted mechanically against the capture above:

| Class | Pattern | Task 16 count | This boot |
|---|---|---|---|
| real | `Entity archers_expansion:* has no attributes` | 2 | 2 |
| real | `Couldn't parse element ... elemental_wizards_rpg:spell_scrolls/*` | 6 | 6 |
| real | `Found loot table element validation problem in {...}` | 9 | 9 |
| real | `Parsing error loading recipe berserker_rpg:berserker_spell_book` | 1 | 1 |
| benign | `JarSelector: Attempted to select a dependency jar` | 2 | 2 |
| benign | `Reference map '...' could not be read` | 15 | 15 |
| benign | `Static binding violation: PRIVATE @Overwrite` (modernfix) | 2 | 2 |
| benign | `Method overwrite conflict ... Skipping method` (lithium/modernfix) | 2 | 2 |
| benign | `oshi ... PerfmonDisabled: Invalid registry value type` | 1 | 1 |
| benign | `KubeJS: Plugin ...BuiltinKubeJSClientPlugin does not load on server side` | 1 | 1 |
| benign | `Assets URL '...' uses unexpected schema` | 2 | 2 |
| benign | `NeoOrigins [2.0-legacy] power type '...' is deprecated` | 5 | 5 |
| benign | `NeoOrigins [CompatB] Compatibility summary` | 1 | 1 |
| benign | `ModernFix: Initial datapack load took N s` | 1 | 1 |
| benign | `SERVER IS RUNNING IN OFFLINE/INSECURE MODE!` + 3 related | 4 | 4 |
| benign | `ModernFix: Dedicated server took N seconds to load` | 1 | 1 |
| unknown | `RuntimeDistCleaner` / `Error loading class: net/minecraft/client/Minecraft` / `@Mixin target ... shield_api` | 3 | 3 |
| unknown | `Error loading class: com/alien/common/util/AlienPredicates` | 1 | 1 |
| unknown | `OpenPartiesAndClaims: The configured ... isn't registered!` | 2 | 2 |
| unknown | `Block-attached entity at invalid position` | 5 | 5 |
| | **Total** | **66** | **66** |

**18 real / 37 benign / 11 unknown — unchanged.** No line in this capture falls
outside the existing classification, so there is nothing new to classify. That
is a genuine result, not an omission: every one of the 66 lines was matched to a
group before the totals were added up.

Two honest caveats about how strong this agreement really is:

1. **It is agreement at the pattern-group level, not the line level**, because
   the first boot's line-level text was never preserved. Two boots producing 66
   lines in the same 20 groups is good evidence the boot is deterministic, but
   it cannot prove that, say, one of the six `spell_scrolls` element names
   differed. From this appendix onward that ambiguity is gone — the text is on
   disk.
2. **Nothing here is nondeterministic between the two boots.** No line appears
   in one boot and not the other at the group level, and no group's count
   drifted. If a future boot loses or gains a line, the correct reading is "this
   line is nondeterministic," and it should be recorded as such rather than
   silently absorbed into a total.

#### One correction to the first boot's sub-breakdown (counts unaffected)

The benign `Reference map` row's parenthetical reads
"openpartiesandclaims x2, accessories x2, clumps x1, ferritecore x9, one with
empty refmap on modernfix/lithium interplay". The actual split in this capture is
**openpartiesandclaims x2, accessories x2, clumps x1, ferritecore x10** — the two
empty-string refmaps (`Reference map ''`) are the two *accessories* configs, not a
modernfix/lithium artifact, and ferritecore contributes ten, not nine. The group
total of 15 is correct either way, which is why the table above is left alone.

#### `Block-attached entity at invalid position` — coordinates now recorded

Task 16 flagged these five as new and unknown, and wondered whether they were a
one-off artifact of the spawn seed. Two things are now known:

- `level-seed=mc5e` is pinned in `run/server.properties`, so spawn generation is
  deterministic across cold boots. These five are not random noise; a third cold
  boot on this seed should reproduce them exactly.
- The coordinates are `(-57,58,17)`, `(-57,59,17)`, `(-56,60,17)`,
  `(-53,57,18)`, `(-55,59,17)` — clustered within a few blocks, all inside the
  `Preparing spawn area` window. Task 16 did not record its coordinates, so
  these cannot be compared against the first boot; they can be compared against
  every boot after this one.

They stay classified **unknown**. Reproducibility tells us they are stable, not
that they are harmless — the root cause (which mod places a block-attached
entity at a position it then rejects) is still unidentified, and per the brief an
unknown is carried into Phase 4 rather than dropped.

The other six unknowns are carried forward unchanged, with the same reasons Task
16 gave: the three shield_api/dist-cleaner lines (plausibly the standard
client-mixin-on-a-dedicated-server pattern, but shields matter to the 5e combat
layer and this was never verified in game), `AlienPredicates` (origin mod still
unidentified), and the two OpenPartiesAndClaims lines (its config names
`argonauts_guilds` and `prometheus`, integrations for mods not in this pack).

### Diffing this in Phase 4

A line-for-line `diff` of a ~70-mod boot against the block above will produce
false positives unless the capture is normalised first. Four things vary between
runs of an *identical* pack:

1. **`grep -n` line numbers** — shift whenever anything above them changes.
2. **Timestamps** — every line carries one.
3. **Absolute paths** — the JarSelector and `Assets URL` lines embed the full
   checkout path, so they differ on any other machine or worktree.
4. **ModernFix's two timing numbers** — `Initial datapack load took 2.765 s` and
   `Dedicated server took 25.05 seconds to load` are wall-clock measurements and
   will differ on every single boot. They are the only two lines here whose text
   is expected to change while meaning nothing.

A normalising capture that survives all four:

```
grep -E "\[[^]]*/(WARN|ERROR)\]" run/logs/latest.log \
  | sed -E 's/^\[[^]]*\] //' \
  | sed -E 's%(^|[^A-Za-z])[A-Za-z]:[\\/][^ ]*[\\/]run[\\/]%\1<RUN>/%g' \
  | sed -E 's/[0-9]+\.[0-9]+ (s|seconds)/<TIME>/g' \
  | sort
```

`sort` is deliberate: thread scheduling reorders lines that share a millisecond
(the nine loot-table validation warnings all land on `18:19:43.539`), so ordering
is not a signal and a positional diff would flag it as one.

## Files changed (Appendix A)

- `docs/inventory/2026-08-20-baseline-boot.md` (this appendix appended; no code
  changed, no earlier section edited)
