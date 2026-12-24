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
- Motion timing: page load in `src/styles/landing.css` and `src/entrance.ts` (start gate); scroll reveals in `src/reveal.ts`; floating scroll and anchor glide in `src/smoothScroll.ts`
- Legal pages (`/privacy-policy.pl.html`, `terms`, `delete-account`, each in every language that has a file): generated at build time from `../docs/legal/<doc>.<lang>.md` by `src/legal/` (renderer `pages.ts`, Vite plugin `plugin.ts`, style `legal.css`). A new language is just a new `.md` file there; `docs/legal/README.md` is never published. They exist in `build` and `preview` but not in `dev` (dev serves the home page for these paths). The build fails if `docs/legal` is missing or yields no page.
- Security and cache headers: `public/_headers` (applied by Cloudflare Pages only, not by `pnpm preview`)

## Deploy to Cloudflare Pages

1. Cloudflare dashboard, Workers & Pages, Create, Pages, connect the Git repository. Pages builds the production branch `main`, so the site goes live only after `website/` has been merged there; until then only preview deployments exist.
2. Settings:
   - Framework preset: None (or Vite), production branch `main`, root directory `website`, build command `pnpm build`, output directory `dist`.
   - Variables and Secrets, for Production and Preview: `PNPM_VERSION=12.11.2` (Pages does not read the pnpm version from the repo). The Node version comes from `.node-version`, so `NODE_VERSION` is not needed.
   - Build, Build watch paths, include `website/*` and `docs/legal/*` (the wildcards also match nested folders; the legal pages are built from `docs/legal`), so commits to the app do not rebuild the site.
3. Domain: the apex `gettravelo.app` needs its zone on Cloudflare. Add the site in Cloudflare, copy the existing DNS records first (mail records too), then change the nameservers at the registrar (name.com). After that add the custom domain in the Pages project, and redirect `<project>.pages.dev` to it with a Bulk Redirect.
4. Do not add a top-level `public/404.html`: without one, Pages serves `index.html` for unknown paths.
5. The CSP in `public/_headers` allows only same-origin resources. If you add analytics, fonts from a CDN or embeds, extend it deliberately. No path may get `Cache-Control` from two rules, because Pages joins repeated headers with a comma.

After the first deploy check: the headers are present (also `X-Robots-Tag: noindex` on the `pages.dev` address), no CSP errors in the console, both languages, an unknown path shows the page, `og-image.png` loads.
