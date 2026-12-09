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
npm ci                                  # wrangler is pinned in worker/package-lock.json (updated by Dependabot)
CLOUDFLARE_API_TOKEN=<token with Workers Scripts:Edit + Workers Routes/Custom Domains> \
CLOUDFLARE_ACCOUNT_ID=<account id> npx wrangler deploy
```

## Security headers

Every page response carries the headers from `server/src/headers.ts` (`SITE_SECURITY_HEADERS`):
a strict `Content-Security-Policy` (`script-src 'self'`, no inline scripts or eval, `frame-ancestors 'none'`,
`object-src 'none'`, `connect-src 'self' https:` so users can point the app at their own https sync server),
`Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
`Referrer-Policy: no-referrer`, `Permissions-Policy` (camera only for the QR scanner), COOP and CORP `same-origin`.
API responses are `no-store` with `default-src 'none'`. CORS on the public Worker is exact-match: `app://taraz` (Windows),
`https://localhost` / `capacitor://localhost` (Android); the web app itself is same-origin. Check after a deploy:

```bash
curl -sI https://taraz.lmnop.dpdns.org/ | grep -iE 'content-security|strict-transport|x-frame|x-content|referrer|permissions'
curl -s -o /dev/null -D - -X OPTIONS -H 'Origin: https://evil.example' https://taraz.lmnop.dpdns.org/api/sync/push | grep -i access-control-allow-origin  # must print nothing
```

The self-hosted Node server sends the same headers minus HSTS / `upgrade-insecure-requests` (`SELF_HOSTED_SITE_HEADERS`),
because it is often reached over plain `http://` on a home network.

## Checks

```bash
node scripts/live-sync-check.mjs https://taraz.lmnop.dpdns.org   # PWA installable/offline + two-device sync + ciphertext-only + cleanup
node scripts/sync-browser-check.mjs                              # same checks against the local Node server
```
