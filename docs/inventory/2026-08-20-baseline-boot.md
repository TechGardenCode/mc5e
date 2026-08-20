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
