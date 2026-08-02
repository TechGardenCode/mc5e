# mc5e — Minecraft Mod Landscape for D&D 5e

**Research date:** 2026-08-02
**Method:** All loader/version claims below were verified live against the Modrinth API (`api.modrinth.com/v2`) on 2026-08-02, or against the linked CurseForge/GitHub page. Where a claim could not be verified it is marked **unverified**.

> ### ⚠️ Superseded in four places
>
> A follow-up audit on the same day corrected this report. **[The design spec](../superpowers/specs/2026-08-02-mc5e-foundation-design.md) is authoritative where they disagree.**
>
> 1. **Race system — recommendation reversed.** This report recommends Origins (NeoForge). **Neo Origins** is strictly better: v2.2.21 vs v0.3 (*"still under construction"*), 93 vs 19 builds on 1.21.1, loads standard Origins content packs, supports hot-reload, and ships 1.21.1 / 26.1 / 26.2 in parallel. Most of the platform risk in §4 and §17.7 evaporates.
> 2. **RPG Series undercounted.** §2 lists 7 mods; there are **14 on 1.21.1 NeoForge**, plus a separate *More RPG Classes* family (Berserker, Witcher, Forcemaster). Critically, **Better Combat and Combat Roll share an author with Spell Engine and the RPG Series** — the combat and magic layers are first-party compatible, which §14 does not reflect.
> 3. **CR scaling is not stranded.** §16.8 calls difficulty scaling stranded on 1.18/1.20. **Dungeon Difficulty** is 1.21.1 NeoForge, same author as the stack.
> 4. **Spell Engine's cost model is richer than described.** §6 characterises it as mana/cooldowns. Its actual cost system is exhaust, items/runes, cooldowns, durability, and status-effect consumption, plus chance-based execution and channeled casts. This retires gap §16.2 (spell slots) entirely — the design delegates to it rather than building slots.

---

## 0. Read this first: Minecraft version numbering changed

Minecraft abandoned the `1.x` scheme. Java Edition now uses **`year.drop.hotfix`**.

| Release | Date |
|---|---|
| 1.21.11 | last of the old scheme |
| 26.1 | 2026-03-24 |
| 26.1.1 | 2026-04-01 |
| 26.1.2 | 2026-04-09 |
| **26.2** | **2026-06-16 (latest release)** |
| 26.3 | in snapshot, expected Q3 2026 |

Sources: [Minecraft Wiki — Java Edition version history](https://minecraft.wiki/w/Java_Edition_version_history), [minecraft.net — new version numbering system](https://www.minecraft.net/en-us/article/minecraft-new-version-numbering-system)

**This matters more than any single mod choice.** The README says "1.21+, newer is fine." Taken literally that now permits 26.2. Taken literally it would also destroy this project. See §1.

---

## 1. Executive summary

### The single biggest decision: **target NeoForge 1.21.1, not the newest version**

I built an availability matrix over 50 candidate mods. The result is unambiguous:

| Layer | Exists on NeoForge **1.21.1** | Exists on NeoForge **26.x** |
|---|---|---|
| Race system (Origins NeoForge) | ✅ | ❌ |
| Spellcasting (Iron's, Ars Nouveau, Spell Engine, Goety) | ✅ (all four) | ❌ (none) |
| Class content (RPG Series: Wizards, Paladins & Priests, Archers, Rogues & Warriors) | ✅ | ❌ |
| Tactical combat (Epic Fight) | ✅ | ❌ |
| Skill trees (Puffish Skills) | ✅ | ✅ |
| Loot/affixes (Apotheosis) | ✅ | ✅ |
| Dungeons (When Dungeons Arise, Cataclysm) | ✅ | ❌ |
| Scripting (KubeJS, CraftTweaker) | ✅ | KubeJS only |

1.21.1 has become the de-facto LTS of the modded RPG ecosystem. Every mod that would carry a 5e pillar is pinned there and **still actively updated in 2026** — Spell Engine shipped a 1.21.1 NeoForge build on 2026-08-02, Paladins & Priests on 2026-08-02, Wizards on 2026-08-01, Iron's Spells on 2026-07-04. This is not abandonware; it is a stable platform the RPG authors chose to stay on.

Going to 26.x today means building 5e with **no race mod, no spell mod, and no tactical combat mod**. That is not a modpack, it is a from-scratch Java project.

**Recommendation: NeoForge 1.21.1. Revise the README constraint from "1.21+, newer is fine" to "1.21.1, pinned."**

### The 10-mod backbone

| # | Mod | 5e pillar it carries |
|---|---|---|
| 1 | **Pufferfish's Skills** | Class levels, level-gated features, subclass trees — the authoring engine |
| 2 | **Origins (NeoForge)** | Races with mechanical traits |
| 3 | **Spell Engine** | Spellcasting — *JSON-defined spells*, the only data-driven spell engine |
| 4 | **Iron's Spells 'n Spellbooks** | Spell content breadth, schools, spellbooks |
| 5 | **Apotheosis** + **Apothic Attributes** | Magic-item rarity tiers, affixes, attribute framework |
| 6 | **Better Combat** + **Combat Roll** | Tactical melee, dodge/roll |
| 7 | **KubeJS** | The glue — arbitrary logic for anything datapacks can't express |
| 8 | **Curios API** | Attunement slots |
| 9 | **When Dungeons Arise** + **L_Ender's Cataclysm** | Dungeons and boss encounters |
| 10 | **FTB Quests** | Campaign delivery |

### The single biggest risk

**Nothing in the ecosystem implements 5e's resolution layer.** There is no mod for ability scores, saving throws, AC-as-d20-target, advantage/disadvantage, concentration, or spell slots. Every spell mod uses mana or cooldowns. Every "class" mod is a stat-and-perk tree, not a feature table.

The backbone above gets you a *high-fantasy RPG with classes and races*. Converting that into *5e* is custom work you will author yourself in JSON + KubeJS. Budget for that as the main body of the project, not a finishing pass.

Mitigating good news: Minecraft has had **`/random value <min>..<max>`** natively since 1.20.2 ([wiki](https://minecraft.wiki/w/Commands/random)). A real d20 is one vanilla command. Combined with scoreboard-held ability scores and Puffish's `command` reward type, the resolution layer is *authorable* without Java.

---

## 2. Recommended stack

All rows verified on Modrinth API 2026-08-02 unless noted. **Loader: NeoForge. MC: 1.21.1.**

### Core engine

| Mod | Role | Latest 1.21.1 NeoForge build | Link |
|---|---|---|---|
| Pufferfish's Skills | Class/level/feature engine | 0.18.3 (2026-07-31) | https://modrinth.com/mod/skills |
| Pufferfish's Attributes | Extra attribute pool | 0.8.2 (2026-01-30) | https://modrinth.com/mod/attributes |
| Origins (NeoForge) | Race system | 0.3 (2026-07-17) | https://modrinth.com/mod/origins-neoforge |
| Origins: Classes (NeoForge) | Optional class layer on Origins | 0.2 (2026-07-04) | https://modrinth.com/mod/origins-classes-neoforge |
| KubeJS | Scripting glue | 2101.7.2-build.368 (2026-05-13) | https://modrinth.com/mod/kubejs |
| CraftTweaker | Recipe/secondary scripting | 21.0.38 (2026-03-17) | https://modrinth.com/mod/crafttweaker |

### Spellcasting

| Mod | Role | Latest 1.21.1 NeoForge build | Link |
|---|---|---|---|
| Spell Engine | Data-driven spell framework | 1.9.15+1.21.1-neoforge (2026-08-02) | https://modrinth.com/mod/spell-engine |
| Iron's Spells 'n Spellbooks | Spell content, 9 schools, spellbooks | 1.21.1-3.16.2 (2026-07-04) | https://modrinth.com/mod/irons-spells-n-spellbooks |
| Ars Nouveau | Player-authored spell crafting | 5.13.0 (2026-07-27) | https://modrinth.com/mod/ars-nouveau |
| Goety | Necromancy/warlock flavour | 3.1.0 (2026-07-31) | https://modrinth.com/mod/goety |

*Pick two of these, not four — see §5 and §11.*

### Class content (RPG Series — all NeoForge 1.21.1)

| Mod | Maps to | Latest build | Link |
|---|---|---|---|
| Wizards | Wizard/Sorcerer | 3.0.4+1.21.1-neoforge (2026-08-01) | https://modrinth.com/mod/wizards |
| Paladins & Priests | Paladin/Cleric | 3.0.5+1.21.1-neoforge (2026-08-02) | https://modrinth.com/mod/paladins-and-priests |
| Archers | Ranger | 3.0.3+1.21.1-neoforge (2026-07-31) | https://modrinth.com/mod/archers |
| Rogues & Warriors | Rogue/Fighter/Barbarian | 3.0.4+1.21.1-neoforge (2026-07-24) | https://modrinth.com/mod/rogues-and-warriors |
| Elemental Wizards | More caster subclasses | 3.0.1+1.21.1-neoforge (2026-07-31) | https://modrinth.com/mod/elemental-wizards-rpg |
| Archers Expansion | More ranger subclasses | 1.5.1+1.21.1-neoforge (2026-03-06) | https://modrinth.com/mod/archers-expansion |
| Jewelry | Attunement-style rings/amulets | 2.3.3+1.21.1-neoforge (2026-07-31) | https://modrinth.com/mod/jewelry |

### Combat

| Mod | Role | Latest build | Link |
|---|---|---|---|
| Better Combat | Weapon-specific swings, reach, sweep | 2.4.0+1.21.1-neoforge (2026-07-14) | https://modrinth.com/mod/better-combat |
| Combat Roll | Dodge roll on a resource | 2.0.6+1.21.1-neoforge (2025-12-17) | https://modrinth.com/mod/combat-roll |
| Epic Fight | Full combat overhaul (**mutually exclusive with Better Combat**) | 21.17.3.1-mc1.21.1-neoforge (2026-05-31) | https://modrinth.com/mod/epic-fight |

### Loot, items, attributes

| Mod | Role | Latest build | Link |
|---|---|---|---|
| Apotheosis | Affixes, rarity tiers, gems, sockets | 1.21.1-8.6.1 (2026-07-28) | https://modrinth.com/mod/apotheosis |
| Apothic Attributes | Attribute framework | 1.21.1-2.10.1 (2026-07-24) | https://modrinth.com/mod/apothic-attributes |
| AttributeFix | Raises attribute caps — required when stacking attribute mods | 21.1.3 (2025-10-17) | https://modrinth.com/mod/attributefix |
| Curios API | Attunement slots | 9.5.1+1.21.1 (2025-05-14) | https://modrinth.com/mod/curios |
| Simply Swords | Medieval weapon breadth | 1.63.0-1.21.1 (2026-03-20) | https://modrinth.com/mod/simply-swords |
| Epic Knights | Medieval armour/shields | 10.12 (2026-03-24) | https://modrinth.com/mod/epic-knights-shields-armor-and-weapons |
| Artifacts | Wondrous items | 13.2.1 (2026-04-04) | https://modrinth.com/mod/artifacts |
| Lootr | Per-player dungeon loot (party play) | 1.21.1-1.11.37.122 (2026-07-14) | https://modrinth.com/mod/lootr |
| Gateways to Eternity | Summonable wave encounters | 1.21.1-5.1.0 (2026-06-19) | https://modrinth.com/mod/gateways-to-eternity |

### World, dungeons, encounters

| Mod | Role | Latest build | Link |
|---|---|---|---|
| When Dungeons Arise | Large hand-built dungeons | 2.1.68 (2025-10-26) | https://modrinth.com/mod/when-dungeons-arise |
| L_Ender's Cataclysm | Boss dungeons + bosses | 3.32 (2026-07-03) | https://modrinth.com/mod/l_enders-cataclysm |
| Dungeon Crawl | Procedural multi-floor dungeons | 2.3.17 (2026-04-06) | https://modrinth.com/mod/dungeoncrawl |
| YUNG's Better Dungeons | Vanilla dungeon overhaul | 1.21.1-NeoForge-5.1.4 (2024-12-01) | https://modrinth.com/mod/yungs-better-dungeons |
| Dungeons and Taverns | Structures + taverns | v4.4.4+mod (2024-09-29) | https://modrinth.com/mod/dungeons-and-taverns |
| Structory | Ambient medieval structures | 1.3.17 (2026-07-08) | https://modrinth.com/mod/structory |
| Explorify | Small structure variety | v1.6.5 (2026-05-13) | https://modrinth.com/mod/explorify |
| Mowzie's Mobs | Set-piece fantasy bosses | 1.8.2 (2026-03-15) | https://modrinth.com/mod/mowzies-mobs |
| Philip's Ruins | Ruins | 1.21.1-2.0 (2025-01-06) | https://modrinth.com/mod/philips-ruins |

### NPCs, party, campaign

| Mod | Role | Latest build | Link |
|---|---|---|---|
| FTB Quests (NeoForge) | Campaign/quest delivery | 2101.1.29 (2026-07-29) — *verified via CurseForge listing, not Modrinth* | https://www.curseforge.com/minecraft/mc-mods/ftb-quests-forge |
| Modern Companions | Hireling party members, 14 roles | 3.45 (2026-08-01) | https://modrinth.com/mod/modern-companions |
| Guard Villagers | Town guards | 2.4.10 (2026-06-11) | https://modrinth.com/mod/guard-villagers |
| Bountiful | Bounty-board side quests | 8.0.0-beta.2 (2026-04-13) | https://modrinth.com/mod/bountiful |
| Open Parties and Claims | Party framework | neoforge-1.21.1-0.29.3 (2026-07-25) | https://modrinth.com/mod/open-parties-and-claims |
| Comforts | Bedrolls/hammocks → rest anchor | 9.0.5+1.21.1 (2026-01-24) | https://modrinth.com/mod/comforts |

⚠️ **Modern Companions ships firearm-wielding companion roles** ("firearm specialists", per its [GitHub](https://github.com/STRHercules/ModernCompanions)). That violates the medieval constraint. It must be config-stripped or replaced before inclusion.

---

## 3. Class systems

The question "which of these can express *Fighter gets Action Surge at level 2*?" has one clear winner.

| Mod | Loader | Latest MC verified | What it gives us | 5e fidelity | Link |
|---|---|---|---|---|---|
| **Pufferfish's Skills** | Fabric/NeoForge (Forge stuck 1.20.2) | **26.2**, and NeoForge 1.21.1 ✅ | JSON-defined skill trees; per-tree XP source and point economy; skills gated by `required_points`, `required_skills`, `required_spent_points`; reward types `attribute`, `command`, `scoreboard`, `points`, `tag`; hot-reload via `/reload`; web editor | **Highest.** One tree per class = class levels. `required_spent_points` = level gate. `command` reward = arbitrary feature. This *is* the 5e feature-table engine | https://modrinth.com/mod/skills · [docs](https://puffish.net/skillsmod/docs/creators/configuration/rewards/reward) |
| Origins: Classes (NeoForge) | NeoForge | 1.21.1 ✅ | A second Origins-style layer used as "class" alongside race | Medium — powers, not level tables | https://modrinth.com/mod/origins-classes-neoforge |
| JustLeveling Fork | Fabric/NeoForge | 1.21.1 ✅ (1.2.9, 2026-08-01) | 8 "aptitudes" with configurable caps, passive bonuses, toggleable skills, titles; FTB Quests + Better Combat integration | Medium — closest thing to an ability-score spine that actually ships, but aptitudes ≠ the 6 scores | https://modrinth.com/mod/justleveling-fork |
| Project MMO | NeoForge | 26.2; 1.21.1 ✅ (2.10.46, 2026-07-11) | Use-based skill levels, gear/ability requirements | Low-medium — use-based, not class-based; fights 5e's "you choose a class" premise | https://modrinth.com/mod/project-mmo |
| Dungeons, Creatures and Classes (DnD) | NeoForge/Forge | 1.21.1 ✅ (6.5.0, 2025-11-22) | 3 classes (Bard, Barbarian, Magician), XP-unlocked abilities, starting gear | Low — no ability scores, no spell slots, no subclasses, explicitly real-time. 3.9k downloads | https://modrinth.com/mod/dungeons-creatures-and-classes |
| LevelZ | **Fabric only** | 1.21.1 | Classic level/attribute point spend | Low, and unusable on NeoForge | https://modrinth.com/mod/levelz |
| Mine and Slash | Forge | **1.20.1 only** | Full ARPG stat/class system | Version gap — dead for us | https://modrinth.com/mod/mine-and-slash |
| Reskillable / Passive Skill Tree | — | **not on Modrinth; unverified** | — | unverified | — |

### How "Action Surge at level 2" actually gets built

Verified from [Puffish docs](https://puffish.net/skillsmod/docs/creators/configuration/rewards/reward):

1. Define a Puffish category `mc5e:fighter` — this is the Fighter class, with its own experience source and 1 point per level.
2. Define skill `action_surge` with `required_spent_points: 1` — unlockable only once the player has spent a point, i.e. at level 2.
3. Reward `type: command` fires a function that grants the player a tag / scoreboard flag.
4. A KubeJS script or datapack function binds a keybind or item to consume that flag and grant an extra action window.

Everything except step 4 is pure JSON. This is the load-bearing insight of this whole document: **Puffish Skills is not a skill mod for us, it is the 5e class-feature compiler.**

---

## 4. Race systems

| Mod | Loader | Latest MC verified | What it gives us | 5e fidelity | Link |
|---|---|---|---|---|---|
| **Origins (NeoForge)** | NeoForge | **1.21.1** ✅ (0.3, 2026-07-17) | A ground-up NeoForge rewrite of Origins. Orb of Origin, origin selection on join | High conceptually — darkvision, resistances, speed, innate powers are all expressible | https://modrinth.com/mod/origins-neoforge |
| Origins Legacy: NeoForged | NeoForge | 1.21.1 ✅ (1.11.6.2, 2026-07-20) | Alternative NeoForge Origins lineage | Same | https://modrinth.com/mod/origins-legacy-neoforged |
| Origins (upstream) | **Fabric** (Forge max 1.20.1) | Fabric 1.21.1 | The real thing, full Apoli power set | High | https://modrinth.com/mod/origins |
| Dungeons and Dragons Origin | datapack (Fabric-oriented) | 1.21.1 | 17 monsters from the 5e Monster Manual as origins | Content, not a race system | https://modrinth.com/mod/dungeons-and-dragons-origins |

### ⚠️ Two caveats on Origins (NeoForge) that you must plan around

Both taken from its own [Modrinth page](https://modrinth.com/mod/origins-neoforge):

1. **It is not datapack-compatible with Fabric Origins.** Quote: *"Fabric version use their own logic to load datapacks but this mod load them with vanilla methods."* A conversion guide / auto-converter is offered. So every community 5e-race datapack written for Fabric Origins needs porting.
2. **It is incomplete.** Quote: *"still under construction, some functions may not work properly"*, with some powers unimplemented and a suggested workaround of using `AttributePowers` instead.

This is the second-largest platform risk after the version pin. The race layer rests on a young reimplementation by a different author than upstream Origins (27k downloads vs upstream's 2.8M).

---

## 5. Ability scores & d20 resolution

**This is the emptiest category in the entire ecosystem.**

| Mod | Loader | Latest MC verified | What it gives us | 5e fidelity | Link |
|---|---|---|---|---|---|
| D&D Ability Scores | Forge | **1.20.1 only** (0.1.2, 2024-04-10) | Literally STR/DEX/CON/INT/WIS/CHA | Highest fidelity in existence — **and unusable.** Wrong loader, 4 major versions stale, 10.6k downloads, no update since 2024 | https://modrinth.com/mod/dnd-ability-scores |
| Apothic Attributes | NeoForge | 26.1.2; 1.21.1 ✅ | Armor pierce, crit chance/damage, draw speed, life steal, etc. | Low as *scores*, high as *plumbing* | https://modrinth.com/mod/apothic-attributes |
| Pufferfish's Attributes | Fabric/NeoForge | 26.2; 1.21.1 ✅ | 41 attributes (stamina, magic damage, resistances, stealth, healing…). Whether authors can define *brand-new* attributes in JSON is **unverified** — docs pages 404'd | Low as scores | https://modrinth.com/mod/attributes |
| AttributeFix | Fabric/NeoForge | 26.2; 1.21.1 ✅ | Removes vanilla attribute range caps | Infrastructure — **mandatory** if you stack the above | https://modrinth.com/mod/attributefix |
| JustLeveling Fork | NeoForge | 1.21.1 ✅ | 8 aptitudes, closest shipped analogue to scores | Medium | https://modrinth.com/mod/justleveling-fork |

### The native path (recommended)

No mod is needed for the resolution layer, and no mod provides it. Vanilla does:

- **The d20 already exists.** `/random value 1..20` — added in Java 1.20.2, present in 1.21.1. [Wiki](https://minecraft.wiki/w/Commands/random). It also supports named reproducible sequences.
- **Ability scores as scoreboard objectives.** Six objectives, `STR`/`DEX`/`CON`/`INT`/`WIS`/`CHA`. Modifiers derived arithmetically with `scoreboard players operation`.
- **Checks and saves as datapack functions.** `/random value` + score arithmetic + `execute if score … matches` is a complete check resolver.
- **Puffish `command` and `scoreboard` reward types** write to those objectives when a class/race feature grants a bonus.
- **KubeJS** for anything needing real event hooks (on-hit, on-damage, on-cast).

This is more robust than betting on a 1.20.1 Forge mod that was abandoned in 2024.

---

## 6. Spellcasting — head to head

| Mod | Loader | Latest MC verified | Resource model | Extensibility | 5e fidelity | Link |
|---|---|---|---|---|---|---|
| **Spell Engine** | Fabric **+ NeoForge** | 1.21.1 ✅ (1.9.15, **2026-08-02**) | Cooldowns, exhaust, item/rune costs, durability, status-effect consumption. Scales off Spell Power attributes, **not** a mana pool | **Best in class.** Spells are JSON at `data/<ns>/spells/<id>.json`; hot-reload; assignment to items via `spell_assignments`; 14+ trigger types; targeting Aim/Beam/Area/Caster; delivery Direct/Projectile/Meteor/Cloud/ShootArrow | **Highest achievable.** You author every 5e spell yourself as data. No spell slots out of the box, but the cost system is pluggable enough to fake them | https://modrinth.com/mod/spell-engine · [GitHub](https://github.com/ZsoltMolnarrr/SpellEngine) |
| Iron's Spells 'n Spellbooks | Forge/NeoForge | 1.21.1 ✅ (3.16.2, 2026-07-04) | **Mana pool** + MANA_REGEN attribute | Config-tunable; new spells need Java | Medium. 9 schools (fire, ice, lightning, holy, ender, blood, evocation, nature, eldritch) — these are **not** the 8 5e schools. Scroll→Inscription Table→Spellbook binding is a genuinely good "spells known / prepared" analogue; spellbook tiers gate slot count | https://modrinth.com/mod/irons-spells-n-spellbooks · [wiki](https://iron.wiki/schools/) |
| Ars Nouveau | Forge/NeoForge | 1.21.1 ✅ (5.13.0, 2026-07-27) | Mana pool | Player-facing glyph spell-crafting | Low-medium for 5e. Its whole identity is *players invent spells*, which is the opposite of a fixed 5e spell list. Excellent mod, wrong philosophy | https://modrinth.com/mod/ars-nouveau |
| Goety | Forge/NeoForge | 1.21.1 ✅ (3.1.0, 2026-07-31) | Soul energy | Config | Medium for Warlock/Necromancer flavour only | https://modrinth.com/mod/goety |
| Mana and Artifice | Forge/NeoForge | **1.20.1 only** (3.1.11, 2025-08-04) | Mana | — | Would have been a strong fit (ritual/ley-line casting) — **version gap, dead for us** | https://modrinth.com/mod/mana-and-artifice |
| Eldritch End | Fabric/Forge/NeoForge | **1.20.1** (NeoForge 0.3.2, 2024-10-13) | — | — | Version gap | https://modrinth.com/mod/eldritch-end |
| Malum | NeoForge | 1.21.1 ✅ (1.8.2, 2026-01-12) | Spirit essence | — | Flavour only | https://modrinth.com/mod/malum |
| Forbidden and Arcanus | NeoForge | 26.1.2; 1.21.1 ✅ (2.6.1) | — | — | Flavour only | https://modrinth.com/mod/forbidden-arcanus |

### Verdict

**Spell Engine is the spellcasting backbone; Iron's Spells is the content library.** Spell Engine because it is the only spell mod in the ecosystem where a 5e spell is a *data file you write*, and because it now ships NeoForge builds (this contradicts the widespread belief that Spell Engine is Fabric-only — that was true historically and is no longer true; verified via the Modrinth version API filtered to `loaders=["neoforge"]`).

**No spell mod implements spell slots.** All of them use mana, cooldowns, or energy. Spell slots are custom work (§11).

---

## 7. Combat

| Mod | Loader | Latest MC verified | What it gives us | 5e fidelity | Link |
|---|---|---|---|---|---|
| Better Combat | Fabric/NeoForge | **26.2**; 1.21.1 ✅ (2.4.0, 2026-07-14) | Weapon-class-specific attack animations, real reach, sweep arcs, dual wield | Medium-high. Makes weapon choice mechanically meaningful, which is the 5e-adjacent part | https://modrinth.com/mod/better-combat |
| Combat Roll | Fabric/NeoForge | **26.2**; 1.21.1 ✅ (2.0.6, 2025-12-17) | Charge-based dodge roll with i-frames | Good analogue for Rogue Uncanny Dodge / Monk mobility | https://modrinth.com/mod/combat-roll |
| Epic Fight | Forge/NeoForge | 1.21.1 ✅ (21.17.3.1, 2026-05-31) | Full combat overhaul: stances, combos, skills, dedicated combat mode | High spectacle, **medium-low 5e fidelity** — it replaces the combat model wholesale and fights everything else | https://modrinth.com/mod/epic-fight |
| Epic Fight - Mod Compat | NeoForge | 1.21.1 | Maps third-party weapons to Epic Fight presets | Mitigation addon | https://modrinth.com/mod/epic-fight-mod-compat |
| Elenai Dodge 2 | Forge | **1.20.2 max** | Dodge | Version gap | https://modrinth.com/mod/elenai-dodge-2 |
| First-person Model | Fabric/NeoForge | 26.1.2; 1.21.1 ✅ | See your own body/animations | Cosmetic — out of scope per README | https://modrinth.com/mod/first-person-model |

**Recommendation: Better Combat + Combat Roll, not Epic Fight.** Same author family as Spell Engine (all "RPG Series"), so they are designed to interoperate; both already work on 26.x if you ever migrate; and Epic Fight carries the worst compatibility record in modded Minecraft (§9).

---

## 8. Rest cycle

**Verified finding: no mod implements short rest / long rest resource recovery.** This category is empty.

| Mod | Loader | Latest MC verified | What it gives us | 5e fidelity | Link |
|---|---|---|---|---|---|
| Comforts | Fabric/NeoForge | 26.2; 1.21.1 ✅ (9.0.5) | Sleeping bags + hammocks; hammock passes time without setting spawn | Best available *anchor object* for "you take a short rest here" | https://modrinth.com/mod/comforts |
| Campfire Resting | NeoForge | 1.21–1.21.4 (1.6.0, 2024-11-03) — *verified via search results, not API* | Sit at a campfire to pass time and heal; resting cooldown gamerule | Closest existing short-rest verb | https://modrinth.com/mod/campfire-resting |
| Sleep Tight | Fabric/NeoForge | 1.21.1 ✅ (1.5.2, 2026-07-05) | Bed buffs/penalties, sleep effects | Adaptable to long-rest benefits | https://modrinth.com/mod/sleep-tight |

**Build path:** Comforts hammock/bedroll or Campfire Resting as the physical anchor → a KubeJS/datapack handler that, on rest, resets the scoreboard objectives holding spell slots, Hit Dice, and per-rest class features. Puffish's `command` reward can register which resources a given class recovers on which rest type. Entirely custom, but entirely achievable without Java.

---

## 9. Dungeons, encounters & difficulty

| Mod | Loader | Latest MC verified | What it gives us | 5e fidelity | Link |
|---|---|---|---|---|---|
| When Dungeons Arise | Fabric/NeoForge | 1.21.1 ✅ (2.1.68, 2025-10-26) | Large hand-built medieval dungeons/keeps | High thematic fit | https://modrinth.com/mod/when-dungeons-arise |
| L_Ender's Cataclysm | Forge/NeoForge | NeoForge max **1.21.5**; 1.21.1 ✅ (3.32, 2026-07-03) | Boss arenas + genuine boss fights | Best "final room of the dungeon" content | https://modrinth.com/mod/l_enders-cataclysm |
| Dungeon Crawl | Forge/NeoForge | 26.1.2; 1.21.1 ✅ (2.3.17) | Procedural multi-floor themed dungeons | High — closest to "a dungeon you delve" | https://modrinth.com/mod/dungeoncrawl |
| YUNG's Better Dungeons | Fabric/NeoForge | 26.1.2; 1.21.1 ✅ (5.1.4) | Vanilla dungeon overhaul | Good baseline | https://modrinth.com/mod/yungs-better-dungeons |
| YUNG's Better Strongholds / Mineshafts / Desert Temples / Witch Huts / Nether Fortresses | Fabric/NeoForge | 26.1.2; all 1.21.1 ✅ | Structure suite | Good baseline | https://modrinth.com/user/YUNGNICKYOUNG |
| Dungeons and Taverns | all | 26.2; 1.21.1 ✅ but **stale** (v4.4.4, 2024-09-29) | Structures + taverns | Taverns matter for the NPC pillar | https://modrinth.com/mod/dungeons-and-taverns |
| Gateways to Eternity | NeoForge | 26.1.2; 1.21.1 ✅ (5.1.0) | Summonable wave-based arena encounters | **Strong 5e fit** — this is an encounter-on-demand button | https://modrinth.com/mod/gateways-to-eternity |
| Mowzie's Mobs | Forge/NeoForge | 1.21.1 ✅ (1.8.2) | Set-piece bosses with real mechanics | High | https://modrinth.com/mod/mowzies-mobs |
| Structory / Explorify / Philip's Ruins | all | 1.21.1 ✅ | Ambient structure density | Atmosphere | https://modrinth.com/mod/structory |
| Apothic Spawners | NeoForge | 26.1.2 only — **no 1.21.1 build found** | Spawner modification | — | https://modrinth.com/mod/apothic-spawners |
| Bosses of Mass Destruction | **Fabric only** | 1.21.1 | Excellent bosses | ❌ unusable — see §10 | https://modrinth.com/mod/bosses-of-mass-destruction |
| Scaling Health | Forge | **1.20.1 only** | Difficulty scaling | Version gap | https://modrinth.com/mod/scaling-health |
| Champions | Forge | **1.18.2 only** | Elite mob affixes | Long dead | https://modrinth.com/mod/champions |

**Difficulty scaling is a weak spot.** Scaling Health and Champions are both stranded on old versions. On 1.21.1 NeoForge the practical answer is **Apotheosis' own mob affixes and world tiers** plus Gateways to Eternity, rather than a dedicated scaling mod. This is a reasonable proxy for encounter CR but it is not CR.

---

## 10. Loot & magic items

| Mod | Loader | Latest MC verified | What it gives us | 5e fidelity | Link |
|---|---|---|---|---|---|
| Apotheosis | Forge/NeoForge | 26.1.2; 1.21.1 ✅ (8.6.1, 2026-07-28) | Affix loot, **rarity tiers Common/Uncommon/Rare/Epic/Mythic**, gems, sockets, world tiers | **Best mapping in the ecosystem.** Its 5 tiers map onto 5e's Common/Uncommon/Rare/Very Rare/Legendary almost 1:1. Affix pools are configurable | https://modrinth.com/mod/apotheosis · [changelog](https://github.com/Shadows-of-Fire/Apotheosis/blob/1.21/changelog.md) |
| Curios API | NeoForge | 26.2; 1.21.1 ✅ | Extra equipment slots | **The attunement mechanic.** Cap Curios slots at 3 and attunement is done | https://modrinth.com/mod/curios |
| Jewelry (RPG Series) | Fabric/NeoForge | 1.21.1 ✅ (2.3.3) | Rings/amulets with attributes | Direct wondrous-item fit, integrates with Spell Engine | https://modrinth.com/mod/jewelry |
| Artifacts | Fabric/NeoForge | 26.1.2; 1.21.1 ✅ (13.2.1) | Wondrous items in chests | Good | https://modrinth.com/mod/artifacts |
| Simply Swords | Fabric/NeoForge | 1.21.1 ✅ (1.63.0) | Medieval weapon variety | Good, on-theme | https://modrinth.com/mod/simply-swords |
| Epic Knights | Fabric/NeoForge | 1.21.1 ✅ (10.12) | Historically-grounded armour/shields | Excellent theme fit | https://modrinth.com/mod/epic-knights-shields-armor-and-weapons |
| Lootr | Fabric/NeoForge | 26.2; 1.21.1 ✅ | Per-player instanced chest loot | **Party play essential** — no loot racing | https://modrinth.com/mod/lootr |
| Tetra | Forge/NeoForge | **1.20.1 only** | Modular weapons | Version gap | https://modrinth.com/mod/tetra |
| Zenith | **Fabric**, 1.20.1 | — | Apotheosis-alike | Dead for us | https://modrinth.com/mod/zenith |

**Attunement is solved cheaply:** Curios slot limit + Apotheosis rarity gating. No custom Java.

---

## 11. NPCs, factions, party play

| Mod | Loader | Latest MC verified | What it gives us | 5e fidelity | Link |
|---|---|---|---|---|---|
| FTB Quests (NeoForge) | NeoForge | 1.21.1 — 2101.1.29 (2026-07-29), *CurseForge listing* | Mature quest trees, rewards, gating, dependencies | Best campaign delivery available | https://www.curseforge.com/minecraft/mc-mods/ftb-quests-forge |
| ExtraQuests | Fabric/NeoForge | 1.21.1 ✅ | FTB Quests extensions | Helper | https://modrinth.com/mod/extraquests |
| Heracles | — | **unverified for 1.21.1 NeoForge** | Tree-style questing, config-distributed | Alternative to FTB Quests | https://github.com/terrarium-earth/Heracles |
| Modern Companions | NeoForge | 1.21.1 ✅ (3.45, 2026-08-01) | 14 hireable companion roles (Knight, Cleric, Necromancer…), levelling, soul gems, stance UI | **Closest thing to a 5e party.** ⚠️ ships firearm roles — must be stripped | https://modrinth.com/mod/modern-companions |
| Guard Villagers | NeoForge | 26.2; 1.21.1 ✅ | Town guards | Settlement flavour | https://modrinth.com/mod/guard-villagers |
| Bountiful | Fabric/NeoForge | 1.21.1 ✅ | Bounty boards | Repeatable side quests | https://modrinth.com/mod/bountiful |
| Open Parties and Claims | Fabric/NeoForge | 26.2; 1.21.1 ✅ | Party membership + claims | Party plumbing | https://modrinth.com/mod/open-parties-and-claims |
| Gazebos (RPG Series) | Fabric/NeoForge | 1.21.1 ✅ | Trader structures for RPG Series gear | Vendor layer | https://modrinth.com/mod/gazebos |
| Numismatic Overhaul | **Fabric only** | 1.21.1 | Currency | ❌ unusable | https://modrinth.com/mod/numismatic-overhaul |

**No mod provides D&D-style dialogue trees, faction reputation, or a DM/GM role.** FTB Quests is the substitute for all three.

---

## 12. The glue — how much of 5e is authorable without Java?

This is the most important assessment in the document. **Answer: most of it, but only because of a specific three-mod combination.**

| Tool | Loader/version verified | What it lets us author |
|---|---|---|
| **Pufferfish's Skills** | NeoForge 1.21.1 ✅ / 26.2 | Class definitions, level tables, level-gated features, subclass branches, feature prerequisites. JSON, hot-reloadable. Reward types: `attribute`, `command`, `scoreboard`, `points`, `tag` |
| **Spell Engine** | NeoForge 1.21.1 ✅ | Every spell, as JSON. Targeting, delivery, triggers, costs, scaling |
| **KubeJS** | NeoForge 1.21.1 ✅ (2101.7.2-build.368) | Event hooks, custom items, recipe/loot manipulation, anything the JSON layers can't reach |
| **Vanilla datapack + `/random`** | 1.21.1 | d20 rolls, ability scores in scoreboards, checks, saves, functions |
| **Origins (NeoForge)** | 1.21.1 ✅ | Race traits — *with the datapack-incompatibility caveat in §4* |
| CraftTweaker | NeoForge 1.21.1 ✅ | Secondary recipe scripting |

### Authorable vs. requires Java

| 5e mechanic | Path | Custom Java needed? |
|---|---|---|
| Class + level table | Puffish JSON | No |
| Subclasses/archetypes | Puffish tree branches | No |
| Level-gated features | Puffish `required_spent_points` | No |
| Races + traits | Origins NeoForge JSON | No |
| Spells (the list) | Spell Engine JSON | No |
| Ability scores | Scoreboards | No |
| d20 checks / saves | `/random` + functions | No |
| Magic item rarity | Apotheosis config | No |
| Attunement | Curios slot cap | No |
| Rests | KubeJS + scoreboard reset | No |
| **Spell slots** | KubeJS gate over Spell Engine costs | Probably not, but it is the hardest scripting job |
| **Concentration** | KubeJS damage-event hook | Maybe |
| **Advantage/disadvantage** | Roll twice in a function — trivial for explicit checks, **hard for real-time attacks** | Likely yes for attacks |
| **AC as attack-roll target** | Requires intercepting every hit | **Yes** |
| **Turn-based initiative** | — | Yes, and probably infeasible |

**Bottom line: a very large fraction of 5e is authorable in JSON on top of Puffish + Spell Engine + Origins + KubeJS.** The Java wall is specifically the *real-time combat resolution* layer — replacing Minecraft's hit detection with attack roll vs. AC.

---

## 13. Fabric-only casualties

Verified: these have **no NeoForge build at any version**, or none at 1.21.1.

| Mod | Status | Replacement on NeoForge 1.21.1 |
|---|---|---|
| **Origins (upstream)** | Fabric 1.21.1; Forge stops at 1.20.1; no NeoForge | **Origins (NeoForge)** — separate rewrite, 1.21.1, incomplete, Fabric datapacks need conversion |
| **Pufferfish's Skills × Origins bridge** | Fabric 1.21.1 / Forge 1.20.1 only — **no NeoForge build at all** | ⚠️ **No replacement.** This is the most damaging single casualty: you lose the `power` reward type that lets a skill node grant an Origins power. Workaround: use Puffish's `command` reward to invoke Origins/Apoli power commands — **feasibility unverified**, since Origins (NeoForge) does not document `/power` or `/origin` commands |
| **Bosses of Mass Destruction** | Fabric only, all versions | L_Ender's Cataclysm + Mowzie's Mobs |
| **Spellblades and Such** | Fabric only, 1.21.1 | Rogues & Warriors + Simply Swords |
| **Invocations** | Fabric only, 1.21.1 | Paladins & Priests |
| **Death Knights (RPG Series)** | Fabric only, 1.20.1 | Goety |
| **Spell Engine Extension** | Fabric only | Author the tweaks yourself in JSON |
| **LevelZ** | Fabric only, 1.21.1 | Puffish Skills |
| **Simply Skills** | Fabric, 1.20.1 | Puffish Skills |
| **Eldritch Mobs** | Fabric/Quilt only | Apotheosis mob affixes |
| **Numismatic Overhaul** | Fabric only | None; use FTB Quests rewards as the economy |
| **Zenith** | Fabric, 1.20.1 | Apotheosis |

### The good news that contradicts common knowledge

**Spell Engine, Better Combat and Combat Roll are no longer Fabric-only.** All three ship NeoForge builds, verified today:
- Spell Engine `1.9.15+1.21.1-neoforge` (2026-08-02)
- Better Combat `2.4.0+1.21.1-neoforge` (2026-07-14) and `3.2.2+26.2-neoforge`
- Combat Roll `2.0.6+1.21.1-neoforge` (2025-12-17) and `3.0.1+26.2-neoforge`

The entire RPG Series class content (Wizards, Paladins & Priests, Archers, Rogues & Warriors, Elemental Wizards, Archers Expansion, Jewelry, Gazebos) also ships NeoForge 1.21.1. **If your mental model was "the good RPG mods are all Fabric", that model is out of date.**

---

## 14. Compatibility warnings

### Epic Fight is the primary hazard

Real reports:

| Conflict | Evidence |
|---|---|
| Epic Fight vs **Better Combat** — Better Combat animations override Epic Fight's for two-handed weapons | [epicfight#2002](https://github.com/Epic-Fight/epicfight/issues/2002) |
| Epic Fight vs **Iron's Spells** — casting visuals render at the head, not in front of the player, due to Epic Fight's camera changes | [irons-spells-n-spellbooks#412](https://github.com/iron431/irons-spells-n-spellbooks/issues/412) |
| Epic Fight vs **Better Third Person** — third-person camera locks | [epicfight#1223](https://github.com/Epic-Fight/epicfight/issues/1223) |
| Epic Fight vs **Hardcore Revival** — declared incompatible | [HardcoreRevival#51](https://github.com/blay09/HardcoreRevival/issues/51) |
| Third-party weapons fall back to a generic Epic Fight preset unless explicitly mapped | mitigated by [Epic Fight - Mod Compat](https://modrinth.com/mod/epic-fight-mod-compat) |

**Do not ship Epic Fight and Better Combat together.** Pick one. Given Spell Engine is the spell backbone and shares an author lineage with Better Combat/Combat Roll, Better Combat is the lower-risk choice.

### Attribute-system stacking

You will be running Apothic Attributes + Pufferfish's Attributes + Spell Engine's Spell Power attributes + Origins AttributePowers simultaneously. Vanilla attribute ranges will be exceeded.

- **AttributeFix is mandatory**, not optional. https://modrinth.com/mod/attributefix
- Expect to hand-tune ranges. Two mods adding "magic damage" style attributes will double-count.

### Overlapping progression systems

Puffish Skills, Project MMO, and JustLeveling Fork all define a player progression track. **Pick exactly one as canonical.** Running two means two competing level numbers and an incoherent class identity — directly against the README's core loop. Recommendation: Puffish Skills canonical; JustLeveling Fork only if you want its aptitude spine, and then wire its XP off.

### Version-stale entries inside a 1.21.1 stack

These have 1.21.1 NeoForge builds but have not been rebuilt in a long time; treat as higher-risk:
- Dungeons and Taverns — v4.4.4+mod, 2024-09-29
- YUNG's Better Dungeons — 5.1.4, 2024-12-01
- YUNG's Better Mineshafts / Witch Huts — 2024-10-14
- Curios API 1.21.1 — 9.5.1, 2025-05-14
- AttributeFix 1.21.1 — 21.1.3, 2025-10-17
- Cloth Config 1.21.1 — 2024-09-16

### Setting violations to screen for

- **Modern Companions** ships firearm companion roles → strip or replace.
- Occultism, Forbidden and Arcanus, Malum are thematically fine but check for any tech-adjacent machinery before inclusion.

---

## 15. Prior art — existing packs

| Pack | Loader / MC | What it is | What it gets wrong for us |
|---|---|---|---|
| **Otherworld [Dungeons & Dragons]** | **Forge 1.20.1** — v8 HF2, 2026-05-11, 731k downloads | The closest existing thing: *"Fantasy RPG Story modpack based off the DnD 5e Handbook, inspired by Baldur's Gate 3."* Custom race+class selection via **Otherworld Origins**, character sheets with cantrips and feats, **JustLeveling Fork** for progression, custom Apotheosis, Numismatic Overhaul, Bountiful | **Wrong loader and wrong version.** Forge 1.20.1 — a full major generation behind, and Forge not NeoForge. Its race/class layer is a bespoke Origins datapack, so the *approach* is directly transferable but the artifacts are not. **Study this pack's design; do not try to port it.** | 
| **Medieval MC [NEOFORGE] MMC5** | **NeoForge 1.21.1** ✅ | ~250-mod medieval fantasy RPG. Uses Iron's Spells + Ars Nouveau, thousands of dungeons, 50+ quests | Right platform, but **no class or race system at all.** It is an exploration pack with magic mods, not a character-build pack. Useful as a proven 1.21.1 NeoForge mod-compatibility reference |
| **Dungeons, Creatures and Classes (DnD)** | NeoForge 1.21.1 ✅ (6.5.0, 2025-11-22) | A *mod*, not a pack. Bard/Barbarian/Magician with XP-unlocked abilities | Only 3 classes, no ability scores, no spell slots, no subclasses, 3.9k downloads. Not a foundation |
| Dungeons and Dragons Origin | datapack, 1.21.1 | 17 Monster Manual creatures as Origins | Content source only, Fabric-Origins oriented |
| DawnCraft | 1.21 | Souls-like RPG, uses Epic Fight, quests, bosses | Combat-first, not rules-first. No 5e mechanics |
| Better MC 5 | NeoForge 1.21.1 | Vanilla+ kitchen sink | Not an RPG rules pack |
| Prominence II | 1.21 | 300+ mods, 1000+ quests, story campaign | Crosses into planets/dimensions — **violates the no-sci-fi constraint** |

**Nobody has built this on NeoForge 1.21.1.** Otherworld proves the concept is achievable and shows the architecture (Origins datapack for race+class + a levelling mod + Apotheosis), but it is stranded on Forge 1.20.1. That is the gap mc5e would fill.

---

## 16. Gaps requiring custom work — ranked by how blocking they are

**1. Ability scores, saving throws, and d20 resolution — BLOCKING**
No usable mod exists (D&D Ability Scores is Forge 1.20.1, abandoned 2024). Without this there is no 5e, only a fantasy RPG. Mitigation is good though: `/random value 1..20` + six scoreboard objectives + datapack functions. **Effort: medium. No Java.**

**2. Spell slots — BLOCKING for caster identity**
Every spell mod uses mana, cooldowns, or energy. Spell slots by level, expended and regained on rest, are the defining caster mechanic and simply do not exist. Path: scoreboard objectives per slot level + KubeJS gate on Spell Engine cast events. **Effort: high. Likely KubeJS, possibly Java.**

**3. AC and attack rolls — BLOCKING for combat fidelity, and the hardest**
Minecraft resolves hits deterministically. Making an attack a d20 vs AC means intercepting every damage event. KubeJS can hook damage events, but converting Minecraft's real-time swings into discrete attack rolls is a genuine design problem, not just an implementation one. **Consider adapting in spirit — AC as damage reduction — rather than forcing it.** **Effort: very high.**

**4. Short rest / long rest cycle — HIGH**
No mod. Comforts/Campfire Resting give the anchor object only; all recovery logic is yours. **Effort: medium. No Java.** Depends on #2.

**5. Class feature content — HIGH but well-supported**
Puffish Skills gives the engine; every Fighter/Rogue/Cleric feature is JSON you write. This is bulk authoring work, not a technical risk. **Effort: very high volume, low risk.**

**6. Race trait content — MEDIUM**
Origins (NeoForge) is the engine, but it is self-described as under construction with unimplemented powers, and Fabric Origins datapacks need conversion. **Effort: medium, with platform risk.**

**7. Concentration, conditions, advantage/disadvantage — MEDIUM**
Concentration needs a damage hook (KubeJS-feasible). Advantage is trivial for explicit checks, hard for real-time attacks. Conditions map partly onto status effects. **Effort: medium.**

**8. Encounter CR / difficulty scaling — MEDIUM**
Scaling Health (1.20.1) and Champions (1.18.2) are both stranded. Apotheosis affixes + world tiers + Gateways are the proxy. **Effort: low, fidelity loss accepted.**

**9. Turn-based initiative — NOT RECOMMENDED**
No mod, no realistic path, and it fights Minecraft's entire design. The README already grants permission to adapt in spirit. **Recommend: don't.**

---

## 17. Open questions for the user

1. **Will you pin to 1.21.1?** This is the decision everything else hangs on. "1.21+, newer is fine" as literally written points at 26.2, where there is no race mod, no spell mod, and no tactical combat mod. Recommend amending the README to "1.21.1, pinned" with an explicit note on why.

2. **Spell Engine or Iron's Spells as the primary caster system?** Spell Engine = you author every 5e spell as JSON, maximum fidelity, maximum work. Iron's Spells = large existing spell library, 9 non-5e schools, mana instead of slots, minimal work, permanent fidelity ceiling. Or both, with Iron's as flavour content and Spell Engine as the 5e layer — at the cost of two parallel magic systems on screen.

3. **Better Combat or Epic Fight?** They cannot coexist (§14). Better Combat is safer and already on 26.x if you ever migrate; Epic Fight is more spectacular and more fragile.

4. **How literal is "5e"?** Specifically: do you want attack roll vs AC (very high effort, §16.3), or is "AC as damage reduction, hits always land" an acceptable adaptation? This single answer changes the project's size by a large factor.

5. **Are hireling companions in scope for the party pillar?** Modern Companions is the only real option and it needs its firearm roles stripped. Alternatively the party is human multiplayer only — which the README currently defers.

6. **How much of Otherworld's design do you want to borrow?** It solved race+class on Forge 1.20.1 via a bespoke Origins datapack. Its approach is directly applicable; its files are not.

7. **Do you accept the Origins (NeoForge) platform risk?** It is a young rewrite by a different author, self-described as incomplete, incompatible with Fabric Origins datapacks, at 27k downloads. It is also the only race system on NeoForge 1.21.1. Fallback if it fails: build races as a second Puffish Skills tree instead — less elegant, far more stable.

---

## Appendix: verification method

- Loader/version data pulled from `https://api.modrinth.com/v2/project/{slug}/version` on 2026-08-02, filtering to release-numbered game versions and taking the newest per loader.
- The 1.21.1-vs-26.x matrix was generated by scanning every published version of each project for a build simultaneously tagged `neoforge` and the target MC version.
- Non-Modrinth projects (Epic Fight files on CurseForge, FTB Quests NeoForge, Otherworld, Heracles) were checked via web search and direct page fetch; where a page 404'd or was inaccessible the claim is marked **unverified**.
- Explicitly unverified in this document: Puffish's Attributes custom-attribute-definition capability (docs 404); Heracles 1.21.1 NeoForge availability (CurseForge files page 404); Reskillable and Passive Skill Tree current versions (not on Modrinth); whether Puffish `command` rewards can grant Origins (NeoForge) powers.
