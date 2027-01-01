// Keeps the journal on this device and packs it into a file to keep elsewhere. No network.
(function (root) {
  'use strict';
  const KEY = 'ebenezer', APP = 'ebenezer', COLORS = 6;
  const samples = () => Object.fromEntries((root.EbenezerSamples || []).map(s => [s.key, s.notes.length]));

  // Accept only what this app writes. One wrong field rejects the whole file, so nothing is half restored.
  function clean(data) {
    const known = samples(), ids = new Set();
    const text = (value, max) => typeof value === 'string' && value.trim() !== '' && value.length <= max;
    const day = value => typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value);
    const id = (value, kind) => typeof value === 'string' && new RegExp(`^${kind}\\d{1,9}$`).test(value) && !ids.has(value) && Boolean(ids.add(value));
    if (!data || data.version !== 1 || !Array.isArray(data.people) || !Array.isArray(data.hidden)) return null;
    const people = [];
    for (const p of data.people) {
      if (!p || !id(p.id, 'p') || !day(p.added) || !Array.isArray(p.prayed) || !p.prayed.every(day) || !Array.isArray(p.notes)) return null;
      const sample = Object.hasOwn(known, p.sample ?? '') ? p.sample : undefined;
      if (!sample && !text(p.name, 40)) return null;
      const notes = [];
      for (const n of p.notes) {
        if (!n || !id(n.id, 'n') || !day(n.day)) return null;
        if (text(n.text, 2000)) notes.push({id: n.id, day: n.day, text: n.text});
        else if (sample && Number.isInteger(n.sample) && n.sample >= 0 && n.sample < known[sample]) notes.push({id: n.id, day: n.day, sample: n.sample});
        else return null;
      }
      people.push({id: p.id, ...sample && {sample}, ...text(p.name, 40) && {name: p.name}, color: Number.isInteger(p.color) && p.color >= 0 && p.color < COLORS ? p.color : people.length % COLORS,
        added: p.added, prayed: [...new Set(p.prayed)], notes, every: p.every === true, paused: p.paused === true});
    }
    const drafts = Object.fromEntries(Object.entries(data.drafts ?? {}).filter(([key, value]) => ids.has(key) && text(value, 2000)));
    return {version: 1, people, hidden: data.hidden.filter(value => typeof value === 'string' && ids.has(value)), copied: day(data.copied) ? data.copied : '', drafts};
  }

  // Returns what was saved, or `damaged` when it cannot be read.
  function load(storage) {
    let raw = null;
    try { raw = storage.getItem(KEY); } catch { return {}; }
    if (raw == null) return {};
    let state = null;
    try { state = clean(JSON.parse(raw)); } catch { /* Handled below. */ }
    if (state) return {state};
    try { storage.setItem(KEY + '-damaged', raw); } catch { /* It stays where it was. */ }
    return {damaged: true};
  }
  function save(storage, state) {
    try { storage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
  }
  function erase(storage) {
    try { storage.removeItem(KEY); storage.removeItem(KEY + '-damaged'); } catch { /* Nothing was stored. */ }
  }

  // A copy is the same journal in a file, readable by anyone who opens it.
  const pack = state => JSON.stringify({app: APP, ...state}, null, 1);
  function unpack(text) {
    try { const data = JSON.parse(text); return data.app === APP ? clean(data) : null; } catch { return null; }
  }

  const api = {KEY, COLORS, clean, load, save, erase, pack, unpack};
  if (typeof module !== 'undefined') module.exports = api;
  else root.EbenezerStore = api;
})(globalThis);
