# Travelo website

Static marketing site for Travelo (Vite + React 19 + TypeScript, Polish and English). The code is proprietary, all rights reserved.

## Commands

```
pnpm install
pnpm dev         # local dev server: Polish only, no prerendering, no head tags
pnpm test
pnpm typecheck
pnpm build       # outputs dist/; prerenders / (pl) and /en/ (en) through src/prerender.tsx and scripts/prerender.mjs
pnpm preview     # serves dist/ locally
```

## Where to change things

- Copy (pl/en): `src/i18n/pl.ts`, `src/i18n/en.ts`
- Store links, prices, contact email, legal URLs: `src/config.ts`
- Screenshots: `src/screenshots.ts` and `public/screenshots/`
- SEO tags: the language-specific ones (title, description, canonical, Open Graph, hreflang, JSON-LD) come from `src/head.ts` with texts from `meta` in the dictionaries; the shared ones are in `index.html`. `public/og-pl.jpg` and `public/og-en.jpg` are 1200x630. Also `public/robots.txt`, `public/sitemap.xml`
- Motion timing: page load in `src/styles/landing.css`; scroll reveals in `src/reveal.ts`; floating scroll and anchor glide in `src/smoothScroll.ts`
- Legal pages (public addresses without `.html`, e.g. `/privacy-policy.pl`, plus `terms`, `delete-account`, each in every language that has a file): generated at build time from `../docs/legal/<doc>.<lang>.md` by `src/legal/` (renderer `pages.ts`, Vite plugin `plugin.ts`, style `legal.css`). A new language is just a new `.md` file there; `docs/legal/README.md` is never published. They exist in `build` and `preview` but not in `dev` (dev serves the home page for these paths). The build fails if `docs/legal` is missing or yields no page. The 404 page comes from `src/legal/notFound.ts`, emitted by the same plugin.
- Security and cache headers: `public/_headers` (applied by Cloudflare only, not by `pnpm preview`)

## Deploy (Cloudflare Workers)

1. The Worker `travelo` is connected to the GitHub repository (Workers Builds): root directory `website`, build command `pnpm build`, deploy command `npx wrangler deploy`, deploys from `main`. The settings of the Worker are in `wrangler.jsonc`.
2. Build watch paths: `website/*` and `docs/legal/*` (the wildcards also match nested folders; the legal pages are built from `docs/legal`), so commits to the app do not rebuild the site.
3. If the build picks a wrong pnpm or Node version, set `PNPM_VERSION=12.11.2`; the Node version comes from `.node-version`.
4. The domain `gettravelo.app` is managed in the Cloudflare dashboard, which is why `wrangler.jsonc` has no `routes`.
5. The CSP in `public/_headers` allows only same-origin resources. If you add analytics, fonts from a CDN or embeds, extend it deliberately. No path may get `Cache-Control` from two rules, because Cloudflare joins repeated headers with a comma.

After the first deploy check: the headers are present, no CSP errors in the console, both languages, an unknown address returns 404 with the not-found page, `og-pl.jpg` and `og-en.jpg` load.
