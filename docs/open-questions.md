# mc5e — Open Questions

Undecided items carried out of the [foundation design spec](superpowers/specs/2026-08-02-mc5e-foundation-design.md).

**Each entry is self-contained.** You should be able to read any single one cold, without the spec or prior conversation, and understand what is being asked and what turns on it.

**Project one-liner:** mc5e is a Minecraft modpack implementing D&D 5e as faithfully as the engine allows — medieval high fantasy, no technology. NeoForge, Minecraft 1.21.1 pinned. Built for 2–5 player parties, running on 50+ player servers.

**Status legend:** 🔴 blocks other work · 🟡 needed before v1 · 🟢 can ship without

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

## OQ-8 · Mercenaries and Artificers: firearms check 🟢

**Question:** Does the Mercenaries and Artificers mod contain firearms, and can it be included?

**Context:** The pack enforces an absolute setting constraint: medieval high fantasy, no technology, and specifically no guns. This has already disqualified one mod outright (the only viable companion-NPC mod ships firearm-wielding companion roles).

**Mercenaries and Artificers** (RPG Series Plus family) is verified available on NeoForge 1.21.1, updated 2026-07-24, and is a Spell Engine add-on so it composes with the rest of the stack. Artificer is also a genuine 5e class, which makes it a natural fit on paper. **However, its own description promises "quality weapons and gadgets,"** which may mean firearms.

**Resolve by:** inspecting the mod's item registry. If it ships guns and they cannot be config-stripped, reject it.

**Note:** two sibling mods in this family are already ruled out — Oathsworn Paladins is 1.21.1 but Fabric-only, and Death Knights caps at 1.20.1 Fabric/Quilt despite 6.6M downloads.

---

## OQ-9 · Sodium or Embeddium 🟢

**Question:** Which client-side rendering optimiser does the pack ship?

**Context:** The pack includes a performance mod set from day one, since a 50+ player server with heavy worldgen degrades in ways that are hard to unpick later. The server-side set is settled (FerriteCore, Lithium, ModernFix, ServerCore, Let Me Despawn, Clumps, Packet Fixer, Chunky, Noisium, Spark).

The client-side renderer is not. **Sodium and Embeddium conflict and cannot both be installed.** Sodium now supports NeoForge and is vastly more widely used (198M downloads); Embeddium is the NeoForge-native fork with a historically better record on mod compatibility — which matters more than usual here, given the size of this stack.

**Resolve by:** installing the full mod list and testing both. This is an empirical question, not a design one, and should not be decided on paper.

---

## Deferred by decision (not open questions)

Recorded so they are not mistaken for oversights:

- **Multiclassing** — permitted by 5e, deferred past v1 because it multiplies the balance surface substantially.
- **Guild, city, and affiliation systems** — explicitly future scope. Avoid decisions that foreclose them, but do not architect for them yet.
- **Companion / hireling NPCs** — rejected on entity load at 50+ players, and the only viable mod violates the setting constraint.
- **Turn-based initiative** — rejected; fights the engine, no realistic path.
- **Iron's Spells 'n Spellbooks** — excluded from v1 to avoid two visible magic systems. Reversible at near-zero cost later.
- **Create** — permitted by the setting, excluded from v1 because it serves nothing in the core loop.
