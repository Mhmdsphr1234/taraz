# Deploying Taraz on Cloudflare (free plan)

One Worker named **`taraz`** serves both the PWA and the sync API on one origin:

* `https://taraz.lmnop.dpdns.org/` – the web app (`dist/`, with service worker and manifest: installable, offline after first load)
* `https://taraz.lmnop.dpdns.org/api/*` – sync protocol v2 (`server/src/http.ts` + `server/src/core.ts`)
* Durable Object class **`SyncSpace`** (SQLite-backed, free plan), binding `SPACE`, one instance per sync space
  (`idFromName(spaceId)`), migration tag `v1`.
* Custom domain `taraz.lmnop.dpdns.org` (zone `lmnop.dpdns.org` on the same Cloudflare account). `workers_dev` is off
  (workers.dev is filtered in Iran).

The built site is **embedded in the Worker** as a generated module (`worker/build-site.mjs` → `worker/src/site.gen.ts`,
git-ignored) instead of Workers static assets, so a deploy is a single script upload (~870 KB gzip, limit 3 MB).
Hashed `/assets/*` are served `immutable`; `index.html`, `sw.js`, the manifest revalidate (ETag).

## Deploy

```bash
npm ci && npm run build                 # web build -> dist/
node worker/build-site.mjs              # embed dist/ into the Worker
cd worker
CLOUDFLARE_API_TOKEN=<token with Workers Scripts:Edit + Workers Routes/Custom Domains> \
CLOUDFLARE_ACCOUNT_ID=<account id> npx wrangler@4 deploy
```

## Checks

```bash
node scripts/live-sync-check.mjs https://taraz.lmnop.dpdns.org   # PWA installable/offline + two-device sync + ciphertext-only + cleanup
node scripts/sync-browser-check.mjs                              # same checks against the local Node server
```
