# Travelo website

Static marketing site for Travelo (Vite + React 19 + TypeScript, Polish and English). The code is proprietary, all rights reserved.

## Commands

```
pnpm install
pnpm dev         # local dev server
pnpm test
pnpm typecheck
pnpm build       # outputs dist/
pnpm preview     # serves dist/ locally
```

## Where to change things

- Copy (pl/en): `src/i18n/pl.ts`, `src/i18n/en.ts`
- Store links, prices, contact email, legal URLs: `src/config.ts`
- Screenshots: `src/screenshots.ts` and `public/screenshots/`
- SEO tags: `index.html` (keep in sync with `meta` in the dictionaries); `public/robots.txt`, `public/sitemap.xml`
- Security and cache headers: `public/_headers` (applied by Cloudflare Pages only, not by `pnpm preview`)

## Deploy to Cloudflare Pages

1. Cloudflare dashboard, Workers & Pages, Create, Pages, connect the Git repository.
2. Settings:
   - Framework preset: None (or Vite)
   - Production branch: `main`
   - Root directory: `website`
   - Build command: `pnpm build`
   - Build output directory: `dist`
   - Environment variables (Settings, Variables and Secrets, for Production and Preview): `NODE_VERSION=22` and `PNPM_VERSION=12.11.2`. The v3 build image defaults to pnpm 10 and ignores `engines` in `package.json`; set the versions explicitly.
   - Cloudflare installs the dependencies from `website/pnpm-lock.yaml` before running the build command.
3. After the first deploy: Pages project, Custom domains, add `gettravelo.app` (and optionally `www`, redirected to the apex).
4. Do not add a top-level `public/404.html`: without one, Pages serves `index.html` for unknown paths.
5. The CSP in `public/_headers` allows only same-origin resources. If you add analytics, fonts from a CDN or embeds, extend it deliberately.
