# mc5e — Open Questions

Undecided items carried out of the [foundation design spec](superpowers/specs/2026-08-02-mc5e-foundation-design.md).

**Each entry is self-contained.** You should be able to read any single one cold, without the spec or prior conversation, and understand what is being asked and what turns on it.

**Project one-liner:** mc5e is a Minecraft modpack implementing D&D 5e as faithfully as the engine allows — medieval high fantasy, no technology. NeoForge, Minecraft 1.21.1 pinned. Built for 2–5 player parties, running on 50+ player servers.

**Status legend:** 🔴 blocks other work · 🟡 needed before v1 · 🟢 can ship without · ✅ CLOSED, decision recorded in the entry

---

## OQ-1 · Death and resurrection 🔴

**Question:** What happens when a player character dies?

**Context:** D&D 5e and Minecraft model death completely differently, and the spec does not currently reconcile them. In 5e, dropping to 0 HP starts *death saving throws* — three successes and you stabilise, three failures and you die — and allies can spend an action to stabilise you, or cast *Revivify* within one minute to bring you back. Death is a party event that other players can intervene in. In Minecraft, death is instant, drops your inventory, and respawns you at a bed or world spawn with no involvement from anyone else.

This is the largest genuine gap in the design. It is not merely a numbers question — it determines whether the party pillar (the pack's stated core, 2–5 players covering each other) actually has teeth. If a downed player simply respawns, the Cleric's role in keeping people alive largely evaporates.

**It also collides with two decisions already made:**
- Character progression is a long investment (levels 1–20 via challenge-weighted XP). Permadeath would destroy that investment; no death penalty at all would trivialise risk.
- The pack targets 50+ player public servers, where harsh death penalties drive players away and corpse-recovery systems create griefing surface.

**Options sketched, none chosen:**
- Downed state with bleed-out timer, allies can revive — closest to 5e, needs custom work
- Vanilla respawn plus an exhaustion/level-drain penalty
- Corpse/gravestone recovery (mods exist) with no downed state
- Vanilla respawn, no change

**Blocks:** the Cleric/healer class design, party role balance, and any hardcore/difficulty server settings.

---

## OQ-2 · World and creature content 🔴

**Question:** Which dungeon, structure, and creature mods does the pack ship?

**Context:** This was deliberately deferred. An earlier draft committed to When Dungeons Arise, Dungeon Crawl, and L_Ender's Cataclysm; all three were pulled pending this decision. The stated direction is **higher fantasy** — dragons and mythic creatures — rather than generic dungeon crawling.

**Leading candidate: IceAndFire Community Edition** (`iceandfire-ce`). One critical detail: **the original Ice and Fire mod caps at Minecraft 1.20.1 and cannot be used.** The Community Edition fork is the maintained one — 1.7M downloads, 33 builds on NeoForge 1.21.1, last updated 2026-07-18. Any planning must target the CE fork by name.

**Also stranded on 1.20.1 and therefore unavailable:** Alex's Mobs, Alex's Caves. This is the clearest cost the 1.21.1 platform pin imposes.

**Verified available on NeoForge 1.21.1:** Mowzie's Mobs, Mutant Monsters, L_Ender's Cataclysm, Deeper and Darker.

**Constraint:** everything must pass the setting filter — medieval high fantasy only. No electricity, RF/FE energy, oil, firearms, computers, or space themes.

**Blocks:** OQ-3 (CR budgeting has nothing to budget against until creatures are chosen) and structure-collision configuration (spacing only needs tuning once multiple structure mods are in the same world).

---

## OQ-3 · Encounter CR budgeting 🟡

**Question:** How is a challenge value (CV) assigned to dungeon rooms and encounters in practice?

**Context:** The pack's progression system awards character XP per event, weighted by a challenge value that approximates D&D's Challenge Rating, then decayed by how far the player's level exceeds it:

```
award = base(CV) × clamp(1 − (playerLevel − CV) / K, 0, 1)      K ≈ 8
```

`base(CV)` uses 5e's own XP-by-CR table (CR ½ = 100 XP, CR 1 = 200, CR 24 = 62,000). Individual mobs can be assigned a CV by hand. **What is undefined is how composite content gets one** — a dungeon room containing six skeletons and a trap, or a boss arena, or a first-time structure discovery.

5e itself has an encounter-building system (XP budget per character per difficulty tier, with multipliers for group size) that could be adapted, but mapping it onto Minecraft structures that generate procedurally and get cleared by variable-size parties is unsolved.

**Blocked by:** OQ-2. There is nothing to assign values to until the creature and dungeon set is chosen.

---

## OQ-4 · Home qualification for long rest 🟡

**Question:** What makes a structure count as "your home" for the purposes of taking a long rest?

**Context:** The pack's rest cycle deliberately avoids Minecraft's world clock, so that 50 players can rest independently without anyone skipping the night. A **long rest** is available once per Minecraft day, resets at sunrise, and restores all spell cooldowns, consumed runes, full HP, and half hit dice. It can be taken by three routes: sleeping in **your home**, paying for a room at a village inn (OQ-5), or using a bedroll plus a consumable with a 10–20 second sleep animation.

The bedroll and inn routes are well-defined. "Your home" is not. It needs a rule that is cheap to evaluate, hard to abuse on a public server, and doesn't require players to engage with a claims system if they don't want to.

**Candidate rules:** a bed inside a fully enclosed and lit space · a claim registered through Open Parties and Claims (already in the mod stack) · a player-placed banner or hearth block acting as a home marker · proximity to a player-built structure above some size threshold.

**Constraint:** whatever is chosen must be evaluable cheaply. The spec sets a hard performance budget — no per-tick computation, and checks fire only on discrete player actions.

---

## OQ-5 · Inn pricing 🟡

**Question:** What does a room at a village inn cost, and does the price scale?

**Context:** One of three routes to a long rest (see OQ-4) is paying for a room at a village inn. This route exists specifically to give settlements a real economic function on a large server, rather than being decorative. **Village Taverns** (already in the mod stack) supplies the tavern structures.

**Undecided:** what currency (emeralds? a custom coin?), what price, and whether it scales with character level or stays flat. A flat trivial price makes the inn strictly better than the other two routes and the mechanic collapses into "always use the inn." A price that scales steeply punishes exactly the high-level players most likely to be far from home.

There is a secondary opportunity here: on a 50+ player server this is a natural currency sink, which matters for economic health over time.

---

## OQ-6 · Campaign content 🟢

**Question:** Does v1 ship an authored questline, or rely on emergent dungeon delving?

**Context:** **FTB Quests** is in the mod stack as the delivery mechanism, but no decision has been made about what — if anything — it delivers at launch.

**The tension:** an authored campaign gives new players direction and makes the D&D framing legible, but it is a large content job on top of an already-large one (authoring 12 classes' worth of feature tables is the project's bulk work). Emergent play ships sooner but risks players logging in, seeing a character sheet, and having no idea what to do with it.

A middle path exists — a short authored onboarding chain that teaches the systems, then hands players over to emergent play — but has not been evaluated.

---

## OQ-7 · Apotheosis: include or cut? 🟢

**Question:** Does Apotheosis stay in the mod stack after a tuning pass?

**Context:** Apotheosis provides loot affixes, rarity tiers, gems, and sockets, and is currently in the stack for magic-item generation. **Its default balance is designed for a loot-driven ARPG, not for 5e, and will out-scale class features if left untouched** — a rare affixed sword can trivialise content a level-appropriate party should struggle with.

The spec sets three tuning requirements before it can ship: affix tiers remapped onto 5e magic-item rarity (common through legendary) with top tiers gated behind attunement; affix magnitudes capped; and setting-inappropriate affixes removed. The stated measuring stick is: **a well-built character with mediocre gear should beat a poorly-built character with excellent gear.**

**The question is whether that tuning is worth it.** Apotheosis is a convenience, not a pillar of the design — if configuring it costs more than authoring loot tables directly, it should be cut.

**Resolve by:** attempting the tuning pass and measuring the effort.

---

## OQ-8 · Mercenaries and Artificers: firearms check ✅ CLOSED

**Question:** Does the Mercenaries and Artificers mod contain firearms, and can it be included?

**Resolved 2026-08-21 — CUT. It ships firearms, and it is not includable.** Cut on admission protocol field 7 (setting). Fields 3 (loader) and 4 (maintenance) both *pass*: a current 1.21.1 NeoForge release exists. The setting is the whole reason, and it would still be the whole reason if every other judgment here were overturned.

**Method — the jar, not the project page.** `artificers-neoforge-1.19.0+1.21.1.jar` (CurseForge file 8696717, released 2026-08-21, 514,165 bytes, sha1 `8e034b2c5d30ab50efec6f56847998dd389ddbfc`) was downloaded into `run/.cache/inspect/` — never into `mods/`, because a mod that fails field 7 must not reach the pack — and read with `scripts/lib/jar.mjs`. Two scans: `checkSetting()` over the whole of `assets/artificers/lang/en_us.json` (116 keys, the entire file), and the item registry, recipes, tags, data files and class names from all 503 zip entries.

**Evidence — the lang scan.** Two forbidden terms, `rifle` and `flintlock`, matching 13 of the 116 keys. Verbatim: `"item.artificers.flintlock": "Flintlock"`, `"item.artificers.ruby_flintlock": "Ruby Flintlock"`, `"item.artificers.diamond_flintlock": "Diamond Flintlock"`, `"item.artificers.netherite_flintlock": "Netherite Flintlock"`, `"item.artificers.iron_rifle": "Iron Rifle"`, `"item.artificers.golden_rifle": "Golden Rifle"`, `"item.artificers.diamond_rifle": "Diamond Rifle"`, `"item.artificers.netherite_rifle": "Netherite rifle"`, `"item.artificers.ruby_rifle": "Ruby Rifle"`, `"item.artificers.rifle.desc_2": "Requires and consumes a Fire Rune per shot."`, and two spell descriptions that key off firearm use ("on hit with a Rifle or Arrow", "until you next hit with a Rifle, Bow, or Crossbow").

**Evidence — the item registry**, because a lang grep alone would miss an untranslated gun. A Java item class `com/cleannrooster/artificers/items/Rifle.class` with its own renderer, animator and model; nine firearm crafting recipes under `data/artificers/recipe/`; an item tag `data/artificers/tags/item/rifle.json` naming five rifles; `weapon_attributes` and `spell_assignments` for each rifle and for three Firecannons; advancements for `rifle` and `flintlock`; a first-person `pose_rifle` animation; a "Flame Metal Jacket" as ammunition; and a Remote Detonator alongside mines, bombs and mortar turrets. Firearms are a content pillar of this mod, not a stray string.

**Config-stripping does not save it.** The jar carries `ArtificersConfig`, `Default` and `TweaksConfig` classes, so a configuration surface exists — its contents were not decompiled, so whether any toggle disables the guns is *unverified*. It does not matter: the items are registered in Java, not in data. Removing the recipes from a datapack removes the crafting route and leaves every rifle, flintlock and firecannon in the registry, in creative tabs and reachable by `/give` — and the mod's own Artillerist and Mercenary kits are built on firearm hits, so a working toggle would gut the class content this mod was wanted for.

**Two facts that are not the reason, recorded so nobody rediscovers them.** (1) **It is not on Modrinth at all.** `node scripts/mc.mjs find "mercenaries and artificers"` returns nothing, an unfaceted Modrinth search returns zero hits, and four slug guesses 404 — while control queries through the same endpoint resolve normally. It ships on CurseForge only (cleannrooster, 373,876 downloads). An empty `find` result here means "not on Modrinth", **not** "no build for our target"; reading it the other way would have closed this question on the wrong field. (2) **It requires `spell_engine [1.10.0,)`** per its own `META-INF/neoforge.mods.toml`, and this pack pins Spell Engine 1.9.15 — so it could not have loaded here today regardless.

**Counter-evidence** (the case for it, which lost): Artificer is a genuine 5e class the pack covers nowhere else; the mod is an actively released, permissively licensed Spell Engine add-on with the same architecture as the eleven RPG Series mods already admitted; and much of its content — pikes, armour sets, alchemy pouches, spell books, repeating crossbows — is entirely medieval-appropriate. Repeating crossbows are period-plausible and are *not* what cut it.

**Full record, with all evidence and the version cross-check:** `mercenaries-and-artificers` in [docs/mods/register.json](mods/register.json), rendered in [register.md](mods/register.md).

**Note on the siblings.** Death Knights is confirmed ruled out — Modrinth `death-knights` publishes Fabric-only for 1.20/1.20.1. **Oathsworn Paladins could not be confirmed to exist**: Modrinth returns zero hits for both "oathsworn paladins" and "oathsworn". It may be CurseForge-only as this mod is, or misnamed in the spec; either way the claim that it is "1.21.1 but Fabric-only" is unverified.

**Spec follow-up, not done here.** The foundation spec still lists this mod as "⚠️ Candidate — see caveat" in §10 and carries an open OQ-8 row in §11. Both now contradict this file and the register.

---

## OQ-9 · Sodium or Embeddium 🟢

**Question:** Which client-side rendering optimiser does the pack ship?

**Context:** The pack includes a performance mod set from day one, since a 50+ player server with heavy worldgen degrades in ways that are hard to unpick later. The server-side set is settled (FerriteCore, Lithium, ModernFix, ServerCore, Let Me Despawn, Clumps, Packet Fixer, Chunky, Noisium, Spark).

The client-side renderer is not. **Sodium and Embeddium conflict and cannot both be installed.** Sodium now supports NeoForge and is vastly more widely used (198M downloads); Embeddium is the NeoForge-native fork with a historically better record on mod compatibility — which matters more than usual here, given the size of this stack.

**Resolve by:** installing the full mod list and testing both. This is an empirical question, not a design one, and should not be decided on paper.

---

## OQ-10 · Equipment restriction — weapon, armour and item proficiency 🟢

**Question:** Can a mod gate which weapons, armour and items a character is
allowed to use, and should the pack ship one?

**Context:** 5e restricts equipment by proficiency. A Wizard picking up a
greatsword is not simply worse with it — they cannot meaningfully use it, and
casting in heavy armour fails outright. Minecraft has no such concept: any
player can equip and swing anything.

The [PHB races spec](superpowers/specs/2026-08-03-phb-races-design.md) initially
recorded this as a permanent divergence on the reasoning that implementing
proficiency ourselves would mean intercepting every equip and every attack,
which the foundation's performance budget rules out. **That reasoning only
covers building it ourselves.** It does not establish that no mod already does
it, and the mod landscape was never searched for one.

**What turns on it.** Seven race traits are currently deferred against this
question rather than cut: Dwarven Combat Training, Elf / Wood Elf / Drow Weapon
Training, Dwarven Armor Training, and the mechanical effect of Small size for
Halflings and Gnomes, which in 5e is precisely a heavy-weapon restriction. Far
more turns on it for classes — armour and weapon proficiency is a defining part
of nearly every 5e class, and without it the Wizard/Fighter distinction loses
one of its load-bearing pillars.

**Constraints:** must be NeoForge 1.21.1; must not require per-tick evaluation;
must compose with Better Combat, Spell Engine and the RPG Series equipment. As
always, evaluate on **both** Modrinth and CurseForge and confirm the loader
explicitly.

**Resolve by:** searching the mod landscape. This is a research question with a
yes/no answer, not a design decision. If nothing suitable exists, the traits
move back to the divergence register as genuine cuts.

**Status:** post-MVP. Explicitly does not block the races plan.

---

## OQ-11 · Skill proficiency gating crafting and enchanting 🟢

**Question:** Should the 18 skill proficiencies gate Minecraft's own crafting,
tool use and enchanting — and should some recipes be locked or restricted out of
the standard crafting table?

**Context:** The pack already advances 18 skill objectives by deeds, and the
foundation design points those at non-combat play. Today they feed nothing back:
a character with high Smithing crafts exactly what a character with none does.
Tying vanilla systems to them would close that loop and give non-combat
progression a visible payoff.

The shape sketched so far: certain tools or recipes restricted from the main
crafting table and gated behind a proficiency threshold or a station, with
enchanting similarly influenced. Nothing about the mechanism is decided —
whether gating is a hard lock or a success chance, whether it uses the existing
d20 skill check, which recipes are affected, and whether it is expressible in
datapack recipes and KubeJS or needs a mod.

**Two race traits are deferred against this** rather than cut: Dwarven tool
proficiency, and Rock Gnome's Tinker.

**Interaction to watch:** the foundation deliberately excludes non-combat
sources from character XP, so that grinding crafting cannot level a character.
Any design here must keep that separation intact — feeding skills, not levels.

**Also relevant:** the pack's setting constraint. Gating that reads as
industrial tech-tree progression rather than craft mastery would fail the
medieval-fantasy filter.

**Status:** post-MVP. Does not block the races plan.

---

## OQ-12 · Tool material tiers and the durability model 🟢

**Question:** Should the wood → stone → iron → gold → diamond → netherite
progression be reworked so every tier stays useful and the steps are
incremental? And should items stop degrading through use, losing durability on
death instead?

**Context:** Two related proposals, offered together with **Sunlit Valley** as
the reference implementation to study.

**On tiers:** vanilla's progression is steep and lopsided. Gold is a dead end,
stone is skipped, and the useful window for each tier is short. A flatter,
incremental curve would make more of the game's material progression matter,
which suits a pack where character build is meant to outweigh gear — the
foundation's own measuring stick is that a well-built character with mediocre
gear should beat a poorly-built character with excellent gear.

**On durability:** the proposal is that items do not degrade through normal use
— weapons and armour included — and instead lose durability on death. That
converts durability from a maintenance tax into a death penalty.

**This collides with two existing items and must be resolved alongside them,
not before:**

- **OQ-1 (death and resurrection)** is unresolved, and durability-on-death would
  become part of the death penalty. Deciding it here would pre-empt that
  question.
- **RPG Tweaks (Durability)** is already in the mod stack as a balance lever,
  and its role would change or disappear.

**Also relevant:** Apotheosis (OQ-7) generates affixed gear across rarity tiers.
A reworked material curve and an affix system both act on the same numbers, so
whichever ships second has to be tuned against the first.

**Resolve by:** studying how Sunlit Valley handles both, then deciding
durability jointly with OQ-1.

**Status:** post-MVP. No race trait depends on it. Does not block the races
plan.

---

## OQ-13 · Beasts, pets and animal companions 🟢

**Question:** Does the pack support animal companions, familiars and beast
bonds — and if so, through vanilla taming, a mod, or our own layer?

**Context:** 5e is full of this and it is not a fringe feature. Ranger's Beast
Master takes a companion as its subclass identity, Find Familiar is a Wizard
ritual, Find Steed is core to Paladins, Druids summon and shapeshift, and
**Animal Handling is one of the 18 skills the pack already tracks**. Several
class designs get noticeably thinner without it.

**Do not confuse this with the companion-NPC rejection below.** That decision
covers *humanoid hireling NPCs* and rested partly on the only viable mod
shipping firearm-wielding companions, which fails the setting filter. Beasts
raise none of that. What they do share is the other half of that rationale:

**The entity-load concern is real and applies here too.** Fifty players each
trailing a permanent companion entity is a hundred extra ticking mobs before any
mob spawns naturally. Any answer has to say what happens at that scale — despawn
rules, a summon that is temporary rather than permanent, a per-player cap, or
storing the companion as data rather than a live entity when not in use.

**Rung check first:** vanilla already tames wolves, cats, parrots, horses,
donkeys, llamas and axolotls, and already persists ownership. Some of this may
need nothing new. Establish what vanilla covers before evaluating a mod.

**One race trait is deferred against this** rather than cut: Forest Gnome's
Speak with Small Beasts. It was originally cut for want of a dialogue system,
but if a beast layer exists the trait may have a home in it that is not
dialogue-shaped — for example an Animal Handling bonus or a taming effect.

**Constraints:** NeoForge 1.21.1, verified on both Modrinth and CurseForge; must
pass the medieval-fantasy filter; must not evaluate per tick.

**Status:** post-MVP. Does not block the races plan. Worth resolving before the
Ranger and Druid class plans, which is the same sequencing note OQ-10 carries.

---

## OQ-14 · Hunger Tweaks changes natural regeneration, and nobody decided that 🟡

**Question:** Does the pack keep Hunger Tweaks' stock reduction to natural health regeneration, tune it, or cut the mod?

**Context:** Hunger Tweaks was admitted during the Phase 3 mod audit (2026-08-21) as part of §8.4's committed "RPG Tweaks" family. It was installed **at stock configuration**, per §8.4's instruction to add these at defaults. Reading the jar afterwards showed that its stock config **reduces natural regeneration** — a change nobody in this project chose and no spec requirement asks for.

That matters more here than it would in most packs. 5e's healing model is deliberate and load-bearing: hit dice on a short rest, full hit points on a long rest, and healing otherwise coming from spells, potions and class features. Vanilla Minecraft's passive regeneration already undercuts that model, and a mod quietly making passive regeneration *slower* pushes in the opposite direction from vanilla but not necessarily toward 5e — it may simply make attrition grindier without making rests matter more.

The interaction with OQ-4 (home qualification for long rest) is unexamined. Whatever is decided here should be decided together with how rests restore hit points, not separately.

**Resolve by:** deciding the 5e healing model first, then configuring Hunger Tweaks to serve it — or cutting the mod, if the vanilla curve plus the rest system is closer to 5e than the mod's curve is. Its admission record is in `docs/mods/register.md`.

---

## OQ-15 · The pack now has two party systems 🟡

**Question:** Which party/team system does the pack use — FTB Teams or Open Parties and Claims — and what happens to the other?

**Context:** Both are in the pack as of 2026-08-21, and neither was ever chosen against the other.

Open Parties and Claims was admitted in Phase 3 as Tier B infrastructure serving a §10 requirement. FTB Teams arrived separately, as a **transitive dependency of FTB Quests**, which §8.4 committed to. The overlap is an accident of dependency resolution rather than a decision.

Task 22's alternatives sweep could not settle it at the time: the entire FTB family is CurseForge-exclusive and returns HTTP 404 from the Modrinth API, so OPAC's strongest competitor could not be evaluated through the project's `find` tooling. That sweep was deliberately recorded as **UNDECIDED** rather than concluded in OPAC's favour, and this is the question it deferred.

What turns on it: party identity is what the quest system, land claims, and any future shared-rest or shared-XP rule will key off. Two systems means two answers to "who is in your party", and the 5e layer will eventually have to pick one.

**Resolve by:** deciding whether FTB Quests stays — it is the only reason FTB Teams is present — then choosing the survivor. If FTB Quests stays, check whether FTB Teams can be hidden, or whether OPAC can be configured to defer to it.

---

## OQ-16 · Bard — a PHB class the spec never lists 🟡

**Question:** Should the pack include a Bard class, and if so from where?

**Context:** Task 23's alternatives sweep (2026-08-21) found **Bard (RPG Series Plus)**, a 1.21.1 NeoForge mod in the same family as several classes the pack already ships — Berserker, Forcemaster, Paladins and Priests, Rogues and Warriors, Witcher, Elemental Wizards, Archers.

Bard is a core PHB class. It appears in **neither** the foundation spec's §10 nor the pack, while its siblings appear in both. That pattern suggests an omission rather than a decision, but nothing in the spec records it either way.

The mod was **reported and deliberately not added.** The admission protocol forbids admitting a mod because it looks useful: an addition needs a §10 requirement written down first, and adding a class is a scope change rather than a detail.

**Resolve by:** deciding whether the class roster in §10 is complete as written. If Bard belongs, it needs a §10 requirement and then the full Tier A admission protocol — exactly the route Artifacts took on 2026-08-20.

---

## OQ-17 · "Oathsworn Paladins" may not exist as described 🟢

**Question:** Is the mod named "Oathsworn Paladins" in foundation §10 real, and if not, what did §10 mean?

**Context:** Task 24 (2026-08-21) searched for it and got **zero Modrinth hits**. Control searches in the same session resolved other mods normally, so the empty result is real rather than a broken query.

Two readings, and the difference matters:

1. **It is CurseForge-only.** Precedent exists: Mercenaries and Artificers returned nothing from `find` and turned out to be CurseForge-exclusive with a current 1.21.1 NeoForge release, and the entire FTB family behaves the same way. An empty Modrinth result means *not on Modrinth*, never *no build exists*.
2. **§10 names a mod that does not exist**, or names it wrongly — in which case the requirement it was meant to serve is either unmet, or already served by something else in the pack. Paladins and Priests is present and admitted.

This is 🟢 because the pack already ships a paladin-capable class mod, so nothing is blocked. But an unverifiable name in §10 is a defect in the spec regardless of which reading is right.

**Resolve by:** searching CurseForge by hand. If it exists, run the admission protocol on it. If it does not, correct §10 and record which requirement Paladins and Priests actually satisfies.

---

## OQ-18 · Spell Engine has moved off Accessories, and the pack is pinned behind it 🟡

**Question:** Does the pack follow Spell Engine to 1.10.x, and what happens to the Accessories slot layer if it does?

**Context:** On 2026-08-20 Spell Engine shipped 1.10.0, and 1.10.1 the next day. Read from the jar manifest, not the project page:

- **1.9.15, which this pack pins:** requires `accessories`.
- **1.10.0 and 1.10.1:** `accessories` is **absent from the manifest entirely**; `curios` appears as **`type = "optional"`**.

Corroborating file evidence: 1.9.15 ships 7 files under `data/accessories/` and 0 under `data/curios/`; 1.10.0 ships 0 and 7.

Two things this is **not**. It is not a forced migration — Curios is optional, so 1.10.x would load with no Curios present. And Modrinth's API reports that same dependency as `required`, which is false; believing it produced a wrong entry in the mod register that had to be retracted, and became `CLAUDE.md` trap #13.

What is true and unresolved: Spell Engine is a §10 pillar — the spell system — the pack is pinned at 1.9.15, and upstream has left the Accessories camp. Only **one** mod in the pack requires Accessories, and it is Spell Engine itself, so the entanglement is smaller than it looks. Artifacts integrates with Accessories opportunistically rather than depending on it. **Accessories Compatibility Layer** exists (4.9M downloads) to run Curios-targeting mods under Accessories; it provides `accessories_compat_layer`/`tclayer`/`cclayer` but **not** the `curios` mod id, and its only 1.21.1 build is a prerelease from 2026-02-06. It is not installed.

Related and currently blocked: whether Artifacts' Accessories-routed slots consume a 5e attunement slot cannot be answered until the attunement layer exists at all. That is recorded against the `artifacts` register record and in §11.

**Resolve by:** deciding whether the spell system tracks upstream or holds. Holding costs nothing today and the gap grows; following means re-checking Artifacts' slot integration on the Curios path. Revisit when a Spell Engine fix you actually need lands only on 1.10+.

---

## Deferred by decision (not open questions)

Recorded so they are not mistaken for oversights:

- **Multiclassing** — permitted by 5e, deferred past v1 because it multiplies the balance surface substantially.
- **Guild, city, and affiliation systems** — explicitly future scope. Avoid decisions that foreclose them, but do not architect for them yet.
- **Companion / hireling NPCs** — rejected on entity load at 50+ players, and the only viable mod violates the setting constraint. **This covers humanoid hirelings only — animal companions and familiars are open, see OQ-13.**
- **Turn-based initiative** — rejected; fights the engine, no realistic path.
- **Iron's Spells 'n Spellbooks** — excluded from v1 to avoid two visible magic systems. Reversible at near-zero cost later.
- **Create** — permitted by the setting, excluded from v1 because it serves nothing in the core loop.
