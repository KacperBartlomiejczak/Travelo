import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const site = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));

try {
  const template = await readFile(site('dist/index.html'), 'utf8');
  const { buildPage } = await import(new URL('../dist-ssr/prerender.js', import.meta.url).href);
  await writeFile(site('dist/index.html'), buildPage(template, 'pl'));
  await mkdir(site('dist/en'), { recursive: true });
  await writeFile(site('dist/en/index.html'), buildPage(template, 'en'));
  await rm(site('dist-ssr'), { recursive: true, force: true });
} catch (err) {
  console.error(err);
  process.exit(1);
}
