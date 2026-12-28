# Cropycle Content Editor

Angular app for editing NPC scripts (profiles + dialogues), items/cards, and seasonal mission scripts.
It imports the game's data directly from `apps/game-web`, keeps edits in `localStorage`, and exports
drop-in `.ts` files (`npcs.data.ts`, `items.data.ts`, `stations-tools.data.ts`, `seasonal-missions.script.ts`).

```
npm install
npm start      # http://localhost:4300
npm run build
```
Export, then replace the files in `apps/game-web/src/app/core/{data,constants}`. Doc comments in those
files are not preserved by the generated output; use the JSON export/import as a backup.
