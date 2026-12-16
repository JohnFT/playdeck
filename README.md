# PlayDeck

**Presentations you play.** PlayDeck turns a talk into a game: the presenter walks an illustrated world on the
big screen, stops at checkpoints to tell each part of the story (with speaking helps), and the audience answers
themed mini-games on their phones — live ranking, rewards and a Millionaire-style final.

The first deck is **My Bucket List Adventure**: an English-practice presentation through seven bucket-list dreams
(English academy, tech company, golf club, music studio, summer house, cattle farm, European trip).

**Status:** complete deck playable live — QR lobby, phones play a themed mini-game at each checkpoint (server
scoring, ranking, reconnection, rewards) and the Millionaire final (ladder, lifelines, podium). Also playable
alone in practice mode. See `docs/PRODUCT_REQUIREMENTS.md` and `docs/BACKLOG.md`.

## Deploy (static web + Render)
- **Web → Cloudflare Pages / Netlify / Vercel.** `npm run build:static` builds a static site into
  `apps/web/dist/static/browser` (with `_redirects` for Cloudflare/Netlify and `vercel.json` for Vercel).
  Install command: `npm ci && npm --prefix apps/web ci`. Set `PLAYDECK_API_URL` to the API's URL to enable
  live mode; without it the site runs in practice mode.
- **Live API → Render.** Static hosts can't keep websockets open, so the NestJS + Socket.IO server runs on Render
  (`render.yaml`). Set `PUBLIC_WEB_URL` to the web URL so the join QR code points to it. Free Render sleeps when
  idle: opening `/host` wakes it — do it a couple of minutes before presenting.

## Present live (John on the big screen, audience on phones)
```bash
npm run live      # repo root — prints the presenter URL and the phone URL
```
Phones must be on the same Wi-Fi. Open the presenter URL on the projector computer, create a session, show the QR.
Games are saved continuously in `apps/api/data/`; if a server crashes it restarts by itself and everyone
reconnects with their score. Final results are archived in `apps/api/data/results/`.

## Run (development)
```bash
cd apps/web && npm install && npm start          # dev server → http://localhost:4200/practice
# or production SSR:
npm run build && PORT=4000 node dist/web/server/server.mjs
```
For access from other devices add their host: `NG_ALLOWED_HOSTS=192.168.1.20 node dist/web/server/server.mjs`.

## Test
```bash
npm install && npm test                 # repo root: Vitest — rules, config integrity, engine (35 tests)
cd apps/web && npx ng lint
cd e2e && npm install && npx playwright install chromium && npx playwright test   # builds + serves SSR
```

## Assets
Originals in `design/` are never modified. Regenerate prepared assets and the typed manifest with
`(cd tools/asset-pipeline && npm install) && npm run assets`. What exists, what was extracted and **what is
still missing** (notably the John character art): `docs/ASSET_INVENTORY.md`.

## Layout
`apps/web` Angular 22 SSR app · `packages/*` shared models, rules, socket contracts, adventure content ·
`tools/asset-pipeline` sprite extraction · `e2e` Playwright · `docs` design + architecture.
