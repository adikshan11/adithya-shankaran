import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const placeholder = '<div id="root"></div>';
const template = await readFile('dist/index.html', 'utf8');
if (!template.includes(placeholder)) throw new Error('root placeholder not found in dist/index.html');

const { render, routes } = await import(pathToFileURL('dist-ssr/entry-server.js').href);
const site = 'https://adithyashankaran.vercel.app';
const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
for (const [path, { title, description }] of Object.entries(routes)) {
  let page = template.replace(placeholder, () => `<div id="root">${render(path)}</div>`);
  if (path !== '/') {
    page = page
      .replace(/<title>[^<]*<\/title>/, () => `<title>${escape(title)}</title>`)
      .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*/g, (_, start) => start + escape(description))
      .replace(/(<meta property="og:title" content=")[^"]*/, (_, start) => start + escape(title))
      .replace(/(<link rel="canonical" href=")[^"]*/, (_, start) => start + site + path)
      .replace(/(<meta property="og:url" content=")[^"]*/, (_, start) => start + site + path);
    await mkdir(`dist${path}`, { recursive: true });
  }
  await writeFile(`dist${path === '/' ? '' : path}/index.html`, page);
  console.log(`prerendered ${path}`);
}
await rm('dist-ssr', { recursive: true, force: true });
