# OBSIDIAN OPS — project guardrails

Browser FPS inspired by the round-based zombies genre. Built with Vite + Three.js, deployed on Vercel.

## Integrity line

- This is an **original homage**, not a copy: no Activision/Treyarch assets, sounds, models, map layouts, character names, weapon names, or trademarks ("Call of Duty", "Black Ops", perk names, etc.) may appear in the game or its marketing.
- All code, art (procedural), and audio (WebAudio-synthesized) are original.
- Must never be monetized while any resemblance-based naming risk exists — revisit branding before any commercial move.

## Irreversible actions — stop and confirm first

- Deploying to production on Vercel (first deploy was pre-authorized by the initial request).
- Deleting or renaming the Vercel project or custom domains.
- Deleting source files or the `src/` directory.
- Changing the localStorage settings schema (would wipe players' saved settings).

## Definition of done (per feature)

- `npm run build` passes with no errors.
- The feature is verifiable in the browser via concrete test steps given to the owner (what to click/press, what should happen).
- No console errors during a normal run (menu → play → die → retry).

## Commands

- `npm run dev` — local dev server
- `npm run build` — production build to `dist/`
- `npm run preview` — serve the production build locally

## Architecture (all in `src/`)

- `main.js` — menus, settings, pointer-lock lifecycle
- `game.js` — game loop, shooting, buying, power-ups, rounds glue
- `player.js` — movement (sprint / slide / thrust-jump), collision, health
- `zombies.js` — zombie entities + round/spawn manager
- `weapons.js` — weapon stats + procedural viewmodels
- `map.js` — arena geometry, colliders, buy stations
- `hud.js` — DOM HUD | `audio.js` — synthesized SFX
