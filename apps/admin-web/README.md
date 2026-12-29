# Cropycle Admin Web

Read-only Angular viewer for the game's item data, quest script order (story missions, seasonal
missions, NPC quest chains) and NPC dialogues. Data is imported directly from `apps/game-web`,
so it is always in sync with the game source.

```
npm install
npm start          # http://localhost:4300
npm run build:hosted   # base href /admin/ (served at <site>/admin)
```
