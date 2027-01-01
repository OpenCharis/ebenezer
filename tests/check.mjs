import assert from 'node:assert/strict';
import {readFileSync, readdirSync, existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import {precache} from '../tools/precache.mjs';
import {place, privacy} from '../tools/web.mjs';
const root = new URL('../prototype/', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const core = createRequire(import.meta.url)('../prototype/core.js');
for (const file of ['locales/es.js', 'locales/en.js', 'samples.js', 'verses.js']) (0, eval)(read(file));
const store = createRequire(import.meta.url)('../prototype/store.js');
const {es, en} = globalThis.EbenezerText;

// Both languages share keys, list lengths and placeholders, and nothing is empty.
const shape = value => typeof value === 'string' ? (value.match(/\{\w+\}/g) || []).sort().join()
  : Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)]));
assert.deepEqual(shape(es), shape(en));
const everyText = value => typeof value === 'string' ? [value] : Object.values(value).flatMap(everyText);
for (const text of [...everyText(es), ...everyText(en)]) assert.ok(text.trim());
for (const {key, notes} of globalThis.EbenezerSamples) assert.equal(es.samples[key].notes.length, notes.length, key);

// The app only asks for texts that exist, and uses every one.
const app = read('app.js');
for (const key of Object.keys(es)) assert.ok(app.includes(`'${key}'`) || key === 'samples', 'unused text: ' + key);
for (const [, key] of app.matchAll(/(?:\bt\(|\bblock\()'(\w+)'/g)) assert.ok(key in es, 'missing text: ' + key);

// Dates are calendar days, also across a leap day and a clock change.
assert.equal(core.addDays('2028-03-01', -1), '2028-02-29');
assert.equal(core.daysBetween('2026-03-28', '2026-03-30'), 2);
assert.equal(core.dayOf(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
for (const [days, expected] of [[0, [0, 'day']], [13, [13, 'day']], [14, [2, 'week']], [59, [8, 'week']],
  [60, [2, 'month']], [344, [11, 'month']], [345, [1, 'year']], [730, [2, 'year']]])
  assert.deepEqual(core.age(core.addDays('2026-12-31', -days), '2026-12-31'), expected);

// Today: longest wait first, stable after praying, and nobody is left behind.
const day = '2026-12-31', ids = list => list.map(p => p.id).join('');
const person = (id, added, prayed = [], notes = []) => ({id, added, prayed, notes});
const people = [person('a', '2026-01-01', ['2026-12-30']), person('b', '2026-01-01', ['2026-12-01']),
  person('c', '2026-01-01'), person('d', '2026-01-01', ['2026-12-20']), person('e', '2026-01-01', ['2026-12-29'])];
assert.equal(ids(core.pickToday(people, day)), 'cbd');
people[2].prayed.push(day);
assert.equal(ids(core.pickToday(people, day)), 'cbd', 'praying must not reshuffle the list');
people[0].prayed.push(day);
assert.equal(ids(core.pickToday(people, day)), 'cbda', 'someone from another day joins the list at the end');
people.push(person('f', day));
assert.equal(ids(core.pickToday(people, day)), 'fcbda');
people.at(-1).prayed.push(day);
assert.equal(ids(core.pickToday(people, day)), 'fcbda', 'praying for someone new keeps their place');
people.push(person('g', day));
assert.equal(ids(core.pickToday(people, day)), 'gfcbda');
people.push(person('h', day));
assert.equal(ids(core.pickToday(people, day)), 'gfcbda', 'newcomers stop joining when the list is full');
assert.equal(core.pickToday([], day).length, 0);
{
  const group = 'abcdefg'.split('').map(id => person(id, '2026-01-01')), seen = new Set();
  for (let i = 0, d = '2026-02-01'; i < 3; i++, d = core.addDays(d, 1))
    for (const p of core.pickToday(group, d)) { p.prayed.push(d); seen.add(p.id); }
  assert.equal(seen.size, 7, 'seven people are all reached within three days');
}

// Every-day people come first, paused people rest, and someone else always gets a place.
{
  const all = 'abcdefg'.split('').map((id, i) => ({...person(id, '2026-01-01'), every: i < 4, paused: id === 'b'}));
  assert.equal(ids(core.pickToday(all, day)), 'acde');
  all[3].paused = all[0].every = false; all[3].every = false; all[1].paused = false;
  assert.equal(ids(core.pickToday(all, day)), 'bca');
}
assert.ok(core.matches('Se llaman Inés y Ómar', ' INES ') && core.matches('Muñoz', 'munoz') && !core.matches('Ruth', 'x'));

// The reminder is a plain daily event: no names, no prayer, and safe characters.
const event = core.reminder('Uno; dos, tres', '07:05', day, 'u-1');
assert.match(event, /DTSTART:20261231T070500\r\nDURATION:PT10M\r\nRRULE:FREQ=DAILY\r\nSUMMARY:Uno\\; dos\\, tres\r\n/);
for (const text of [es, en]) assert.doesNotMatch(text.eventTitle, /ora|pray|ebenezer/i);

// Verses come in pairs and are never edited by hand.
for (const verse of globalThis.EbenezerVerses) assert.ok(verse.es.length === 2 && verse.en.length === 2 && verse.es[1].match(/\d+:\d+$/)[0] === verse.en[1].match(/\d+:\d+$/)[0]);

// Saved data: round trip, damaged data set aside, and nothing unexpected accepted.
const journal = {version: 1, hidden: ['n2', 'gone'], copied: '', lang: 'es', people: [
  {id: 'p1', name: '<b>Zoë</b> 李', color: 2, added: day, prayed: [day, day], notes: [{id: 'n2', day, text: 'uno\ndos'}], every: true, paused: false},
  {id: 'p3', sample: 'marta', color: 0, added: day, prayed: [], notes: [{id: 'n4', day, sample: 0}]}]};
{
  const box = new Map(), disk = {getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v), removeItem: k => box.delete(k)};
  assert.deepEqual(store.load(disk), {});
  assert.ok(store.save(disk, journal));
  const {state} = store.load(disk);
  assert.deepEqual([state.hidden, state.people[0].prayed, state.people[0].name, state.people[1].notes[0].sample], [['n2'], [day], '<b>Zoë</b> 李', 0]);
  box.set(store.KEY, '{"version":1,');
  assert.deepEqual(store.load(disk), {damaged: true});
  assert.equal(box.get(store.KEY + '-damaged'), '{"version":1,');
  store.erase(disk);
  assert.equal(box.size, 0);
  const full = {setItem() { throw new Error('full'); }, getItem() { throw new Error('blocked'); }};
  assert.equal(store.save(full, journal), false);
  assert.deepEqual(store.load(full), {});
}
const broken = change => { const copy = structuredClone(journal); change(copy); return store.clean(copy); };
assert.ok(broken(() => {}));
assert.deepEqual(broken(j => j.people.forEach(p => { delete p.color; })).people.map(p => p.color), [0, 1], 'journals from before the colors get one each');
for (const change of [j => { j.version = 2; }, j => { j.people[0].id = 'x'; }, j => { j.people[1].id = 'p1'; }, j => { j.people[0].name = ' '; }, j => { j.people[0].name = {}; },
  j => { j.people[0].added = '2026-13-01'; }, j => { j.people[0].prayed = ['hoy']; }, j => { j.people[0].notes[0].text = 5; }, j => { j.people[1].notes[0].sample = 99; }, j => { j.people[1].sample = '__proto__'; }, j => { j.people = null; }])
  assert.equal(broken(change), null, String(change));

// A copy is readable, comes back the same, and a wrong or damaged file is refused whole.
{
  const file = store.pack({...journal, copied: day});
  assert.deepEqual(store.unpack(file), {...store.clean(journal), copied: day});
  for (const wrong of ['', 'no', '{}', file.slice(0, -9), file.replace('"ebenezer"', '"otra"'), file.replace('"version": 1', '"version": 2')]) assert.equal(store.unpack(wrong), null, wrong.slice(0, 40));
}
// The app talks about people and notes, never about how it stores them.
for (const text of [...everyText(es), ...everyText(en)]) assert.doesNotMatch(text, /cifra|encrypt|contraseña|password|servidor|server/i);

// Memories: old enough, with something after them, oldest first, and they can be set aside.
const note = (id, day) => ({id, day});
const pairs = (list, hidden) => core.memories(list, day, hidden).map(m => m.then.id + '>' + m.now.id).join(' ');
const story = person('m', '2026-01-01', [], [note('old', '2026-06-01'), note('mid', '2026-09-01'), note('new', '2026-12-28')]);
assert.equal(pairs([story]), 'old>new');
assert.equal(pairs([story], ['old']), 'mid>new');
assert.equal(pairs([story], ['old', 'mid']), '');
assert.equal(pairs([story, person('o', '2026-01-01', [], [note('older', '2026-02-01'), note('later', '2026-11-01')])]), 'older>later old>new');
assert.equal(pairs([person('x', '2026-01-01', [], [note('only', '2026-01-02')]), person('z', day)]), '');
assert.equal(pairs([person('y', '2026-11-20', [], [note('p', '2026-11-20'), note('q', '2026-12-30')])]), '');
assert.equal(core.newestFirst([note('1', day), note('2', day)])[0].id, '2', 'the last note written today comes first');

// Words keep a readable contrast on paper and on every person's color.
const css = read('app.css'), color = name => css.match(new RegExp(`--${name}:(#\\w{6})\\b`))[1];
const light = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
const contrast = (a, b) => (Math.max(light(a), light(b)) + .05) / (Math.min(light(a), light(b)) + .05);
const dark = name => css.match(new RegExp(`\\[data-theme=dark\\]\\{[^}]*--${name}:(#\\w{6})\\b`))[1], sheet = css.match(/\[data-theme=dark\] #sheet\{--bg:(#\w{6})\}/)[1];
for (const [of, ...papers] of [[color, color('bg')], [dark, dark('bg'), sheet]]) for (const paper of papers) {
  for (const words of ['ink', 'soft', 'danger']) assert.ok(contrast(of(words), paper) >= 4.5, words + paper);
  assert.ok(contrast(of('edge'), paper) >= 3, 'edge' + paper);
  for (const fill of ['ink', 'danger']) assert.ok(contrast(of('on'), of(fill)) >= 4.5, 'on ' + fill);
  assert.ok(contrast(of('ink'), of('wash')) >= 4.5 && contrast('#ffffff', of('toast')) >= 4.5 && contrast('#ffd34d', of('toast')) >= 4.5);
}
const tones = [...css.matchAll(/--(?:tone|deep):(#\w{6})/g)].map(m => m[1]);
assert.equal(new Set(tones).size, store.COLORS * 4, 'two shades by day and two by night');
for (const tone of tones) assert.ok(contrast(tone, color('inked')) >= 4.5 && contrast(tone, color('ink')) >= 7, tone);

// Only the storage and look modules write, only on this device. Nothing is sent, nor parsed as HTML.
const code = [...read('index.html').matchAll(/<script(?: defer)? src="([^"]+)"/g)].map(m => read(m[1])).join('\n');
assert.equal(code.match(/localStorage/g).length, 1);
assert.doesNotMatch(app, /setItem|removeItem/);
assert.doesNotMatch(code, /sessionStorage|indexedDB|document\.cookie|caches\b|fetch\(|XMLHttpRequest|WebSocket|sendBeacon|innerHTML|insertAdjacentHTML|https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
assert.match(read('index.html'), /connect-src 'none'/);
assert.doesNotMatch(read('index.html'), /interactive-widget/);
for (const [, path] of css.matchAll(/url\(([^)]+)\)/g)) assert.ok(existsSync(new URL(path, root)), path);
for (const [, path] of read('index.html').matchAll(/(?:src|href)="([^"#]+)"/g)) assert.ok(existsSync(new URL(path, root)), path);

// Offline: every file is listed with its current content, and the worker only knows the app's own files.
assert.equal(read('precache.js'), precache(), 'run node tools/bundle.mjs');
assert.doesNotMatch(read('sw.js'), /https?:|localStorage|indexedDB/);
for (const {src} of JSON.parse(read('manifest.webmanifest')).icons) assert.ok(existsSync(new URL(src, root)), src);

// The website: a whole privacy page in each language, a secure address, and its own identity next to Kairós on the same domain.
const both = ['es', 'en'].map(privacy), count = (text, what) => text.match(what)?.length || 0;
for (const what of [/<h2>/g, /<p>/g, /<li>/g, /<a /g]) assert.equal(count(both[0], what), count(both[1], what), 'privacy pages differ: ' + what);
for (const page of both) assert.doesNotMatch(page, /\*\*|\]\(|^#|\.md/m);
const address = place(JSON.parse(readFileSync(new URL('../web/site.json', import.meta.url), 'utf8')).address);
assert.equal(JSON.parse(read('manifest.webmanifest')).id, new URL(address).pathname, 'an id shared with another app would make browsers mix them up');
for (const wrong of ['http://example.org/ebenezer/', 'https://example.org/ebenezer', 'https://example.org/?a', 'ebenezer']) assert.throws(() => place(wrong), undefined, wrong);
// Other Charis pages live on the same domain: only named entries are ever touched.
for (const file of ['store.js', 'look.js', 'app.js']) assert.ok(!/(?:storage|disk)\??\.clear\(/i.test(read(file)), 'empties the whole storage: ' + file);
assert.match(read('index.html'), /name="robots" content="noindex"/);

// Licenses travel with the app: the same text, and a notice that names every third party in both the file and the page.
const top = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
assert.equal(read('LICENSE.txt'), top('LICENSE'), 'run node tools/bundle.mjs');
for (const name of ['MIT', 'CC BY 4.0', 'Reina-Valera 1909', 'Berean Standard Bible', 'Inter', 'SIL Open Font License 1.1', 'AndroidX', 'Kotlin', 'Apache'])
  for (const text of [read('NOTICE.txt'), top('NOTICE.md'), top('NOTICE.en.md'), es.licensesText.flat().join(), en.licensesText.flat().join()]) assert.ok(text.includes(name), 'missing in a notice: ' + name);
for (const pattern of ['*.p12', '*.jks', '*.keystore', '*.key', '*.apk', 'output/']) assert.ok(top('.gitignore').split('\n').includes(pattern), 'not ignored: ' + pattern);

// Bilingual documents: same headings, tables, lists and links.
// The Android app only has the permissions of its daily notice, is left out of system backups and offers everything the page asks for.
const docs = new URL('../', import.meta.url), android = path => readFileSync(new URL('android/app/src/main/' + path, docs), 'utf8');
const manifest = android('AndroidManifest.xml'), activity = android('java/org/opencharis/ebenezer/JournalActivity.java');
assert.deepEqual([...manifest.matchAll(/<uses-permission android:name="android\.permission\.(\w+)"/g)].map(m => m[1]), ['POST_NOTIFICATIONS', 'RECEIVE_BOOT_COMPLETED']);
assert.match(manifest, /allowBackup="false"/);
assert.match(activity, /setBlockNetworkLoads\(true\)/);
const offered = [...activity.matchAll(/@JavascriptInterface public \w+ (\w+)\(/g)].map(m => m[1]).sort();
const asked = new Set([...(app + read('look.js')).matchAll(/\b(?:native|shell)\??\.(\w+)\(/g)].map(m => m[1]));
assert.deepEqual([...asked].sort(), offered);
for (const [, hook] of activity.matchAll(/(Ebenezer[A-Z]\w+)(?=\?\.\(|\()/g)) assert.ok((app + read('look.js')).includes(hook), 'missing hook: ' + hook);

for (const name of readdirSync(docs).filter(f => f.endsWith('.md') && f !== 'AGENTS.md' && !f.endsWith('.en.md'))) {
  const outline = file => readFileSync(new URL(file, docs), 'utf8').split('\n').map(l => (l.match(/^(#+|- |\d+\. |\||```)/) || [''])[0]).filter(Boolean).join('');
  assert.equal(outline(name), outline(name.replace('.md', '.en.md')), name);
}
console.log('Ebenezer: OK');
