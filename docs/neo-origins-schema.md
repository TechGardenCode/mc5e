# Neo Origins content-pack schema — reference notes

Moved here from `config/originpacks/mc5e/pack.mcmeta` per the Reusability
finding in the final whole-branch review: these notes were genuinely good
and source-verified, but no author of race #2 would think to open a race's
`pack.mcmeta` to find them. Confirmed at Task 10 (Dwarf) by inspecting
`neoorigins-2.2.21+1.21.1.jar` — read this before authoring the next 8 races.

## Pack discovery

NeoOrigins scans `config/originpacks/<any-name>/` (NOT `run/config/originpacks/`
directly — that IS the repo-relative path; `config/` sits at the pack/instance
root) via a `RepositorySource` (`com.cyberday1.neoorigins.compat.OriginsPackFinder`)
that treats each subfolder as an ordinary resource/data pack: it needs its own
`pack.mcmeta` and a `data/<namespace>/` tree beneath it. It is registered for
BOTH `PackType.SERVER_DATA` and `CLIENT_RESOURCES`, so `assets/<namespace>/`
also works here if a race ever needs client lang/textures. `/reload`
hot-reloads it like any datapack — no restart.

## Origin file

`data/<namespace>/origins/origins/<id>.json` — this is where the vanilla-Origins-mod
`data/<namespace>/origins/<id>.json` path gained an extra `origins/` segment to
sit alongside sibling `powers/` and `origin_layers/` folders. Required fields
(per every built-in origin):

- **name, description** — `Component`: EITHER a plain JSON string (ALWAYS
  treated as a translation key via `Component.translatable()`, confirmed via
  `ComponentCodecHelper.class = Codec.STRING.xmap(Component::translatable, ...)
  .withAlternative(full ComponentSerialization.CODEC)`) — OR a full component
  object e.g. `{"text": "Dwarf"}`, which mc5e uses to skip authoring lang files.
- **icon** — an item id string, e.g. `minecraft:iron_pickaxe`.
- **impact** — enum: `none | low | medium | high` (picker-screen risk/flavor label).
- **order** — int; sort key among origins in the same layer. Built-ins use
  1-105; pick something clearly above that range (200+) for mc5e races to
  avoid collisions.
- **powers** — array of power ids (namespaced) granted by this origin.
- **upgrades** — every built-in origin includes this even when empty (`[]`);
  include it too.
- **tier_powers** (optional) — evolution-tier `{tier,add,remove}` overlays;
  20 of 78 built-ins omit it entirely, confirming it's optional. Not used by
  mc5e races (no kill-count evolution system in 5e).

## Power files

`data/<namespace>/origins/powers/<id>.json`, `{"type": "neoorigins:<power_type>", ...}`.
Full type enum + per-type field schema lives in
`data/neoorigins/schema/power.schema.json` inside the jar (119 documented
types as of 2.2.21) — consult it directly rather than guessing from examples.

Types used by `mc5e:dwarf`, all confirmed against that schema:

- **`neoorigins:night_vision`** — flag-only, no fields beyond type.
  `{"type": "neoorigins:night_vision"}`. Hidden/ambient permanent night
  vision; this is what the mod's own built-in dwarf origin (`dwarf_darkvision.json`)
  uses verbatim.
- **`neoorigins:effect_immunity`** — `{"type":..., "effects": ["minecraft:poison"], "inverted": false}`.
  Cancels application of the listed vanilla mob effects entirely. This is the
  correct home for Dwarven Resilience: vanilla has NO `poison_resistance`
  effect (an earlier mcfunction sketch, `effect give @s minecraft:poison_resistance ...`,
  does not exist and would silently no-op or error at load — do not use it).
  `effect_immunity` is strictly stronger than 5e's "advantage on saves vs
  poison + resistance to poison damage" (full immunity to the status vs. a
  50% chance to shrug + half damage) — a deliberate and documented
  simplification given vanilla has no damage-type resistance hook independent
  of the poison effect itself. Recorded in the divergence register,
  `docs/superpowers/specs/2026-08-02-mc5e-foundation-design.md` §11.
- **`neoorigins:attribute_modifier`** — `{"type":..., "attribute": "minecraft:generic.movement_speed", "amount": -0.16667, "operation": "add_multiplied_base"}`.
  IMPORTANT: 1.21.1 keeps the `generic.` attribute-id prefix (dropped in
  1.21.2 — see `kubejs/.../ac/recalc.mcfunction`'s own comment on this). The
  mod's own `dwarf_sturdy_legs.json` uses the bare `minecraft:movement_speed`
  form, which is stale/wrong for 1.21.1 — don't copy it; the schema's own
  field doc for `attribute` documents the `generic.` form as the canonical
  example. `amount = 25ft/30ft - 1 = -1/6` (5e-exact; an earlier task brief
  said "~10%", which is imprecise — the real 5e ratio is 25/30 = -16.67%,
  used here instead).
- **`neoorigins:action_on_event`** — `{"type":..., "event": "gained", "entity_action": {"type": "neoorigins:execute_command", "command": "function mc5e:race/dwarf/apply"}}`.
  Bridges Origins -> the datapack. `chosen` was the wrong event and was
  verified DEAD against a real player — traced in bytecode to
  `com.cyberday1.neoorigins.network.NeoOriginsNetwork`'s `handleChooseOrigin`
  (the GUI packet handler), which is the ONLY call site that dispatches
  `Event.CHOSEN`. `/neoorigins set` (`OriginCommand.executeSet`) never
  references CHOSEN/dispatch/EventPowerIndex at all — it calls
  `ActiveOriginService.applyOriginPowers` directly, which is the shared
  application path BOTH the GUI and the command route through. That method
  diffs old-vs-new active powers and, for each power newly turning active,
  calls `PowerType.onGranted` + posts `PowerGrantedEvent` + dispatches
  `Event.GAINED` (mirror on the revoke side: `Event.LOST`). **`gained` is
  therefore the event that reliably fires on origin assignment via BOTH
  paths** — verified live end-to-end via RCON against a real connected
  player: `con 12->14, con_mod 1->2, race unset->1`, on a genuine
  human->dwarf transition through `/neoorigins set`.

  `GAINED` is NOT provably pick-once — re-picking the same origin, or
  cycling away and back, both re-fire it (also verified live). The datapack
  side (`kubejs/.../race/dwarf/apply.mcfunction`) therefore guards itself
  with its own idempotency flag rather than trusting Origins to call it
  exactly once. Both the GUI picker path and `/neoorigins set` are
  independently confirmed live to route through the same `applyOriginPowers`
  call.

## Revocation contract (mandatory reading before authoring race #2)

`GAINED` has no "origin changed" counterpart that fires once for "whatever
you just left" — Neo Origins only notifies via each power's own GAINED/LOST
as it individually activates/deactivates. This means picking Dwarf then
switching to ANY other origin (another mc5e race, or an unrelated built-in
one) leaves the +2 CON and the race state stranded forever unless Dwarf's
own power reacts to losing itself — nothing else on the server will ever
clean it up. Confirmed in `ActiveOriginService.class` bytecode: the diff
between old and newly active powers fires `PowerType.onRevoked` +
`PowerRevokedEvent` + `Event.LOST` for every power transitioning
active->inactive, via the exact same shared `applyOriginPowers` call both
the GUI and `/neoorigins set` route through — so LOST is exactly as reliable
as GAINED, no new verification needed for the dispatch mechanism itself,
only for each race's own revert logic.

**The pattern, mandatory per race:** pair every ability-score-mutating
gained power with a lost power + `revoke.mcfunction` that is the EXACT
mirror image:

```
apply.mcfunction:  execute if score @s mc5e.race.<name> matches 1 run return 0
                   ...apply the bonus..., then set mc5e.race.<name> 1 and mc5e.race N
revoke.mcfunction: execute unless score @s mc5e.race.<name> matches 1 run return 0
                   ...undo the exact same bonus..., then set mc5e.race.<name> 0
                   (and clear the shared mc5e.race enum ONLY if it still
                    reads this race's id — see the composition note below)
```

See `kubejs/data/mc5e/function/race/dwarf/apply.mcfunction` +
`revoke.mcfunction` for the reference pair, and `dwarf_ability_scores.json`
(gained) + `dwarf_ability_scores_lost.json` (lost) for the paired powers. A
missing or wrong revoke fails SILENTLY (no error, no log line, no test
failure unless one is written for it) — it just leaves stats wrong forever.
Always write the revoke in the same commit as the apply.

**Composition note (Important 4, final review):** keying the guard on the
shared `mc5e.race` enum, rather than a flag owned by this race alone, does
not compose once a second race exists — `applyOriginPowers` diffs powers
per-race independently with no ordering guarantee between two different
races' GAINED/LOST events. If a second race's GAINED fires before this
race's LOST, the shared enum already points at the new race by the time
this race's revoke guard runs, and an enum-keyed guard reads "not this race"
and silently no-ops, stranding the bonus. Fixed by keying the
idempotency/revocation guard on a per-race flag (`mc5e.race.<name>`) that
nothing else can stomp, and only clearing the shared enum in revoke if it
still points at this race. See `race/dwarf/apply.mcfunction` +
`revoke.mcfunction` for the implementation and
`test/suite/race.mcfunction` for a regression test that simulates the
out-of-order case directly.

A structurally cleaner alternative (point-buy writes a base score, racial
bonuses are a derived layer recomputed from `mc5e.race` on every
`derive_mods` call, so switching race is just "set `mc5e.race` and
recompute" with no per-race revert math to keep in sync) was considered and
explicitly deferred at Task 10 — it still needs a LOST hook per race to know
WHEN to recompute, and it touches `core/derive_mods` and `creation/`, which
were other tasks' already-reviewed surface at the time. Revisit if
hand-authoring symmetric gained/lost pairs gets error-prone in practice.

## Origin-layer fold-in

To add an origin to the existing origin-selection screen WITHOUT overriding
the 51-entry built-in list, do NOT edit
`data/neoorigins/origins/origin_layers/origin.json` (a full-file
vanilla-style override would nuke every other origin). Instead drop a small
file at `data/<namespace>/origins/origin_layers/origin.json` containing just
`{"origins": ["<namespace>:<id>"]}`. `LayerDataManager.class`
(`mergeForeignSamePathLayers`/`mergeOrigins`) folds any foreign-namespace
layer file whose PATH matches a canonical layer's path (here: `origin`,
matching `neoorigins:origin`) into that canonical layer, additively (origins
appended + deduped) — "replace" is ignored for foreign packs, so there is no
way to accidentally clobber the other 51 origins from a content pack. The
small fold-in file is merged as raw JSON before the `OriginLayer` codec
parses the combined object, so it does NOT need name/order/enabled/etc. —
only `origins` is required.

## Correction log

The original task-10 brief's mcfunction sketch put darkvision/poison-resistance/
speed directly in the datapack via `effect give`/`attribute ... base set`.
That violates the Origins-owns-continuous-traits /
datapack-owns-ability-scores boundary AND used a nonexistent effect id. All
three moved into Origins powers; the datapack function only touches
`mc5e.race`/`mc5e.race.dwarf` and `mc5e.con`.

## Known mod quirk (verified live, not a bug in this pack)

Every origin file at the mandatory native path
`data/<namespace>/origins/origins/<id>.json` also gets swept by NeoOrigins'
legacy apace100-Origins-mod compat scanner
(`OriginDataManager`/`OriginsFormatDetector`), because that scanner's
skip-list only excludes `powers/`, `origin_layers/`, `mob_origins/` — not
`origins/` itself — and any structurally origin-shaped JSON
(name/description/icon/impact/powers) trivially passes its format heuristic.
Confirmed live: the single `dwarf.json` produced BOTH `mc5e:dwarf` (correct,
native) AND a phantom `mc5e:origins/dwarf` (compat artifact) in
`/neoorigins list` — the built-in `neoorigins:` namespace is exempt
(namespace check in the scanner), third-party namespaces are not. Harmless
here: the phantom is never folded into any layer (the reload log's "Folded
foreign layer mc5e:origin (1 origins)" confirms exactly one, real origin,
was added to the picker) so it is unreachable and unselectable — but expect
one extra `mc5e:origins/<id>` line per race in `/neoorigins list` and in the
"Loaded N origins" reload count. No known workaround from the content-pack
side; flag upstream if it ever needs actually fixing.
