// Nurehouse — the data model: defaults, validation and repair of saved data.
// Shared by the main process, the manager and the overlay (and the unit tests), so every
// part of the app reads the same, clean shape no matter where the data came from
// (an old version, a hand-edited file, an imported backup).
(function (global) {
  'use strict';

  const VERSION = 3;
  const HEX = /^#[0-9a-f]{6}$/i;
  const OPT = {
    body: ['slim', 'normal', 'chonky', 'fluffy'],
    pattern: ['solid', 'tabby', 'tuxedo', 'bicolor', 'calico', 'spots', 'pointed'],
    ears: ['normal', 'folded', 'torn'],
    tail: ['long', 'short', 'fluffy'],
    pronoun: ['she', 'he', 'they'],
    origin: ['adopted', 'street', 'born', 'appeared', 'gift', 'rescued', 'other'],
    relation: ['best friends with', 'rivals with', 'sibling of', 'parent of', 'steals food from', 'grooms', 'is afraid of', 'sleeps next to'],
    lang: ['tr', 'en']
  };

  const num = (v, lo, hi, dflt) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt; };
  const str = (v, max, dflt) => (typeof v === 'string' ? v.slice(0, max) : (dflt ?? ''));
  const pick = (v, list, dflt) => (list.includes(v) ? v : dflt);
  const hex = (v, dflt) => (typeof v === 'string' && HEX.test(v) ? v : dflt);
  const bool = (v, dflt) => (typeof v === 'boolean' ? v : dflt);
  const isoDate = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
  const hhmm = (v) => (typeof v === 'string' && /^\d{2}:\d{2}$/.test(v) ? v : null);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function defaultSettings() {
    return {
      showCats: true, focusMode: false, focusCatId: null, breakMinutes: 50, startWithWindows: false,
      lang: 'tr', owners: '', roam: true, perch: true, size: 1,
      sound: true, volume: 0.6, speak: true, jokes: 1
    };
  }

  function defaultLook() {
    return {
      body: 'normal', fur: '#F2A65A', fur2: '#B5652A', pattern: 'tabby',
      eyeL: '#8DBB4E', eyeR: '#8DBB4E', ears: 'normal', tail: 'long',
      collar: false, collarColor: '#E0565B', bell: false, bow: false, scar: false, blush: true
    };
  }

  function normalizeLook(l) {
    const d = defaultLook();
    l = l && typeof l === 'object' ? l : {};
    return {
      body: pick(l.body, OPT.body, d.body), fur: hex(l.fur, d.fur), fur2: hex(l.fur2, d.fur2),
      pattern: pick(l.pattern, OPT.pattern, d.pattern), eyeL: hex(l.eyeL, d.eyeL), eyeR: hex(l.eyeR, hex(l.eyeL, d.eyeR)),
      ears: pick(l.ears, OPT.ears, d.ears), tail: pick(l.tail, OPT.tail, d.tail),
      collar: bool(l.collar, d.collar), collarColor: hex(l.collarColor, d.collarColor),
      bell: bool(l.bell, d.bell), bow: bool(l.bow, d.bow), scar: bool(l.scar, d.scar), blush: bool(l.blush, d.blush)
    };
  }

  function normalizeCat(c, i) {
    c = c && typeof c === 'object' ? c : {};
    const tr = c.traits && typeof c.traits === 'object' ? c.traits : {};
    const out = {
      id: typeof c.id === 'string' && c.id ? c.id.slice(0, 40) : uid(),
      name: str(c.name, 40, ''),
      nicknames: str(c.nicknames, 80), pronoun: pick(c.pronoun, OPT.pronoun, 'they'),
      birthday: isoDate(c.birthday), origin: pick(c.origin, OPT.origin, 'adopted'),
      spot: str(c.spot, 80), likes: str(c.likes, 100), dislikes: str(c.dislikes, 100), story: str(c.story, 3000),
      traits: { energy: num(tr.energy, 0, 100, 50), social: num(tr.social, 0, 100, 50), foodie: num(tr.foodie, 0, 100, 50), grumpy: num(tr.grumpy, 0, 100, 30) },
      look: normalizeLook(c.look),
      feeding: (Array.isArray(c.feeding) ? c.feeding : []).map(hhmm).filter(Boolean).slice(0, 8),
      reminders: (Array.isArray(c.reminders) ? c.reminders : []).filter(r => r && typeof r === 'object').slice(0, 50).map(r => ({
        id: typeof r.id === 'string' && r.id ? r.id.slice(0, 40) : uid(), title: str(r.title, 60, ''), date: isoDate(r.date),
        repeat: [0, 7, 14, 30, 90, 182, 365].includes(Number(r.repeat)) ? Number(r.repeat) : 0
      })),
      relations: (Array.isArray(c.relations) ? c.relations : []).filter(r => r && typeof r.to === 'string' && OPT.relation.includes(r.type))
        .slice(0, 30).map(r => ({ to: r.to, type: r.type })),
      memorial: { on: !!(c.memorial && c.memorial.on), date: isoDate(c.memorial && c.memorial.date) },
      onScreen: bool(c.onScreen, true),
      x: num(c.x, 0.02, 0.98, +(0.15 + ((i || 0) * 0.23) % 0.7).toFixed(3)),
      rope: num(c.rope, 10, 160, 60)
    };
    if (Number.isFinite(Number(c.lastFed)) && Number(c.lastFed) > 0) out.lastFed = Math.min(Number(c.lastFed), Date.now());
    return out;
  }

  function normalizeSettings(s) {
    const d = defaultSettings();
    s = s && typeof s === 'object' ? s : {};
    return {
      showCats: bool(s.showCats, d.showCats), focusMode: bool(s.focusMode, d.focusMode),
      focusCatId: typeof s.focusCatId === 'string' ? s.focusCatId : null,
      breakMinutes: [0, 25, 50, 90].includes(Number(s.breakMinutes)) ? Number(s.breakMinutes) : d.breakMinutes,
      startWithWindows: bool(s.startWithWindows, d.startWithWindows),
      lang: pick(s.lang, OPT.lang, d.lang), owners: str(s.owners, 120),
      roam: bool(s.roam, d.roam), perch: bool(s.perch, d.perch), size: num(s.size, 0.6, 1.6, d.size),
      sound: bool(s.sound, d.sound), volume: num(s.volume, 0, 1, d.volume), speak: bool(s.speak, d.speak),
      jokes: [0, 1, 2].includes(Number(s.jokes)) ? Number(s.jokes) : d.jokes
    };
  }

  /** Repairs any input into a valid data object. Never throws. */
  function normalizeData(d) {
    d = d && typeof d === 'object' ? d : {};
    const cats = (Array.isArray(d.cats) ? d.cats : []).slice(0, 60).map(normalizeCat);
    // ids must be unique, relations must point at cats that exist and not at themselves
    const seen = new Set();
    for (const c of cats) { while (seen.has(c.id)) c.id = uid(); seen.add(c.id); }
    for (const c of cats) c.relations = c.relations.filter(r => r.to !== c.id && seen.has(r.to));
    const settings = normalizeSettings(d.settings);
    if (settings.focusCatId && !seen.has(settings.focusCatId)) settings.focusCatId = null;
    return { version: VERSION, settings, cats };
  }

  // ---- shared helpers ----
  const HOUR = 3600 * 1000;
  const FULL_HOURS = 10;            // a cat goes from full to hungry in about 10 hours
  /** 0 = just ate, 1 = very hungry. A cat with no recorded meal counts as half full. */
  function hungerOf(c, now) {
    now = now || Date.now();
    const last = c && c.lastFed ? c.lastFed : now - (FULL_HOURS / 2) * HOUR;
    return Math.min(1, Math.max(0, (now - last) / (FULL_HOURS * HOUR)));
  }

  global.Model = { VERSION, OPT, defaultSettings, defaultLook, normalizeLook, normalizeCat, normalizeSettings, normalizeData, hungerOf, uid };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.Model;
})(typeof window !== 'undefined' ? window : globalThis);
