# HobbyHub

Landing page / portal for all personal hobby projects at **sebaslive.xyz**.

## Stack
- Vue 3 + Vite + Vue Router (plain JS, no TypeScript)
- Static single-page app served by nginx in Docker

## Pages
| Route | File | What |
|---|---|---|
| `/` | `src/views/HomeView.vue` | Project cards with the typing terminal panel; agent desk card on top |
| `/agents` | `src/views/AgentsView.vue` | Agent desk: what the agents on the home server are doing |

The agent desk reads `/api/agent-desk/feed.json` for the first paint, then
the live stream `/api/agent-desk/stream`. Format and rules:
`docs/agent-desk-feed.md`. Never filter private data in the page: the server
sends the public or the full feed. With the full feed the page also shows a
"System docs" button to `/docs/`. Those docs are not in this repo: a separate
container serves them, only on ops.sebaslive.xyz. With the public feed the
page links to the public technical docs at `https://sebaslive.xyz/docs/`
instead; those are not in this repo either.

## Deployment
- A push to `master` builds the image on GitHub's runners
  (`.github/workflows/images.yml`) and pushes it to
  `ghcr.io/sebastiaanvanoorschot/hobbyhub`.
- The web VM on the home server pulls new images every few minutes and serves
  them through a Cloudflare Tunnel. Nothing in this repo can reach the server.
- No backend, no database in this repo.

## Projects linked from this page
| Project | URL |
|---|---|
| Agenda Calendar | https://calendar.sebaslive.xyz |
| SecretShare | https://secretshare.sebaslive.xyz |
| Resume | https://resume.sebaslive.xyz |

## Local dev
```bash
npm install
npm run dev       # http://localhost:5173 — agent desk uses mock data here
npm run build     # output in dist/
```
`/agents?viewer=owner` in dev shows the full (owner) feed from the mock;
`?scene=quiet` and `?live=0` show the other states.

## Notes
- nginx config is in `nginx.conf` — SPA routing via `try_files $uri $uri/ /index.html`
- Shared colours and base styles: `src/styles/base.css`
