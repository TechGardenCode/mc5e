# mc5e

A Minecraft modpack that implements Dungeons & Dragons 5th Edition as faithfully as Minecraft allows.

## Premise

Medieval high fantasy. The feel of Baldur's Gate 3, Solasta, Neverwinter — party-scale adventuring, tactical combat, spellcasting, dungeon delving, character builds that matter.

The goal is not "a fantasy modpack." The goal is **5e mechanics running inside Minecraft**: you pick a race, you pick a class, you gain levels, you get the features that class gets, and those features do what the 5e ones do.

## Hard Constraints

**Target platform**
- Minecraft **1.21.1, pinned** — see note below
- **NeoForge** mod loader

> **Why pinned, not "1.21+".** Minecraft moved to calendar versioning after 1.21.11; the current release is 26.2. Verified against the Modrinth API on 2026-08-02: on 26.x there is no race mod, no spell mod, and no tactical combat mod. The modded RPG ecosystem settled on 1.21.1 as a de-facto LTS and is still actively shipping there. We will migrate eventually — until then, 5e logic lives in datapacks and KubeJS rather than mod-specific config so it survives the jump.

**Setting: fantasy only. No exceptions.**
- ✅ Magic, divine power, alchemy, runes, enchanting, summoning
- ✅ Mechanical/clockwork contraptions — gears, water wheels, windmills, pulleys, counterweights (Create-style is in bounds)
- ❌ Electricity, RF/FE power, energy cables, batteries
- ❌ Oil, fuel refining, chemistry-as-industry
- ❌ Computers, lasers, guns, robots, drones
- ❌ Space travel, dimensions themed as sci-fi, aliens
- ❌ Anything that reads as post-medieval technology

Rule of thumb: if a medieval blacksmith, wizard, or millwright couldn't plausibly build it, it doesn't belong.

## Core Gameplay Loop (the actual focus)

Everything else is secondary to getting this right:

1. **Character creation** — choose a **race** and a **class**
2. **Class identity** — each class plays differently and has real mechanical features (spell slots, rage, sneak attack, channel divinity, ki, etc.)
3. **Progression** — leveling grants class features, not just bigger numbers
4. **Adventure** — dungeons, encounters, loot, boss fights that reward the build you made
5. **Repeat** — the build you chose changes how you solve the next dungeon

## What We Want From 5e

Approximate as closely as the engine permits:

- Six ability scores (STR, DEX, CON, INT, WIS, CHA) with modifiers
- Races with mechanical traits (darkvision, resistances, innate abilities, speed)
- Classes with distinct resource systems and level-gated features
- Subclasses / archetypes where feasible
- Spell slots and prepared/known spellcasting
- Short rest / long rest recovery cycle
- Armor class, saving throws, d20-style resolution where it can be made to work

Where a 5e rule can't map cleanly onto Minecraft's real-time combat, we adapt it in spirit rather than force it.

## Explicitly Out of Scope (for now)

- HUD polish, minimaps, inventory tweaks, QoL — all addable later, none of it is the point
- Cosmetics, shaders, resource packs
- Multiplayer-specific infrastructure

Get the core loop right first.

## Play Model

Core gameplay loops are built for **2–5 human players** in a party with complementary classes. The pack must also run well on **50+ player servers**. No companion NPCs. Guild, city, and affiliation systems are future scope.

## Project Status

Design complete, pre-implementation.

| Doc | Purpose |
|---|---|
| `README.md` | This file — the vision |
| [`docs/superpowers/specs/2026-08-02-mc5e-foundation-design.md`](docs/superpowers/specs/2026-08-02-mc5e-foundation-design.md) | **The design spec** — platform, architecture, mechanics, mod stack |
| [`docs/open-questions.md`](docs/open-questions.md) | Open questions — each self-contained |
| [`docs/research/2026-08-02-mod-landscape.md`](docs/research/2026-08-02-mod-landscape.md) | Mod landscape research, all versions API-verified |
