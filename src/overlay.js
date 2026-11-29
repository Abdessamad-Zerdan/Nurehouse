/* Nurehouse — the overlay: cats on bendy ropes, walking, jumping, sitting on windows and tabs,
   eating, playing, dancing and talking. */
(function () {
  'use strict';
  const stage = document.getElementById('stage');
  const ropesSvg = document.getElementById('ropes');
  const laserEl = document.getElementById('laser');
  const menuEl = document.getElementById('menu');
  const esc = CatArt.esc;
  const t = (k, v) => I18N.t(k, v);
  const P = CatArt.POSES;
  const G = 2400;                 // gravity for jumps and falls, px/s²
  const TAB_LINE = 40;            // a maximized browser's tab strip ends about 40px below its top
  const ROPE_N = 12;              // rope segments
  const NS = 'http://www.w3.org/2000/svg';

  let data = null;
  let scr = { width: innerWidth, height: innerHeight, work: { x: 0, y: 0, w: innerWidth, h: innerHeight } };
  let wins = [];
  const state = new Map();
  const items = [];
  const cursor = { x: -9999, y: -9999, vx: 0, vy: 0, t: performance.now(), lastMove: Date.now() };
  let interactive = false;
  let drag = null;
  let party = null;
  let laser = { on: false, until: 0 };
  let menuFor = null, menuHideAt = 0;
  let breakState = { since: Date.now(), catId: null };
  let talkBusyUntil = 0;
  let nextJoke = Date.now() + 90 * 1000;
  let voiceOK = { tr: false, en: false };

  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const isMemorial = (c) => !!(c.memorial && c.memorial.on);
  const S = () => (data && data.settings) || {};
  const baseU = () => (92 / 140) * clamp(Number(S().size) || 1, 0.6, 1.6);
  const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const owners = () => String(S().owners || '').split(',').map(x => x.trim()).filter(Boolean);
  const owner = () => { const o = owners(); return o.length ? o[Math.floor(Math.random() * o.length)] : ''; };
  const trait = (s, k) => (((s.cat.traits || {})[k]) ?? 50) / 100;
  const HOUR = 3600 * 1000;
  const log = (...a) => { try { window.paw.log(a.join(' ')); } catch (_) {} };
  const hungerOf = (c) => Model.hungerOf(c);
  const errors = { count: 0, last: '' };

  // ---------- dismissed signs (per day) ----------
  let dismissed = {};
  try { dismissed = JSON.parse(localStorage.getItem('paw.dismissed') || '{}'); } catch (_) { dismissed = {}; }
  function dismiss(key) {
    dismissed[key] = today();
    for (const k of Object.keys(dismissed)) if (dismissed[k] !== today()) delete dismissed[k];
    try { localStorage.setItem('paw.dismissed', JSON.stringify(dismissed)); } catch (_) {}
  }
  const isDismissed = (key) => dismissed[key] === today();

  // ---------- surfaces: the taskbar line, window tops, browser tab strips ----------
  const UNITS = { sit: P.sit.feet - P.sit.top, loaf: P.loaf.feet - P.loaf.top, stand: P.hang.feet - P.hang.top };
  function fitFor(room) {
    const U = baseU();
    const f = (u) => Math.min(1, (room - 3) / (u * U));
    return { sit: f(UNITS.sit), loaf: f(UNITS.loaf), stand: f(UNITS.stand) };
  }
  function ground() {
    const w = scr.work;
    const y = Math.min(w.y + w.h, innerHeight) - 1;
    return { key: 'ground', y, x0: Math.max(w.x, 0) + 40, x1: Math.min(w.x + w.w, innerWidth) - 40, kind: 'ground', fit: { sit: 1, loaf: 1, stand: 1 } };
  }
  function winLine(w) { return w.maximized ? w.y + TAB_LINE : w.y; }
  function surfaces(extraKeys) {
    const list = [ground()];
    if (!S().roam || !S().perch) return list;
    const g = list[0];
    for (const w of wins) {
      if (w.gone) continue;
      const key = 'win:' + w.id;
      if (!w.foreground && !(extraKeys && extraKeys.has(key))) continue;
      if (w.maximized && !w.browser) continue;
      const line = winLine(w);
      const kind = w.maximized ? 'tabs' : 'window';
      const fit = fitFor(line);
      if (fit.loaf < 0.4 || line > g.y - 60) continue;
      const x0 = w.x + (kind === 'tabs' ? 70 : 36), x1 = w.x + w.w - (kind === 'tabs' ? 180 : 36);
      if (x1 - x0 < 60) continue;
      list.push({ key, y: line, x0, x1, kind, fit, win: w });
    }
    return list;
  }
  const canSit = (sf) => sf.fit.sit >= 0.5;
  const canStand = (sf) => sf.fit.stand >= 0.5;
  const restPose = (sf) => canSit(sf) ? 'sit' : 'loaf';
  const poseScale = (sf, pose) => pose === 'hang' || !sf ? 1 : Math.max(0.4, sf.fit[pose] || 1);
  function perchedKeys() {
    const s = new Set();
    for (const c of state.values()) { if (c.surf) s.add(c.surf.key); if (c.rope && c.rope.key !== 'top') s.add(c.rope.key); }
    for (const it of items) if (it.surfKey) s.add(it.surfKey);
    return s;
  }
  let surfCache = [ground()];
  const surfByKey = (k) => surfCache.find(x => x.key === k);
  function surfaceBelow(x, y) {
    let best = null;
    for (const sf of surfCache) if (x >= sf.x0 - 10 && x <= sf.x1 + 10 && sf.y > y - 2 && (!best || sf.y < best.y)) best = sf;
    return best || ground();
  }

  // ---------- which cats are out ----------
  function visibleCats() {
    if (!data || !S().showCats) return [];
    const onScreen = data.cats.filter(c => c.onScreen);
    if (S().focusMode) {
      const f = data.cats.find(c => c.id === S().focusCatId && c.onScreen) || onScreen.find(c => !isMemorial(c)) || onScreen[0];
      return f ? [f] : [];
    }
    return onScreen;
  }

  // ---------- build DOM ----------
  function build() {
    I18N.setLang(S().lang || 'tr');
    Sound.setEnabled(S().sound !== false);
    Sound.setVolume(S().volume == null ? 0.6 : S().volume);
    const cats = visibleCats();
    const ids = new Set(cats.map(c => c.id));
    for (const [id, s] of state) if (!ids.has(id)) removeCat(s);
    cats.forEach((c, i) => {
      let s = state.get(c.id);
      if (!s) {
        s = { mode: 'rope', act: 'idle', pose: null, scale: 1, x: c.x * innerWidth, y: 0, rot: 0, vx: 0, vy: 0,
          nextThink: Date.now() + rnd(4000, 12000), lastNear: Date.now(), sleepAfter: rnd(60, 150) * 1000,
          bubbleUntil: 0, px: 0, py: 0, pokes: [], mood: 0.7, goal: null, flags: {} };
        s.ropeG = document.createElementNS(NS, 'g'); ropesSvg.appendChild(s.ropeG);
        s.shadow = document.createElement('div'); s.shadow.className = 'shadow'; stage.appendChild(s.shadow);
        s.el = document.createElement('div'); s.el.className = 'cat'; stage.appendChild(s.el);
        s.art = document.createElement('div'); s.art.className = 'art'; s.art.dataset.id = c.id; s.el.appendChild(s.art);
        s.hud = document.createElement('div'); s.hud.className = 'hud';
        s.hud.innerHTML = `<div class="zzz">z<small>z</small>Z</div><div class="bubble"></div>`;
        stage.appendChild(s.hud);
        s.bub = s.hud.querySelector('.bubble');
        s.signEl = document.createElement('div'); s.signEl.className = 'sign'; s.signEl.dataset.id = c.id; stage.appendChild(s.signEl);
        state.set(c.id, s);
        s.cat = c;
        s.rope = makeRope('top', c.x * innerWidth, c.rope || 60);
        s.home = true;
      }
      s.cat = c;
      if (s.rope && s.rope.key === 'top' && s.home && !(drag && drag.id === c.id)) { s.rope.rel = c.x * innerWidth; if (!s.down && !s.goal) s.rope.Lt = c.rope || 60; }
      const key = JSON.stringify(c.look) + isMemorial(c);
      if (s.lookKey !== key) {
        s.lookKey = key;
        const o = { id: 'ov' + c.id, halo: isMemorial(c) };
        s.svgs = { hang: CatArt.svg(c.look, Object.assign({ pose: 'hang' }, o)), sit: CatArt.svg(c.look, Object.assign({ pose: 'sit' }, o)), loaf: CatArt.svg(c.look, Object.assign({ pose: 'loaf' }, o)) };
        s.pose = null;
        s.ropeColor = c.look.collar ? CatArt.mix(c.look.collarColor, '#F4E6D6', 0.35) : '#CDA57F';
      }
      s.el.classList.toggle('memorial', isMemorial(c));
      s.el.style.setProperty('--tail', (3.4 - trait(s, 'energy') * 2).toFixed(2) + 's');
      s.el.style.setProperty('--blink', (4 + (i % 4) * 0.9).toFixed(1) + 's');
      if (isMemorial(c) && s.mode !== 'rope') climbUp(s);
    });
    updateSigns();
  }
  function removeCat(s) {
    for (const el of [s.el, s.hud, s.signEl, s.shadow, s.ropeG]) el.remove();
    if (s.purrStop) s.purrStop();
    state.delete(s.cat.id);
  }

  // ---------- poses ----------
  function setPose(s, pose, scale) {
    scale = scale || 1;
    if (s.pose === pose && Math.abs(s.scale - scale) < 0.01) return;
    const art = pose === 'stand' ? 'hang' : pose;
    if (!s.pose || (s.pose === 'stand' ? 'hang' : s.pose) !== art) s.art.innerHTML = s.svgs[art];
    s.pose = pose; s.scale = scale;
    const u = baseU() * scale;
    const g = P[art];
    s.art.style.width = (140 * u) + 'px';
    s.art.style.left = (-70 * u) + 'px';
    const anchor = pose === 'hang' ? g.anchor : (pose === 'stand' ? P.hang.feet : g.feet);
    s.art.style.top = (-anchor * u) + 'px';
    s.art.style.transformOrigin = pose === 'hang' ? '50% 0' : `50% ${anchor * u}px`;
  }
  const U = (s) => baseU() * (s.scale || 1);
  const HANG_DROP = () => P.hang.feet - P.hang.anchor;
  function headPos(s) {
    const u = U(s);
    if (s.pose === 'hang') { const d = (62 - 13) * u; return { x: s.x - Math.sin(s.rot) * d, y: s.y + Math.cos(s.rot) * d }; }
    const feet = s.pose === 'stand' ? P.hang.feet : P[s.pose].feet;
    let hx = s.x, hy = s.y - (feet - 62) * u;
    if (s.rot) { hx += Math.sin(s.rot) * (feet - 62) * u; hy = s.y - Math.cos(s.rot) * (feet - 62) * u; }
    return { x: hx, y: hy };
  }

  function setAct(s, act) {
    s.act = act;
    s.el.classList.toggle('walking', act === 'walk' || act === 'run');
    s.el.classList.toggle('running', act === 'run');
    s.el.classList.toggle('dancing', act === 'dance');
    s.el.classList.toggle('eating', act === 'eat');
    s.el.classList.toggle('grooming', act === 'groom');
    if (act !== 'dance') s.el.classList.remove('m-sway', 'm-spin', 'm-hop', 'm-twist');
    const asleep = act === 'sleep' || (s.mode === 'rope' && s.ropeSleep);
    s.el.classList.toggle('asleep', asleep);
    s.hud.classList.toggle('asleep-hud', asleep);
  }
  function flash(s, cls, ms) {
    s.el.classList.add(cls);
    clearTimeout(s.flags[cls]);
    s.flags[cls] = setTimeout(() => s.el.classList.remove(cls), ms);
  }

  // ---------- the rope: a chain of points (Verlet), slack and bendy ----------
  function anchorPos(r) {
    if (r.key === 'top') return { x: r.rel, y: 0 };
    const w = wins.find(x => 'win:' + x.id === r.key && !x.gone);
    return w ? { x: w.x + r.rel, y: winLine(w) } : null;
  }
  function makeRope(key, rel, L, endPos) {
    const a = anchorPos({ key, rel }) || { x: rel, y: 0 };
    return Object.assign(Rope.make(a, L, endPos, ROPE_N), { key, rel });
  }
  function stepRope(r, dt, endForce, sleepy) {
    const a = anchorPos(r);
    if (!a) return false;
    Rope.step(r, a, dt, { force: endForce, sleepy, brush: drag ? null : cursor });
    return true;
  }
  const ropeEnd = (r) => Rope.end(r);
  const impulse = (r, vx, vy) => Rope.impulse(r, vx, vy);
  function drawRope(s) {
    const r = s.rope || s.loose;
    if (!r) { if (s.ropeEls) { s.ropeG.innerHTML = ''; s.ropeEls = null; } return; }
    const p = r.pts;
    const d = Rope.path(r);
    if (d === s.ropeD && s.ropeEls) return;          // nothing moved: skip the DOM work
    s.ropeD = d;
    if (!s.ropeEls) {
      s.ropeG.innerHTML = `<path class="r-shadow" fill="none" stroke="rgba(0,0,0,.18)" stroke-width="3.4" stroke-linecap="round" transform="translate(1.5 2)"/>
        <path class="r-base" fill="none" stroke-width="3" stroke-linecap="round"/>
        <path class="r-twist" fill="none" stroke-width="1.3" stroke-dasharray="2.5 3.5" stroke-linecap="round" opacity=".75"/>
        <circle class="r-knot" r="5"/>`;
      s.ropeEls = [...s.ropeG.querySelectorAll('path, circle')];
    }
    const [sh, base, tw, knot] = s.ropeEls;
    sh.setAttribute('d', d); base.setAttribute('d', d); tw.setAttribute('d', d);
    base.setAttribute('stroke', s.ropeColor); tw.setAttribute('stroke', CatArt.shade(s.ropeColor, 0.45));
    knot.setAttribute('cx', p[0].x.toFixed(1)); knot.setAttribute('cy', p[0].y.toFixed(1));
    knot.setAttribute('fill', CatArt.shade(s.ropeColor, -0.1)); knot.setAttribute('stroke', CatArt.shade(s.ropeColor, -0.4));
  }

  // ---------- moves ----------
  function land(s, surf, quiet) {
    s.mode = 'surface';
    s.surf = surf;
    s.rel = surf.win ? s.x - surf.win.x : 0;
    s.y = surf.y; s.rot = 0; s.vx = s.vy = 0;
    s.offSince = 0;
    if (s.rope) { s.loose = s.rope; s.loose.endW = 1; s.loose.Lt = 0; s.loose.speed = 700; s.rope = null; }
    setPose(s, restPose(surf), poseScale(surf, restPose(surf)));
    s.art.classList.remove('land'); void s.art.offsetWidth; s.art.classList.add('land');
    setAct(s, 'idle');
    s.nextThink = Date.now() + rnd(600, 2000);
    if (!quiet) { dust(s.x, surf.y, U(s)); if (Math.random() < 0.3) Sound.meow(s.cat, 'mrrp'); }
    if (party && (!party.ids || party.ids.has(s.cat.id))) startDance(s);
    if (s.goal) s.nextThink = Date.now() + 200;
  }
  function rappel(s, fast) {
    if (s.mode !== 'rope' || !s.rope) return;
    const e = ropeEnd(s.rope);
    const sf = surfaceBelow(e.x, e.y + HANG_DROP() * baseU() + 5);
    s.down = sf;
    const a = anchorPos(s.rope) || { y: 0 };
    s.rope.Lt = sf.y - a.y - HANG_DROP() * baseU() + 40;
    s.rope.speed = fast ? 520 : 140 + trait(s, 'energy') * 160;
    s.ropeSleep = false; setAct(s, 'idle');
  }
  function climbUp(s) {
    if (s.mode === 'rope') return;
    const u = baseU();
    const pawsY = s.mode === 'held' ? s.y : s.y - HANG_DROP() * u * (s.pose === 'hang' || s.pose === 'stand' ? s.scale : 1);
    s.mode = 'rope'; s.surf = null; s.down = null; s.home = false;
    s.rope = makeRope('top', clamp(s.x, 20, innerWidth - 20), Math.max(8, pawsY), { x: s.x, y: Math.max(8, pawsY) });
    s.rope.Lt = s.cat.rope || 60; s.rope.speed = 70 + trait(s, 'energy') * 90;
    s.loose = null;
    setPose(s, 'hang', 1); setAct(s, 'idle');
  }
  // dangle from the edge of the window or tab strip the cat is sitting on
  function dangle(s) {
    if (s.mode !== 'surface' || !s.surf.win) return;
    const sf = s.surf;
    s.mode = 'rope'; s.surf = null; s.home = false;
    s.rope = makeRope(sf.key, s.x - sf.win.x, 6);
    s.rope.Lt = rnd(30, 110); s.rope.speed = 90;
    s.dangleFrom = sf.key;
    setPose(s, 'hang', 1); setAct(s, 'idle');
    s.flags.remountAt = Date.now() + rnd(9000, 20000);
  }
  function jumpTo(s, sf, x) {
    x = clamp(x, sf.x0, sf.x1);
    const dist = Math.hypot(x - s.x, sf.y - s.y);
    const T = clamp(0.42 + dist / 1500, 0.45, 1.05);
    s.mode = 'air'; s.surf = null;
    s.vx = (x - s.x) / T;
    s.vy = (sf.y - s.y - 0.5 * G * T * T) / T;
    s.airTarget = { key: sf.key, x, T, t: 0 };
    setPose(s, 'stand', Math.min(1, poseScale(sf, canStand(sf) ? 'stand' : 'sit')));
    setAct(s, 'idle');
    if (Math.random() < 0.4) Sound.meow(s.cat, 'mrrp');
  }
  function fall(s) {
    s.mode = 'air'; s.airTarget = null;
    if (s.pose !== 'stand') { if (s.pose === 'hang') s.y += HANG_DROP() * U(s); setPose(s, 'stand', s.scale); }
    setAct(s, 'idle');
  }
  function walkTo(s, x, run) {
    if (!s.surf || !canSit(s.surf)) return false;
    s.tx = clamp(x, s.surf.x0, s.surf.x1);
    setPose(s, 'sit', poseScale(s.surf, 'sit'));
    setAct(s, run ? 'run' : 'walk');
    return true;
  }
  function startDance(s, solo) {
    if (s.mode !== 'surface') return;
    const sf = s.surf;
    if (canStand(sf)) setPose(s, 'stand', poseScale(sf, 'stand'));
    else if (canSit(sf)) setPose(s, 'sit', poseScale(sf, 'sit'));
    else return;
    setAct(s, 'dance');
    s.danceUntil = solo ? Date.now() + rnd(5000, 9000) : (party ? party.until : Date.now() + 8000);
    s.el.style.setProperty('--beat', ((party ? party.beat : 480) / 1000).toFixed(3) + 's');
    s.nextMove = 0; s.nextNote = 0;
  }
  function stopDance(s) {
    if (s.act !== 'dance') return;
    setAct(s, 'idle');
    if (s.mode === 'surface') setPose(s, restPose(s.surf), poseScale(s.surf, restPose(s.surf)));
  }
  function rest(s) { if (s.mode === 'surface') { setAct(s, 'idle'); setPose(s, restPose(s.surf), poseScale(s.surf, restPose(s.surf))); } }

  // ---------- effects ----------
  function fx(x, y, ch, cls) {
    const n = document.createElement('div');
    n.className = 'fx ' + (cls || '');
    n.textContent = ch;
    n.style.left = x + 'px'; n.style.top = y + 'px';
    n.style.setProperty('--dx', rnd(-40, 40).toFixed(0) + 'px');
    stage.appendChild(n);
    setTimeout(() => n.remove(), 1700);
  }
  function hearts(s, n) {
    const h = headPos(s);
    for (let i = 0; i < (n || 3); i++) setTimeout(() => fx(h.x + rnd(-20, 20), h.y - 30, '❤', 'heart'), i * 180);
  }
  function dust(x, y, u) {
    for (let i = 0; i < 5; i++) {
      const d = document.createElement('div'); d.className = 'dust';
      d.style.left = (x + rnd(-20, 20) * u * 1.5) + 'px'; d.style.top = (y - 6) + 'px';
      d.style.setProperty('--dx', rnd(-26, 26).toFixed(0) + 'px');
      stage.appendChild(d); setTimeout(() => d.remove(), 600);
    }
  }
  function crumbs(x, y) {
    for (let i = 0; i < 3; i++) {
      const d = document.createElement('div'); d.className = 'crumb';
      d.style.left = (x + rnd(-8, 8)) + 'px'; d.style.top = y + 'px';
      d.style.setProperty('--dx', rnd(-18, 18).toFixed(0) + 'px');
      stage.appendChild(d); setTimeout(() => d.remove(), 650);
    }
  }
  function spawnNote(s) {
    const h = headPos(s);
    fx(h.x + rnd(-30, 30), h.y - 40, ['♪', '♫', '♬', '♩'][Math.floor(Math.random() * 4)]);
    const last = stage.lastChild; if (last) last.style.color = ['#E8743B', '#8F86FA', '#3FAE7A', '#E35FA8'][Math.floor(Math.random() * 4)];
  }

  // ---------- items: food bowl, treat, yarn ball ----------
  let bowlN = 0;
  const BOWL_SVG = (amount, id) => `<svg viewBox="0 0 80 40"><defs>
      <linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7FA8F0"/><stop offset="1" stop-color="#3D5FB8"/></linearGradient></defs>
      <ellipse cx="40" cy="36" rx="34" ry="4" fill="rgba(0,0,0,.22)"/>
      <g class="food" style="transform:translateY(${((1 - amount) * 9).toFixed(1)}px)">
        <ellipse cx="40" cy="14" rx="26" ry="7" fill="#B06A3B"/>
        ${[[30, 11], [38, 9], [46, 11], [34, 14], [44, 14], [40, 12], [27, 14], [52, 14]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#8A4F2A"/><circle cx="${x - 0.8}" cy="${y - 0.8}" r="1" fill="#D38B57"/>`).join('')}
      </g>
      <path d="M8,14 Q10,34 40,34 Q70,34 72,14 Z" fill="url(#${id})" stroke="#2C4A92" stroke-width="1.4"/>
      <ellipse cx="40" cy="14" rx="32" ry="6" fill="none" stroke="#2C4A92" stroke-width="1.4"/>
      <path d="M16,20 Q20,28 30,30" stroke="#fff" stroke-width="2" fill="none" opacity=".45" stroke-linecap="round"/>
      <text x="40" y="29" text-anchor="middle" font-size="8" font-weight="700" fill="#fff" opacity=".85" font-family="Segoe UI">MAMA</text></svg>`;
  const TREAT_SVG = `<svg viewBox="0 0 40 20"><path d="M4,10 Q12,1 24,5 L34,1 Q31,10 34,19 L24,15 Q12,19 4,10 Z" fill="#F29A5C" stroke="#A5582A" stroke-width="1.2"/><circle cx="10" cy="9" r="1.6" fill="#3A2216"/><path d="M15,6 Q18,10 15,14 M19,6 Q22,10 19,14" stroke="#C46E36" stroke-width="1" fill="none"/></svg>`;
  const BALL_SVG = (c) => `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" fill="${c}" stroke="${CatArt.shade(c, -0.4)}" stroke-width="1.4"/>
      <g fill="none" stroke="${CatArt.shade(c, -0.25)}" stroke-width="1.4" stroke-linecap="round"><path d="M6,14 Q20,4 34,14"/><path d="M4,22 Q20,10 36,22"/><path d="M8,30 Q20,18 32,30"/><path d="M14,4 Q8,20 14,36"/><path d="M26,4 Q32,20 26,36"/></g>
      <circle cx="13" cy="12" r="5" fill="#fff" opacity=".25"/><path d="M35,24 Q44,32 38,40" stroke="${c}" stroke-width="1.6" fill="none"/></svg>`;

  function addItem(type, x, y, extra) {
    const it = Object.assign({ type, x, y, vx: 0, vy: 0, rot: 0, surfKey: null, rel: 0, born: Date.now(), touched: Date.now(), amount: 1 }, extra || {});
    it.el = document.createElement('div');
    it.el.className = 'item ' + type;
    const u = it.scale || 1;
    const size = type === 'bowl' ? 64 : type === 'treat' ? 28 : 30;
    it.w = size * u;
    it.el.style.width = it.w + 'px';
    it.el.innerHTML = type === 'bowl' ? BOWL_SVG(1, 'bwl' + (++bowlN)) : type === 'treat' ? TREAT_SVG : BALL_SVG(['#E35FA8', '#4F7CF0', '#3FAE7A', '#F08A3E'][Math.floor(Math.random() * 4)]);
    it.el.dataset.item = String(Math.random());
    it.el.style.zIndex = type === 'bowl' ? 620 : 640;
    stage.appendChild(it.el);
    items.push(it);
    Sound.pop();
    return it;
  }
  function removeItem(it) {
    const i = items.indexOf(it); if (i >= 0) items.splice(i, 1);
    it.el.classList.add('fade'); setTimeout(() => it.el.remove(), 800);
  }
  function itemH(it) { return it.type === 'bowl' ? it.w * 0.5 : it.type === 'treat' ? it.w * 0.5 : it.w; }
  function stepItems(dt) {
    for (const it of items.slice()) {
      const sf = it.surfKey && surfByKey(it.surfKey);
      if (it.surfKey && !sf) { it.surfKey = null; }              // its window went away: fall
      if (it.surfKey && sf) {
        if (sf.win) it.x = sf.win.x + it.rel;
        it.y = sf.y;
        if (it.type === 'ball') {
          it.x += it.vx * dt; it.vx *= Math.pow(0.35, dt);
          it.rot += it.vx * dt / (it.w / 2);
          if (it.x < sf.x0 - 30 || it.x > sf.x1 + 30) { it.surfKey = null; it.vy = -40; }   // rolls off the edge
          if (sf.win) it.rel = it.x - sf.win.x;
          if (it.vy < 0) it.surfKey = null;
        }
      } else if (!it.held) {
        const prevY = it.y;
        it.vy += G * dt; it.x += it.vx * dt; it.y += it.vy * dt;
        it.rot += it.vx * dt / 15;
        if (it.x < 12) { it.x = 12; it.vx = Math.abs(it.vx) * 0.6; }
        if (it.x > innerWidth - 12) { it.x = innerWidth - 12; it.vx = -Math.abs(it.vx) * 0.6; }
        if (it.vy > 0) for (const s2 of surfCache) {
          if (prevY <= s2.y + 1 && it.y >= s2.y && it.x >= s2.x0 - 20 && it.x <= s2.x1 + 20) {
            it.y = s2.y;
            if (it.type === 'ball' && it.vy > 260) { it.vy = -it.vy * 0.45; it.vx *= 0.8; Sound.nom(); }
            else { it.vy = 0; it.surfKey = s2.key; it.rel = s2.win ? it.x - s2.win.x : 0; }
            break;
          }
        }
        if (it.y > innerHeight + 100) { const g = ground(); it.y = g.y; it.surfKey = 'ground'; it.vy = 0; }
      }
      const h = itemH(it);
      it.el.style.transform = `translate(${(it.x - it.w / 2).toFixed(1)}px, ${(it.y - h + (it.type === 'bowl' ? h * 0.12 : 0)).toFixed(1)}px) rotate(${it.type === 'bowl' ? 0 : it.rot.toFixed(3)}rad)`;
      if (it.type === 'ball' && Date.now() - it.touched > 60000) removeItem(it);
      if (it.type === 'treat' && Date.now() - it.born > 45000) removeItem(it);
      if (it.type === 'bowl' && Date.now() - it.born > 90000 && ![...state.values()].some(c => c.eat && c.eat.item === it)) removeItem(it);
    }
  }

  // ---------- goals: eat, treat, play ----------
  function feed(s, kind) {
    if (!s || isMemorial(s.cat)) return;
    if (kind === 'treat') {
      const h = headPos(s);
      const it = addItem('treat', clamp(s.x + rnd(-60, 60), 30, innerWidth - 30), Math.max(10, h.y - 140), { vx: rnd(-60, 60) });
      s.goal = { type: 'treat', item: it, until: Date.now() + 40000 };
    } else {
      if (s.goal && s.goal.type === 'eat' && items.includes(s.goal.item)) return;
      clearGoal(s);
      const sf = s.mode === 'surface' && canSit(s.surf) ? s.surf : ground();
      const side = s.x > (sf.x0 + sf.x1) / 2 ? -1 : 1;
      const bx = clamp(s.x + side * 70 * baseU() * poseScale(sf, 'sit'), sf.x0, sf.x1);
      const bowl = addItem('bowl', bx, sf.y, { surfKey: sf.key, rel: sf.win ? bx - sf.win.x : 0, scale: poseScale(sf, 'sit'), owner: s.cat.id });
      s.goal = { type: 'eat', item: bowl, until: Date.now() + 60000 };
      Sound.kibble();
      Sound.meow(s.cat, 'demand');
      showBubble(s, `<div class="line">${esc(t('sign.feed'))}</div>`, 1800);
    }
    if (s.act === 'sleep' || s.ropeSleep) { s.ropeSleep = false; setAct(s, 'idle'); }
    s.nextThink = 0;
  }
  function pursue(s, now) {
    const g = s.goal;
    if (now > g.until) { clearGoal(s); rest(s); return; }
    if (s.mode === 'rope') { if (!s.down) rappel(s, true); s.nextThink = now + 400; return; }
    if (s.mode !== 'surface') { s.nextThink = now + 300; return; }
    s.nextThink = now + 250;
    if (g.type === 'eat') {
      if (!canSit(s.surf)) { jumpTo(s, ground(), s.x); return; }
      if (!g.item) {
        const side = s.x > (s.surf.x0 + s.surf.x1) / 2 ? -1 : 1;
        const bx = clamp(s.x + side * 70 * U(s), s.surf.x0, s.surf.x1);
        g.item = addItem('bowl', bx, s.surf.y, { surfKey: s.surf.key, rel: s.surf.win ? bx - s.surf.win.x : 0, scale: poseScale(s.surf, 'sit'), owner: s.cat.id });
        Sound.kibble();
      }
      if (!items.includes(g.item)) { s.goal = null; return; }
      if (g.item.surfKey !== s.surf.key) { const sf = surfByKey(g.item.surfKey); if (sf) jumpTo(s, sf, g.item.x); return; }
      if (s.act === 'eat') return;
      if (Math.abs(s.x - g.item.x) > 3) { if (s.act !== 'walk' && s.act !== 'run') walkTo(s, g.item.x, hungerOf(s.cat) > 0.6); else s.tx = g.item.x; return; }
      startEating(s, g.item, 5200);
    } else if (g.type === 'treat') {
      const it = g.item;
      if (!items.includes(it)) { s.goal = null; return; }
      if (!it.surfKey) return;                       // still falling
      if (it.surfKey !== s.surf.key) { const sf = surfByKey(it.surfKey); if (sf) jumpTo(s, sf, it.x); return; }
      if (!canSit(s.surf)) { s.goal = null; removeItem(it); return; }
      if (Math.abs(s.x - it.x) > 3) { walkTo(s, it.x, true); return; }
      if (s.act !== 'eat') startEating(s, it, 1600);
    } else if (g.type === 'play') {
      const b = g.item;
      if (!items.includes(b)) { s.goal = null; rest(s); return; }
      if (!b.surfKey) { s.nextThink = now + 150; return; }
      if (b.surfKey !== s.surf.key) { const sf = surfByKey(b.surfKey); if (sf && canSit(sf)) jumpTo(s, sf, b.x); else s.goal = null; return; }
      const dx = b.x - s.x;
      if (Math.abs(dx) < 24 * s.scale + 6) {
        // bat the ball
        b.vx = (dx >= 0 ? 1 : -1) * rnd(260, 560); b.vy = -rnd(140, 420); b.surfKey = null; b.touched = Date.now();
        s.art.classList.remove('land'); void s.art.offsetWidth; s.art.classList.add('land');
        if (Math.random() < 0.35) Sound.chirp(s.cat);
        s.mood = Math.min(1, s.mood + 0.05);
        setAct(s, 'idle'); s.nextThink = now + rnd(350, 900);
      } else walkTo(s, b.x, true);
    }
  }
  function clearGoal(s) {
    const g = s.goal;
    if (g && g.item && g.item.type === 'bowl' && (!s.eat || s.eat.item !== g.item) && items.includes(g.item)) removeItem(g.item);
    s.goal = null;
  }
  function startEating(s, it, ms) {
    s.x = it.x; setPose(s, 'sit', poseScale(s.surf, 'sit')); setAct(s, 'eat');
    s.eat = { item: it, until: Date.now() + ms, start: Date.now(), ms, next: 0 };
  }
  function finishEating(s) {
    const it = s.eat.item; const treat = it.type === 'treat';
    s.eat = null; s.goal = null;
    rest(s);
    removeItem(it);
    if (treat) { flash(s, 'love', 2200); hearts(s, 4); showBubble(s, `<div class="line">${esc(t('say.treat'))}</div>`, 2600); s.mood = Math.min(1, s.mood + 0.15); }
    else {
      s.cat.lastFed = Date.now();
      window.paw.updateCat(s.cat.id, { lastFed: s.cat.lastFed });
      flash(s, 'licking', 1300); hearts(s, 3);
      s.mood = Math.min(1, s.mood + 0.3);
      const o = owner();
      setTimeout(() => talk(s, t('say.yum', { o: o || (I18N.getLang() === 'en' ? 'human' : 'insan') }).replace(' !', '!')), 900);
      const stop = Sound.purr(); setTimeout(stop, 2500);
      updateSigns();
    }
    s.nextThink = Date.now() + rnd(3000, 7000);
  }
  function throwBall(x, y) {
    const b = addItem('ball', x, y, { vx: rnd(-300, 300), vy: -rnd(200, 500) });
    for (const s of state.values()) {
      if (isMemorial(s.cat) || s.act === 'sleep' || trait(s, 'energy') < 0.3 || s.goal) continue;
      if (Math.random() < 0.35 + trait(s, 'energy') * 0.6) { s.goal = { type: 'play', item: b, until: Date.now() + rnd(15000, 30000) }; s.nextThink = Date.now() + rnd(200, 1500); }
    }
    return b;
  }
  function toggleLaser(on) {
    laser.on = on == null ? !laser.on : on;
    laser.until = Date.now() + 90000;
    laserEl.classList.toggle('on', laser.on);
  }

  // ---------- the brain ----------
  function weighted(opts) {
    const tot = opts.reduce((a, o) => a + Math.max(0, o[0]), 0);
    let r = Math.random() * tot;
    for (const o of opts) { r -= Math.max(0, o[0]); if (r <= 0) return o[1]; }
    return opts[opts.length - 1][1];
  }
  const fgSurface = () => surfCache.find(sf => sf.win && sf.win.foreground);
  function relationTo(a, b) {
    const r1 = (a.relations || []).find(r => r.to === b.id), r2 = (b.relations || []).find(r => r.to === a.id);
    const types = [r1 && r1.type, r2 && r2.type].filter(Boolean);
    if (types.some(x => ['rivals with', 'steals food from', 'is afraid of'].includes(x))) return 'bad';
    if (types.length) return 'good';
    return null;
  }

  function think(s, now) {
    const c = s.cat;
    const energy = trait(s, 'energy'), social = trait(s, 'social');
    s.nextThink = now + rnd(4500, 14000) * (1.35 - energy * 0.7);
    if (isMemorial(c) || (drag && drag.id === c.id)) return;
    if (s.eat) return;
    if (s.goal && s.goal.type !== 'break') return pursue(s, now);

    if (s.goal && s.goal.type === 'break') {
      if (s.mode === 'rope') { if (!s.down) rappel(s); return; }
      if (s.mode === 'surface' && s.surf.key !== 'ground') { jumpTo(s, ground(), s.x); return; }
      if (s.mode === 'surface') { if (Math.abs(s.x - innerWidth / 2) > 20 && s.act !== 'walk') walkTo(s, innerWidth / 2); s.nextThink = now + 2000; }
      return;
    }
    if (party && (!party.ids || party.ids.has(c.id))) {
      if (s.mode === 'rope') { if (S().roam && !s.down) rappel(s, true); }
      else if (s.mode === 'surface' && !canSit(s.surf)) jumpTo(s, ground(), s.x);
      else if (s.mode === 'surface' && s.act !== 'dance') startDance(s);
      s.nextThink = now + 1500;
      return;
    }
    if (!S().roam) { if (s.mode === 'surface') climbUp(s); return; }

    if (s.mode === 'rope') {
      if (s.down) return;
      if (s.dangleFrom) {
        if (now > s.flags.remountAt) {
          // climb back up onto the window/tabs edge
          s.rope.Lt = 2; s.rope.speed = 120;
          s.flags.remount = true;
        }
        return;
      }
      const choice = weighted([[5 - energy * 2, 'stay'], [1 + energy * 2.5, 'down'], [0.6 + energy, 'swing']]);
      if (choice === 'down') rappel(s);
      else if (choice === 'swing') impulse(s.rope, (Math.random() < 0.5 ? -1 : 1) * (120 + energy * 260), 0);
      return;
    }
    if (s.mode !== 'surface') return;
    if (s.act === 'dance' && now < s.danceUntil) return;
    if (s.act === 'dance') stopDance(s);
    if (s.act === 'sleep' && now - s.sleepStart < 20000 + (1 - energy) * 60000) return;
    if (s.act === 'sleep') { rest(s); flash(s, 'stretch', 1300); setTimeout(() => flash(s, 'yawn', 1100), 300); Sound.meow(c, 'mrrp'); return; }
    if (s.act === 'groom') { rest(s); return; }

    // a hungry cat asks for food
    if (hungerOf(c) > 0.85 && Math.random() < 0.35) { Sound.meow(c, 'demand'); showBubble(s, `<div class="line">${esc(t('sign.hungry'))}</div>`, 2500); }

    // meet another cat on the same surface
    for (const o of state.values()) {
      if (o === s || o.mode !== 'surface' || !o.surf || o.surf.key !== s.surf.key || o.act === 'eat') continue;
      if (Math.abs(o.x - s.x) > 110 * U(s) || Math.random() > 0.5) continue;
      const rel = relationTo(c, o.cat);
      if (rel === 'good') {
        if (o.act === 'sleep' && Math.random() < 0.5) { if (walkTo(s, o.x + (s.x < o.x ? -55 : 55) * U(s))) s.flags.sleepOnArrive = true; return; }
        flash(s, 'happy', 2200); flash(o, 'happy', 2200); hearts(s, 2); hearts(o, 1);
        s.rot = 0; return;
      } else if (rel === 'bad') {
        flash(s, 'annoyed', 1800); flash(o, 'annoyed', 1800);
        if (trait(s, 'grumpy') > 0.5 || trait(o, 'grumpy') > 0.5) Sound.hiss();
        walkTo(s, s.x + (s.x < o.x ? -1 : 1) * rnd(150, 300), true);
        return;
      }
    }

    // personal space: two cats should not sit on top of each other
    if (canSit(s.surf)) for (const o of state.values()) {
      if (o === s || o.mode !== 'surface' || !o.surf || o.surf.key !== s.surf.key || o.eat || s.eat) continue;
      if (Math.abs(o.x - s.x) < 58 * U(s)) { walkTo(s, s.x + (s.x <= o.x ? -1 : 1) * rnd(80, 150) * s.scale); return; }
    }

    const fg = fgSurface();
    const sitOK = canSit(s.surf);
    const choice = weighted([
      [sitOK ? 3 + energy * 4 : 0, 'walk'],
      [2, 'idle'],
      [1 + (1 - energy) * 5, 'sleep'],
      [sitOK ? 1.4 : 0, 'groom'],
      [0.8, 'yawn'],
      [energy > 0.6 ? 0.7 : 0.15, 'dance'],
      [fg && fg.key !== s.surf.key ? 1.6 + energy * 2.4 : 0, 'perch'],
      [s.surf.key !== 'ground' ? 1.6 : 0, 'down'],
      [s.surf.win ? 0.7 + energy * 0.8 : 0, 'dangle'],
      [0.9 + (1 - social) * 0.6, 'climb'],
      [social > 0.6 && cursor.y > s.surf.y - 300 && cursor.y < s.surf.y + 40 ? 2.5 : 0, 'follow']
    ]);
    if (choice === 'walk') walkTo(s, s.x + rnd(-1, 1) * rnd(80, 420));
    else if (choice === 'idle') { const ps = sitOK && Math.random() < 0.7 ? 'sit' : 'loaf'; setAct(s, 'idle'); setPose(s, ps, poseScale(s.surf, ps)); flash(s, 'twitch', 800); }
    else if (choice === 'sleep') { setPose(s, 'loaf', poseScale(s.surf, 'loaf')); setAct(s, 'sleep'); s.sleepStart = now; }
    else if (choice === 'groom') { setPose(s, 'sit', poseScale(s.surf, 'sit')); setAct(s, 'groom'); s.nextThink = now + rnd(2500, 5000); }
    else if (choice === 'yawn') { flash(s, 'yawn', 1200); }
    else if (choice === 'dance') startDance(s, true);
    else if (choice === 'perch') jumpTo(s, fg, rnd(fg.x0, fg.x1));
    else if (choice === 'down') jumpTo(s, ground(), s.x + rnd(-120, 120));
    else if (choice === 'dangle') dangle(s);
    else if (choice === 'climb') climbUp(s);
    else if (choice === 'follow') walkTo(s, cursor.x + rnd(-40, 40));
    if (Math.random() < 0.07 + social * 0.05) Sound.meow(c, Math.random() < 0.5 ? 'mew' : 'mrrp');
  }

  // ---------- signs ----------
  function nowHM() { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
  function toMin(x) { const m = /^(\d\d):(\d\d)$/.exec(x || ''); return m ? (+m[1]) * 60 + (+m[2]) : null; }
  function signFor(c) {
    if (isMemorial(c)) return null;
    if (breakState.catId === c.id) return { kind: 'break', text: t('sign.break'), sub: t('sign.breakSub'), alert: true };
    const d = today();
    const due = (c.reminders || []).filter(r => r.date && r.date <= d).sort((a, b) => a.date.localeCompare(b.date))[0];
    if (due && !isDismissed('rem|' + c.id + '|' + due.id)) return { kind: 'rem', key: 'rem|' + c.id + '|' + due.id, text: due.title || '🔔', sub: due.date < d ? t('sign.overdue') : t('sign.today'), alert: true };
    const n = nowHM();
    const fedRecently = c.lastFed && Date.now() - c.lastFed < 60 * 60 * 1000;
    for (const f of c.feeding || []) {
      const m = toMin(f);
      if (m !== null && n >= m && n < m + 30 && !fedRecently && !isDismissed('feed|' + c.id + '|' + f)) return { kind: 'feed', key: 'feed|' + c.id + '|' + f, text: t('sign.feed'), sub: t('sign.feedSub') };
    }
    if (hungerOf(c) >= 1) return { kind: 'hungry', text: t('sign.hungry'), sub: t('sign.hungrySub') };
    if (c.birthday && c.birthday.slice(5) === d.slice(5) && !isDismissed('bday|' + c.id)) return { kind: 'bday', key: 'bday|' + c.id, text: t('sign.bday'), sub: t('sign.bdaySub') };
    return null;
  }
  function updateSigns() {
    for (const s of state.values()) {
      const sg = signFor(s.cat);
      s.sign = sg;
      const key = sg ? sg.text + sg.sub : '';
      if (key === s.lastSign) continue;
      s.lastSign = key;
      if (sg) {
        s.signEl.innerHTML = `${esc(sg.text)}<small>${esc(sg.sub)}</small>`;
        s.signEl.classList.add('show');
        s.signEl.classList.toggle('alert', !!sg.alert);
        s.tilt = rnd(-3, 3);
        if (s.act === 'sleep') rest(s);
        if (sg.kind === 'feed' || sg.kind === 'hungry') Sound.meow(s.cat, 'demand');
      } else s.signEl.classList.remove('show');
    }
  }
  function checkBreak() {
    const mins = S().breakMinutes;
    if (!mins) { if (breakState.catId) endBreak(); breakState.since = Date.now(); return; }
    if (Date.now() - cursor.lastMove > 5 * 60 * 1000) { if (!breakState.catId) breakState.since = Date.now(); return; }
    if (!breakState.catId && Date.now() - breakState.since >= mins * 60 * 1000) {
      const pool = [...state.values()].filter(s => !isMemorial(s.cat));
      if (!pool.length) return;
      const s = pool[Math.floor(Math.random() * pool.length)];
      breakState.catId = s.cat.id;
      s.goal = { type: 'break' }; s.nextThink = 0;
      updateSigns();
      Sound.meow(s.cat, 'demand');
    }
  }
  function endBreak() {
    const s = state.get(breakState.catId);
    if (s) { s.goal = null; s.nextThink = Date.now() + 3000; }
    breakState = { since: Date.now(), catId: null };
    updateSigns();
  }

  // ---------- talking ----------
  function showBubble(s, html, ms, big) {
    s.bub.innerHTML = html;
    s.bub.classList.toggle('big', !!big);
    s.bub.classList.add('show');
    s.bubbleUntil = ms ? Date.now() + ms : Infinity;
  }
  function hideBubble(s) { s.bub.classList.remove('show'); s.bubbleUntil = 0; }
  async function talk(s, text) {
    if (!s || isMemorial(s.cat)) return;
    const ms = clamp(text.length * 75, 3500, 9000);
    talkBusyUntil = Date.now() + ms;
    if (s.act === 'sleep') rest(s);
    s.ropeSleep = false; s.el.classList.remove('asleep'); s.hud.classList.remove('asleep-hud');
    s.lastNear = Date.now();
    showBubble(s, `<div class="line">${esc(text)}</div>`, ms, true);
    let dur = 0;
    const lang = I18N.getLang();
    if (S().sound !== false && S().speak !== false && voiceOK[lang]) {
      try {
        const bytes = await window.paw.say(text, lang);
        if (bytes) dur = await Sound.playVoice(bytes, 1.08 + (Sound.voiceOf(s.cat) - 480) / 1600);
      } catch (_) { dur = 0; }
    }
    if (!dur) { Sound.meow(s.cat, 'mew'); dur = Sound.babble(s.cat, text) + 0.3; }
    s.el.classList.add('talking');
    clearTimeout(s.talkTimer);
    s.talkTimer = setTimeout(() => s.el.classList.remove('talking'), Math.max(600, dur * 1000));
  }
  function pickTalker() {
    const pool = [...state.values()].filter(s => !isMemorial(s.cat) && s.mode !== 'held' && !s.eat);
    if (!pool.length) return null;
    const awake = pool.filter(s => s.act !== 'sleep');
    const p = awake.length ? awake : pool;
    return p[Math.floor(Math.random() * p.length)];
  }
  function tellJoke(s) {
    s = s || pickTalker();
    if (!s) return;
    const others = data.cats.filter(c => c.id !== s.cat.id && !isMemorial(c)).map(c => c.name).filter(Boolean);
    talk(s, Stories.joke(s.cat, { owner: owner(), others, hour: new Date().getHours(), cat: s.cat }));
  }
  function scheduleJoke() {
    const lvl = Number(S().jokes ?? 1);
    nextJoke = Date.now() + (lvl >= 2 ? rnd(150, 300) : rnd(480, 900)) * 1000;
  }

  // ---------- dance party ----------
  function danceParty(ids) {
    const bars = 8;
    const m = S().sound !== false ? Sound.Music.start(bars) : null;
    const beat = m ? m.beatMs : 480;
    party = { until: Date.now() + (m ? m.totalMs : beat * 4 * bars), beat, ids: ids ? new Set(ids) : null };
    for (const s of state.values()) {
      if (isMemorial(s.cat) || (party.ids && !party.ids.has(s.cat.id))) continue;
      s.ropeSleep = false; if (!s.eat && !(s.goal && s.goal.type === 'break')) clearGoal(s);
      if (s.act === 'sleep' || s.act === 'groom') setAct(s, 'idle');
      s.nextThink = 0;
      if (s.mode === 'rope' && !S().roam) s.el.classList.add('kicking');
    }
  }
  function endParty() {
    party = null;
    for (const s of state.values()) {
      s.el.classList.remove('kicking');
      if (s.act === 'dance') { stopDance(s); s.nextThink = Date.now() + rnd(2000, 6000); }
    }
    const s = pickTalker();
    if (s && Math.random() < 0.6) talk(s, I18N.getLang() === 'en' ? 'Again! Again!' : 'Bir daha! Bir daha!');
  }

  // ---------- right-click menu ----------
  function openMenu(s, x, y) {
    const c = s.cat;
    const full = Math.round((1 - hungerOf(c)) * 100), mood = Math.round(s.mood * 100);
    const items2 = [['feed', 'menu.feed'], ['treat', 'menu.treat'], ['ball', 'menu.ball'], ['laser', 'menu.laser'], ['dance', 'menu.dance'],
      ['joke', 'menu.joke'], ['groom', 'menu.groom'], ['sleep', 'menu.sleep'], ['hang', 'menu.hang'], ['profile', 'menu.profile']];
    menuEl.innerHTML = `<div class="mh">${esc(c.name || t('unnamed'))}</div><div class="ms"><span>${t('stat.hunger')} ${full}%</span><span>${t('stat.mood')} ${mood}%</span></div>` +
      items2.map(([k, l]) => `<button data-cmd="${k}">${t(l)}${k === 'laser' && laser.on ? ' ✓' : ''}</button>`).join('');
    menuEl.classList.add('show');
    const w = 190, h = menuEl.offsetHeight || 380;
    menuEl.style.left = clamp(x + 14, 6, innerWidth - w - 6) + 'px';
    menuEl.style.top = clamp(y - h / 2, 6, innerHeight - h - 6) + 'px';
    menuFor = s.cat.id; menuHideAt = Date.now() + 12000;
    interactive = true; window.paw.setIgnore(false);
    log('menu open', c.name);
  }
  function closeMenu() { menuEl.classList.remove('show'); menuFor = null; hitTest(); }
  // act on pointerdown: it fires at once, before anything can change under the pointer
  menuEl.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    const b = e.target.closest('button[data-cmd]');
    if (!b) return;
    const s = state.get(menuFor);
    log('menu pick', b.dataset.cmd, s ? s.cat.name : '(no cat)');
    closeMenu();
    if (!s) return;
    b.blur();
    runCmd(b.dataset.cmd, s);
  });
  menuEl.addEventListener('mousedown', (e) => e.stopPropagation());
  menuEl.addEventListener('mouseup', (e) => e.stopPropagation());
  function runCmd(cmd, s) {
    if (cmd === 'feed') feed(s);
    else if (cmd === 'treat') feed(s, 'treat');
    else if (cmd === 'ball') { const h = headPos(s); throwBall(clamp(s.x + rnd(-80, 80), 30, innerWidth - 30), Math.max(20, h.y - 120)); }
    else if (cmd === 'laser') toggleLaser();
    else if (cmd === 'dance') danceParty([s.cat.id]);
    else if (cmd === 'joke') tellJoke(s);
    else if (cmd === 'groom') { if (s.mode === 'surface' && canSit(s.surf)) { setPose(s, 'sit', poseScale(s.surf, 'sit')); setAct(s, 'groom'); s.nextThink = Date.now() + 4000; } }
    else if (cmd === 'sleep') { if (s.mode === 'surface') { setPose(s, 'loaf', poseScale(s.surf, 'loaf')); setAct(s, 'sleep'); s.sleepStart = Date.now(); } else { s.ropeSleep = true; setAct(s, s.act); } }
    else if (cmd === 'hang') climbUp(s);
    else if (cmd === 'profile') window.paw.openCat(s.cat.id);
  }

  // ---------- cursor, hover, purring ----------
  window.paw.onCursor((p) => {
    const now = performance.now();
    const dt = Math.max(1, now - cursor.t) / 1000;
    if (cursor.x > -9000) { cursor.vx = cursor.vx * 0.5 + ((p.x - cursor.x) / dt) * 0.5; cursor.vy = cursor.vy * 0.5 + ((p.y - cursor.y) / dt) * 0.5; }
    if (p.x !== cursor.x || p.y !== cursor.y) {
      if (Date.now() - cursor.lastMove > 5 * 60 * 1000 && owners().length) {
        const s = pickTalker(); if (s) setTimeout(() => talk(s, Stories.greet(s.cat, owner())), 800);
      }
      cursor.lastMove = Date.now();
    }
    cursor.x = p.x; cursor.y = p.y; cursor.t = now;
    if (laser.on) laserEl.style.transform = `translate(${p.x}px, ${p.y}px)`;
    hitTest();
  });

  function hitTest() {
    const el = document.elementFromPoint(cursor.x, cursor.y);
    const box = el && el.closest('.art, .sign, .menu, .item.ball');
    if (box && box.closest('.menu')) menuHideAt = Date.now() + 4000;
    const want = !!box || !!drag || !!menuFor;
    if (want !== interactive) { interactive = want; window.paw.setIgnore(!want); }
    window.__nhInteractive = interactive;
    const id = box && box.classList.contains('art') ? box.dataset.id : null;
    for (const s of state.values()) {
      const hov = id === s.cat.id;
      if (hov && !s.hover) {
        s.hover = true; s.hoverStart = Date.now(); s.lastNear = Date.now();
        if (s.ropeSleep) { s.ropeSleep = false; setAct(s, s.act); }
        if (trait(s, 'grumpy') >= 0.65) s.el.classList.add('annoyed');
        if (!drag && Date.now() > s.bubbleUntil) hoverBubble(s);
      } else if (!hov && s.hover) {
        s.hover = false;
        s.el.classList.remove('annoyed', 'happy');
        if (s.purrStop) { s.purrStop(); s.purrStop = null; }
        if (s.bubbleUntil === Infinity) hideBubble(s);
      }
    }
  }
  function hoverBubble(s) {
    const c = s.cat;
    const lines = Stories.storyLines(c);
    const line = lines.length && Math.random() < 0.7 ? lines[Math.floor(Math.random() * lines.length)] : Stories.quip(c);
    const nick = (c.nicknames || '').split(',')[0].trim();
    const full = Math.round((1 - hungerOf(c)) * 100), mood = Math.round(s.mood * 100);
    showBubble(s, `<b>${esc(c.name || t('unnamed'))}</b>${nick ? `<div class="nick">${t('aka')} ${esc(nick)}</div>` : ''}<div class="line">${esc(line)}</div>
      <div class="bars"><span>${t('stat.hunger')}<span class="bar"><i style="width:${full}%"></i></span></span><span>${t('stat.mood')}<span class="bar"><i style="width:${mood}%"></i></span></span></div>`);
  }

  // ---------- mouse: click, pick up, throw, right-click ----------
  document.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const art = e.target.closest('.art');
    if (!art) return;
    const s = state.get(art.dataset.id);
    if (s) openMenu(s, e.clientX, e.clientY);
  });
  document.addEventListener('mousedown', (e) => {
    if (menuFor && !e.target.closest('.menu')) { closeMenu(); e.preventDefault(); return; }
    if (e.button !== 0) return;
    const ball = e.target.closest('.item.ball');
    if (ball) {
      const it = items.find(x => x.el === ball);
      if (it) { drag = { item: it, sx: e.clientX, sy: e.clientY, moved: true, hist: [] }; it.held = true; it.surfKey = null; it.touched = Date.now(); e.preventDefault(); }
      return;
    }
    const art = e.target.closest('.art');
    if (!art) return;
    const s = state.get(art.dataset.id);
    if (!s) return;
    drag = { id: s.cat.id, sx: e.clientX, sy: e.clientY, moved: false, hist: [] };
    e.preventDefault();
  });
  document.addEventListener('mousemove', (e) => {
    if (!drag) return;
    drag.hist.push({ x: e.clientX, y: e.clientY, t: performance.now() });
    if (drag.hist.length > 6) drag.hist.shift();
    if (drag.item) { drag.item.x = e.clientX; drag.item.y = e.clientY + drag.item.w / 2; return; }
    const s = state.get(drag.id);
    if (!s) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 5) {
      drag.moved = true;
      hideBubble(s);
      if (s.act === 'dance') stopDance(s);
      if (s.eat) { s.eat = null; s.goal = null; }
      if (s.rope) { s.loose = s.rope; s.loose.endW = 1; s.loose.Lt = 0; s.loose.speed = 700; s.rope = null; }
      s.mode = 'held'; s.surf = null; s.down = null; s.dangleFrom = null;
      if (s.goal && s.goal.type !== 'break') clearGoal(s);
      setPose(s, 'hang', 1); setAct(s, 'idle');
      s.el.classList.add('held', 'kicking');
      Sound.meow(s.cat, trait(s, 'grumpy') >= 0.65 ? 'sad' : 'mew');
    }
    if (drag.moved) { s.x = e.clientX; s.y = e.clientY - 4; }
  });
  function releaseVelocity() {
    const h = drag.hist;
    if (h.length < 2) return { vx: 0, vy: 0 };
    const a = h[0], b = h[h.length - 1]; const dt = Math.max(16, b.t - a.t) / 1000;
    return { vx: clamp((b.x - a.x) / dt, -1800, 1800), vy: clamp((b.y - a.y) / dt, -1600, 1200) };
  }
  document.addEventListener('mouseup', () => {
    if (!drag) return;
    if (drag.item) {
      const v = releaseVelocity(); const it = drag.item;
      it.held = false; it.vx = v.vx; it.vy = v.vy; it.touched = Date.now();
      for (const s of state.values()) if (!s.goal && !isMemorial(s.cat) && s.act !== 'sleep' && trait(s, 'energy') > 0.3 && Math.random() < 0.6) { s.goal = { type: 'play', item: it, until: Date.now() + rnd(12000, 25000) }; s.nextThink = Date.now() + 300; }
      drag = null; hitTest(); return;
    }
    const s = state.get(drag.id);
    if (s && drag.moved) {
      s.el.classList.remove('held', 'kicking');
      const v = releaseVelocity();
      // let go just under a window edge or tab strip: grab a rope hanging from it
      const hook = surfCache.find(sf => sf.win && s.x >= sf.x0 && s.x <= sf.x1 && s.y > sf.y && s.y - sf.y < 60);
      if (s.y < 70 || hook) {
        const key = hook ? hook.key : 'top';
        const rel = hook ? s.x - hook.win.x : s.x;
        const a = hook ? { y: hook.y } : { y: 0 };
        s.mode = 'rope'; s.home = !hook; s.dangleFrom = hook ? hook.key : null;
        s.rope = makeRope(key, rel, Math.max(10, s.y - a.y), { x: s.x, y: s.y });
        s.rope.Lt = hook ? rnd(30, 90) : (s.cat.rope || 60);
        impulse(s.rope, v.vx * 0.5, v.vy * 0.3);
        if (!hook) { s.cat.x = s.x / innerWidth; window.paw.moveCat(s.cat.id, s.cat.x); }
        else s.flags.remountAt = Date.now() + rnd(9000, 20000);
        setPose(s, 'hang', 1);
      } else {
        s.vx = v.vx; s.vy = v.vy;
        fall(s);
      }
    } else if (s) {
      const now = Date.now();
      s.pokes = s.pokes.filter(p => now - p < 3000); s.pokes.push(now);
      s.lastNear = now;
      if (s.act === 'sleep' || s.ropeSleep) { s.ropeSleep = false; rest(s); setAct(s, s.mode === 'surface' ? 'idle' : s.act); flash(s, 'yawn', 1100); Sound.meow(s.cat, 'mrrp'); }
      else if (trait(s, 'grumpy') >= 0.65 && s.pokes.length >= 2) {
        Sound.hiss(); flash(s, 'annoyed', 1600); showBubble(s, `<div class="line">${esc(Stories.quip(s.cat))}</div>`, 2400);
      } else {
        Sound.meow(s.cat, trait(s, 'foodie') >= 0.65 && Math.random() < 0.4 ? 'demand' : (Math.random() < 0.5 ? 'meow' : 'mrrp'));
        if (Math.random() < 0.3) flash(s, 'slowblink', 900);
      }
      hideBubble(s);
      openMenu(s, cursor.x, cursor.y);
      if (s.mode === 'rope' && s.rope) impulse(s.rope, (Math.random() < 0.5 ? -1 : 1) * (200 + trait(s, 'energy') * 300), -60);
      else if (s.mode === 'surface') { s.art.classList.remove('land'); void s.art.offsetWidth; s.art.classList.add('land'); }
    }
    drag = null;
    hitTest();
  });
  document.addEventListener('dblclick', (e) => {
    const art = e.target.closest('.art');
    if (art) window.paw.openCat(art.dataset.id);
  });
  document.addEventListener('click', (e) => {
    const sign = e.target.closest('.sign');
    if (!sign) return;
    const s = state.get(sign.dataset.id);
    if (!s || !s.sign) return;
    const k = s.sign.kind;
    if (k === 'break') { endBreak(); talk(s, t('say.backToWork')); return; }
    if (k === 'rem') { window.paw.openCat(s.cat.id); dismiss(s.sign.key); }
    else if (k === 'feed' || k === 'hungry') { if (s.sign.key) dismiss(s.sign.key); feed(s); }
    else { dismiss(s.sign.key); showBubble(s, `<div class="line">${esc(t('say.bestDay'))}</div>`, 2400); Sound.meow(s.cat, 'mrrp'); }
    updateSigns();
  });

  // ---------- animation loop ----------
  const styleCache = new WeakMap();
  function setStyle(el, prop, v) {
    let c = styleCache.get(el);
    if (!c) { c = {}; styleCache.set(el, c); }
    if (c[prop] === v) return;
    c[prop] = v; el.style[prop] = v;
  }
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.033, Math.max(0, (now - last) / 1000));
    last = now;
    const wall = Date.now();
    surfCache = surfaces(perchedKeys());
    if (party && wall > party.until) endParty();
    if (laser.on && wall > laser.until) toggleLaser(false);
    if (menuFor && wall > menuHideAt) closeMenu();
    try { stepItems(dt); } catch (err) { report(err, 'items'); }

    for (const s of state.values()) {
      try { stepCat(s, dt, wall); } catch (err) { report(err, s.cat && s.cat.name); recover(s); }
    }

    if (Number(S().jokes ?? 1) > 0 && Date.now() > nextJoke) {
      scheduleJoke();
      if (Date.now() > talkBusyUntil && !party && Date.now() - cursor.lastMove < 5 * 60 * 1000) tellJoke();
    }
  }

  // An error in one cat must not stop the others: log it and put the cat back on a rope.
  function report(err, where) {
    errors.count++;
    const msg = (err && err.message) || String(err);
    if (msg !== errors.last) { errors.last = msg; log('error', where || '', msg, (err && err.stack || '').split('\n')[1] || ''); }
  }
  function recover(s) {
    try {
      s.goal = null; s.eat = null; s.down = null; s.dangleFrom = null; s.loose = null;
      s.x = Number.isFinite(s.x) ? clamp(s.x, 30, innerWidth - 30) : innerWidth / 2;
      s.mode = 'surface'; s.surf = ground(); s.y = s.surf.y; s.rot = 0;
      climbUp(s);
    } catch (_) { /* leave it; the next frame tries again */ }
  }

  function stepCat(s, dt, wall) {
      const energy = trait(s, 'energy'), social = trait(s, 'social');
      if (wall > s.nextThink && !(drag && drag.id === s.cat.id && drag.moved)) think(s, wall);
      s.mood += ((0.65 - hungerOf(s.cat) * 0.4) - s.mood) * dt * 0.002;

      // a loose rope being pulled back up after the cat let go
      if (s.loose) { if (!stepRope(s.loose, dt) || s.loose.L < 3) s.loose = null; }

      if (s.mode === 'rope' && s.rope) {
        setPose(s, 'hang', 1);
        const e = ropeEnd(s.rope);
        const headY = e.y + 49 * baseU();
        const dx = cursor.x - e.x, dy = cursor.y - headY, dist = Math.hypot(dx, dy);
        const force = { x: 0, y: 0 };
        if (!s.ropeSleep && !s.down) {
          if (dist < 110 && !drag) force.x += clamp(cursor.vx, -2400, 2400) * -1.2 * (0.4 + energy);
          if (social > 0.65 && dist < 280) force.x += clamp(dx / 300, -1, 1) * 260;
          if (wall > (s.nextKick || 0)) { impulse(s.rope, (Math.random() < 0.5 ? -1 : 1) * (30 + energy * energy * 320), 0); s.nextKick = wall + rnd(2500, 8500) * (1.4 - energy); }
          if (party && s.el.classList.contains('kicking')) force.x += Math.sin(wall / party.beat * Math.PI) * 900;
          if (laser.on && energy > 0.3 && dist < 160) force.x += clamp(dx, -1, 1) * 1400;
        }
        if (dist < 140) s.lastNear = wall;
        // shy cats climb up when the cursor comes close
        if (!s.down && !s.dangleFrom) {
          if (social < 0.35 && dist < 150) { s.rope.Lt = 6; s.rope.speed = 320; s.shyUntil = wall + 1800; }
          else if (s.shyUntil && wall > s.shyUntil) { s.shyUntil = 0; s.rope.Lt = s.cat.rope || 60; s.rope.speed = 90; }
        }
        if (!stepRope(s.rope, dt, force, s.ropeSleep)) { const p = ropeEnd(s.rope); s.x = p.x; s.y = p.y; s.loose = null; s.rope = null; s.vx = 0; s.vy = 0; fall(s); }
        else {
          const end = ropeEnd(s.rope), prev = s.rope.pts[s.rope.pts.length - 2];
          s.x = end.x; s.y = end.y;
          const target = clamp(Math.atan2(-(end.x - prev.x), end.y - prev.y || 0.001), -1.1, 1.1);
          s.rot += (target - s.rot) * Math.min(1, dt * 10);
          const feetY = end.y + HANG_DROP() * baseU();
          if (s.down) {
            if (feetY >= s.down.y - 1) { const sf = surfByKey(s.down.key) || s.down; s.down = null; s.x = end.x; land(s, sf); }
            else if (s.rope.L >= s.rope.Lt - 1) s.rope.Lt += 40;
          } else if (s.dangleFrom && !s.flags.remount && !(wins.find(w => 'win:' + w.id === s.dangleFrom) || {}).foreground) {
            s.flags.backSince = s.flags.backSince || wall;
            if (wall - s.flags.backSince > 2500) { s.flags.backSince = 0; s.rope.Lt = 2; s.rope.speed = 160; s.flags.remount = true; }
          } else if (s.dangleFrom && s.flags.remount && s.rope.L <= 3) {
            const sf = surfByKey(s.dangleFrom);
            s.flags.remount = false; s.dangleFrom = null;
            if (sf) land(s, sf); else fall(s);
          } else {
            if (!s.ropeSleep && energy < 0.4 && !s.sign && !party && wall - s.lastNear > s.sleepAfter) { s.ropeSleep = true; setAct(s, s.act); }
            if (s.ropeSleep && wall - s.lastNear < 1000) { s.ropeSleep = false; setAct(s, s.act); s.sleepAfter = rnd(60, 150) * 1000; }
          }
        }
      } else if (s.mode === 'surface') {
        const sf = surfByKey(s.surf.key);
        if (!sf) { s.vx = 0; s.vy = 0; fall(s); }
        else {
          if (sf.win) {
            s.x = sf.win.x + s.rel;
            if (!sf.win.foreground && !s.goal && !s.eat) { s.offSince = s.offSince || wall; } else s.offSince = 0;
            if (s.offSince && wall - s.offSince > 2500) {
              s.offSince = 0;
              const fg = fgSurface();
              if (fg && fg.key !== sf.key && Math.random() < 0.7) jumpTo(s, fg, rnd(fg.x0, fg.x1)); else jumpTo(s, ground(), s.x);
            }
          }
          if (s.mode === 'surface') {
            s.surf = sf; s.y = sf.y;
            const want = poseScale(sf, s.pose);
            if (Math.abs(s.scale - want) > 0.01) setPose(s, s.pose, want);
            const h0 = headPos(s);
            const dist = Math.hypot(cursor.x - h0.x, cursor.y - h0.y);
            if (dist < 140) s.lastNear = wall;
            // laser: chase the red dot along the surface
            if (laser.on && energy > 0.25 && s.act !== 'sleep' && !s.eat && !s.goal && canSit(sf) && cursor.y > sf.y - 160 && cursor.y < sf.y + 12 && cursor.x > sf.x0 && cursor.x < sf.x1) {
              if (Math.abs(cursor.x - s.x) > 18) { if (s.act !== 'run') walkTo(s, cursor.x, true); else s.tx = clamp(cursor.x, sf.x0, sf.x1); }
              else if (wall > (s.flags.pounceAt || 0)) {
                s.flags.pounceAt = wall + 900;
                flash(s, 'wiggle', 300);
                setTimeout(() => { if (s.mode === 'surface') jumpTo(s, s.surf, s.x + (Math.random() < 0.5 ? -1 : 1) * rnd(20, 50)); }, 320);
                if (Math.random() < 0.4) Sound.chirp(s.cat);
              }
            }
            if (s.act === 'walk' || s.act === 'run') {
              const sp = (s.act === 'run' ? 220 + energy * 160 : 50 + energy * 80) * s.scale * (s.goal && s.goal.type === 'break' ? 1.6 : 1);
              const d = s.tx - s.x;
              s.x += clamp(d, -sp * dt, sp * dt);
              s.rot = Math.sin(wall / (s.act === 'run' ? 55 : 90)) * 0.06;
              s.el.style.setProperty('--step', (s.act === 'run' ? 0.22 : 0.5 - energy * 0.2).toFixed(2) + 's');
              if (Math.abs(d) < 2) {
                setAct(s, 'idle'); s.rot = 0;
                if (s.goal) s.nextThink = 0;
                else if (s.flags.sleepOnArrive) { s.flags.sleepOnArrive = false; setPose(s, 'loaf', poseScale(sf, 'loaf')); setAct(s, 'sleep'); s.sleepStart = wall; }
              }
            } else s.rot = 0;
            s.x = clamp(s.x, sf.x0, sf.x1);
            if (sf.win) s.rel = s.x - sf.win.x;
            // shy cats run away from the cursor
            if (social < 0.35 && dist < 110 && s.act !== 'walk' && s.act !== 'run' && s.act !== 'dance' && !s.goal && !s.eat && !laser.on && canSit(sf)) {
              walkTo(s, s.x + (cursor.x < s.x ? 1 : -1) * rnd(160, 300), true);
            }
            if (s.act === 'dance') {
              const beat = party ? party.beat : 480;
              if (wall > s.nextMove) {
                s.el.classList.remove('m-sway', 'm-spin', 'm-hop', 'm-twist');
                const m = ['', 'm-sway', 'm-spin', 'm-hop', 'm-twist'][Math.floor(Math.random() * 5)];
                if (m) s.el.classList.add(m);
                s.nextMove = wall + beat * 8;
              }
              if (wall > s.nextNote) { spawnNote(s); s.nextNote = wall + beat * rnd(1.5, 3); }
              if (wall > s.danceUntil) { stopDance(s); s.nextThink = wall + rnd(2000, 5000); }
            }
            if (s.eat) {
              const e = s.eat;
              if (!items.includes(e.item)) { s.eat = null; s.goal = null; rest(s); }
              else {
                e.item.amount = 1 - (wall - e.start) / e.ms;
                if (e.item.type === 'bowl') { const f = e.item.el.querySelector('.food'); if (f) f.style.transform = `translateY(${((1 - Math.max(0, e.item.amount)) * 9).toFixed(1)}px)`; }
                if (wall > e.next) { e.next = wall + 380; Sound.nom(); const h = headPos(s); crumbs(h.x, h.y + 30 * U(s)); }
                if (wall > e.until) finishEating(s);
              }
            }
          }
        }
      }
      if (s.mode === 'air') {
        const prevY = s.y;
        s.vy += G * dt;
        s.x += s.vx * dt; s.y += s.vy * dt;
        s.rot = clamp(s.vx / 3000, -0.35, 0.35);
        if (s.x < 30) { s.x = 30; s.vx = Math.abs(s.vx) * 0.5; }
        if (s.x > innerWidth - 30) { s.x = innerWidth - 30; s.vx = -Math.abs(s.vx) * 0.5; }
        let landed = null;
        if (s.airTarget) {
          s.airTarget.t += dt;
          const tsf = surfByKey(s.airTarget.key);
          if (!tsf) s.airTarget = null;
          else if (s.airTarget.t >= s.airTarget.T) { s.x = clamp(s.airTarget.x, tsf.x0, tsf.x1); s.y = tsf.y; landed = tsf; }
        }
        if (!landed && !s.airTarget && s.vy > 0) {
          for (const sf of surfCache) if (prevY <= sf.y + 1 && s.y >= sf.y && s.x >= sf.x0 - 10 && s.x <= sf.x1 + 10 && (!landed || sf.y < landed.y)) landed = sf;
          if (landed) s.y = landed.y;
        }
        if (!landed && s.y > innerHeight + 200) { s.y = ground().y; landed = ground(); }
        if (landed) { s.airTarget = null; s.x = clamp(s.x, landed.x0, landed.x1); land(s, landed); }
      }
      if (s.mode === 'held') s.rot = clamp(-cursor.vx / 2500, -0.5, 0.5);

      // purring when petted
      if (s.hover && !s.purrStop && wall - s.hoverStart > 1200 && trait(s, 'grumpy') < 0.65 && s.act !== 'sleep' && !s.ropeSleep && s.mode !== 'held') {
        s.el.classList.add('happy');
        s.purrStop = Sound.purr();
        s.flags.heartAt = 0;
      }
      if (s.purrStop) {
        s.mood = Math.min(1, s.mood + dt * 0.06);
        if (wall > (s.flags.heartAt || 0)) { s.flags.heartAt = wall + 1100; hearts(s, 1); }
      }

      // eyes follow the cursor (or the laser, or the ball)
      const h = headPos(s);
      let look = { x: cursor.x, y: cursor.y };
      const ball = s.goal && s.goal.type === 'play' ? s.goal.item : null;
      if (ball) look = { x: ball.x, y: ball.y };
      const closed = s.act === 'sleep' || s.ropeSleep;
      const px = closed ? 0 : clamp((look.x - h.x) / 260, -1, 1) * 2.3;
      const py = closed ? 0 : clamp((look.y - h.y) / 260, -1, 1) * 1.4;
      if (Math.abs(px - s.px) > 0.08 || Math.abs(py - s.py) > 0.08) {
        s.px = px; s.py = py;
        s.el.style.setProperty('--px', px.toFixed(2) + 'px');
        s.el.style.setProperty('--py', py.toFixed(2) + 'px');
      }
      if (s.bubbleUntil && s.bubbleUntil !== Infinity && wall > s.bubbleUntil) hideBubble(s);

      // ---- apply ----
      setStyle(s.el, 'transform', `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) rotate(${s.rot.toFixed(3)}rad)`);
      setStyle(s.el, 'zIndex', String(s.mode === 'held' ? 900 : s.mode === 'rope' ? 100 + Math.round(s.rope ? s.rope.L : 0) : 500));
      drawRope(s);
      // contact shadow
      const u = U(s);
      if (s.mode === 'surface' || s.mode === 'air' || s.mode === 'held') {
        const feetY = s.mode === 'held' ? s.y + HANG_DROP() * u : s.y;
        const below = s.mode === 'surface' ? s.surf : surfaceBelow(s.x, feetY - 2);
        const hgt = Math.max(0, below.y - feetY);
        const sc = (s.pose === 'loaf' ? 1.25 : 1) * u / (92 / 140) * (1 - Math.min(0.6, hgt / 500));
        setStyle(s.shadow, 'display', 'block');
        setStyle(s.shadow, 'opacity', clamp(1 - hgt / 400, 0.15, 1).toFixed(2));
        setStyle(s.shadow, 'transform', `translate(${s.x.toFixed(1)}px, ${below.y.toFixed(1)}px) scale(${sc.toFixed(2)}, ${(sc * 0.9).toFixed(2)})`);
      } else setStyle(s.shadow, 'display', 'none');
      // hud and sign
      setStyle(s.hud, 'transform', `translate(${h.x.toFixed(1)}px, ${(h.y - 20 * u).toFixed(1)}px)`);
      s.bub.classList.toggle('left', h.x > innerWidth - 300);
      const roomAbove = h.y - 82 * u - 56 >= 0;
      s.bub.style.bottom = (s.sign && s.pose !== 'hang' && roomAbove ? 62 * u + 44 : 6) + 'px';
      if (s.sign) {
        const below = s.pose === 'hang' || !roomAbove;
        const sy = s.pose === 'hang' ? s.y + (HANG_DROP() + 12) * u : below ? s.y + 10 : h.y - 82 * u;
        s.signEl.style.transform = `translate(${clamp(h.x, 100, innerWidth - 100).toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, ${below ? '0' : '-100%'}) rotate(${(s.tilt || 0).toFixed(1)}deg)`;
      }
  }

  // ---------- commands from the tray / manager ----------
  if (location.hash === '#debug') window.__nh = { state, items, cursor, errors, surfaces: () => surfCache, get party() { return party; }, get menuFor() { return menuFor; } };
  window.paw.onCommand((cmd, arg) => {
    const s = arg ? state.get(arg) : null;
    if (cmd === 'dance') danceParty(arg ? [arg] : null);
    else if (cmd === 'joke') tellJoke(s);
    else if (cmd === 'say' && arg) { const x = pickTalker(); if (x) talk(x, String(arg)); }
    else if (cmd === 'feed') { if (s) feed(s); else for (const x of state.values()) feed(x); }
    else if (cmd === 'treat') { const x = s || pickTalker(); if (x) feed(x, 'treat'); }
    else if (cmd === 'ball') { const x = s || pickTalker(); const h = x ? headPos(x) : { x: innerWidth / 2, y: 100 }; throwBall(clamp((x ? x.x : innerWidth / 2) + rnd(-80, 80), 30, innerWidth - 30), Math.max(20, h.y - 120)); }
    else if (cmd === 'laser') toggleLaser();
  });

  // ---------- start ----------
  window.paw.voices().then(voices => {
    for (const v of voices || []) { const l = String(v.lang).toLowerCase(); if (l.startsWith('tr')) voiceOK.tr = true; if (l.startsWith('en')) voiceOK.en = true; }
  }).catch(() => {});
  Promise.all([window.paw.getData(), window.paw.screenInfo()]).then(([d, si]) => {
    data = Model.normalizeData(d); scr = si || scr;
    build();
    scheduleJoke();
    requestAnimationFrame(frame);
    setTimeout(() => { const s = pickTalker(); if (s && owners().length) talk(s, Stories.greet(s.cat, owner())); }, 7000);
  });
  window.paw.onData(d => { const jl = S().jokes; data = Model.normalizeData(d); build(); if (S().jokes !== jl) scheduleJoke(); });
  window.paw.onWindows(w => { wins = w || []; });
  window.paw.onScreen(si => { scr = si; });
  setInterval(() => { if (data) { checkBreak(); updateSigns(); } }, 15000);
  addEventListener('resize', () => window.paw.screenInfo().then(si => { scr = si; }));
  setTimeout(() => window.paw.screenInfo().then(si => { scr = si; }), 1500);
})();
