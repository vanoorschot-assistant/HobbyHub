# HobbyHub

Landing page / portal for personal hobby projects, live at **[sebaslive.xyz](https://sebaslive.xyz)**.

A single static page: a header with two outbound links and a grid of project cards. No routing, no state management, no data fetching — everything lives in [`src/App.vue`](src/App.vue).

## Stack

- **Vue 3** + **Vite** — plain JavaScript, no TypeScript
- Static single-page app, served by **nginx** in Docker
- Single-file component (`src/App.vue`), mounted from `src/main.js`
- No backend, no database, no runtime dependencies beyond Vue

## Local dev

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # output in dist/
npm run preview   # serve the built dist/ locally
```

## How page changes are checked

A pull request that changes `src/`, `index.html`, `vite.config.js`,
`package.json`, `package-lock.json` or the screenshot script gets one
picture of the page before it is merged. The workflow
[`.github/workflows/screenshots.yml`](.github/workflows/screenshots.yml)
builds the site with the sample data (`VITE_AGENT_DESK_MOCK=1`), serves it
with `vite preview` on GitHub's runner, and
[`scripts/screenshots.mjs`](scripts/screenshots.mjs) takes `/` and `/agents`,
for a visitor and for the owner (`?viewer=owner`), at 1440 and 390 px wide in
a headless Chromium. The shots go on one image, uploaded as the run's artifact
`page-screenshots.png` and kept for 14 days. The link to the artifact only
works for someone logged in to GitHub.

The workflow runs the pull request's own code, so it gets no secrets and a
read-only token, and runs only on GitHub's runners. The picture shows the
sample data, never live data. While the pictures are taken, the pages may
load only from the local preview and from Google Fonts (`fonts.googleapis.com`
and `fonts.gstatic.com`, which `index.html` uses); anything else is blocked
and the run fails, naming what was blocked.

To make the picture yourself (Chromium from Playwright needed once):

```bash
npx playwright install chromium
VITE_AGENT_DESK_MOCK=1 npm run build
node scripts/screenshots.mjs page-screenshots.png
```

## Project structure

```
index.html      # HTML shell; loads Google Fonts (Space Mono + Material Symbols)
src/main.js     # createApp(App).mount('#app')
src/App.vue     # the entire page: template, card data, and all styling
nginx.conf      # SPA routing + gzip
Dockerfile      # node:20-alpine build stage -> nginx:alpine serve stage
```

## What this page links to

Project cards (defined in the `apps` array in `src/App.vue`):

| Project | URL |
|---|---|
| Family Calendar | https://calendar.sebaslive.xyz |
| Secret Share | https://secretshare.sebaslive.xyz |

Header buttons:

| Button | URL |
|---|---|
| GitHub | https://github.com/SebastiaanvanOorschot |
| Curriculum Vitae | https://resume.sebaslive.xyz |

Adding a project card means adding one entry (`href`, `icon`, `label`, `desc`) to the `apps` array — no other change needed.

## Conventions & styling

- **Colors** are CSS custom properties defined once in `:root` (`--bg`, `--surface`, `--border`, `--accent`, and the `--text-*` tokens). No hardcoded hex values outside `:root` — use the tokens.
- **Font** is [Space Mono](https://fonts.google.com/specimen/Space+Mono) (Google Fonts), applied on `body` for the whole page, with a monospace system fallback stack.
- **Icons** are [Google Material Symbols (Outlined)](https://fonts.google.com/icons) for generic icons such as the card icons, colored with `--accent`. Inline SVG is used only for brand logos that Material Symbols does not carry — currently just the GitHub button.

## Deployment

- **Platform:** Railway
- **URL:** https://sebaslive.xyz
- **Trigger:** push to `master` → Railway auto-builds the Dockerfile and deploys
- Purely static — the container is nginx serving the built `dist/`

The nginx config in [`nginx.conf`](nginx.conf) handles SPA routing via `try_files $uri $uri/ /index.html`, so any path falls back to `index.html`.
