# mc5e — Foundation Design

**Date:** 2026-08-02
**Status:** Approved design, pre-implementation
**Research basis:** `docs/research/2026-08-02-mod-landscape.md`

---

## 1. Vision

A Minecraft modpack implementing Dungeons & Dragons 5th Edition as faithfully as the engine allows. Medieval high fantasy in the register of Baldur's Gate 3 and Solasta: pick a race, pick a class, gain levels, get the features that class actually gets, and delve dungeons where the build you chose changes how you solve the problem.

**Fidelity principle:** stay as close to 5e as Minecraft permits. Where the engine makes a rule unworkable, diverge deliberately and record the divergence in §11 — never silently.

---

## 2. Platform

| Decision | Value |
|---|---|
| Mod loader | NeoForge |
| Minecraft version | **1.21.1, pinned** |
| Target scale | 50+ concurrent players |
| Party size | 2–5 for core gameplay loops |

### Why 1.21.1 and not newer

Minecraft moved to calendar versioning after 1.21.11; the current release is **26.2** (2026-06-16). Verified against the Modrinth API on 2026-08-02: on 26.x there is **no race mod, no spell mod, and no tactical combat mod**. The modded RPG ecosystem has settled on 1.21.1 as a de-facto LTS and is still actively shipping there in 2026.

Building on 26.x today would not be a modpack; it would be a from-scratch Java project.

### Migration posture

We will move to 26.x eventually. To make that cheap, **5e logic lives in datapacks, scoreboards, and KubeJS — never in mod-specific config** wherever a choice exists. Layers 2–3 (below) must survive a platform jump with only Layer 1 re-sourced.

---

## 3. Architecture — the layer model

```
Layer 3  CONTENT      class tables · spell JSON · race traits · loot tiers    ← ours, portable
Layer 2  5e RULES     ability scores · d20 · rests · XP decay · skills        ← ours, portable
─────────────────────────────────────────────────────────────────────────────
Layer 1  MOD STACK    Spell Engine · Puffish · Neo Origins · Better Combat …  ← vendored, replaceable
Layer 0  PLATFORM     NeoForge · MC 1.21.1                                    ← pinned
```

**Layers 2–3 are the project.** Layer 1 exists to supply capability we refuse to write: spell VFX and projectiles, weapon swing arcs, dungeon generation, loot affixes.

**Standing rule:** when a Layer 1 mod's own rules conflict with 5e, override in Layer 2. Never fork a mod.

**Build discipline:** before writing anything in Layer 2, verify no mod in the stack already implements it. This rule has already removed spell slots, crit probability, CR scaling, and the short-rest safety check from the build list.

---

## 4. Server and party model

Core gameplay loops are designed for **2–5 human players** cooperating with complementary classes. Classes may be specialised and weak alone — that is the point of a party.

The pack must nonetheless run on **50+ player servers** and be performant at that scale. Consequences:

- **No companion/hireling NPCs.** Entity load at scale, and the only viable mod ships firearm-wielding companions, violating the setting constraint regardless.
- **Per-player dungeon loot** (Lootr), so a populated server does not present permanently looted dungeons.
- **No world-clock coupling** in the rest system — 50 players must rest independently.

**Deferred, explicitly:** guild, city, and affiliation mechanics, and any party-size cap. Do not architect around these yet, but avoid decisions that foreclose them.

---

## 5. Character model

### 5.1 Ability scores

Six scores — STR, DEX, CON, INT, WIS, CHA — held as scoreboard objectives, with six derived modifier objectives.

**Creation: point buy.** 27 points, RAW escalating costs (8–15). Chosen over rolling because on a 50-player server a lucky roll is a permanent, visible power gap, and reroll-scumming would need policing.

Scores drive vanilla attributes rather than sitting beside them:

| Score | Drives |
|---|---|
| STR | Attack damage, Athletics |
| DEX | AC contribution, ranged damage, Stealth / Acrobatics |
| CON | Max health (`hit die + CON mod` per level) |
| INT / WIS / CHA | Spell save DC, spell attack, mental skills |

### 5.2 Races

**Neo Origins.** Race chosen at first spawn. Nine PHB races authored as origins.

Selected over Origins (NeoForge) — the research's original recommendation — on verified evidence: version 2.2.21 vs 0.3 (*"still under construction"*), 93 vs 19 builds on 1.21.1, loads existing Origins content packs from `/config/originpacks/`, supports `/reload` hot-reload without a server restart, and **ships 1.21.1, 26.1 and 26.2 builds in parallel** — so the race layer migrates for free.

| 5e trait | Implementation |
|---|---|
| Darkvision | Night vision power |
| Dwarven Resilience | Poison immunity — **stronger than RAW, see §11** |
| Elf Trance | Long rest completes faster |
| Halfling Lucky | Reroll a natural 1 — calls into Layer 2's d20 |
| Race speed | Movement attribute |

Halfling Lucky is the deliberate proof that races and the resolution layer interoperate rather than sitting in silos.

*Fallback if Neo Origins fails:* races become a second Puffish tree granted one point at creation. Same traits, less elegant.

### 5.3 Classes

**Pufferfish's Skills**, one tree per class. Target is the full PHB — 12 classes with subclasses — sequenced to be playable before complete.

Puffish is point-spend; 5e is fixed-progression. Resolved by making each tree a **spine with branches**:

- **Spine — auto-granted.** Leveling awards exactly the points the next tier costs, so core features unlock on schedule with no player decision (Extra Attack at 5, Sneak Attack scaling, Rage count).
- **Branches — real choice.** Only where 5e offers one: subclass (Cleric domain at 1, Wizard school at 2, Fighter archetype at 3), ASI-or-feat at 4/8/12/16/19, fighting style, prepared spells.

Node rewards fire Puffish's `command` reward type, calling Layer 2 datapack functions. "Action Surge at level 2" is a JSON entry, not Java.

**RPG Series and More RPG Classes mods are content, not structure.** They supply spells, abilities, armour and weapons already themed to the right archetypes. We cherry-pick their abilities as tree rewards and ignore their own progression.

**Multiclassing: deferred past v1.** Permitted by 5e, but it multiplies the balance surface substantially.

---

## 6. Progression

### 6.1 Character level

Character level 1–20 comes **only from overcoming challenges**, never from crafting or gathering — matching 5e, where you level by adventuring.

Every XP-granting event carries a **challenge value (CV)**, a CR-equivalent. One formula governs all sources:

```
award = base(CV) × clamp(1 − (playerLevel − CV) / K, 0, 1)      K ≈ 8
```

`base(CV)` is **5e's own XP-by-CR table** (CR ½ = 100 XP, CR 1 = 200, CR 24 = 62,000), so the underlying economy is RAW. The decay multiplier is the only Minecraft-specific addition, and `K` is the single tuning knob. Non-combat actions are assigned a CV by judgement, not by the table, since 5e does not award XP for crafting at all.

| Source | CV | Contributes until ~ |
|---|---|---|
| Smelting, breeding, fishing | 0 | level 2 |
| Killing a zombie | ½ | level 3 |
| Mining diamond, first structure discovery | 1–2 | level 4 |
| Clearing a dungeon room | sum of contents | scales |
| Killing a dragon | 24 | never decays |

**This is the anti-cheese system, and it is deliberately a single curve with one tuning knob.** Mob farms remain useful for materials but stop being a levelling path on their own. No allowlist to maintain as players discover new things to grind; no hard walls to resent.

**Vanilla XP orbs are untouched** and remain enchanting currency. Character XP is computed alongside, per event, as a CV-weighted view of the same events.

**No tier gates.** The decay curve is expected to be sufficient; gates can be added later against real server data rather than speculation.

### 6.2 Skills and proficiencies

The 18 5e skills as scoreboard objectives, advanced by deeds — sneaking raises Stealth, casting raises Arcana, smelting raises Smithing, fishing raises Survival. Each skill decays on the same pattern, so grinding one plateaus.

This is where non-combat play is rewarded, which is why non-combat sources are excluded from character level entirely. That exclusion removes a whole class of exploits by construction.

---

## 7. Combat and resolution

**Combat stays real-time Minecraft action combat.** 5e lives in the character sheet. This is the foundational divergence and everything else follows from it.

**AC becomes damage reduction**, mapped onto Minecraft's armour attribute: `AC = 10 + DEX mod + armour`. Hits always land; AC decides how much they hurt. Cost: no whiff. Benefit: we never intercept every swing in the game — the research's single highest-effort item, eliminated by design.

**The d20 appears in exactly three places:**

| Where | How |
|---|---|
| Saving throws | `d20 + save mod vs DC` — success halves or negates. Spell Engine cast → KubeJS hook → roll → apply |
| Critical hits | Delegated to **Critical Strike** |
| Skill checks | Lockpicking, traps, foraging, NPC interaction |

Minecraft has had `/random value 1..20` natively since 1.20.2, so a real d20 needs no mod.

**Encounter variance** via **Mob Dice Attributes**: mobs roll their stats on spawn, with the formula constructed so the average roll equals the vanilla value. Monsters rolling HP is authentically 5e and introduces no global power shift.

### Performance budget (hard requirement at 50+ players)

- **Nothing recomputes per tick.** Ability modifiers derive once on score change — level-up or equipment swap, both rare.
- **Resolve-time hot path is fixed cost:** one `/random`, one or two scoreboard reads, one comparison. No joins, no multi-source lookups, no entity scans.
- **Checks fire on discrete actions only** — a lockpick, a save against a spell hit — never continuously.
- **In-combat probability is delegated** to Spell Engine's chance-based execution and Critical Strike, both already optimised.

**Rule:** if a check needs more than two cached reads, it gets precomputed instead.

---

## 8. Spellcasting

**Spell Engine**, and only Spell Engine, in v1.

Spell Engine is a hard dependency of every RPG Series class mod, so it is effectively mandatory. Spells are JSON, meaning the 5e spell list is authored content that survives migration.

**Spell slots are cut.** Casting uses Spell Engine's native cost system: exhaust, items/runes, cooldowns, durability, and status-effect consumption, with batching.

Rationale — 5e's slots assume a paced adventuring day of six to eight encounters; Minecraft is continuous action combat with no such structure. Forcing slots would fight both the engine and the mod. This also deletes the KubeJS cast-veto hook, which had been the single largest technical risk in the design.

Three Spell Engine features land on 5e concepts for free:

| Feature | Serves |
|---|---|
| Items/runes as cost | Material components (Runes is already a required dependency) |
| Channeled cast mode | Concentration |
| Chance-based execution | Probability layer, native, zero cost to us |
| Cooldowns | Pacing suited to continuous combat |

**Iron's Spells is excluded from v1.** No bridge exists between it and Spell Engine, so including it would mean two visible magic systems on two resource models. It can be added later at near-zero cost; removing it after players have learned it would be painful.

---

## 9. Rest cycle

Deliberately decoupled from the world clock so 50 players rest independently and nobody's night is skipped.

**Short rest** — near a lit campfire, no hostiles nearby, **5 seconds**. Restores short-rest resources: Action Surge, Ki, spend hit dice to heal. Kept at 5s because a minute of idling is unacceptable friction in an action game.

**Long rest** — once per Minecraft day, resetting at sunrise. Three routes:

1. Sleep in your **home** (qualifying criteria TBD — see §14)
2. **Pay for a room at a village inn** — gives settlements a real economic function at server scale
3. **Bedroll + consumable**, with a 10–20 second sleep animation

Restores all spell cooldowns and consumed runes, full HP, and half hit dice.

**Village Taverns** supplies the inn structures. **You May Rest Now** already implements the "no hostiles can path to you" safety check.

---

## 10. Mod stack

All versions verified on 2026-08-02. Loader NeoForge, MC 1.21.1.

> **Verification must be dual-platform.** An initial Modrinth-only sweep produced two systematic errors: download counts were undercounted by up to 6× (Skill Tree reads 192k on Modrinth, 1.2M on CurseForge; Spell Engine 5.5M vs 19.3M), and **an entire tier of Spell Engine partner mods is CurseForge-exclusive and absent from Modrinth**. Any future mod evaluation must check both platforms, and must confirm the *loader* explicitly — several partner mods ship 1.21.1 for Fabric only.

### Core engine
| Mod | Role |
|---|---|
| Pufferfish's Skills | Class trees, level-gated features — the authoring engine |
| Neo Origins | Race system |
| Spell Engine | Spellcasting framework (JSON-defined spells) |
| Spell Power Attributes · Runes · Accessories · Forgified Fabric API | Spell Engine hard dependencies |
| KubeJS | Glue for anything datapacks cannot express |

### Class content

All are Spell Engine add-ons, harvested for abilities rather than progression. Three distinct families exist:

| Family | Mods | Status |
|---|---|---|
| **RPG Series** | Wizards · Paladins & Priests · Archers · Rogues & Warriors · Jewelry · Relics · Arsenal · Armory | ✅ NeoForge 1.21.1 |
| **More RPG Classes** | Elemental Wizards · Archers Expansion · Berserker · Witcher · Forcemaster (+ More RPG Library) | ✅ NeoForge 1.21.1 |
| **RPG Series Plus** | Mercenaries and Artificers | ⚠️ Candidate — see caveat |

**Mercenaries and Artificers** is verified NeoForge 1.21.1 (updated 2026-07-24) and Artificer is a genuine 5e class, but its own description promises "weapons and gadgets." **It must be inspected for firearms before inclusion** — the setting constraint is absolute.

**Unavailable, do not plan around:**
- **Oathsworn Paladins** — 1.21.1 but **Fabric only**
- **Death Knights** — 1.20.1 Fabric/Quilt only, despite 6.6M downloads
- **RPG Minibosses: Forsaken Adventurers** — unverified, page returned 404

**Skill Tree (RPG Series)** by daedelus_dev deserves separate mention. It is a fixed tree, so it is not our authoring engine — but it **depends on Pufferfish's Skills** and drives RPG Series class content through it. That is precisely the architecture in §5.3, already shipped and working at 1.2M downloads. **Study it as a reference implementation before authoring our own trees.**

### Combat
| Mod | Role |
|---|---|
| Better Combat | Weapon-specific swings, reach, sweep |
| Combat Roll | Dodge roll on a resource |
| Critical Strike | Chance-based crits, melee and ranged |
| Mob Dice Attributes | Dice-rolled mob stats on spawn |

Better Combat and Combat Roll share an author with Spell Engine and the RPG Series — **first-party compatibility across the combat and magic layers**, and Better Combat already has 26.x builds.

**Epic Fight is excluded.** Documented incompatibility with Better Combat, flagged as the research's primary compatibility hazard, heavier at scale, and no 26.x path.

### Items, loot, world
| Mod | Role |
|---|---|
| Apotheosis · Apothic Attributes · AttributeFix | Affixes, rarity tiers, attribute framework — **requires tuning, see below** |
| **Accessories** | Attunement slots |
| Simply Swords · Epic Knights | Medieval weapon and armour breadth |
| Jewelry · Relics · Arsenal · Armory | Wondrous items — the crafted and class-facing half |
| **Artifacts** | Wondrous items — the *found* half: passive worn trinkets recovered from dungeon chests |
| Lootr | Per-player dungeon loot |
| Village Taverns · Gazebos · Structory | Settlements and ambience |
| Dungeon Difficulty | Location-based CR scaling with matching rewards |
| Open Parties and Claims | Party layer |
| FTB Quests | Campaign delivery |
| RPG Tweaks (Durability · Enchant Limiter · Hunger) | Balance levers |

**Accessories, not Curios.** Spell Engine's declared hard dependency is Accessories; Curios is not in its dependency graph. Running both would mean two competing accessory systems, so Curios is dropped. *Tradeoff noted:* Curios has 26.x builds and Accessories does not, so this is a known migration debt on the attunement layer.

**Apotheosis must be tuned before inclusion.** Its default affix pools are balanced for a loot-driven ARPG, not for 5e, and will comfortably out-scale class features if left alone — a rare affixed sword can trivialise content a level-appropriate party should struggle with. Requirements:

- Affix tiers are remapped onto 5e magic-item rarity (common / uncommon / rare / very rare / legendary), with the top tiers gated behind attunement.
- Affix magnitudes are capped so gear enhances a build rather than replacing it. The measuring stick: **a well-built character with mediocre gear should beat a poorly-built character with excellent gear.**
- Affixes conflicting with the setting or the resolution layer are removed outright.

If tuning proves more work than authoring loot directly, Apotheosis is a candidate for cutting. It is a convenience, not a pillar.

### World and encounter content — **deferred**

Dungeon and boss selection is **explicitly postponed**. The intended direction is higher fantasy — dragons and mythic creatures rather than generic dungeon crawling — with **IceAndFire Community Edition** as the leading candidate.

Verified 2026-08-02, and the distinction matters: **the original Ice and Fire caps at 1.20.1** and is unusable here. **IceAndFire Community Edition** (`iceandfire-ce`) is the maintained fork — 1.7M downloads, 33 builds on 1.21.1 NeoForge, updated 2026-07-18. Any planning against "Ice and Fire" must target the CE fork.

Also stranded on 1.20.1 and therefore unavailable: **Alex's Mobs** and **Alex's Caves**. This is the clearest cost the 1.21.1 pin imposes.

Available on 1.21.1 NeoForge for this direction: Mowzie's Mobs, Mutant Monsters, L_Ender's Cataclysm, Deeper and Darker.

Previously listed and now **removed pending this decision**: When Dungeons Arise, Dungeon Crawl, L_Ender's Cataclysm as a committed pick.

**Excluded on setting grounds:** anything with electricity, RF/FE energy, oil, chemistry-as-industry, firearms, computers, or space. Create is permitted by the setting but excluded from v1 — it serves nothing in the core loop.

### Performance and stability — included from day one

Added at the foundation rather than retrofitted, because a 50+ player server with heavy worldgen degrades in ways that are hard to unpick later. All verified NeoForge 1.21.1 on 2026-08-02.

**Server-side core**

| Mod | Role | 26.x |
|---|---|---|
| FerriteCore | Memory usage optimisation | ✅ |
| Lithium | Game-logic optimisation | ✅ |
| ModernFix | All-in-one performance, memory, and bug fixes | ✅ |
| ServerCore | Server-tick optimisation | ✅ |
| Let Me Despawn | Mob despawn tuning — prevents persistent-entity accumulation | ✅ |
| **Clumps** | Merges XP orbs into single entities | ✅ |
| Packet Fixer | Packet, NBT, and timeout fixes | ✅ |
| Chunky | Chunk pre-generation | ✅ |
| Noisium | Worldgen performance | ❌ |
| Spark | Profiler — required for tuning §7's performance budget | ✅ |

**Clumps is not optional here.** Our progression design is XP-event-heavy across 50 players, and loose XP orbs are one of the classic ways a populated server dies. Chunky matters for the same reason: pre-generating terrain moves worldgen cost off the live server, which is the single biggest source of stalls when many players explore at once.

**Worldgen and structure compatibility** — this is the answer to structures colliding:

| Mod | Role |
|---|---|
| **Cristel Lib** | Datapack-level structure spacing and separation config — the actual fix for structures generating on top of each other |
| **TerraBlender** | Biome injection compatibility; prevents biome mods fighting over generation |
| YUNG's API | Required only if YUNG's structure mods are adopted |

Structure collision is mostly a *configuration* problem, not a mod problem — vanilla structure sets carry spacing, separation, and terrain-adaptation fields. Cristel Lib exposes those to datapacks, so collisions get tuned rather than coded around. This becomes load-bearing once the world content decision above is settled and multiple structure mods land in the same world.

**Client-side (recommended, not required)**

Sodium *or* Embeddium — **never both**, they conflict. Sodium now supports NeoForge and is far more widely used; Embeddium is the NeoForge-native fork with historically better mod compatibility. Decide during integration testing, not now.

Alongside whichever is chosen: Entity Culling, ImmediatelyFast, More Culling, BadOptimizations, Dynamic FPS.

**Stranded, do not plan around:** Memory Leak Fix and ThreadTweak have no NeoForge 1.21.1 build.

---

## 11. Divergence register

Deliberate departures from 5e, with rationale. Nothing here is accidental.

| 5e rule | mc5e | Why |
|---|---|---|
| Attack roll vs AC, attacks can miss | AC is damage reduction; hits always land | Real-time combat cannot carry whiff rolls without intercepting every swing |
| Spell slots per level | Spell Engine costs — cooldowns, runes, exhaust | Slots assume a 6–8 encounter day; Minecraft has no such structure |
| Turn-based initiative | None | Fights the entire engine; no realistic path |
| XP by CR from a fixed table | CV-weighted with level-relative decay | Minecraft kill throughput is ~1000× a tabletop session |
| Long rest = 8 hours | Once per MC day, three routes, resets at sunrise | World clock cannot be coupled to 50 independent players |
| Short rest = 1 hour | 5 seconds at a campfire | Idle time is unacceptable friction in action combat |
| Levelling from any XP source | Challenges only; crafting feeds skills | Matches 5e intent and removes exploit surface by construction |
| Dwarven Resilience: advantage on saves vs poison + resistance to poison damage | Full immunity to the poison status effect (`neoorigins:effect_immunity`) | Vanilla has no damage-type-resistance hook independent of the poison status effect itself, and Origins content packs have no "advantage on a saving throw type" primitive either — `effect_immunity` is the closest native mechanism. Strictly stronger than RAW (immunity vs. a 50% shrug + half damage); flagged here rather than left as a silent upgrade. Found during final review (config/originpacks/mc5e/data/mc5e/origins/powers/dwarf_resilience.json); already explained in that pack's own pack.mcmeta, moved here per this section's own rule. |
| Wondrous items are chosen by the DM from the DMG tables, and the strongest ones cost an attunement slot | Artifacts' fixed, mod-authored set of worn trinkets, found in dungeon chests, worn in slots it registers through Accessories | Admitted **2026-08-20** during the Phase 3 mod audit. Artifacts was already in `mods/` with no §10 requirement behind it and nothing in the pack declaring it as a dependency — an orphan, which §8.1 of the pack-baseline design says is cut unless it earns a spec change. It earns one: §10 covered wondrous items only from the crafted/class-facing side (Jewelry · Relics · Arsenal · Armory), and nothing supplied the *found* side — treasure that makes opening a chest matter, which is most of what the 5e wondrous-item tables are for. The first divergence is settled: the item list is the mod author's rather than the DMG's. The second is **open, and this admission rests on it**. Artifacts registers its slots through Accessories — the mod §10 designates as the attunement layer — so whether a worn artifact consumes an attunement slot is a function of Accessories slot-group configuration and is **unverified**. It cannot be verified yet: the 5e attunement layer is not built, so there is no budget to test against. The admission assumes artifacts sit *outside* attunement, adding power on top of an attuned build rather than competing with it, and the "small and passive, tune it later" judgment below is only sound under that assumption. **Follow-up, owned by whoever implements attunement:** determine which side of the budget these slots fall on, and if they fall inside it, revisit both this row and the §10 admission. Accepted for now because the set is small and passive; if it out-scales class features it is a tuning target, not a pillar. The alternative — authoring an equivalent loot layer by hand — is §12 work nobody has budgeted. |

---

## 12. Custom work — what Layer 2 actually owns

After auditing the stack, the genuinely custom list is short:

1. **Six ability scores + point-buy creation UI.** Nothing implements this.
2. **d20 saving throws and skill checks.** Nothing implements this; `/random` makes it cheap.
3. **CV-weighted XP with level-relative decay.** ExperienceLib is block-focused and does not fit.
4. **Rest → resource restoration wiring.** Anchors exist (Village Taverns, You May Rest Now); the recovery logic does not.
5. **The 18 skill proficiencies** fed by deeds.
6. **Class feature tables as Puffish JSON.** High volume, low technical risk — this is the bulk of the project.

---

## 13. Risks

| Risk | Severity | Mitigation |
|---|---|---|
| Class feature authoring is a very large content job | High | Sequence for playability before completeness; harvest RPG Series abilities rather than authoring from zero |
| **Apotheosis out-scaling class features** | **Medium** | Tuning requirements in §10 — rarity remap, magnitude caps, affix removal. Cuttable if tuning exceeds the value it adds |
| 1.21.1 is a 2024 base; migration debt accrues | Medium | Layers 2–3 built portable by rule; Neo Origins and Better Combat already ship 26.x. Known exception: Accessories has no 26.x build |
| Structure collision once world content is chosen | Medium | Cristel Lib for spacing/separation config; resolve when §10's deferred decision lands |
| Neo Origins is a third-party reimplementation | Low | Mature (2.2.21), hot-reload, loads standard Origins packs; Puffish fallback documented |
| Attribute-mod stacking collisions | Medium | AttributeFix included; validate Apothic + Pufferfish + Spell Power together early |
| Performance at 50+ players | Medium | Hard budget in §7; no per-tick computation; Spark for measurement |

---

## 14. Open questions

Tracked separately in **[`docs/open-questions.md`](../../open-questions.md)**, where each entry carries enough context to be read on its own.

| ID | Question | Status |
|---|---|---|
| OQ-1 | Death and resurrection | 🔴 blocks other work |
| OQ-2 | World and creature content | 🔴 blocks other work |
| OQ-3 | Encounter CR budgeting | 🟡 needed before v1 |
| OQ-4 | Home qualification for long rest | 🟡 needed before v1 |
| OQ-5 | Inn pricing | 🟡 needed before v1 |
| OQ-6 | Campaign content | 🟢 can ship without |
| OQ-7 | Apotheosis: include or cut | 🟢 can ship without |
| OQ-8 | Mercenaries and Artificers: firearms check | 🟢 can ship without |
| OQ-9 | Sodium or Embeddium | 🟢 can ship without |
| OQ-10 | Equipment restriction — weapon/armour/item proficiency | 🟢 can ship without |
| OQ-11 | Skill proficiency gating crafting and enchanting | 🟢 can ship without |
| OQ-12 | Tool material tiers and the durability model | 🟢 can ship without |
| OQ-13 | Beasts, pets and animal companions | 🟢 can ship without |

**OQ-1 and OQ-2 are the two that gate real work.** OQ-2 additionally blocks OQ-3 and structure-collision configuration.

OQ-10 to OQ-13 were raised during the PHB races design (2026-08-03) and are all post-MVP. **Two of them should be resolved before the class plans rather than after**, because a 5e class is thinner without them: OQ-10, since weapon and armour proficiency defines most classes, and OQ-13, which is the whole of Beast Master Ranger and much of Druid, Wizard and Paladin. OQ-12's durability half must be decided jointly with OQ-1, since durability-on-death would form part of the death penalty.

**OQ-13 does not reopen the companion-NPC rejection in §15** — that covers humanoid hirelings. It does inherit that decision's entity-load concern, which any beast design must answer at 50+ players.

---

## 15. Out of scope for v1

HUD and UI polish · minimaps · inventory QoL · cosmetics and shaders · multiclassing · companion NPCs · guild/city/affiliation systems · Create · turn-based combat.
