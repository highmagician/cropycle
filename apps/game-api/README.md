# @cropycle/game-api

Static JSON backend (and future authoritative API) for Cropycle game content, served under `/api` on the same Firebase Hosting project (`cropycle` / `cropycle-stg`).

## Source of Truth

All game content lives in `content/*.json`:
- `items.json` — Seeds, crops, processed goods, currency, and quality multipliers
- `stations-tools.json` — Stations and tools
- `recipes.json` — Planting and processing recipes
- `seasons.json` — Seasons, festivals, and seasonal seed pools
- `npcs.json` — NPC definitions, placements, dialogues, and roaming list
- `quests.json` — Quest perks, NPC quest chains, and short quest pool
- `progression.json` — Meta upgrades and starting decks
- `missions.json` — Seasonal story missions and repeatable seasonal missions

## Commands

```bash
npm run build       # Validate & emit dist/api/v1/content/*.json
npm test            # Run schema & referential integrity tests
npm start           # Serve http://localhost:3001/api/v1/content/bundle
npm run deploy:stg  # Deploy only /api/** to cropycle-stg via Firebase Hosting REST API
npm run deploy:prod # Deploy only /api/** to cropycle via Firebase Hosting REST API
```
