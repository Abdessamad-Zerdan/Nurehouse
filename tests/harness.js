// End-to-end checks of the running app, in test mode (NH_TEST=1): windows render offscreen and
// audio is muted, so nothing appears on screen. Started by tests/run-app.js; writes
// report.json and screenshots to NH_TEST_OUT and exits with the number of failed checks.
const fs = require('fs');
const path = require('path');

module.exports = function harness(app, get) {
  const out = process.env.NH_TEST_OUT || path.join(app.getPath('temp'), 'nurehouse-test-out');
  const scenario = process.env.NH_TEST_SCENARIO || 'full';
  fs.mkdirSync(out, { recursive: true });
  const results = [];
  const consoleErrors = [];
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const check = (name, ok, detail) => { results.push({ name, ok: !!ok, detail: detail === undefined ? '' : detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? '  (' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) + ')' : ''}`); };
  const M = () => get.manager().webContents, O = () => get.overlay().webContents;
  const mjs = (c) => M().executeJavaScript(c), ojs = (c) => O().executeJavaScript(c);
  const shot = async (wc, name) => { try { fs.writeFileSync(path.join(out, name + '.png'), (await wc.capturePage()).toPNG()); } catch (_) {} };
  const until = async (fn, ms, step = 200) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await fn()) return true; } catch (_) {} await wait(step); } return false; };
  const cmd = (c, a) => O().send('overlay:command', c, a);
  const cursorTo = (x, y) => O().send('cursor', { x, y });
  const click = async (x, y, button = 'left') => {
    x = Math.round(x); y = Math.round(y);
    cursorTo(x, y); O().sendInputEvent({ type: 'mouseMove', x, y }); await wait(80);
    O().sendInputEvent({ type: 'mouseDown', x, y, button, clickCount: 1 });
    O().sendInputEvent({ type: 'mouseUp', x, y, button, clickCount: 1 });
    await wait(150);
  };
  const catRect = (i) => ojs(`(() => { const a = [...document.querySelectorAll('.art')][${i}]; if (!a) return null; const r = a.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height * 0.55, id: a.dataset.id }; })()`);
  const menuButton = (k) => ojs(`(() => { const m = document.getElementById('menu'); if (!m.classList.contains('show')) return null; const b = m.querySelector('[data-cmd=${k}]'); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  const catState = (id) => ojs(`(() => { const s = window.__nh.state.get(${JSON.stringify(id)}); return s && { mode: s.mode, act: s.act, goal: s.goal && s.goal.type, x: s.x, y: s.y, pose: s.pose }; })()`);
  // freeze the cats' own decisions so a test is not disturbed by a cat wandering off
  const freeze = () => ojs(`for (const s of window.__nh.state.values()) { s.nextThink = Date.now() + 1e9; s.nextKick = Date.now() + 1e9; }`);
  const unfreeze = () => ojs(`for (const s of window.__nh.state.values()) { s.nextThink = Date.now() + 500; s.nextKick = 0; }`);

  for (const w of ['manager', 'overlay']) get[w]().webContents.on('console-message', (_e, level, msg, line, src) => {
    if (level >= 3) consoleErrors.push(`${w}: ${msg} (${path.basename(src || '')}:${line})`);
  });

  const loaded = (wc) => new Promise(r => (wc.isLoading() ? wc.once('did-finish-load', r) : r()));

  (async () => {
    const t0 = Date.now();
    await Promise.all([loaded(M()), loaded(O())]);
    await wait(1200);
    check('app starts and both windows load', true, `${Date.now() - t0} ms`);

    if (scenario === 'corrupt-json') {
      const backups = fs.readdirSync(app.getPath('userData')).filter(f => f.includes('.broken-'));
      check('a broken data file is kept as a backup', backups.length === 1, backups);
      check('the app starts with empty data instead of crashing', get.data().cats.length === 0);
      return finish();
    }
    if (scenario === 'odd-data') {
      const d = get.data();
      check('odd data is repaired on load', d.cats.length === 3 && d.cats.every(c => Number.isFinite(c.x) && c.traits && c.look), d.cats.map(c => c.name));
      check('an upgrade backup of the old file is kept', fs.readdirSync(app.getPath('userData')).some(f => f.includes('-backup')));
      check('cats from odd data appear on screen', await until(async () => (await ojs('window.__nh.state.size')) === 3, 4000));
      await mjs(`document.querySelector('.cat-item') && document.querySelector('.cat-item').click()`); await wait(400);
      check('the manager opens a repaired cat', await mjs(`!!document.getElementById('hero')`));
      return finish();
    }

    // ---------- full scenario ----------
    const welcome = await until(() => mjs(`!!document.querySelector('.empty')`), 6000);
    check('first start shows the welcome page', welcome, welcome ? undefined : await mjs(`document.getElementById('main').innerHTML.slice(0, 200) || '(empty main)'`));
    if (!welcome) return finish();
    const startMs = Date.now();
    await mjs(`document.querySelector('[data-act=add-samples]').click()`);
    check('sample cats appear on screen', await until(async () => (await ojs('window.__nh.state.size')) === 3, 5000), `${Date.now() - startMs} ms`);
    await wait(1500);
    await shot(O(), '01-overlay');
    await shot(M(), '02-household');

    // right-click menu → feed
    await freeze();
    await wait(1200);
    let r = await catRect(1);
    await click(r.x, r.y, 'right');
    let b = await menuButton('feed');
    check('right-click on a cat opens its menu', !!b);
    if (b) {
      await click(b.x, b.y);
      const st = await catState(r.id);
      check('choosing "feed" starts feeding at once and shows a bowl', st && st.goal === 'eat' && (await ojs(`window.__nh.items.some(i => i.type === 'bowl')`)), st);
      check('the menu closes after a choice', !(await ojs(`document.getElementById('menu').classList.contains('show')`)));
      const fed = await until(() => get.data().cats.find(c => c.id === r.id).lastFed > startMs, 25000);
      check('the cat walks to the bowl, eats, and the meal is saved', fed);
      await shot(O(), '03-after-feeding');
    }

    // left-click opens the menu, a click elsewhere closes it
    r = await catRect(0);
    await click(r.x, r.y);
    check('a left-click on a cat also opens the menu', await ojs(`document.getElementById('menu').classList.contains('show')`));
    await click(5, 5);
    check('a click outside closes the menu', !(await ojs(`document.getElementById('menu').classList.contains('show')`)));

    // treat
    await unfreeze();
    cmd('treat', r.id);
    check('a treat appears', await until(() => ojs(`window.__nh.items.some(i => i.type === 'treat')`), 2000));
    check('the cat finds and eats the treat', await until(async () => !(await ojs(`window.__nh.items.some(i => i.type === 'treat')`)), 25000));

    // yarn ball
    cmd('ball');
    check('a yarn ball is thrown', await until(() => ojs(`window.__nh.items.some(i => i.type === 'ball')`), 2000));
    check('cats chase the ball (it gets batted)', await until(() => ojs(`window.__nh.items.some(i => i.type === 'ball' && Date.now() - i.touched < 1500 && Date.now() - i.born > 1500)`), 20000));

    // dance party
    cmd('dance');
    check('dance party: cats dance', await until(() => ojs(`[...window.__nh.state.values()].some(s => s.act === 'dance')`), 9000));
    await shot(O(), '04-dance');
    await until(() => ojs(`!window.__nh.party`), 25000);

    // pick up and throw
    await freeze(); await wait(600);
    r = await catRect(2);
    O().sendInputEvent({ type: 'mouseDown', x: Math.round(r.x), y: Math.round(r.y), button: 'left', clickCount: 1 });
    for (let i = 1; i <= 8; i++) { O().sendInputEvent({ type: 'mouseMove', x: Math.round(r.x + i * 25), y: Math.round(r.y + 200 - i * 10) }); await wait(16); }
    check('a cat can be picked up', (await catState(r.id)).mode === 'held');
    O().sendInputEvent({ type: 'mouseUp', x: Math.round(r.x + 200), y: Math.round(r.y + 120), button: 'left', clickCount: 1 });
    check('a thrown cat falls and lands on its feet', await until(async () => (await catState(r.id)).mode === 'surface', 4000), await catState(r.id));
    await unfreeze();

    // repaired saves: a bad backup imported through the normal save path
    const before = get.data().cats.length;
    await mjs(`window.paw.saveData({ settings: {}, cats: [{ name: 'Tek' }, { look: 'bozuk', traits: null, x: 'abc' }] })`);
    check('a broken save is repaired and shown', await until(async () => (await ojs('window.__nh.state.size')) === 2, 3000) && get.data().cats.every(c => Number.isFinite(c.x)));
    await mjs(`(() => { const d = { settings: {}, cats: [] }; return window.paw.saveData(d); })()`);
    await mjs(`window.location.reload()`); await wait(1500);
    await mjs(`document.querySelector('[data-act=add-samples]').click()`); await wait(1500);
    check('samples can be re-added after a reset', get.data().cats.length === 3, `${before} → ${get.data().cats.length}`);

    // manager pages, both languages
    let pagesOK = true;
    for (const lang of ['tr', 'en']) {
      await mjs(`document.querySelector('[data-act=view-settings]').click()`); await wait(250);
      await mjs(`document.querySelector('[data-act=set-s][data-k=lang][data-v=${lang}]').click()`); await wait(300);
      for (let i = 0; i < 3; i++) {
        await mjs(`document.querySelectorAll('.cat-item')[${i}].click()`); await wait(250);
        for (const tab of ['look', 'story', 'care', 'card']) {
          await mjs(`document.querySelector('[data-act=tab][data-v=${tab}]').click()`); await wait(200);
          const ok = await mjs(`!!document.getElementById('hero') && !!document.getElementById('tab-body').children.length`);
          if (!ok) { pagesOK = false; console.log('page problem', lang, i, tab); }
        }
      }
      await mjs(`document.querySelector('[data-act=view-home]').click()`); await wait(250);
      if (!(await mjs(`document.querySelectorAll('.house-cat').length === 3`))) pagesOK = false;
    }
    check('every manager page renders in Turkish and English', pagesOK);
    await mjs(`document.querySelector('[data-act=view-settings]').click()`); await wait(200);
    await mjs(`document.querySelector('[data-act=set-s][data-k=lang][data-v=tr]').click()`); await wait(300);
    await mjs(`document.querySelectorAll('.cat-item')[0].click()`); await wait(300);
    await shot(M(), '05-cat-page');

    // light refresh: a meal saved by the overlay must not rebuild the page the user is on
    await mjs(`document.querySelector('[data-act=tab][data-v=story]').click()`); await wait(200);
    await mjs(`document.querySelector('textarea[data-f=story]').setAttribute('data-marker', '1')`);
    const id0 = get.data().cats[0].id;
    O().send('overlay:command', 'feed', id0);
    await until(() => get.data().cats.find(c => c.id === id0).lastFed > Date.now() - 3000, 25000);
    await wait(600);
    check('a meal on screen updates the manager without rebuilding the open page', await mjs(`!!document.querySelector('textarea[data-marker]')`));

    // long run: random mouse, commands and the cats' own decisions for a while
    const soakMs = Number(process.env.NH_SOAK_MS || 45000);
    const soakEnd = Date.now() + soakMs;
    const W = await ojs('innerWidth'), H = await ojs('innerHeight');
    const cpu = [];
    let k = 0;
    while (Date.now() < soakEnd) {
      cursorTo(Math.random() * W, Math.random() * H);
      if (k % 40 === 0) cmd(['ball', 'treat', 'feed', 'joke', 'laser', 'dance'][(k / 40) % 6 | 0]);
      if (k % 25 === 0) cpu.push(app.getAppMetrics().reduce((s, m) => s + m.cpu.percentCPUUsage, 0));
      k++;
      await wait(100);
    }
    const soak = await ojs(`(() => {
      const s = [...window.__nh.state.values()];
      return { errors: window.__nh.errors.count, lastError: window.__nh.errors.last,
        finite: s.every(c => Number.isFinite(c.x) && Number.isFinite(c.y) && Number.isFinite(c.rot)),
        onScreen: s.every(c => c.x > -50 && c.x < innerWidth + 50 && c.y > -300 && c.y < innerHeight + 300),
        items: window.__nh.items.length, nodes: document.getElementById('stage').getElementsByTagName('*').length };
    })()`);
    check(`${Math.round(soakMs / 1000)} s stress run: no errors in the animation loop`, soak.errors === 0, soak.lastError || undefined);
    check('stress run: every cat has valid numbers and stays on screen', soak.finite && soak.onScreen);
    check('stress run: items and page elements do not pile up', soak.items <= 12 && soak.nodes < 2500, { items: soak.items, nodes: soak.nodes });
    await shot(O(), '06-after-stress');

    // cpu while idle (offscreen, so this is the app's own work, not the screen compositor)
    await ojs(`for (const s of window.__nh.state.values()) { s.goal = null; }`);
    const idle = [];
    for (let i = 0; i < 10; i++) { await wait(1000); idle.push(app.getAppMetrics().reduce((s, m) => s + m.cpu.percentCPUUsage, 0)); }
    const avg = (a) => a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : 0;
    check('CPU use stays modest (all processes, % of one core)', avg(idle.slice(2)) < 25, { idle: avg(idle.slice(2)), busy: avg(cpu) });

    finish();
  })().catch(err => { check('harness ran to the end', false, String(err && err.stack || err)); finish(); });

  function finish() {
    check('no errors in the browser consoles', consoleErrors.length === 0, consoleErrors.slice(0, 5));
    const failed = results.filter(r => !r.ok).length;
    fs.writeFileSync(path.join(out, `report-${scenario}.json`), JSON.stringify({ scenario, failed, results, consoleErrors }, null, 2));
    console.log(`\n${scenario}: ${results.length - failed}/${results.length} checks passed`);
    setTimeout(() => app.exit(failed), 200);
  }
};
