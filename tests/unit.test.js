// Unit tests for the pure modules. Run: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const src = (f) => path.join(__dirname, '..', 'src', f);
require(src('i18n.js'));
require(src('catart.js'));
require(src('stories.js'));
const Model = require(src('model.js'));
const Rope = require(src('rope.js'));
const { I18N, CatArt, Stories } = globalThis;

// ---------- model ----------
test('normalizeData repairs garbage without throwing', () => {
  for (const junk of [null, undefined, 42, 'x', [], {}, { cats: 'no' }, { cats: [null, 7, 'a', {}] }, { settings: 5, cats: [{ look: 'x', traits: [] }] }]) {
    const d = Model.normalizeData(junk);
    assert.equal(d.version, Model.VERSION);
    assert.ok(Array.isArray(d.cats));
    for (const c of d.cats) {
      assert.equal(typeof c.id, 'string');
      assert.ok(c.x >= 0.02 && c.x <= 0.98);
      assert.ok(c.rope >= 10 && c.rope <= 160);
      for (const k of ['energy', 'social', 'foodie', 'grumpy']) assert.ok(Number.isFinite(c.traits[k]));
      assert.match(c.look.fur, /^#[0-9a-f]{6}$/i);
    }
  }
});

test('normalizeData keeps good data unchanged and is idempotent', () => {
  const good = {
    version: 3,
    settings: Object.assign(Model.defaultSettings(), { owners: 'Nure', lang: 'en', jokes: 2 }),
    cats: [{ id: 'a1', name: 'Zilli', nicknames: 'Z', pronoun: 'she', birthday: '2021-04-12', origin: 'street', spot: 'sofa', likes: 'tuna', dislikes: 'baths', story: 'Hi.',
      traits: { energy: 70, social: 20, foodie: 90, grumpy: 10 }, look: Model.defaultLook(), feeding: ['08:00'], reminders: [{ id: 'r1', title: 'Vet', date: '2026-12-01', repeat: 365 }],
      relations: [], memorial: { on: false, date: '' }, onScreen: true, x: 0.4, rope: 80, lastFed: 1700000000000 }]
  };
  const once = Model.normalizeData(good);
  assert.deepEqual(once.cats[0], good.cats[0]);
  assert.equal(once.settings.owners, 'Nure');
  assert.deepEqual(Model.normalizeData(once), once);
});

test('normalizeData fixes duplicate ids, dangling relations and bad values', () => {
  const d = Model.normalizeData({ cats: [
    { id: 'same', relations: [{ to: 'same', type: 'grooms' }, { to: 'ghost', type: 'grooms' }] },
    { id: 'same', feeding: ['8am', '07:30'], look: { fur: 'red', body: 'huge' }, traits: { energy: 900 } }
  ], settings: { focusCatId: 'ghost', volume: 7, breakMinutes: 13 } });
  assert.notEqual(d.cats[0].id, d.cats[1].id);
  assert.deepEqual(d.cats[0].relations, []);
  assert.deepEqual(d.cats[1].feeding, ['07:30']);
  assert.equal(d.cats[1].look.fur, Model.defaultLook().fur);
  assert.equal(d.cats[1].look.body, 'normal');
  assert.equal(d.cats[1].traits.energy, 100);
  assert.equal(d.settings.focusCatId, null);
  assert.equal(d.settings.volume, 1);
  assert.equal(d.settings.breakMinutes, 50);
});

test('hunger goes from 0 to 1 over about ten hours', () => {
  const now = Date.now();
  assert.equal(Model.hungerOf({ lastFed: now }, now), 0);
  assert.ok(Math.abs(Model.hungerOf({ lastFed: now - 5 * 3600e3 }, now) - 0.5) < 1e-9);
  assert.equal(Model.hungerOf({ lastFed: now - 30 * 3600e3 }, now), 1);
  assert.ok(Math.abs(Model.hungerOf({}, now) - 0.5) < 1e-9);
});

// ---------- Turkish grammar ----------
test('Turkish name suffixes follow vowel harmony and consonant rules', () => {
  const T = I18N.TR;
  const cases = {
    Pamuk: ["Pamuk'un", "Pamuk'a", "Pamuk'u", "Pamuk'ta", "Pamuk'tan"],
    Lila: ["Lila'nın", "Lila'ya", "Lila'yı", "Lila'da", "Lila'dan"],
    Köpük: ["Köpük'ün", "Köpük'e", "Köpük'ü", "Köpük'te", "Köpük'ten"],
    Duman: ["Duman'ın", "Duman'a", "Duman'ı", "Duman'da", "Duman'dan"],
    Nure: ["Nure'nin", "Nure'ye", "Nure'yi", "Nure'de", "Nure'den"],
    Zilli: ["Zilli'nin", "Zilli'ye", "Zilli'yi", "Zilli'de", "Zilli'den"]
  };
  for (const [n, exp] of Object.entries(cases)) assert.deepEqual([T.gen(n), T.dat(n), T.acc(n), T.loc(n), T.abl(n)], exp, n);
});

test('the Turkish and English dictionaries have exactly the same keys and no empty texts', () => {
  const tr = I18N.keys('tr'), en = I18N.keys('en');
  assert.deepEqual(tr.filter(k => !en.includes(k)), [], 'missing in English');
  assert.deepEqual(en.filter(k => !tr.includes(k)), [], 'missing in Turkish');
  for (const lang of ['tr', 'en']) {
    I18N.setLang(lang);
    for (const k of tr) assert.ok(String(I18N.t(k)).trim().length > 0, `${lang}:${k}`);
  }
  I18N.setLang('tr');
});

// ---------- stories ----------
test('stories, quips and jokes are produced in both languages and use the names', () => {
  const cat = Model.normalizeCat({ id: 'c', name: 'Zilli', traits: { energy: 90, social: 80, foodie: 90, grumpy: 80 }, spot: 'kanepe' });
  for (const lang of ['tr', 'en']) {
    I18N.setLang(lang);
    for (let i = 0; i < 40; i++) {
      const s = Stories.generate(cat, [cat]);
      assert.ok(s.includes('Zilli') && s.length > 40, s);
      assert.ok(!/undefined|NaN|\{/.test(s), s);
      const j = Stories.joke(cat, { owner: 'Nure', others: ['Mars'], hour: (i * 5) % 24, cat });
      assert.ok(j.length > 5 && !/undefined|NaN/.test(j), j);
      assert.ok(Stories.quip(cat).length > 0);
    }
    assert.ok(Stories.greet(cat, 'Nure').includes('Nure'));
  }
  I18N.setLang('tr');
});

// ---------- cat drawing ----------
test('every look and pose draws a clean SVG with unique ids', () => {
  const O = CatArt.OPTIONS;
  let n = 0;
  for (const pattern of O.pattern) for (const body of O.body) for (const ears of O.ears) for (const tail of O.tail) {
    const look = Object.assign(Model.defaultLook(), { pattern, body, ears, tail, collar: true, bell: true, bow: true, scar: true });
    for (const pose of ['hang', 'sit', 'loaf']) for (const still of [false, true]) {
      const svg = CatArt.svg(look, { id: 't' + n++, pose, still, halo: n % 2 === 0 });
      assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'));
      assert.ok(!/undefined|NaN/.test(svg), `${pattern}/${body}/${ears}/${tail}/${pose}`);
      const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
      assert.equal(new Set(ids).size, ids.length, 'duplicate id');
      for (const ref of svg.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.includes(ref[1]), 'dangling ref ' + ref[1]);
      const opens = (svg.match(/<g[ >]/g) || []).length, closes = (svg.match(/<\/g>/g) || []).length;
      assert.equal(opens, closes, 'unbalanced <g>');
    }
  }
});

// ---------- rope physics ----------
test('the rope stays finite, never stretches far and settles under gravity', () => {
  const a = { x: 500, y: 0 };
  const r = Rope.make(a, 120);
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 20000; i++) {
    const force = { x: (rand() - 0.5) * 4000, y: (rand() - 0.5) * 2000 };
    if (i % 500 === 0) Rope.impulse(r, (rand() - 0.5) * 3000, (rand() - 0.5) * 1000);
    Rope.step(r, a, 1 / 60, { force, brush: { x: 500, y: 60, vx: 3000, vy: -2000 } });
    for (const p of r.pts) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
    assert.ok(Rope.length(r) <= r.L * 1.08 + 1, 'stretched to ' + Rope.length(r));
  }
  for (let i = 0; i < 1200; i++) Rope.step(r, a, 1 / 60);
  const e = Rope.end(r);
  assert.ok(Math.abs(e.x - a.x) < 8, 'settles below the anchor, x=' + e.x);
  assert.ok(Math.abs(Rope.endAngle(r)) < 0.1);
});

test('changing the target length climbs and lowers the cat', () => {
  const a = { x: 0, y: 0 };
  const r = Rope.make(a, 200);
  r.Lt = 20; r.speed = 200;
  for (let i = 0; i < 120; i++) Rope.step(r, a, 1 / 60);
  assert.ok(Rope.end(r).y < 40, 'climbed to ' + Rope.end(r).y);
  r.Lt = 300;
  for (let i = 0; i < 240; i++) Rope.step(r, a, 1 / 60);
  assert.ok(Rope.end(r).y > 280, 'lowered to ' + Rope.end(r).y);
});

test('a huge time step or bad input cannot poison the rope', () => {
  const a = { x: 10, y: 10 };
  const r = Rope.make(a, 50);
  Rope.step(r, a, 1e9);
  r.pts[5].x = NaN;
  Rope.step(r, a, 1 / 60);
  for (const p of r.pts) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
});
