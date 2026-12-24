import { Marked, type Tokens } from 'marked';
import { SITE_URL } from '../config';

export type LegalPage = { fileName: string; html: string };
type Source = { name: string; text: string };

// Only these files are published; docs/legal/README.md holds private notes.
const NAME = /^(privacy-policy|terms|delete-account)\.([a-z]{2})\.md$/;

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Titles and descriptions are plain text: drop emphasis and link syntax.
const plain = (s: string) =>
  s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();

const marked = new Marked({ gfm: true });

function render({ text }: Source, doc: string, lang: string, siblings: string[], cssHref: string): LegalPage {
  const tokens = marked.lexer(text);
  const h1 = tokens.find((t): t is Tokens.Heading => t.type === 'heading' && t.depth === 1);
  const title = plain(h1?.text ?? doc);
  const desc = tokens.find((t): t is Tokens.Paragraph => t.type === 'paragraph' && plain(t.text).length >= 60);
  const description = plain(desc?.text ?? title).slice(0, 160);
  const fileName = `${doc}.${lang}.html`;
  const body = marked.parser(tokens);
  const nav =
    siblings.length > 1
      ? `<nav class="legal-lang">${siblings
          .map((l) => `<a href="${doc}.${l}.html" lang="${l}" hreflang="${l}"${l === lang ? ' aria-current="page"' : ''}>${l.toUpperCase()}</a>`)
          .join('')}</nav>`
      : '';
  const html = `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} — Travelo</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE_URL}/${doc}.${lang}">
<meta name="theme-color" content="#FFFFFF">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="icon" type="image/png" href="/favicon.png">
<link rel="stylesheet" href="${esc(cssHref)}">
</head>
<body class="legal">
<header class="legal-header">
<a class="legal-logo" href="/"><img src="/favicon.svg" alt="" width="28" height="28"><span>Travelo</span></a>
${nav}
</header>
<main class="legal-main">
${body}
</main>
</body>
</html>
`;
  return { fileName, html };
}

export function legalPages(files: Source[], cssHref: string): LegalPage[] {
  const docs = files.flatMap((f) => {
    const m = NAME.exec(f.name);
    return m ? [{ f, doc: m[1]!, lang: m[2]! }] : [];
  });
  return docs.map(({ f, doc, lang }) =>
    render(f, doc, lang, docs.filter((d) => d.doc === doc).map((d) => d.lang).sort(), cssHref),
  );
}
