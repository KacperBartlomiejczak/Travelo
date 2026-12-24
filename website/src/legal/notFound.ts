// The 404 page: static and bilingual, so it can be served at any depth. It is not a legal document and stays out of the sitemap.
export const notFoundPage = (cssHref: string) => `<!doctype html>
<html lang="pl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Nie ma takiej strony / Page not found — Travelo</title>
<meta name="robots" content="noindex">
<meta name="theme-color" content="#FFFFFF">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="icon" type="image/png" href="/favicon.png">
<link rel="stylesheet" href="${cssHref}">
</head>
<body class="legal">
<header class="legal-header">
<a class="legal-logo" href="/"><img src="/favicon.svg" alt="" width="28" height="28"><span>Travelo</span></a>
</header>
<main class="legal-main">
<section>
<h1>Nie ma takiej strony</h1>
<p>Adres jest błędny albo strona została przeniesiona.</p>
<p><a href="/">Przejdź na stronę główną</a></p>
</section>
<section lang="en">
<h2>Page not found</h2>
<p>The address is wrong or the page has moved.</p>
<p><a href="/en/">Go to the home page</a></p>
</section>
</main>
</body>
</html>
`;
