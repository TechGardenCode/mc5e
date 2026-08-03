# mc5e — PHB Races Design

**Date:** 2026-08-03
**Status:** Approved design, pre-implementation
**Builds on:** [`2026-08-02-mc5e-foundation-design.md`](2026-08-02-mc5e-foundation-design.md) §5.2
**Reference:** [`docs/neo-origins-schema.md`](../../neo-origins-schema.md)

---

## 1. What this covers

All nine PHB races with their subraces, replacing the single Dwarf origin the
foundation shipped. Nine races, nineteen heritage entries, and the two small
pieces of the resolution layer they need: saving-throw proficiency and
saving-throw advantage.

Chosen as the next plan because it is the only unblocked work that also
exercises the project's largest open risk. Revocation — undoing a race's
bonuses when a player switches — keys on logic that cannot fail with one race
in the pack and provably can with two. There is no cheaper way to prove the
foundation's fix than to add a second race.

**Not in scope:** classes, XP, rest, spells. Class trees are deliberately
deferred — nothing in the pack awards a class level today, roughly thirty class
resources across twelve classes depend on a rest cycle that does not exist, and
half the classes need a spell list that does not exist either.

---

## 2. Structure — two screens

Character creation presents two Origins layers.

| Layer | Order | Contents |
|---|---|---|
| `mc5e:race` | 1 | 9 PHB races |
| `mc5e:heritage` | 2 | 19 entries — 9 subraces + 10 draconic ancestries |

Every heritage entry carries a condition naming its parent race, so the second
screen only ever shows what the first screen allows. An Elf sees High Elf, Wood
Elf and Drow. A Dwarf sees Hill and Mountain. A Dragonborn sees ten dragon
types. Human, Half-Elf, Half-Orc and Tiefling have no subraces, so their
heritage resolves through the layer's `defaultOrigin` to a no-op entry and the
second screen never appears for them.

### Why two layers and not one flat list

An earlier draft proposed one flat list of fourteen entries — "Hill Dwarf",
"Mountain Dwarf", "High Elf" — on the assumption that Origins layers are
independent and a subrace layer would offer Mountain Dwarf to an Elf. Inspecting
`neoorigins-2.2.21+1.21.1.jar` disproved that. `OriginLayer` holds
`List<ConditionedOrigin>`, each entry carrying an optional `OriginCondition`
(`{type, layer, origin|origins, inverted}`, composable with and/or), and
`getAvailableOriginIds(Map<layer, chosen>)` filters a layer's entries by earlier
picks. The picker is natively a wizard; the flat list was solving a problem the
mod does not have.

The same mechanism absorbs Dragonborn's ten draconic ancestries without needing
a third layer or a datapack follow-up prompt, so all nineteen sub-choices live
in one layer and each player sees between zero and ten of them.

### Removing the mod's own content

Neo Origins ships two layers of its own, both disabled here.

- **`neoorigins:origin`** — 55 built-in origins including Merling, Elytrian,
  Sword Immortal, Qi Cultivator and six elemental mages. Most fail the setting
  filter outright, and it contains a `neoorigins:dwarf` that would sit in the
  picker next to ours.
- **`neoorigins:class`** — 20 more, including `class_paladin`, `class_rogue`,
  `class_cleric` and `class_warrior`. These collide directly with the Puffish
  class trees; a player would pick Paladin twice, in two systems, with two
  different sets of features.

The first implementation task checks whether the mod exposes a config switch for
this before falling back to overriding its data files from `kubejs/data/`. Rung
order: use the mod's own off switch if it has one.

---

## 3. Trait ownership

Unchanged from the foundation's boundary, restated because it decides where
every trait below lands.

**Origins powers own anything continuously active** — darkvision, movement
speed, damage resistance, effect immunity, breath weapons, death prevention,
stealth modifiers.

**The datapack owns ability scores and anything that talks to the resolution
layer** — the six ability objectives, the eighteen skill proficiencies,
saving-throw proficiency and advantage. Origins reaches the datapack through
`action_on_event` with event `gained` / `lost`, calling
`mc5e:race/<id>/apply` and `revoke`.

`gained` is the correct event and `chosen` is not; that was established live
during the foundation and is recorded in `docs/neo-origins-schema.md`.

**New capability worth recording:** the condition DSL includes
`neoorigins:scoreboard`, so powers can read our objectives directly. That is a
cleaner interop path than the command bridge for conditional traits, and it is
absent from the existing schema notes.

---

## 4. Race and heritage content

Cut and deferred traits are marked; §10 and §11 hold the full lists with
rationale.

### Dwarf — +2 CON, speed 25, darkvision 60

Dwarven Resilience (poison immunity — see §10). Deferred: Dwarven Combat
Training (OQ-10), tool proficiency (OQ-11). Cut: Stonecunning.

| Heritage | Traits |
|---|---|
| Hill Dwarf | +1 WIS · Dwarven Toughness (+1 max HP per level) |
| Mountain Dwarf | +2 STR · *deferred:* Dwarven Armor Training (OQ-10) |

### Elf — +2 DEX, darkvision 60

Keen Senses (Perception proficiency), Fey Ancestry (advantage vs charm, immune
to magical sleep). Deferred: Trance.

| Heritage | Traits |
|---|---|
| High Elf | +1 INT · *deferred:* cantrip, weapon training (OQ-10) · *cut:* extra language |
| Wood Elf | +1 WIS · Fleet of Foot (speed 35) · Mask of the Wild · *deferred:* weapon training (OQ-10) |
| Drow | +1 CHA · Superior Darkvision (120) · Sunlight Sensitivity · *deferred:* Drow Magic, weapon training (OQ-10) |

### Halfling — +2 DEX, speed 25, Small

Lucky (reroll a natural 1 — calls into the existing d20 layer), Brave
(advantage vs frightened). Cut: Halfling Nimbleness.

| Heritage | Traits |
|---|---|
| Lightfoot | +1 CHA · Naturally Stealthy |
| Stout | +1 CON · Stout Resilience (poison immunity — see §10) |

### Human — +1 to all six

No heritage. Variant Human deferred; it needs feats, which do not exist.

### Dragonborn — +2 STR, +1 CHA

Breath Weapon and Damage Resistance, both determined by heritage.

| Heritage | Damage | Breath |
|---|---|---|
| Black · Copper | acid | line |
| Blue · Bronze | lightning | line |
| Brass | fire | line |
| Gold · Red | fire | cone |
| Green | poison | cone |
| Silver · White | cold | cone |

### Gnome — +2 INT, speed 25, darkvision 60, Small

Gnome Cunning (advantage on INT, WIS and CHA saves against magic).

| Heritage | Traits |
|---|---|
| Forest Gnome | +1 DEX · *deferred:* Natural Illusionist · *cut:* Speak with Small Beasts |
| Rock Gnome | +1 CON · *deferred:* Tinker (OQ-11) · *cut:* Artificer's Lore |

### Half-Elf — +2 CHA, darkvision 60

Fey Ancestry. Deferred: the floating +1 to two abilities, and Skill Versatility.
No heritage.

### Half-Orc — +2 STR, +1 CON, darkvision 60

Menacing (Intimidation proficiency), Relentless Endurance, Savage Attacks. No
heritage.

### Tiefling — +1 INT, +2 CHA, darkvision 60

Hellish Resistance (fire). Deferred: Infernal Legacy. No heritage.

### Power types used

All confirmed against `data/neoorigins/schema/power.schema.json` in the jar,
which documents 150 types.

| Trait shape | Power type |
|---|---|
| Darkvision | `night_vision` |
| Superior Darkvision | `enhanced_vision` |
| Movement speed | `attribute_modifier` |
| Poison immunity | `effect_immunity` |
| Fire / acid / cold / lightning / poison resistance | `modify_damage` |
| Breath weapon | `active_aoe_effect` (cone) · `active_bolt` (line) |
| Relentless Endurance | `prevent_death` with `set_health: 1` and `cooldown_ticks` |
| Sunlight Sensitivity | `conditional` gated on `exposed_to_sun` |
| Naturally Stealthy · Mask of the Wild | `sneaky` / `stealth` |
| Small size | `size_scaling` — cosmetic only pending OQ-10, see §11 |
| Ability scores, skill and save proficiency, save advantage | `action_on_event` → datapack |

**Open:** Savage Attacks adds a weapon damage die on a critical hit. Critical
Strike is in the mod stack and owns crits. Whether the extra die is expressible
through it, through `action_on_hit`, or not at all, is resolved during
implementation; if not expressible it moves to §10.

---

## 5. Revocation

The largest correctness risk in this plan and the reason it was chosen.

When a player switches race, nothing on the server undoes the old race's ability
bonuses. Neo Origins fires each power's own `lost` event as it deactivates and
provides no "you left this origin" hook, so each race must clean up after
itself. A missing or wrong revoke produces **no error, no log line, and no test
failure** — it silently leaves stats wrong forever.

**The rule, per race and per heritage:** every power that mutates an ability
score is paired with a `lost` power and a `revoke` function that is the exact
mirror of `apply`. Both are written in the same commit. The pattern is
established in `kubejs/data/mc5e/function/race/dwarf/`.

Guards key on a **per-origin flag**, never on the shared enum. Two races'
gained/lost events have no ordering guarantee between them, so a guard reading
the shared enum can find it already pointing at the new race and silently
no-op. The shared enum is cleared during revoke only if it still names the
departing origin.

### New: stale heritage

Two layers introduce a case the foundation did not have. `getAvailableOriginIds`
filters the **picker**; nothing observed re-validates a **stored** choice. An
Elf who switches to Dwarf may keep High Elf's heritage and its powers.

Implementation must establish which of these holds and handle it: the race's
own revoke clears heritage state, or a heritage's condition failing deactivates
its powers automatically. This is on the verification gate.

### Objective names

The 16-character cap constrains naming here. Per-origin flags use short codes —
`mc5e.r.dragon` rather than `mc5e.r.dragonborn`, which is 17. Full list:

- Current state: `mc5e.race`, `mc5e.heritage`
- Race flags: `mc5e.r.<code>` — dwarf, elf, halfling, human, dragon, gnome, halfelf, halforc, tiefling
- Heritage flags: `mc5e.h.<code>` — hill, mountain, high, wood, drow, light, stout, forest, rock, and ten dragon colours

---

## 6. Saving throws

Four races need advantage on saves against specific things — Fey Ancestry
(charm) on Elf and Half-Elf, Brave (frightened) on Halfling, Gnome Cunning
(magic) on Gnome. Without this, four of nine races lose their signature
defensive trait, so the primitive is in scope.

**Advantage** arrives as three category flags that `check/save` reads at
resolve time: `mc5e.adv.charm`, `mc5e.adv.fear`, `mc5e.adv.magic`. Races set
flags; they do not each invent a mechanism. Callers pass a category alongside
the ability and DC.

There is deliberately **no poison flag**. The two poison traits — Dwarven
Resilience and Stout Resilience — resolve to full `effect_immunity` per §10, and
immunity supersedes advantage on the save. A poison category with no user would
be speculative.

**Proficiency** adds the six missing objectives, one per ability —
`mc5e.sp.str` through `mc5e.sp.cha` — matching the eighteen that already exist
for skills. Races do not grant these; classes will. They are added here because
the same `check/save` change touches both, and because the foundation shipped
eighteen skill proficiencies and zero save proficiencies.

The hot path stays inside the §7 performance budget: one `/random`, two
scoreboard reads, one comparison.

---

## 7. Screen appearance

The origin picker's default look is a parchment-and-scroll style that reads as
visibly non-vanilla. Inspecting the jar found a JSON-driven theme system that
fixes this without Java.

Themes load from `assets/<namespace>/ui_themes/<id>.json`. `UITheme` exposes
`panel_background`, `overlay_color`, `name_color`, `description_color`,
`power_name_color`, `power_description_color`, `header_color`, `border_color`,
`muted_color`, `accent_color`, **`font`**, `inset_left/top/right/bottom`,
`texture_width`, `texture_height`, `flat` and `panel_color`. Two themes ship:
`parchment` (default) and `classic`, the latter documented in the mod's own
config as "dark panels, light text, vanilla font."

The active theme is declared by datapack and can be overridden per client via
`ui.theme_override`, whose own description states it overrides "the
datapack-declared active theme." So the pack sets the theme for every player and
individuals can still opt out.

**Decision: ship our own theme file, not the built-in `classic` toggle.** Day
one it is styled to disappear — vanilla font, standard dark translucent panel,
vanilla-looking button art replacing the scroll graphics, which sit at fixed
resource paths a pack can override. Its asset paths point into `mc5e:` from the
start, so growing into a distinct pack identity later means editing values and
swapping images in files we already own, with no restructuring.

**Ceiling, stated honestly:** layout is hardcoded in `OriginSelectionScreen` —
list position, description panel, button placement. Colour, art and font are
themeable; arrangement is not. Buttons are custom-drawn (`ParchmentButton`,
`ScrollButtonRenderer`) rather than vanilla widgets, so retexturing approaches
the vanilla look without literally being it. The achievable target is "looks
like it belongs in Minecraft," not "is a vanilla screen."

A fully custom screen would mean Java. owo-lib is already in the stack and is a
real UI toolkit, but building on it costs a client-side mod to maintain, moves
character creation from Layer 2 to Layer 1, needs rewriting for 26.x, and adds
exactly the kind of seam that produced one of the foundation's four human-found
bugs. Rejected for a theme file and two images.

**Open:** the folder name `ui_themes` is confirmed and datapack declaration is
confirmed to exist, but the exact declaration file path is not yet pinned down.
First task resolves it.

---

## 8. Verification

Everything load-bearing here is a mod boundary the automated suite structurally
cannot reach: conditioned layer filtering, stale heritage, `prevent_death`,
`modify_damage`, breath weapons, theme and asset delivery to a real client, and
revocation across fourteen origins.

### Human gate — one session, after a vertical slice

Build **Hill Dwarf, Mountain Dwarf, High Elf, Wood Elf and Drow** first. Two
races, five heritage entries, both layers. That is the smallest set that
exercises every way this can break:

1. Does the heritage screen filter to the chosen race?
2. Does switching heritage inside one race revoke cleanly?
3. Does switching race revoke cleanly?
4. Does switching race leave a stale heritage?
5. Does the theme apply, and do the assets reach the client?

If it holds, the remaining races are authored against a proven pattern with no
further gate until the end.

The pack must also be confirmed to still boot with the mod's 75 built-in origins
disabled — that is a data-loading change, not a content one.

### Automated

Two additions.

**Suite cases** simulating out-of-order gained/lost at the scoreboard level, and
the stale-heritage case, extending `test/suite/race.mcfunction`. Objectives must
be declared before any red step or `assert_eq` silently no-ops and reports a
false green; the cumulative assertion total is the integrity check.

**`scripts/check_origins.py`**, modelled on the existing
`check_puffish_tree.py` and wired into CI and `mc.sh test` the same way,
asserting:

- every origin listed by a layer exists as a file
- every heritage condition names a real race in a real layer
- every power a layer's origins reference exists
- **every ability-mutating `gained` power has a matching `lost` power, and every
  `apply` function has a matching `revoke`**

The last check is the cheapest available guard against this plan's silent
failure mode. It is the reason the script exists.

---

## 9. Sequence

1. Disable the mod's built-in origin and class layers; confirm boot.
2. Pin down the theme declaration path; ship the vanilla-styled `mc5e` theme.
3. Add save-advantage flags and the six save-proficiency objectives to
   `check/save`, with suite coverage.
4. Split the existing Dwarf into the two-layer shape: Dwarf race + Hill and
   Mountain heritages.
5. Add Elf with High, Wood and Drow.
6. `scripts/check_origins.py` plus suite cases for switching and stale heritage.
7. **Human verification gate.**
8. Remaining seven races and their heritages.
9. Divergence register rows and `docs/deferred-traits.md`.

---

## 10. Divergence register additions

For `2026-08-02-mc5e-foundation-design.md` §11. These are permanent departures,
not deferrals.

| 5e rule | mc5e | Why |
|---|---|---|
| Languages (every race) | Cut | No language system exists and none is planned; nothing in Minecraft gates content on language |
| Stonecunning; Artificer's Lore | Cut | Both are History checks *about a specific subject*, and the subject of a check is not detectable at resolve time. Unaffected by OQ-11, whose gating acts on crafting rather than on checks |
| Halfling Nimbleness (move through larger creatures' space) | Cut | No creature-space concept in Minecraft movement |
| Dwarven Resilience: advantage on poison saves + poison damage resistance | Full poison immunity | *Extends the existing foundation row to also cover Stout Halfling's Stout Resilience, which is the identical trait.* `effect_immunity` remains the closest native mechanism; strictly stronger than RAW |

---

## 11. Deferred traits

New file `docs/deferred-traits.md`. These are blocked, not decided against, and
each names what unblocks it. The two lists are kept separate so a later reader
does not mistake "waiting" for "rejected."

| Trait | Race | Waiting on |
|---|---|---|
| Trance | Elf | Rest cycle plan |
| Cantrip | High Elf | 5e spell list as Spell Engine JSON |
| Drow Magic (dancing lights, faerie fire, darkness) | Drow | Same |
| Natural Illusionist (minor illusion) | Forest Gnome | Same |
| Infernal Legacy (thaumaturgy, hellish rebuke, darkness) | Tiefling | Same |
| Floating +1 to two abilities | Half-Elf | A way to ask the player which two — no picker mechanism, deliberately not built |
| Skill Versatility (two skills of choice) | Half-Elf | Same |
| Variant Human | Human | Feats |
| Dwarven Combat Training; Elf, Wood Elf and Drow Weapon Training | Dwarf, all Elves | **OQ-10** — whether a mod can gate weapon and armour use |
| Dwarven Armor Training | Mountain Dwarf | **OQ-10** |
| Small size as a mechanical restriction | Halfling, Gnome | **OQ-10** — 5e's effect of Small is a heavy-weapon restriction, so it needs the same gating. `size_scaling` ships as cosmetic in the meantime |
| Dwarven tool proficiency | Dwarf | **OQ-11** — whether skill proficiency gates crafting |
| Tinker | Rock Gnome | **OQ-11** |
| Speak with Small Beasts | Forest Gnome | **OQ-13** — whether the pack has a beast layer. Cut for want of a dialogue system, but a beast layer may give it a non-dialogue home |

---

## 12. Risks

| Risk | Severity | Mitigation |
|---|---|---|
| Stale heritage after a race switch strands powers and stats | **High** | Explicit gate item; `check_origins.py` cannot catch it, only live play can |
| A missing revoke fails completely silently | **High** | Paired apply/revoke written in one commit; lint asserts the pairing; suite simulates out-of-order events |
| Disabling 75 built-in origins breaks data loading or another mod's assumption | Medium | Boot check as its own task before any race is authored; prefer a mod config switch over a data override |
| All layer-filtering behaviour is derived from bytecode, not observed | Medium | The vertical slice exists specifically to prove it before thirteen more origins depend on it |
| Theme declaration path unconfirmed | Low | First task; the built-in `classic_picker_style` toggle is a working fallback |
| Savage Attacks may not be expressible | Low | Resolved during implementation; falls through to §10 if not |

---

## 13. Open questions touched

None resolved, none blocking. **OQ-1 (death and resurrection) does not block**
this plan — Half-Orc's Relentless Endurance is implementable through
`prevent_death` independently of whatever death model is eventually chosen.

**Four questions were raised while writing this spec** and are recorded in
`docs/open-questions.md`. All four are post-MVP and none changes the design
above; they exist so that eight traits sit in §11 as *deferred* rather than
being wrongly recorded as permanent cuts.

| ID | Question | Effect here |
|---|---|---|
| OQ-10 | Can a mod gate weapon, armour and item use? | Moves five weapon/armour training traits and mechanical Small size out of §10 into §11 |
| OQ-11 | Should skill proficiency gate crafting and enchanting? | Moves Dwarven tool proficiency and Tinker out of §10 into §11 |
| OQ-12 | Tool material tiers and the durability model | No race trait depends on it; recorded because it would reshape equipment progression that races' equipment traits would then sit inside |
| OQ-13 | Beasts, pets and animal companions | Moves Speak with Small Beasts out of §10 into §11 |
