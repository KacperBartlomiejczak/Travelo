import { SITE_URL, homePath } from './config';
import { dicts, type Lang } from './i18n';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const LOCALE: Record<Lang, string> = { pl: 'pl_PL', en: 'en_US' };

// The language-specific part of <head>; buildPage puts it where index.html has its marker.
export function headTags(lang: Lang): string {
  const { title, description, ogAlt } = dicts[lang].meta;
  const url = `${SITE_URL}${homePath(lang)}`;
  const other = lang === 'pl' ? 'en' : 'pl';
  // `<` is escaped so no text can close the script tag.
  const ld = JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebSite', name: 'Travelo', url: `${SITE_URL}/` }).replace(/</g, '\\u003c');
  return [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<link rel="alternate" hreflang="pl" href="${SITE_URL}${homePath('pl')}" />`,
    `<link rel="alternate" hreflang="en" href="${SITE_URL}${homePath('en')}" />`,
    `<link rel="alternate" hreflang="x-default" href="${SITE_URL}${homePath('en')}" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${SITE_URL}/og-${lang}.jpg" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${esc(ogAlt)}" />`,
    `<meta property="og:locale" content="${LOCALE[lang]}" />`,
    `<meta property="og:locale:alternate" content="${LOCALE[other]}" />`,
    `<script type="application/ld+json">${ld}</script>`,
  ].join('\n    ');
}
