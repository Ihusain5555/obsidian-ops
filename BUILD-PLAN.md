# BUILD PLAN — Obsidian City (OO × GayZ splice)

Source of truth for scope. Every system from the owner's Game Splicer export (2026-07-17) is listed
here so nothing is lost. `[OO]` = from Obsidian Ops, `[GZ]` = from GayZ. Build order is OO-first, then
GZ layers, riskiest-coupled (subway) late. Batch mode: milestones run without a per-feature OK gate;
each ends build-passing with owner test steps.

Legend: `[x]` done · `[~]` partial · `[ ]` queued

---

## M1 — Open-city surface map  ✅ DONE (this session)
- [x] Rewrote `src/map.js` into an open two-district city block (120×120), OO night sky kept.
- [x] Street grid of 16 window-lit buildings (colliders + ray targets), lamp-lit avenue, ring road.
- [x] Preserved the exact `buildMap()` interface → `game.js`/`zombies.js` untouched, build green.
- [x] All buy stations relocated to streets; district barrier + 2 buyable gates keep OO's zone lock.
- [x] Verified in-browser: city renders, HUD intact, zombies spawn, player spawns at (0,0,50).
- Deferred to M10: the **subway underneath** (needs `player.js` y-clamp + `zombies.supportY()` changes).

## M2 — Menu → loadout hub + settings + config plumbing
- [ ] [OO] Keep cinematic title menu (animated title, scanlines/radial glow, disclaimer footer, How-to-play).
- [ ] [GZ] Fold loadout-hub INTO the OO menu: nickname, best-stats/records line, corner nav to meta panels.
- [ ] [GZ] Difficulty presets (Easy/Normal/Hard/Nightmare) → wire damage/spawn mults.
- [ ] [GZ] Loadout presets (Balanced/Runner/Tank) → wire player stat deltas.
- [ ] [GZ] Run mutators (Score Attack, Hardcore, Horde Rush, Loot Rush, Pure Gunplay, Boss Rush, Horde Mode).
- [ ] [OO] 3-slider settings baseline (sens/FOV/volume) → [GZ] tabbed panel (Language/Audio/Controls),
      separate music+SFX volumes, full key remapping (19 actions), colorblind mode, FPS-optimized toggle.
- [ ] [OO] CoD-style default binds primary; [GZ] survival binds added; all rebindable.
- [ ] [GZ] i18n scaffold (system + EN complete; other langs filled in M12).

## M3 — HUD merge
- [ ] [OO] Keep: skewed health bar + low-HP vignette, big round counter, points counter + floating feed,
      ammo/weapon cluster, perk badges + chip box, power-up timer chips, dynamic crosshair.
- [ ] [GZ] Add: status stack (armor/stamina/battery/XP + level badge), night·time·kills strip,
      session stats panel, consumables HUD row, boss health bar, status-effect indicators.
      NOTE (economy consolidation): HUD shows only ONE wallet — Points (OO's existing counter) — plus
      the XP level badge. No separate scrap/coins/gem readouts; Legacy shows on menu/death only.
- [ ] [GZ] Minimap (circular canvas radar) + compass strip.
- [ ] [GZ] Feedback/juice: hitstop frames, combo counter, low-health heartbeat, death cam, enemy health
      bars + stagger, night banner, screenshot key. [OO] keep hitmarker, tracers, particle blood, zombie flash.

## M4 — Player systems
- [ ] [OO] primary feel: free sprint, power slide, jet thrust-jump + fuel, camera-feel kit, passive regen,
      downed + Second Wind.
- [ ] [GZ] add: dash-dodge with i-frames, crouch stealth, armor pool + packs (layer over OO regen),
      infection debuff, third-person toggle. (Stamina: OO free-sprint stays primary; stamina governs dodge.)

## M5 — Enemy roster
- [ ] [OO] speed-caste horde + barricade windows + rise spawns + Abomination boss (base, kept).
- [ ] [GZ] 13-type roster (Shambler/Runner/Brute/Spitter/Crawler/Bloater/Screamer/Bomber/Swarmer/Sewer +
      Colossus/Patient Zero/Titan), elite variants, buried ambush spawns, telegraphed boss AoE,
      roaming Titan, screamer chain-enrage.

## M6 — Weapons & combat
- [ ] [OO] 7-gun buyable arsenal + ADS + spread/recoil + overclock + mystery crate/teddy + wall-buys +
      quick melee/frags (kept primary).
- [ ] [GZ] add: found-weapon acquisition option, UV weaken guns, stealth takedowns, weapon rarity tiers,
      attachments, auto-weapons (orbiting blade/homing/aura/lightning + evolves), weapon skins.
- [ ] [OO] headshots + crit rewards + damage-mult stacking (kept). [GZ] explosive props + hold-to-refill ammo station.

## M7 — Economy, perks & items   (CONSOLIDATED to 2 currencies + level bar, owner 2026-07-17)
- [~] **POINTS = the one in-run wallet** — already live from the OO core (earn per hit/kill/headshot/
      boss/repair; spend on perks/guns/ammo/box/overclock/gates/chips). Scrap & Coins are simply never
      added as separate wallets, so the consolidation is satisfied. PENDING: fold future consumables/
      attachments/run-stat-boosts onto Points with one unified price ladder once those shops exist.
- [ ] **XP = free level bar, not a wallet** — 1/kill (elite 4), fills `10 + level*6` → pick 1 of 3
      free upgrades (speed/HP/damage/stamina/armor + tradeoffs).
- [x] **GOLD COINS = meta currency — DONE (pulled forward 2026-07-17)** — persistent, earned
      10–100/regular + 500/boss (+25% SCAVENGER); key `obsidian-city-meta`. New `src/meta.js`; HUD gold
      readout + death-screen tally; GOLD UPGRADES menu panel with 5 permanent upgrades (Head Start,
      Vitality, Munitions, Fortune, Scavenger) applied on run start. Verified in-browser.
- [x] **Rebalance pass 1 — DONE** — start Points 500→650; Viper 1250→1000 (arm up in the bigger city).
      Full Points-ladder pass waits until consumables/attachments exist (can't balance missing rungs).
- [ ] Storefronts (all take Points): OO perk machines/wall-buys/box/overclock + a GZ-style trader for
      consumables/attachments + a "power" shelf for run stat-boosts. Perk draft + hidden synergies.
- [ ] [GZ] consumables belt; pity drop /10.
- [ ] [GZ] **Chests (3/night), invisible until active & ready to open** (owner note); rare/legendary rolls.
- Cosmetics (skins) leave the combat economy → achievements/bestiary or Legacy.

## M8 — Pacing & events
- [ ] [OO] discrete rounds + intermission + boss cadence (primary clock, kept).
- [ ] [GZ] layered on wall-clock: random night events, weather + lightning, airdrop race, cosmetic day/night.

## M9 — Special systems & modes
- [ ] [GZ] companion NPC (Ranged/Melee/Medic, trainable), drivable car, bounty board, rescue survivors,
      hidden true ending, Score Attack mode, Hardcore mode.

## M10 — World depth
- [ ] [GZ+owner] **Subway underneath** the city (vertical model: edit `player.js` y-clamp + `zombies.supportY()`;
      stairwells, underground level, spawns).
- [ ] [GZ] generator & streetlights, flashlight lure, interactive props (explosive cars etc.), audio-log lore trail.

## M11 — Audio
- [ ] [OO] keep synth SFX + drone ambience + distance-mixed groans.
- [ ] [GZ/owner] source CC0/CC-BY music loop + sampled zombie voices + hybrid SFX + ambient scare scheduler;
      keep a CREDITS ledger.

## M12 — Meta & progression
- [ ] [GZ] achievements + toasts, bestiary, permanent upgrades (legacy scrap), records on menu.
- [ ] [GZ] finish i18n language fill (20 languages) — reach multiplier.

## M13 — Visual identity & naming
- [ ] [OO] procedural art primary (kept). [GZ] optional: real building assets (Kenney CC0), bloom pass,
      "Neon Decay/found-footage" concept as a stretch restyle.
- [ ] **Choose a shippable game name** (replace "Obsidian City" placeholder) before any public move.

## M14 — Boot & loading
- [ ] [OO] keep mobile gate screen. [GZ] add a loading screen IF real assets are introduced (M11/M13).

---

### Resolved conflicts (binding)
- Overlaps resolve **OO primary, GZ additive** (owner note). Currency: **points** stay the in-game buy
  currency. Menu: OO style, GZ loadout-hub content folded in. Health: OO regen + GZ armor layer.
  Rounds: OO clock primary; GZ time events layered. Enemies: OO caste base + GZ roster on top.

### Design flags
- ✅ RESOLVED (2026-07-17): economy consolidated to 2 currencies (Points in-run + Legacy meta) + XP
  level bar. Scrap & Coins merged into Points; XP reclassified as a level meter, not a wallet.
- OPEN: dual clock (OO rounds + wall-clock weather/airdrop events) — verify it reads coherently in play.
