'use strict';
{
  const core = EbenezerCore, store = EbenezerStore, look = EbenezerLook, disk = look.disk, texts = EbenezerText, languages = ['es', 'en'], tabs = ['today', 'people', 'memories'];
  // Only inside the Android app: files, the daily notice, the phone's own lock, system bars and the back button. See JournalActivity.java.
  const native = globalThis.EbenezerAndroid;
  const $ = id => document.getElementById(id), main = $('main'), dialog = $('sheet');
  const icons = {
    check: 'M5 12.6 10 17.5 19.2 7', plus: 'M12 5v14M5 12h14', cross: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
    left: 'M14.8 5.6 8.4 12l6.4 6.4', right: 'M9.2 5.6 15.6 12l-6.4 6.4', pencil: 'M4.5 19.5l1-4.2L16 4.8l3.2 3.2L8.7 18.5z',
    today: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M5.6 18.4l1.1-1.1M17.3 6.7l1.1-1.1',
    people: 'M12.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.6c2.1.8 3.5 2.7 3.5 5.4',
    search: 'M16.5 10.5a6 6 0 1 1-12 0 6 6 0 0 1 12 0M15 15l5 5', settings: 'M4 7.5h9M18.5 7.5H20M4 16.5h1.5M11 16.5h9M18.3 7.5a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 0 1 4.8 0M10.8 16.5a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 0 1 4.8 0',
    memories: 'M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.4M3.5 4v4.4h4.4M12 7.5V12l3 2'
  };

  // Build nodes with textContent only. Nothing a person writes is ever parsed as HTML.
  function h(tag, props = {}, ...children) {
    const el = tag === 'svg' || tag === 'path' ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value == null || value === false) continue;
      if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
      else el.setAttribute(key, value === true ? '' : value);
    }
    el.append(...children.flat(Infinity).filter(child => child != null && child !== false));
    return el;
  }
  const icon = name => h('svg', {viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false'}, h('path', {d: icons[name]}));
  const button = (props, ...children) => h('button', {type: 'button', ...props}, ...children);

  let today = core.dayOf(new Date()), lang = 'es', undo = null, toastTimer = 0, tab = 'today', shown = '', query = '', time = native?.reminder() || '21:00', spoken = '';
  const skipped = new Set();
  const found = disk ? store.load(disk) : {}, empty = () => ({version: 1, people: [], hidden: [], copied: ''});
  const drafts = new Map(), scrolls = new Map();
  let counter = 0;
  const id = prefix => prefix + ++counter;
  const state = found.state || {...empty(), people: EbenezerSamples.map(sample => ({
    id: id('p'), sample: sample.key, color: sample.color, added: core.addDays(today, -sample.added),
    prayed: sample.prayed.map(days => core.addDays(today, -days)),
    notes: sample.notes.map((days, i) => ({id: id('n'), sample: i, day: core.addDays(today, -days)})), every: false, paused: false
  }))};
  const recount = () => { counter = Math.max(counter, 0, ...state.people.flatMap(p => [p, ...p.notes]).map(item => Number(item.id.slice(1)))); };
  const take = ({drafts: kept = {}, ...saved}) => {
    Object.assign(state, saved);
    delete state.drafts;
    drafts.clear();
    for (const [key, text] of Object.entries(kept)) drafts.set(key, text);
    recount();
  };
  if (found.state) take(found.state); else recount();
  let keeps = Boolean(disk);
  // Ask the browser not to clear this page's data. It may refuse, and Settings says so.
  let lasting = Boolean(native);
  const ask = async () => { lasting = Boolean(await navigator.storage?.persisted?.() || await navigator.storage?.persist?.()); };
  navigator.storage?.persisted?.().then(yes => { lasting ||= yes; }, () => {});
  const keep = () => keeps = Boolean(disk) && store.save(disk, {...state, drafts: Object.fromEntries(drafts)});

  const t = (key, values = {}, language = lang) => texts[language][key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
  // Sample people follow the language until someone rewrites them.
  const nameOf = person => person.name ?? texts[lang].samples[person.sample].name;
  const textOf = (person, note) => note.text ?? texts[lang].samples[person.sample].notes[note.sample];
  const prayed = person => person.prayed.includes(today), toPray = () => core.pickToday(state.people, today).filter(p => !prayed(p) && !skipped.has(p.id));
  const long = day => new Intl.DateTimeFormat(lang, {timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long'}).format(new Date(day + 'T00:00:00Z'));
  const keptHint = () => t(keeps ? 'kept' : 'notKept');
  const latest = person => { const [note] = core.newestFirst(person.notes); return note && textOf(person, note); };
  const when = day => {
    const [n, unit] = core.age(day, today);
    const full = new Intl.DateTimeFormat(lang, {timeZone: 'UTC', dateStyle: 'long'}).format(new Date(day + 'T00:00:00Z'));
    const words = new Intl.RelativeTimeFormat(lang, {numeric: unit === 'day' ? 'auto' : 'always'}).format(n && -n, unit);
    return h('time', {datetime: day, title: full}, words.charAt(0).toLocaleUpperCase(lang) + words.slice(1));
  };

  // Addresses carry a language and an opaque id. Names never reach the browser history.
  const link = (view, language = lang) => '#/' + language + (view === 'today' ? '' : '/' + view);
  const go = view => { const hash = link(view); if (location.hash === hash) show(); else location.hash = hash; };

  const capital = text => text.charAt(0).toLocaleUpperCase(lang) + text.slice(1);
  const title = (text, props = {}) => h('h1', {tabindex: '-1', ...props}, text);
  const wide = (...children) => h('div', {class: 'wide'}, children);
  const tags = person => person.paused ? t('pausedShort') : person.every ? t('everyShort') : '';
  // Each person has a circle of their color. It fills the card once you have prayed.
  const tone = person => 'tone-' + person.color + (prayed(person) ? ' full' : '');
  const card = (person, text = look.get().names ? '' : latest(person)) => h('li', {}, h('a', {class: 'card ' + tone(person), href: link(person.id)},
    h('div', {}, h('h2', {}, nameOf(person)), text && h('p', {}, text), tags(person) && h('p', {class: 'tag'}, tags(person))),
    h('span', {class: 'do'}, icon(prayed(person) ? 'check' : 'right')),
    prayed(person) && h('span', {class: 'sr'}, t('prayed'))));
  const nobody = () => h('div', {class: 'empty'}, h('p', {}, t('nobody')), button({class: 'main', onclick: addPerson}, icon('plus'), t('add')));
  const top = (heading, ...more) => h('header', {class: 'head'}, wide(h('div', {class: 'row'}, h('div', {}, heading), h('a', {class: 'round gear', href: link('settings'), 'aria-label': t('settings')}, icon('settings'))), more));
  const verse = () => {
    const [text, reference] = EbenezerVerses[core.number(today) % EbenezerVerses.length][lang];
    return h('blockquote', {class: 'verse'}, h('p', {}, text), h('footer', {}, reference + ' · ' + (lang === 'es' ? 'Reina-Valera 1909' : 'Berean Standard Bible')));
  };

  function daily() {
    const list = core.pickToday(state.people, today), enough = list.length > 0 && list.every(prayed);
    return [
      top([h('p', {class: 'date'}, capital(long(today))), title(t(enough ? 'enough' : 'ask'))]),
      // The verse closes the day. Until then there is one thing to do: above the tabs on a phone, beside the title on a wide screen.
      list.length > 0 && !enough && h('div', {class: 'dock'}, h('a', {class: 'main', href: link('pray'), onclick: () => skipped.clear()}, t('begin'))),
      wide(list.length ? h('ul', {class: 'cards'}, list.map(p => prayed(p) ? card(p, '') : card(p))) : nobody(),
        state.people.some(p => p.sample) && h('div', {class: 'aside'}, h('p', {}, t('fictional')), button({class: 'text', onclick: () => {
          change(() => { state.people = state.people.filter(p => !p.sample); }, t('started'));
          show();
        }}, t('startMine'))),
        enough && verse())
    ].filter(Boolean);
  }

  // One person at a time, with nothing else on the screen but their color and a circle that breathes.
  function pray() {
    const person = toPray()[0];
    const close = h('div', {class: 'row'}, h('a', {class: 'round', href: link('today'), 'aria-label': t('close')}, icon('cross')));
    if (!person) return [h('header', {class: 'head calm'}, wide(close, title(t('enough')))),
      h('div', {class: 'wide calmly'}, h('ul', {class: 'names'}, state.people.filter(prayed).map(p => h('li', {class: tone(p)}, nameOf(p)))), verse(), h('div', {class: 'deck'}, h('a', {class: 'main', href: link('today')}, t('finish'))))];
    return [
      h('i', {class: 'breath'}), h('header', {class: 'head calm'}, wide(close, naming(person))),
      h('div', {class: 'wide calmly'}, notesOf(person, core.newestFirst(person.notes).slice(0, 3)),
        h('div', {class: 'deck'}, button({class: 'main', onclick: event => {
          event.currentTarget.parentElement.inert = true;
          hush(); person.prayed.push(today); keep();
          bloom(() => move('next'));
        }}, icon('check'), t('pray')),
          h('div', {class: 'row'}, button({class: 'text', onclick: () => writeNote(person)}, t('write')), button({class: 'text', onclick: () => { skipped.add(person.id); move('next'); }}, t('skip')))))
    ];
  }

  function everyone() {
    const {compare} = new Intl.Collator(lang), list = [...state.people].sort((a, b) => compare(nameOf(a), nameOf(b)));
    const results = h('div', {});
    const draw = () => {
      const hits = query.trim() ? list.flatMap(p => {
        const note = core.newestFirst(p.notes).find(n => core.matches(textOf(p, n), query));
        return note ? [card(p, textOf(p, note))] : core.matches(nameOf(p), query) ? [card(p)] : [];
      }) : list.map(p => card(p));
      results.replaceChildren(hits.length ? h('ul', {class: 'cards'}, hits) : h('p', {class: 'none', role: 'status'}, t('nothing', {query: query.trim()})));
    };
    if (!list.length) return [top(title(t('people'))), wide(nobody())];
    const field = h('input', {type: 'search', 'aria-label': t('search'), placeholder: t('searchShort'), autocomplete: 'off', enterkeyhint: 'search', oninput: () => { query = field.value; draw(); }});
    field.value = query;
    draw();
    return [top(title(t('people'))), h('div', {class: 'tools'}, h('div', {class: 'search'}, icon('search'), field), button({class: 'main small', onclick: addPerson}, icon('plus'), t('add'))), wide(results)];
  }

  // Then and now, side by side. The app draws no conclusion.
  function memories() {
    const list = core.memories(state.people, today, state.hidden);
    const side = (kind, person, note) => h('div', {class: kind}, when(note.day), h('p', {}, textOf(person, note)));
    return [
      top(title(t('memories')), h('p', {class: 'lead'}, t(list.length ? 'memoriesLead' : 'noMemories'))),
      wide(h('ul', {class: 'memories'}, list.map(({person, then, now}) => h('li', {class: 'memory tone-' + person.color},
        h('h2', {}, h('a', {href: link(person.id)}, nameOf(person))), side('then', person, then), side('now', person, now),
        button({class: 'text', onclick: () => { change(() => state.hidden.push(then.id), t('hidden')); show(true); }}, t('hide'))))))
    ];
  }

  // Short groups of plain rows. Anything longer lives in the privacy page.
  function settings() {
    const hour = h('input', {type: 'time', id: 'hour', required: true, 'aria-label': t('hour'), oninput: () => { time = hour.value || time; if (native?.reminder()) remind(); }});
    hour.value = time;
    const file = h('input', {type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => { const [chosen] = file.files; file.value = ''; if (chosen) restore(chosen); }});
    const group = (name, ...children) => h('section', {class: 'group'}, h('h2', {}, t(name)), h('div', {class: 'rows'}, children));
    const line = (label, control) => h('div', {class: 'line'}, h('span', {}, t(label)), control);
    const press = (label, hint, onclick, danger) => button({class: danger ? 'line danger' : 'line', onclick}, h('span', {}, t(label), hint && h('small', {}, hint)), icon('right'));
    const theme = ['light', 'dark'].includes(look.get().theme) ? look.get().theme : 'auto';
    const ring = Boolean(native?.reminder());
    return [
      h('header', {class: 'head'}, wide(h('div', {class: 'row'}, h('a', {class: 'round', href: link(tab), 'aria-label': t('back')}, icon('left'))), title(t('settings')))),
      wide(h('div', {class: 'groups'},
        group('look', h('div', {class: 'pick'}, ['auto', 'light', 'dark'].map(name => button({'aria-pressed': String(name === theme), id: 'look-' + name, onclick: () => { look.set({theme: name}); show(true); $('look-' + name).focus(); }}, t(name)))),
          h('div', {class: 'pick'}, languages.map(l => h('a', {href: link('settings', l), lang: l, hreflang: l, 'aria-current': l === lang && 'true', onclick: () => look.set({lang: l})}, t('languageName', {}, l))))),
        group('quiet', toggle('names', look.get().names === true, 'namesHint', event => look.set({names: event.target.checked}))[1], native && toggle('guard', native.guard(), 'guardHint', event => {
          hush();
          if (native.setGuard(event.target.checked)) return;
          event.target.checked = false;
          say(t('guardNone'));
        })[1]),
        group('reminder', native ? [toggle('notice', ring, 'noticeHint', async event => {
          hush();
          if (!event.target.checked) { native.forget(); return show(true); }
          const allowed = await remind();
          refresh();
          if (!allowed) say(t('noticeRefused'));
        })[1], ring && line('hour', hour)] : [line('hour', hour), press('toCalendar', t('calendarHint'), () =>
          download('ebenezer.ics', core.reminder(t('eventTitle'), time, today, crypto.getRandomValues(new Uint32Array(4)).join('-')), 'text/calendar'))]),
        group('data', press('makeCopy', state.copied ? t('copied', {day: long(state.copied)}) : t('copyHint'), () => makeCopy()), press('restore', t('restoreHint'), () => file.click()), press('eraseAll', null, eraseAll, true), file),
        group('about', !standalone && prompt && press('installNow', t('offlineText'), () => { prompt.prompt(); prompt = null; show(true); }), !standalone && apple && h('div', {class: 'line'}, h('span', {}, t('installNow'), h('small', {}, t('installApple')))),
          ['privacy', 'licenses'].map(name => h('a', {class: 'line', href: link(name)}, h('span', {}, t(name)), icon('right')))),
        h('p', {class: 'foot'}, keptHint(), ' ', risk())))
    ];
  }
  // Pages of short paragraphs, opened from the settings.
  const reading = {privacy: () => plain(t('privacy'), 'privacyText'), licenses: () => plain(t('licenses'), 'licensesText')};
  function plain(heading, key) {
    // The website also has the whole text, with a contact. The Android app and the single file do not carry it.
    const whole = key === 'privacyText' && document.querySelector(`link[rel=privacy-policy][hreflang=${lang}]`);
    const more = whole && h('p', {class: 'foot'}, h('a', {class: 'text', href: whole.getAttribute('href')}, t('privacyMore')));
    return [
      h('header', {class: 'head'}, wide(h('div', {class: 'row'}, h('a', {class: 'round', href: link('settings'), 'aria-label': t('back')}, icon('left'))), title(heading))),
      wide(h('div', {class: 'plain'}, texts[lang][key].map(([heading, text]) => h('section', {}, h('h2', {}, heading), h('p', {}, text)))), more)
    ];
  }
  // Android may ask the person first. Resolves to whether notices are allowed.
  const remind = () => new Promise(done => { globalThis.EbenezerReminded = done; native.remind(t('eventTitle'), t('reminder'), ...time.split(':').map(Number)); });
  // What the browser may do with the notes, if anything.
  const risk = () => keeps && !lasting ? t(/^Apple/.test(navigator.vendor) && !standalone ? 'safariErases' : 'mayErase') : '';

  // Resolves to `saved`, `cancelled` or `failed`. Browsers never say, so there it is always `saved`.
  async function download(name, content, type) {
    if (native) return new Promise(done => { globalThis.EbenezerSaved = done; native.save(name, content, type); });
    const url = URL.createObjectURL(new Blob([content], {type})), a = h('a', {href: url, download: name});
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return 'saved';
  }

  const toggle = (key, on, hint, onchange) => {
    const box = h('input', {type: 'checkbox', role: 'switch', id: key, 'aria-describedby': hint && key + '-hint', onchange});
    box.checked = on;
    return [box, h('div', {class: 'toggle'}, h('div', {}, h('label', {for: key}, t(key)), hint && h('p', {class: 'hint', id: key + '-hint'}, t(hint))), box)];
  };
  const naming = person => { const name = nameOf(person); return title(name, {class: name.length > 11 ? 'name long' : 'name'}); };
  const notesOf = (person, notes, edit) => notes.length ? h('ul', {class: 'notes'}, notes.map(note => {
    const inside = [when(note.day), h('p', {}, textOf(person, note))];
    return h('li', {}, edit ? button({onclick: () => editNote(person, note)}, inside, h('span', {class: 'sr'}, t('edit'))) : inside);
  })) : h('p', {class: 'none'}, t('noNotes'));

  function page(person) {
    const done = prayed(person);
    const mark = () => {
      // A second quick tap says the same thing.
      if (done !== prayed(person)) return;
      hush();
      if (done) person.prayed = person.prayed.filter(day => day !== today);
      else person.prayed.push(today);
      keep();
      show(true);
      if (!done) bloom(() => writeNote(person, () => {
        // The last prayer of the day ends at the top, where the app says it is enough.
        if (core.pickToday(state.people, today).every(prayed)) scrolls.delete('today');
        go(tab);
      }));
    };
    return [
      h('header', {class: 'head who ' + tone(person)}, wide(
        h('div', {class: 'row'}, h('a', {class: 'round', href: link(tab), 'aria-label': t('back')}, icon('left')), button({class: 'round', 'aria-label': t('edit'), onclick: () => editPerson(person)}, icon('pencil'))),
        naming(person), tags(person) && h('p', {class: 'tag'}, tags(person)),
        h('div', {class: 'did'}, done ? [h('span', {}, icon('check'), t('prayed')), button({class: 'text', onclick: mark}, t('undo'))] : button({class: 'main', onclick: mark}, icon('check'), t('pray'))))),
      wide(h('div', {class: 'row'}, h('h2', {class: 'section'}, t('notes')), button({class: 'more', onclick: () => writeNote(person)}, icon('plus'), t('write'))),
        notesOf(person, core.newestFirst(person.notes), true))
    ];
  }

  // One sheet for every form: a question, perhaps a field, and two ways out.
  let leave = null;
  function sheet({question, text, field, extras = [], hint, confirm, save, danger, ondanger, onleave, grave}) {
    const error = h('p', {class: 'error', id: 'sheet-error', role: 'alert'}), heading = field ? h('label', {for: 'field'}, question) : question;
    const yes = h('button', {class: grave ? 'main grave' : 'main'}, confirm);
    if (field) {
      field.id = 'field';
      field.setAttribute('autofocus', '');
      field.setAttribute('aria-describedby', 'sheet-hint sheet-error');
      field.addEventListener('input', () => { error.textContent = ''; field.removeAttribute('aria-invalid'); });
      // With a keyboard, Ctrl or Command and Enter saves a note.
      field.addEventListener('keydown', event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); field.form.requestSubmit(); } });
    }
    leave = onleave;
    if (dialog.open) dialog.close();
    dialog.replaceChildren(h('form', {novalidate: true, onsubmit: event => {
      event.preventDefault();
      const problem = save(field?.value.trim());
      if (!problem) return;
      error.textContent = problem;
      field.setAttribute('aria-invalid', 'true');
      field.focus();
    }},
    h('div', {class: 'row'}, h('h2', {id: 'sheet-title', tabindex: !field && '-1', autofocus: !field && !grave}, heading), danger && button({class: 'round', 'aria-label': t('close'), onclick: dismiss}, icon('cross'))),
    text && h('p', {}, text), field, hint && h('p', {class: 'hint', id: 'sheet-hint'}, hint), error, extras,
    h('footer', {}, danger ? button({class: 'text danger', onclick: ondanger}, danger) : button({class: 'text', autofocus: grave, onclick: dismiss}, t('later')), yes)));
    hush();
    lift();
    dialog.showModal();
    lift();
    field?.setSelectionRange(field.value.length, field.value.length);
  }
  const dismiss = () => { dialog.close(); leave?.(); };
  const settle = view => { dialog.close(); if (view) go(view); else show(true); };

  const area = value => { const field = h('textarea', {rows: 4, maxlength: 2000, autocomplete: 'off'}); field.value = value; return field; };
  const nameField = value => { const field = h('input', {maxlength: 40, autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done'}); field.value = value; return field; };
  const tidy = name => name.replace(/\s+/g, ' ');

  function writeNote(person, onleave) {
    const field = area(drafts.get(person.id) || '');
    field.addEventListener('input', () => drafts.set(person.id, field.value));
    sheet({question: t('remember'), field, hint: keptHint(), confirm: t('save'), onleave, save: text => {
      drafts.delete(person.id);
      if (text) change(() => person.notes.push({id: id('n'), day: today, text}), t('saved'));
      settle();
      onleave?.();
    }});
  }
  function editNote(person, note) {
    const before = textOf(person, note);
    const drop = () => { forget(); change(() => { person.notes = person.notes.filter(n => n !== note); }, t('deleted')); settle(); };
    const field = area(drafts.get(note.id) ?? before), forget = () => drafts.delete(note.id);
    field.addEventListener('input', () => drafts.set(note.id, field.value));
    sheet({question: t('editNote'), field, onleave: forget, hint: keptHint(), confirm: t('save'), danger: t('deleteNote'), ondanger: drop, save: text => {
      forget();
      if (!text) return drop();
      if (text !== before) change(() => { note.text = text; }, t('saved'));
      settle();
    }});
  }
  function addPerson() {
    sheet({question: t('nameLabel'), field: nameField(''), hint: t('nameHint'), confirm: t('add'), save: text => {
      if (!text) return t('nameMissing');
      const used = state.people.map(p => p.color), color = [...Array(store.COLORS).keys()].sort((a, b) => used.filter(c => c === a).length - used.filter(c => c === b).length)[0];
      const person = {id: id('p'), name: tidy(text), color, added: today, prayed: [], notes: [], every: false, paused: false};
      change(() => state.people.push(person), t('added', {name: person.name}));
      query = '';
      settle(person.id);
    }});
  }
  function editPerson(person) {
    const before = nameOf(person);
    const [every, everyRow] = toggle('every', person.every), [paused, pausedRow] = toggle('paused', person.paused, 'pausedHint');
    sheet({question: t('edit'), field: nameField(before), extras: [everyRow, pausedRow], confirm: t('save'), danger: t('remove'),
      ondanger: () => { change(() => { state.people = state.people.filter(p => p !== person); }, t('removed')); settle(tab); },
      save: text => {
        if (!text) return t('nameMissing');
        if (tidy(text) !== before || every.checked !== person.every || paused.checked !== person.paused)
          change(() => { if (tidy(text) !== before) person.name = tidy(text); person.every = every.checked; person.paused = paused.checked; }, t('changed'));
        settle();
      }});
  }

  async function makeCopy() {
    const result = await download(`ebenezer-${today}.json`, store.pack({...state, copied: today}), 'application/json');
    if (result === 'failed') return say(t('copyFailed'));
    if (result !== 'saved') return;
    state.copied = today;
    keep();
    refresh();
    say(t(native ? 'copySaved' : 'copyReady'));
  }
  async function restore(file) {
    const copy = file.size < 2e7 && store.unpack(await file.text());
    if (!copy) return say(t('notCopy'));
    sheet({question: t('restoreQuestion'), text: t('restoreText'), confirm: t('restore'), save: () => {
      drafts.clear();
      change(() => { const {drafts: none, ...saved} = copy; Object.assign(state, saved); }, t('restored'));
      settle('today');
    }});
  }
  function eraseAll() {
    sheet({question: t('eraseQuestion'), text: t('eraseText'), confirm: t('eraseAll'), grave: true, save: () => {
      drafts.clear();
      change(() => { if (disk) store.erase(disk); Object.assign(state, empty()); }, t('erased'));
      settle('today');
    }});
  }

  // Every change is saved at once and can be undone for a few seconds.
  function change(action, message) {
    const before = structuredClone(state);
    if (!lasting) ask().catch(() => {});
    action();
    recount();
    const saved = keep();
    say(saved ? message : t('notKept'), () => { Object.assign(state, before); recount(); keep(); show(true); say(t('undone')); });
  }
  const hush = () => { clearTimeout(toastTimer); undo = null; $('toast').replaceChildren(); };
  function say(message, onundo) {
    hush();
    undo = onundo;
    const box = h('div', {}, h('span', {}, message), onundo && button({onclick: () => undo?.()}, t('undo')));
    $('toast').append(box);
    const expire = () => { if (box.matches(':hover') || box.contains(document.activeElement)) toastTimer = setTimeout(expire, 2000); else hush(); };
    toastTimer = setTimeout(expire, onundo ? 8000 : Math.max(4000, message.length * 90));
  }

  // Phones color their own bars like the page.
  const paint = () => {
    const color = getComputedStyle(document.body).backgroundColor;
    document.querySelector('meta[name=theme-color]').setAttribute('content', color);
    native?.paint('#' + color.match(/\d+/g).slice(0, 3).map(n => Number(n).toString(16).padStart(2, '0')).join(''), getComputedStyle(document.documentElement).getPropertyValue('--bg').trim());
  };
  look.night.addEventListener('change', () => { look.apply(); paint(); });

  // Movement is decoration: without it, or for whoever prefers less of it, pages simply change.
  const quiet = () => document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches;
  // The circle fills before anything else happens. Leaving the page in the meantime cancels what follows.
  function bloom(then) {
    if (quiet()) return then();
    document.body.classList.add('bloom');
    setTimeout(() => {
      if (!document.body.classList.contains('bloom')) return;
      // Praying one by one, the next page takes the full color with it.
      if (shown !== 'pray') document.body.classList.remove('bloom');
      if (!document.querySelector('dialog[open]')) then();
    }, 720);
  }
  // A card opens into its page and closes back into the list. Other pages slide a little.
  let moving = null, swiped = false, fresh = true;
  function move(way) {
    const from = shown, next = location.hash.split('/')[2] || 'today', depth = name => name in reading ? 2 : tabs.includes(name) ? 0 : 1;
    way ||= depth(next) > depth(from) ? 'in' : depth(next) < depth(from) ? 'out' : next === from ? '' : !tabs.includes(next) ? 'in' : tabs.indexOf(next) > tabs.indexOf(from) ? 'right' : 'left';
    if (way === 'in' && next === 'pray') way = 'open';
    if (way === 'out' && from === 'pray') way = 'close';
    // Safari already moves the page when it is swiped back.
    if (!way || swiped || quiet() || !document.startViewTransition) { swiped = false; return show(); }
    const mark = view => { const found = [...main.querySelectorAll('a.card')].find(a => a.getAttribute('href') === link(view)); found?.classList.add('morph'); return found; };
    const clear = () => main.querySelector('.morph')?.classList.remove('morph');
    clear();
    const source = way === 'in' ? mark(next) : way === 'out' && main.querySelector('.who');
    if (source) document.documentElement.style.setProperty('--morph', getComputedStyle(source).getPropertyValue(source.classList.contains('full') ? '--deep' : '--tone'));
    document.documentElement.dataset.way = way;
    // Praying opens from its own button and closes back into it.
    const door = () => {
      const box = main.querySelector(`a.main[href="${link('pray')}"]`)?.getBoundingClientRect();
      document.documentElement.style.setProperty('--door', box ? `${box.x + box.width / 2}px ${box.y + box.height / 2}px` : '50% 70%');
    };
    if (way === 'open') door();
    moving?.skipTransition();
    const mine = moving = document.startViewTransition(() => { show(); if (way === 'out') mark(from); if (way === 'close') door(); });
    mine.ready.catch(() => {});
    mine.finished.finally(() => { if (moving === mine) { moving = null; clear(); } });
  }

  // Draw the address. With `still`, the page changed under the reader and keeps its place.
  function show(still = false) {
    const [, wanted, place] = location.hash.split('/');
    if (dialog.open) dialog.close();
    if (shown) scrolls.set(shown, scrollY);
    lang = languages.includes(wanted) ? wanted : look.get().lang || (/^en\b/i.test(navigator.language) ? 'en' : 'es');
    const person = state.people.find(p => p.id === place);
    const apart = {settings, pray, ...reading}[place];
    if (!person && !apart) tab = tabs.includes(place) ? place : 'today';
    shown = person ? person.id : apart ? place : tab;
    document.documentElement.lang = lang;
    // The notice speaks the language of the app, not the phone's.
    if (lang !== spoken && native?.reminder()) remind();
    spoken = lang;
    document.title = (person || apart ? '' : t(tab) + ' · ') + 'Ebenezer';
    const facing = person || apart === pray && toPray()[0];
    document.body.className = facing ? tone(facing) : person || apart ? '' : 'tabbed';
    document.body.dataset.view = person ? 'person' : shown in reading ? 'reading' : apart ? shown : tab;
    main.className = still === true ? 'still' : fresh && shown === 'today' ? 'opening' : '';
    fresh = false;
    main.replaceChildren(...(person ? page(person) : apart ? apart() : {today: daily, people: everyone, memories}[tab]()));
    $('tabs').setAttribute('aria-label', t('sections'));
    // Tabs at the bottom of a phone. On a wide screen, a side menu that stays on every page except praying.
    const aside = apart === settings || shown in reading;
    $('tabs').style.setProperty('--at', tabs.indexOf(tab));
    $('tabs').replaceChildren(...apart === pray ? [] : [h('p', {class: 'brand'}, h('i'), 'Ebenezer'),
      ...tabs.map(name => h('a', {href: link(name), 'aria-current': name === tab && !aside && (person ? 'true' : 'page')}, icon(name), h('span', {}, t(name)))),
      h('a', {class: 'gear', href: link('settings'), 'aria-current': aside && (apart === settings ? 'page' : 'true')}, icon('settings'), h('span', {}, t('settings')))]);
    main.querySelector('h1').focus({preventScroll: true});
    paint();
    scrollTo(0, still === true || !person && !apart ? scrolls.get(shown) || 0 : 0);
  }

  // Praying has no menu around it, so Escape leaves it, like its cross.
  addEventListener('keydown', event => { if (event.key === 'Escape' && shown === 'pray' && !dialog.open) go('today'); });
  // A tap outside the sheet closes it, but not a text selection that ends there.
  let outside = false;
  dialog.addEventListener('pointerdown', event => { outside = event.target === dialog; });
  dialog.addEventListener('click', event => { if (outside && event.target === dialog) dismiss(); });
  dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
  // Keyboards cover the page, so the sheet follows the part that stays visible. Do not add
  // interactive-widget=resizes-content: Safari then scrolls short pages past their end.
  const view = window.visualViewport;
  const lift = () => {
    if (!view || view.scale > 1.05) return;
    dialog.style.setProperty('--fold', view.offsetTop + view.height + 'px');
    dialog.style.setProperty('--visible', view.height + 'px');
    // Safari can show the end of the page between the sheet and the keyboard. Cut it there.
    const rest = dialog.open ? main.getBoundingClientRect().bottom + scrollY - view.pageTop - view.height : 0;
    main.style.clipPath = rest > 0 ? `inset(0 0 ${rest}px)` : '';
  };
  dialog.addEventListener('close', lift);
  for (const type of ['resize', 'scroll']) view?.addEventListener(type, lift);
  addEventListener('scroll', lift, {passive: true});

  // Another tab changed the journal: show what is saved instead of overwriting it.
  function adopt(fresh) {
    // Keep the same objects, so an open sheet still writes to the right person.
    const merge = (old, list) => list.map(item => {
      const same = old.find(o => o.id === item.id);
      if (!same) return item;
      const notes = item.notes && merge(same.notes, item.notes);
      for (const key of Object.keys(same)) delete same[key];
      return Object.assign(same, item, notes && {notes});
    });
    hush();
    const {drafts: theirs, ...saved} = fresh;
    Object.assign(state, saved, {people: merge(state.people, saved.people)});
    recount();
    if (!dialog.open) show(true);
  }
  addEventListener('storage', event => {
    if (event.key === look.KEY) { look.reload(); return paint(); }
    const next = event.key === store.KEY && store.load(disk);
    if (next.state) adopt(next.state);
  });

  // A tap ends the movement at once instead of waiting for it.
  addEventListener('pointerdown', () => moving?.skipTransition(), {capture: true});
  addEventListener('popstate', event => { swiped = event.hasUAVisualTransition === true; });
  addEventListener('hashchange', () => move());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (drafts.size) keep(); return; }
    const now = core.dayOf(new Date());
    if (now !== today && !dialog.open) { today = now; skipped.clear(); show(true); }
  });

  // Installing and opening without internet. Only the app's own files are kept for that.
  let prompt = null, touched = false;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const apple = navigator.standalone === false && navigator.maxTouchPoints > 0;
  const refresh = () => { if (shown === 'settings' && !dialog.open) show(true); };
  addEventListener('beforeinstallprompt', event => { event.preventDefault(); prompt = event; refresh(); });
  addEventListener('appinstalled', () => { prompt = null; refresh(); });
  const worker = !native && document.querySelector('link[rel=manifest]') && navigator.serviceWorker;
  if (worker) {
    for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { touched = true; }, {once: true, capture: true});
    // A new version takes over at once if nobody has touched the page yet, or the next time it opens.
    if (worker.controller) worker.addEventListener('controllerchange', () => { if (!touched) location.reload(); }, {once: true});
    worker.register('sw.js', {updateViaCache: 'none'}).catch(() => {});
  }

  if (native) {
    const room = (top, bottom) => { for (const [side, size] of Object.entries({top, bottom})) document.documentElement.style.setProperty('--' + side, size + 'px'); };
    room(...native.insets().split(',').map(Number));
    Object.assign(globalThis, {
      EbenezerInsets: room,
      // True when there was somewhere to go back to inside the app.
      EbenezerBack: () => {
        if (dialog.open) dismiss();
        else if (shown === 'today') return false;
        else if (shown in reading) go('settings');
        else go(tabs.includes(shown) ? 'today' : tab);
        return true;
      }
    });
  }

  history.scrollRestoration = 'manual';
  show();
  if (found.damaged) say(t('damaged'));
}
