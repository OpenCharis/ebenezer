// Rules for Ebenezer. No DOM, no storage and no network, so they can be tested on their own.
(function (root) {
  'use strict';
  const PER_DAY = 3;      // people suggested each day
  const LIST_LIMIT = 5;   // people added today join the list up to this size
  const MEMORY_AGE = 60;  // days before a note can come back
  const MEMORY_GAP = 30;  // days between that note and the latest one

  // Dates are local calendar days written as YYYY-MM-DD.
  const pad = n => String(n).padStart(2, '0');
  const dayOf = date => date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  const number = day => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const daysBetween = (from, to) => number(to) - number(from);
  const addDays = (day, n) => new Date((number(day) + n) * 864e5).toISOString().slice(0, 10);

  const lastPrayedBefore = (person, today) =>
    person.prayed.filter(day => day < today).sort().at(-1) || '';
  const newestFirst = notes => notes.map((note, i) => [note, i])
    .sort(([a, i], [b, j]) => b.day.localeCompare(a.day) || j - i).map(([note]) => note);

  // People marked for every day come first. Then whoever has waited longest, with at least one
  // place for them, so nobody is left behind. The choice holds for the whole day.
  function pickToday(people, today) {
    const active = people.filter(p => !p.paused), every = active.filter(p => p.every);
    const list = active.filter(p => !p.every && p.added < today)
      .map((p, i) => ({p, i, last: lastPrayedBefore(p, today)}))
      .sort((a, b) => a.last.localeCompare(b.last) || a.i - b.i)
      .slice(0, Math.max(1, PER_DAY - every.length)).map(entry => entry.p);
    for (const p of active) if (!p.every && p.added === today && (p.prayed.includes(today) || list.length < LIST_LIMIT)) list.unshift(p);
    list.unshift(...every);
    for (const p of active) if (!list.includes(p) && p.prayed.includes(today)) list.push(p);
    return list;
  }

  // For each person, the oldest note that has had time to become a memory, next to the latest one.
  function memories(people, today, hidden = []) {
    return people.filter(p => !p.paused).flatMap(person => {
      const notes = newestFirst(person.notes), now = notes[0];
      const then = now && notes.filter(n => !hidden.includes(n.id) &&
        daysBetween(n.day, today) >= MEMORY_AGE && daysBetween(n.day, now.day) >= MEMORY_GAP).at(-1);
      return then ? [{person, then, now}] : [];
    }).sort((a, b) => a.then.day.localeCompare(b.then.day));
  }

  function age(day, today) {
    const days = daysBetween(day, today);
    if (days < 14) return [days, 'day'];
    if (days < 60) return [Math.round(days / 7), 'week'];
    if (days < 345) return [Math.round(days / 30.44), 'month'];
    return [Math.max(1, Math.round(days / 365.25)), 'year'];
  }

  // Search ignores accents and capitals.
  const plain = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  const matches = (text, query) => plain(text).includes(plain(query));

  // A daily calendar event with a neutral title. It floats, so it follows the phone's own time zone.
  function reminder(title, time, today, uid) {
    const start = today.replaceAll('-', '') + 'T' + time.replace(':', '') + '00';
    const safe = title.replace(/[\\;,]/g, '\\$&');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Charis//Ebenezer//ES', 'BEGIN:VEVENT', 'UID:' + uid, 'DTSTAMP:' + start + 'Z',
      'DTSTART:' + start, 'DURATION:PT10M', 'RRULE:FREQ=DAILY', 'SUMMARY:' + safe, 'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + safe, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
  }

  const api = {dayOf, daysBetween, addDays, newestFirst, pickToday, memories, age, matches, reminder, number};
  if (typeof module !== 'undefined') module.exports = api;
  else root.EbenezerCore = api;
})(globalThis);
