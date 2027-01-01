// Language, light or dark, and whether lists show notes. Loads first, so the page never flashes the wrong one. Holds nothing private.
(function (root) {
  'use strict';
  const KEY = 'ebenezer-prefs', shell = root.EbenezerAndroid;
  // Inside the Android app, the app itself knows whether the system is dark.
  const night = shell ? {get matches() { return shell.night(); }, addEventListener: (type, run) => { root.EbenezerNight = run; }} : matchMedia('(prefers-color-scheme: dark)');
  let disk = null, prefs = {};
  try { disk = root.localStorage; } catch { /* Some browsers refuse. The app still works until it is closed. */ }
  const read = () => {
    try { prefs = JSON.parse(disk.getItem(KEY)) || {}; } catch { prefs = {}; }
  };
  const apply = () => { document.documentElement.dataset.theme = prefs.theme === 'dark' || prefs.theme !== 'light' && night.matches ? 'dark' : 'light'; };
  const set = changes => {
    prefs = {...prefs, ...changes};
    try { disk.setItem(KEY, JSON.stringify(prefs)); } catch { /* It lasts until the page is closed. */ }
    apply();
  };
  read();
  apply();
  root.EbenezerLook = {KEY, disk, night, set, apply, reload: () => { read(); apply(); }, get: () => prefs};
})(globalThis);
