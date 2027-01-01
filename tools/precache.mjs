// List the app's files for offline use. The version is a fingerprint of their content.
import {readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const prototype = new URL('../prototype/', import.meta.url);
export function precache(root = prototype) {
  const files = readdirSync(root, {recursive: true, withFileTypes: true}).filter(f => f.isFile() && !f.name.startsWith('.')).map(f => `${f.parentPath}/${f.name}`.replaceAll('//', '/').slice(fileURLToPath(root).length))
    .filter(path => !['sw.js', 'precache.js'].includes(path)).sort();
  const hash = createHash('sha256');
  for (const path of ['sw.js', ...files]) hash.update(path + '\0').update(readFileSync(new URL(path, root)));
  return `// Written by tools/precache.mjs. Do not edit.\nconst version = '${hash.digest('hex').slice(0, 12)}';\nconst files = ${JSON.stringify(files, null, 2).replaceAll('"', "'")};\n`;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(new URL('precache.js', prototype), precache());
