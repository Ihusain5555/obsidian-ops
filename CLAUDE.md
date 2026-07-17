# OBSIDIAN CITY — project guardrails & v1 direction

Browser round-based zombies FPS. **This branch (`feature/city-splice`) is the merged game**: the
Obsidian Ops core with 84 systems spliced in from the GayZ reference, per the owner's Game Splicer
export (2026-07-17). Built with Vite + Three.js.

> Working title only. **"Obsidian City" is a placeholder** — a final name must be chosen before any
> public/commercial move (see Integrity line). The reference project's name ("GayZ") must never ship.

## Integrity line

- **Original homage, never a copy.** No Activision/Treyarch assets, sounds, models, map layouts,
  character names, weapon names, or trademarks ("Call of Duty", "Black Ops", perk names, etc.) may
  appear in the game or its marketing.
- **Borrowed assets must be CC0/owned and credited.** The GayZ reference ships CC0 audio ("Oldschool
  Horror Theme" by josepharaoh99; "Zombies Sound Pack" by artisticdude) and CC0 models (Kenney City
  Kit). These are legally safe to reuse *with attribution kept in a CREDITS file*. Prefer sourcing our
  own high-quality open-source (CC0/CC-BY) audio per the owner's note; keep a credits ledger.
- All original code, procedural art, and synthesized audio remain original.
- **Never monetized while any resemblance-based naming risk exists** — revisit branding first.

## Irreversible actions — STOP and confirm before doing

- Deploying to production on Vercel.
- Deleting or renaming the Vercel project or custom domains.
- Deleting source files or the `src/` directory (renaming/refactoring modules is fine on a branch).
- **Changing an existing localStorage schema.** Current key `obsidian-ops-settings` holds live player
  settings — do not mutate its shape. New systems (meta progress, achievements, bestiary, records)
  MUST use NEW additive keys, never overload the settings object.
- Force-pushing, or merging `feature/city-splice` into `main` (that replaces the shipping game).
- Backing up any player save file before touching save/load code.

## Definition of done (per feature / milestone)

- `npm run build` passes with no errors.
- Verifiable in the browser via concrete owner test steps (what to click/press, what should happen).
- No NEW console errors during a normal run (menu → play → die → retry). Note: a "pointer lock"
  console error only appears under headless automation; it does not occur for a real click.

## Commands

- `npm run dev` — local dev server (http://localhost:5173)
- `npm run build` — production build to `dist/`
- `npm run preview` — serve the production build locally

## Architecture

Current (Obsidian Ops core, `src/`): `main.js` (menus/settings/pointer-lock), `game.js` (loop, shooting,
buying, power-ups, rounds), `player.js` (movement/collision/health), `zombies.js` (Zombie + Horde),
`weapons.js` (stats + procedural viewmodels), `map.js` (arena geometry/colliders/interactables),
`hud.js` (DOM HUD), `audio.js` (synth SFX).

As GayZ systems land, new self-contained systems get their own files (e.g. `minimap.js`, `weather.js`,
`companion.js`, `meta.js`, `achievements.js`), following GayZ's modular `src/game/*` pattern, without
disturbing the OO core's public shapes. `map.buildMap()` returns a fixed interface
(`colliders, solidMeshes, interactables, gates, riseSpawns, doors, boxSpots, setBoxActive, setPowered,
reset, playerSpawn, arenaHalf`) — preserve it so the loop and zombie AI stay decoupled from geometry.

## v1 DIRECTION — the confirmed splice

**Spine = Obsidian Ops. GayZ bolts on and is restyled to the OO look.** From the owner's splicer notes,
these resolutions are binding for every overlap:

- **OO is primary; GZ is additive.** Round-based loop (kill-all-to-advance + intermission),
  headshot gunplay with ADS, dynamic crosshair, and OO's orange-on-blue-black identity stay primary.
  GZ layers (weather, events, day/night, companion, vehicle, meta, minimap, roster variety) sit on top.
- **Currency — CONSOLIDATED to 2 wallets + a level bar** (owner decision 2026-07-17):
  - **POINTS** — the single in-run wallet (resets on death). Merges OO points + GZ scrap + GZ coins.
    Earn from every hit/kill/headshot/boss/repair (plus former scrap sources: bounties, rescue,
    airdrop; elites/bosses pay bonus Points). Spend on EVERYTHING in-run: perks, guns, ammo, mystery
    box, overclock, gates, chips, consumables (former trader stock), attachments, and run-long stat
    boosts (former coin shop). Needs one unified price ladder in M7.
  - **XP = a level bar, not a wallet.** Earn 1/kill (elite 4); fills `10 + level*6`; each level → pick
    1 of 3 FREE upgrades. Never spent.
  - **GOLD COINS** — the cross-run meta currency (persists; rebrand of "Legacy"). **IMPLEMENTED.**
    Earned directly on every kill (10–100 per regular zombie, 500 per boss; +25% with SCAVENGER),
    banked forever, spent on permanent upgrades in the menu's GOLD UPGRADES panel. Stored under the new
    localStorage key `obsidian-city-meta` (settings schema untouched). Every kill pays twice: Points to
    spend this run + Gold to keep.
  - Cosmetics (skins) leave the combat economy → achievements/bestiary or Gold Coins.
- **Menu:** keep OO's cinematic menu **style**, but incorporate the GZ loadout-hub content
  (difficulty, loadout, mutators, companion role, nickname, records, meta panels) into it. Don't lose
  features.
- **Sky/atmosphere:** keep OO's night sky (dark blue-black, FogExp2, starfield, moon) — done in `map.js`.
- **Map:** remake with BOTH maps in mind, **prioritizing an open city block with a subway underneath.**
  Surface city is live (`map.js`); the subway is a separate milestone (needs vertical-model changes in
  `player.js` y-clamp and `zombies.supportY()`).
- **Chests:** a chest must be **invisible until it is active and ready to open**.
- **Audio:** source our own high-quality open-source (CC0/CC-BY) audio; keep credits.
- **Enemies/roster:** OO's speed-caste horde is the base; GZ's 13 types, elites, ambush spawns,
  telegraphed boss AoE, roaming Titan, screamer enrage layer on.

The full feature ledger (every picked OO + GZ system, mapped to milestones with status) lives in
**`BUILD-PLAN.md`** — that is the source of truth for scope, so nothing gets lost.

## Design flags (raised, not yet decided by owner)

- ~~Four economies is a lot~~ **RESOLVED (2026-07-17):** consolidated to 2 wallets (Points in-run,
  Gold Coins meta — built) + XP as a level bar. See the Currency bullet under v1 DIRECTION.
- **Round-based loop vs GZ's timed nights + weather/airdrop/day-night** were both picked. Resolution:
  OO rounds drive progression; GZ time-based events (weather, airdrop, night events, day/night light)
  run on wall-clock timers layered over rounds. Flag if that dual clock feels incoherent in play.
- **Two control schemes** were both picked; default = OO bindings, with GZ's actions added and all keys
  rebindable (GZ full-remap feature). No conflict once remapping ships.

## Working process (this build)

Batch mode is ON (owner authorized). Build proceeds as milestones (see BUILD-PLAN.md) with **no per-
feature OK gate**, but: irreversible-action stops still hold, each milestone ends build-passing with
owner test steps, and work lands on `feature/city-splice` (never directly on `main`).
