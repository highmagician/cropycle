# @cropycle/landing-web

Static landing page served at the root `/` of the Cropycle Hosting domain.

- **Zero-build static HTML**: `index.html` + `landing-assets/` (`banner-landing-hero.webp`, `npc-grandpa.webp`).
- **PWA auto-launch**: When launched in standalone PWA mode, immediately redirects to `/play/farm`.
- **CI/CD**: Deployed alongside `game-web` (`/play/**` via `/game.html`), `admin-web` (`/admin/**`), and `game-api` (`/api/**`) on the same Firebase Hosting site.
