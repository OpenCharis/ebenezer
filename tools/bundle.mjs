// Pack the prototype into one HTML file that can be shown to readers without publishing it.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {precache} from './precache.mjs';
const root = new URL('../prototype/', import.meta.url), out = new URL('../output/', import.meta.url);
const text = path => readFileSync(new URL(path, root), 'utf8');
const data = (path, type) => `data:${type};base64,` + readFileSync(new URL(path, root)).toString('base64');
const icon = data('icons/ebenezer.svg', 'image/svg+xml');
const css = text('app.css').replace(/url\(([^)]+)\)/g, (_, path) => `url(${data(path, 'font/woff2')})`);
let html = text('index.html');
writeFileSync(new URL('LICENSE.txt', root), readFileSync(new URL('../LICENSE', root)));
writeFileSync(new URL('precache.js', root), precache());
const safe = code => code.replaceAll('</script', '<\\/script'), hash = code => `'sha256-${createHash('sha256').update(code).digest('base64')}'`;
const files = [...html.matchAll(/<script defer src="([^"]+)"><\/script>\s*/g)], look = safe(text('look.js'));
const code = safe(files.map(([, path]) => text(path)).join('\n'));
for (const [tag] of files) html = html.replace(tag, '');
html = html
  .replace(/default-src 'self';/, `default-src 'none'; script-src ${hash(look)} ${hash(code)}; style-src 'unsafe-inline'; img-src data:; font-src data:;`)
  .replace(/<link rel="manifest"[^>]*>\s*/, '')
  .replace('<script src="look.js"></script>', () => `<script>${look}</script>`)
  .replace('<link rel="stylesheet" href="app.css">', () => `<style>${css}</style>`)
  .replaceAll('icons/ebenezer.svg', icon)
  .replace('icons/ebenezer-180.png', data('icons/ebenezer-180.png', 'image/png'))
  .replace('</body>', () => `<script>${code}</script>\n</body>`);
mkdirSync(out, {recursive: true});
writeFileSync(new URL('ebenezer-prueba.html', out), html);
console.log('output/ebenezer-prueba.html', Math.round(html.length / 1024) + ' KB');
