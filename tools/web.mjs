// Build the website in output/web: the app, its privacy pages and what a host needs. It never uploads anything.
// Without an address and a contact the result is a draft that search engines skip.
import {cpSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {precache} from './precache.mjs';
const root = new URL('../', import.meta.url), out = new URL('output/web/', root);
const read = path => readFileSync(new URL(path, root), 'utf8'), write = (path, text) => writeFileSync(new URL(path, out), text);
const pages = {
  es: {from: 'PRIVACIDAD.md', to: 'privacidad.html', open: 'Abrir Ebenezer'},
  en: {from: 'PRIVACIDAD.en.md', to: 'privacy.html', open: 'Open Ebenezer'}
};
const names = {es: 'Español', en: 'English'};
const safe = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const inline = text => safe(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2">$1</a>');
// `base` is only needed by the page for mistyped addresses, which can appear at any depth.
const frame = (lang, title, body, base = '') => `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; form-action 'none'; base-uri 'none'">
  <meta name="referrer" content="no-referrer">
  <title>${title} · Ebenezer</title>
  <link rel="icon" href="${base}icons/ebenezer.svg" type="image/svg+xml">
  <link rel="stylesheet" href="${base}page.css">
</head>
<body>
${body}
</body>
</html>
`;

// The documents only use headings, paragraphs, lists, bold and links.
export function privacy(lang) {
  const {from, open} = pages[lang], other = lang === 'es' ? 'en' : 'es', [, title, ...blocks] = read(from).trim().split(/\n{2,}/);
  const body = blocks.map(block => block.startsWith('## ') ? `  <h2>${inline(block.slice(3))}</h2>`
    : block.startsWith('- ') ? `  <ul>\n${block.split('\n').map(line => `    <li>${inline(line.slice(2))}</li>`).join('\n')}\n  </ul>` : `  <p>${inline(block)}</p>`).join('\n');
  return frame(lang, inline(title.slice(2)), `<header><a href="./#/${lang}"><img src="icons/ebenezer.svg" alt="">${open}</a><a href="${pages[other].to}" lang="${other}" hreflang="${other}">${names[other]}</a></header>
<main>
  <h1>${inline(title.slice(2))}</h1>
${body}
</main>`);
}

// The address of the folder that holds the app. Installing and working offline need https.
export function place(address) {
  if (!address) return '';
  const url = new URL(address);
  if (url.protocol !== 'https:' || !url.pathname.endsWith('/') || url.search || url.hash) throw new Error('The address must look like https://name.example/folder/');
  return url.href;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const address = place(JSON.parse(read('web/site.json')).address), missing = [], base = address ? new URL(address).pathname : '/';
  if (!address) missing.push('the address, in web/site.json');
  if (/pendiente de añadir/.test(read(pages.es.from)) || /to be added/.test(read(pages.en.from))) missing.push('the contact, in PRIVACIDAD.md and PRIVACIDAD.en.md');
  if (/es un borrador/i.test(read(pages.es.from)) || /is a draft/i.test(read(pages.en.from))) missing.push('the date of the final privacy text, in the same two files');
  const title = 'Ebenezer · Charis', about = 'Ora por los tuyos y recuérdalo. Pray for your people and remember.';
  const robots = '  <meta name="robots" content="noindex">\n', page = read('prototype/index.html');
  if (!page.includes(robots)) throw new Error('index.html should carry noindex. Only the finished website drops it.');
  const shared = [`<link rel="privacy-policy" hreflang="es" href="${pages.es.to}">`, `<link rel="privacy-policy" hreflang="en" href="${pages.en.to}">`,
    `<meta property="og:type" content="website">`, `<meta property="og:title" content="${title}">`, `<meta property="og:description" content="${about}">`,
    ...address ? [`<link rel="canonical" href="${address}">`, `<meta property="og:url" content="${address}">`, `<meta property="og:image" content="${address}share.png">`,
      '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">',
      '<meta property="og:image:alt" content="Ebenezer. Tres tarjetas de color, una por persona. Three coloured cards, one for each person.">', '<meta name="twitter:card" content="summary_large_image">'] : []];

  rmSync(out, {recursive: true, force: true});
  mkdirSync(out, {recursive: true});
  cpSync(new URL('prototype/', root), out, {recursive: true, filter: path => !path.endsWith('.DS_Store')});
  write('index.html', page.replace(robots, (missing.length ? robots : '') + shared.map(line => `  ${line}\n`).join('')));
  for (const lang of ['es', 'en']) write(pages[lang].to, privacy(lang));
  cpSync(new URL('web/page.css', root), new URL('page.css', out));
  // Everything up to here also works offline. What follows is only for the host and for links.
  write('precache.js', precache(out));
  cpSync(new URL('web/share.png', root), new URL('share.png', out));
  write('.nojekyll', '');
  write('404.html', frame('es', 'No encontrada / Not found', `<main>
  <h1>Aquí no hay nada</h1>
  <p>Puede que la dirección esté mal escrita. Tus notas siguen donde estaban. <a href="${base}#/es">Abrir Ebenezer</a></p>
  <div lang="en">
    <h2>There is nothing here</h2>
    <p>The address may be mistyped. Your notes are still where they were. <a href="${base}#/en">Open Ebenezer</a></p>
  </div>
</main>`, base));
  if (missing.length) console.log('output/web\nDraft. Still missing:\n- ' + missing.join('\n- '));
  else {
    const version = read('android/app/build.gradle').match(/versionName '([^']+)'/)[1], zip = `Ebenezer-Web-${version}.zip`;
    mkdirSync(new URL('output/release/', root), {recursive: true});
    rmSync(new URL('output/release/' + zip, root), {force: true});
    execFileSync('zip', ['-qrX', `../release/${zip}`, '.'], {cwd: fileURLToPath(out)});
    console.log(`output/web\noutput/release/${zip}\nReady for ${address}`);
  }
}
