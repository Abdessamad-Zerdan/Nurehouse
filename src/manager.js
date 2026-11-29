/* Nurehouse — manager window. */
(function () {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const esc = CatArt.esc;
  const t = (k, v) => I18N.t(k, v);
  const tr = () => I18N.getLang() === 'tr';
  const main = $('#main');

  let data = null;
  let view = 'home';
  let selId = null;
  let tab = 'look';
  let previewPose = 'hang';
  let saveTimer = null;
  let photoColors = [];
  let voices = [];

  const TRAITS = ['energy', 'social', 'foodie', 'grumpy'];
  const REPEATS = [0, 7, 14, 30, 90, 182, 365];
  const PRESETS = [['vet', 365], ['vaccine', 365], ['flea', 30], ['worm', 90], ['nails', 14], ['weigh', 30], ['teeth', 182]];

  // ---------- helpers ----------
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const todayISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const daysUntil = (iso) => Math.round((new Date(iso + 'T12:00:00') - new Date(todayISO() + 'T12:00:00')) / 86400000);
  const cat = () => data.cats.find(c => c.id === selId);
  const isMemorial = (c) => !!(c.memorial && c.memorial.on);
  const gen = (n) => (tr() ? I18N.TR.gen(n) : n + "'s");

  function ageText(b) {
    if (!b) return '';
    const d = new Date(b + 'T12:00:00'), now = new Date();
    let m = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
    if (now.getDate() < d.getDate()) m--;
    if (m < 0) return '';
    if (m < 12) return m <= 1 ? t('age.kitten') : t('age.months', { n: m });
    return t('age.years', { n: Math.floor(m / 12) });
  }
  const isBirthday = (b) => !!b && b.slice(5) === todayISO().slice(5);
  const HOUR = 3600 * 1000;
  const fullness = (c) => 1 - Math.max(0, Math.min(1, (Date.now() - (c.lastFed || Date.now() - 5 * HOUR)) / (10 * HOUR)));
  function agoText(ms) {
    const m = Math.round((Date.now() - ms) / 60000);
    if (m < 2) return t('time.now');
    if (m < 60) return t('time.min', { n: m });
    if (m < 48 * 60) return t('time.h', { n: Math.round(m / 60) });
    return t('time.d', { n: Math.round(m / 1440) });
  }
  const moodOf = (c) => Math.round(Math.max(0.1, Math.min(1, 0.45 + fullness(c) * 0.35 + (1 - (c.traits.grumpy || 0) / 100) * 0.2)) * 100);
  const accentOf = (c) => c.look.collar || c.look.bow ? c.look.collarColor : '#EE7A3C';

  function setPath(obj, path, v) {
    const parts = path.split('.');
    let o = obj;
    for (let i = 0; i < parts.length - 1; i++) { o[parts[i]] = o[parts[i]] || {}; o = o[parts[i]]; }
    o[parts[parts.length - 1]] = v;
  }

  function newCat(extra) {
    return Object.assign({
      id: uid(), name: t('newCat'), nicknames: '', pronoun: 'they', birthday: '', origin: 'adopted',
      spot: '', likes: '', dislikes: '', story: '',
      traits: { energy: 50, social: 50, foodie: 50, grumpy: 30 },
      look: CatArt.randomLook(),
      feeding: [], reminders: [], relations: [],
      memorial: { on: false, date: '' },
      onScreen: true, x: +(0.12 + Math.random() * 0.76).toFixed(3), rope: 40 + Math.round(Math.random() * 90)
    }, extra || {});
  }

  function sampleCats() {
    const T = tr();
    const a = newCat({ name: 'Pamuk', nicknames: T ? 'Pamukçuk, Bulut' : 'Cotton, Cloud', pronoun: 'she', origin: 'adopted', birthday: '2021-04-12',
      spot: T ? 'salondaki kalorifer' : 'the radiator in the living room', likes: T ? 'sıcak çamaşır ve çene kaşıma' : 'warm laundry and chin scratches', dislikes: T ? 'elektrik süpürgesi' : 'the vacuum cleaner',
      traits: { energy: 20, social: 80, foodie: 60, grumpy: 10 }, x: 0.22, rope: 60,
      look: { body: 'fluffy', fur: '#FBF6EE', fur2: '#D9C9B4', pattern: 'solid', eyeL: '#5FA8D3', eyeR: '#E2B13C', ears: 'normal', tail: 'fluffy', collar: true, collarColor: '#E35FA8', bell: true, bow: false, scar: false, blush: true },
      feeding: ['08:00', '19:00'] });
    const b = newCat({ name: 'Mars', nicknames: T ? 'Kaplan' : 'Tiger', pronoun: 'he', origin: 'street', birthday: '2022-09-01',
      spot: T ? 'dolabın üstü' : 'the top of the wardrobe', likes: T ? 'lazer ışığı kovalamak ve çorap çalmak' : 'chasing laser dots and stealing socks', dislikes: T ? 'kapalı kapılar' : 'closed doors',
      traits: { energy: 90, social: 55, foodie: 85, grumpy: 40 }, x: 0.5, rope: 110,
      look: { body: 'normal', fur: '#F2A65A', fur2: '#B5652A', pattern: 'tabby', eyeL: '#8DBB4E', eyeR: '#8DBB4E', ears: 'torn', tail: 'long', collar: true, collarColor: '#4F7CF0', bell: false, bow: false, scar: true, blush: true },
      feeding: ['08:00', '19:00'] });
    const c = newCat({ name: 'Duman', nicknames: T ? 'Dumanbaz' : 'Smokey', pronoun: 'he', origin: 'appeared', birthday: '2019-01-20',
      spot: T ? 'yeni yazıcının geldiği kutu' : 'the box the new printer came in', likes: T ? 'sessizlik ve kendi battaniyesi' : 'silence and his own blanket', dislikes: T ? 'öğleden önce herkes' : 'everyone before noon',
      traits: { energy: 35, social: 15, foodie: 50, grumpy: 85 }, x: 0.78, rope: 45,
      look: { body: 'chonky', fur: '#2B2422', fur2: '#2B2422', pattern: 'tuxedo', eyeL: '#E2B13C', eyeR: '#E2B13C', ears: 'folded', tail: 'short', collar: false, collarColor: '#E0565B', bell: false, bow: false, scar: false, blush: false } });
    a.relations = [{ to: b.id, type: 'best friends with' }];
    b.relations = [{ to: c.id, type: 'steals food from' }];
    c.relations = [{ to: b.id, type: 'rivals with' }];
    a.reminders = [{ id: uid(), title: t('preset.vaccine'), date: addDays(todayISO(), 12), repeat: 365 }];
    b.reminders = [{ id: uid(), title: t('preset.flea'), date: todayISO(), repeat: 30 }];
    c.reminders = [{ id: uid(), title: t('preset.vet'), date: addDays(todayISO(), 40), repeat: 365 }];
    for (const k of [a, b, c]) k.story = Stories.generate(k, [a, b, c]);
    return [a, b, c];
  }

  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => window.paw.saveData(data), 250);
  }

  function toast(msg, undoFn) {
    const el = $('#toast');
    el.innerHTML = `<span>${esc(msg)}</span>` + (undoFn ? `<button data-act="undo">${t('undo')}</button>` : '');
    el.classList.add('show');
    el._undo = undoFn || null;
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove('show'), undoFn ? 6000 : 2600);
  }

  // ---------- rendering ----------
  function applyStatic() {
    document.documentElement.lang = I18N.getLang();
    document.querySelectorAll('[data-t]').forEach(el => { el.textContent = t(el.dataset.t); });
  }
  function render() { applyStatic(); renderSide(); renderMain(); }

  function thumb(c) {
    return `<span class="cat-thumb thumb-static" style="--tint:${c.look.fur}">${CatArt.svg(c.look, { id: 'th' + c.id, pose: 'sit', halo: isMemorial(c), still: true })}</span>`;
  }

  function renderSide() {
    $('#show-cats').checked = !!data.settings.showCats;
    $('#cat-count').textContent = data.cats.length ? `· ${data.cats.length}` : '';
    $('#cat-list').innerHTML = data.cats.map(c => {
      const due = (c.reminders || []).some(r => r.date && daysUntil(r.date) <= 0);
      const on = c.onScreen && !isMemorial(c);
      const sub = isMemorial(c) ? t('forever') : (ageText(c.birthday) || (c.nicknames || '').split(',')[0] || '');
      return `<button class="cat-item ${view === 'cat' && c.id === selId ? 'active' : ''}" data-act="open" data-id="${c.id}">
        ${thumb(c)}<span><div class="nm">${esc(c.name || t('unnamed'))}</div><div class="sub">${esc(sub)}</div>${isMemorial(c) ? '' : `<span class="mini-bar" title="${t('stat.hunger')}"><i style="width:${Math.round(fullness(c) * 100)}%"></i></span>`}</span>
        <span class="dot" title="${due ? t('dot.due') : on ? t('dot.on') : t('dot.off')}">${due ? '🔔' : on ? '🧶' : ''}</span>
      </button>`;
    }).join('');
    document.querySelectorAll('.nav-btn[data-act="view-home"]').forEach(b => b.classList.toggle('active', view === 'home'));
    document.querySelectorAll('.nav-btn[data-act="view-settings"]').forEach(b => b.classList.toggle('active', view === 'settings'));
  }

  function renderMain() {
    if (view === 'cat' && cat()) return renderCat();
    if (view === 'settings') return renderSettings();
    view = 'home';
    renderHome();
  }

  function todayItems() {
    const items = [];
    for (const c of data.cats) {
      if (isMemorial(c)) continue;
      for (const r of c.reminders || []) {
        if (!r.date) continue;
        const d = daysUntil(r.date);
        if (d <= 7) items.push({ c, r, d, ic: d < 0 ? '⚠️' : (d === 0 ? '🔔' : '📅'), text: r.title || '🔔', when: d < 0 ? t('when.late', { n: -d }) : d === 0 ? t('when.today') : t('when.in', { n: d }) });
      }
      if (isBirthday(c.birthday)) items.push({ c, d: 0, ic: '🎂', text: t('birthday'), when: ageText(c.birthday) });
    }
    return items.sort((a, b) => a.d - b.d);
  }

  function renderHome() {
    if (!data.cats.length) {
      main.innerHTML = `<div class="empty">
        <div class="hero-cats">${['sit', 'hang', 'loaf'].map((p, i) => `<span class="hero-${p}">${CatArt.svg(CatArt.randomLook(), { id: 'hero' + i, pose: p, still: true })}</span>`).join('')}</div>
        <h2>${t('welcome.title')}</h2>
        <p>${t('welcome.text')}</p>
        <button class="btn primary" data-act="add-cat">${t('welcome.add')}</button>
        <button class="btn" data-act="add-samples" style="margin-left:8px">${t('welcome.samples')}</button>
      </div>`;
      return;
    }
    const items = todayItems();
    const byTime = new Map();
    for (const c of data.cats) if (!isMemorial(c)) for (const tm of c.feeding || []) if (tm) byTime.set(tm, [...(byTime.get(tm) || []), c.name]);
    const feeds = [...byTime.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    main.innerHTML = `
      <div class="page-head"><div><h1>${t('home.title')}</h1><div class="sub">${t('home.count', { n: data.cats.length })}</div></div>
        <div class="grow"></div><button class="btn" data-act="party">${t('dance.party')}</button><button class="btn primary" data-act="add-cat">${t('cat.add')}</button></div>
      <div class="tip">💡 ${t('hint.rightClick')}</div>
      <div class="home-top"><div class="card"><h3>${t('home.upcoming')} <span class="sub">${t('home.upcomingSub')}</span></h3>
        <div class="today-list">${items.length ? items.map(i => `
          <div class="today-item ${i.d <= 0 ? 'due' : ''}"><span class="ic">${i.ic}</span>
            <span class="grow"><b>${esc(i.c.name)}</b> · ${esc(i.text)} <span class="muted">· ${esc(i.when)}</span></span>
            ${i.r ? `<button class="btn tiny" data-act="rem-done" data-id="${i.c.id}" data-rid="${i.r.id}">${t('done')}</button>` : ''}
          </div>`).join('') : `<div class="muted">${t('home.nothing')}</div>`}</div>
      </div>
      <div class="card"><h3>${t('home.feeding')}</h3><div class="today-list">${feeds.length ? feeds.map(([tm, names]) => `<div class="today-item"><span class="ic">🍽️</span><span class="grow"><b>${esc(tm)}</b> · ${esc(names.join(', '))}</span></div>`).join('') : `<div class="muted">—</div>`}
        <div class="actions" style="margin-top:4px"><button class="act-btn main" data-act="feed-all">${t('tray.feedAll')}</button><button class="act-btn" data-act="ball">${t('btn.ball')}</button><button class="act-btn" data-act="laser">${t('btn.laser')}</button></div></div></div></div>
      <div class="house-grid">${data.cats.map(c => `
        <div class="house-cat ${isMemorial(c) ? 'memorial' : ''}" data-act="open" data-id="${c.id}" role="button" tabindex="0" style="--fur:${c.look.fur}">
          ${isMemorial(c) ? '' : `<button class="hc-feed ${fullness(c) < 0.3 ? 'hungry' : ''}" data-act="feed-cat" data-id="${c.id}">${t('btn.feed')}</button>`}
          <div class="pic">${CatArt.svg(c.look, { id: 'h' + c.id, pose: 'sit', halo: isMemorial(c), still: true })}</div>
          <div class="nm">${esc(c.name || t('unnamed'))}</div>
          <div class="sub">${esc(isMemorial(c) ? t('forever') : [ageText(c.birthday), t('origin.' + c.origin)].filter(Boolean).join(' · '))}</div>
          ${isMemorial(c) ? '' : `<div class="bar hc-bar" title="${t('stat.hunger')}"><i style="width:${Math.round(fullness(c) * 100)}%"></i></div>`}
        </div>`).join('')}</div>`;
  }

  function seg(attr, cur, opts) {
    return `<div class="seg">${opts.map(([v, l]) => `<button ${attr} data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  }

  function renderSettings() {
    const s = data.settings;
    const lang = I18N.getLang();
    const v = voices.find(x => String(x.lang).toLowerCase().startsWith(lang));
    main.innerHTML = `
      <div class="page-head"><div><h1>${t('set.title')}</h1><div class="sub">${t('set.sub')}</div></div></div>
      <div class="card"><h3>${t('set.lang')}</h3>${seg('data-act="set-s" data-k="lang"', s.lang, [['tr', '🇹🇷 Türkçe'], ['en', '🇬🇧 English']])}</div>
      <div class="card"><h3>${t('set.owners')} <span class="sub">${t('set.ownersSub')}</span></h3>
        <input type="text" maxlength="120" data-s="owners" value="${esc(s.owners || '')}" placeholder="${esc(t('set.ownersPh'))}">
        <div class="hint" style="padding:6px 0 0">${t('set.ownersHint')}</div>
      </div>
      <div class="card"><h3>${t('set.screen')}</h3>
        ${[['showCats', 'set.show'], ['roam', 'set.roam'], ['perch', 'set.perch'], ['focusMode', 'set.focus']].map(([k, l]) =>
          `<label class="switch-row" style="padding-left:0"><input type="checkbox" data-s="${k}" ${s[k] ? 'checked' : ''}><span class="switch"></span><span>${t(l)}</span></label>`).join('')}
        <div class="row" style="margin-top:8px"><label>${t('set.focusCat')}</label>
          <select data-s="focusCatId"><option value="">${t('set.first')}</option>${data.cats.filter(c => !isMemorial(c)).map(c => `<option value="${c.id}" ${s.focusCatId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
        <div class="slider-row"><span>${t('set.small')}</span><input type="range" min="0.6" max="1.6" step="0.05" value="${s.size || 1}" data-s="size" data-num><span>${t('set.big')}</span></div>
      </div>
      <div class="card"><h3>${t('set.sound')}</h3>
        <label class="switch-row" style="padding-left:0"><input type="checkbox" data-s="sound" ${s.sound !== false ? 'checked' : ''}><span class="switch"></span><span>${t('set.soundOn')}</span></label>
        <div class="slider-row"><span>${t('set.volume')}</span><input type="range" min="0" max="1" step="0.05" value="${s.volume ?? 0.6}" data-s="volume" data-num><span>${Math.round((s.volume ?? 0.6) * 100)}%</span></div>
        <label class="switch-row" style="padding-left:0"><input type="checkbox" data-s="speak" ${s.speak !== false ? 'checked' : ''}><span class="switch"></span><span>${t('set.speak')}</span></label>
        <div class="voice-note ${v ? 'ok' : ''}">${v ? esc(t('set.voiceOk', { v: v.name })) : esc(lang === 'tr' ? t('set.voiceNone') : t('set.voiceNoneEn'))}</div>
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
          <button class="btn tiny" data-act="test-meow">🐱 Miyav</button>
          <button class="btn tiny" data-act="test-voice">${t('set.testVoice')}</button>
          <button class="btn tiny" data-act="party">${t('dance.party')}</button>
        </div>
      </div>
      <div class="card"><h3>${t('set.jokes')} <span class="sub">${t('set.jokesSub')}</span></h3>
        ${seg('data-act="set-s" data-k="jokes" data-num', s.jokes ?? 1, [[0, t('jokes.0')], [1, t('jokes.1')], [2, t('jokes.2')]])}
        <button class="btn tiny" data-act="joke" style="margin-top:10px">${t('tray.joke')}</button>
      </div>
      <div class="card"><h3>${t('set.break')} <span class="sub">${t('set.breakSub')}</span></h3>
        ${seg('data-act="set-s" data-k="breakMinutes" data-num', s.breakMinutes, [[0, t('break.0')], [25, t('min', { n: 25 })], [50, t('min', { n: 50 })], [90, t('min', { n: 90 })]])}
      </div>
      <div class="card"><h3>${t('set.startup')}</h3>
        <label class="switch-row" style="padding-left:0"><input type="checkbox" data-s="startWithWindows" ${s.startWithWindows ? 'checked' : ''}><span class="switch"></span><span>${t('set.startWin')}</span></label>
        <div class="hint" style="padding:0">${t('set.trayHint')}</div>
      </div>
      <div class="card"><h3>${t('set.backup')}</h3>
        <p class="muted" style="margin-top:0">${t('set.backupText')}</p>
        <button class="btn" data-act="export">${t('set.export')}</button>
        <label class="btn" style="margin-left:8px">${t('set.import')}<input type="file" accept=".json,application/json" id="import-file" hidden></label>
      </div>`;
  }

  function heroHTML(c) {
    const mem = isMemorial(c);
    const name = c.name || t('unnamed');
    const full = Math.round(fullness(c) * 100), mood = moodOf(c), energy = c.traits.energy;
    const chips = TRAITS.map(k => (c.traits[k] >= 60 ? t('trait.' + k + '.hi') : c.traits[k] <= 40 ? t('trait.' + k + '.lo') : null)).filter(Boolean);
    return `
      <div class="hero" id="hero" style="--fur:${c.look.fur};--acc:${accentOf(c)}">
        <div class="hero-stage"><div class="spot"></div><div class="floor"></div><div class="shadow"></div>
          <div class="hero-cat">${CatArt.svg(c.look, { id: 'hero' + c.id, pose: 'sit', halo: mem })}</div></div>
        <div class="hero-info">
          <div class="hero-top"><div><h1 id="cat-title">${esc(name)}</h1>
            <div class="hero-sub">${esc([mem ? t('forever') : ageText(c.birthday), t('origin.' + c.origin), c.nicknames ? '“' + c.nicknames + '”' : ''].filter(Boolean).join(' · '))}</div></div>
            <div class="grow"></div><button class="btn ghost danger tiny" data-act="delete-cat">${t('delete')}</button></div>
          ${chips.length ? `<div class="chips">${chips.map(x => `<span class="chip">${esc(x)}</span>`).join('')}</div>` : ''}
          ${mem ? '' : `<div class="stats">
            <div class="stat"><div class="lbl">${t('stat.hunger')} <b>${full}%</b></div><div class="bar"><i style="width:${full}%"></i></div></div>
            <div class="stat"><div class="lbl">${t('stat.mood')} <b>${mood}%</b></div><div class="bar green"><i style="width:${mood}%"></i></div></div>
            <div class="stat"><div class="lbl">${t('stat.energy')} <b>${energy}%</b></div><div class="bar blue"><i style="width:${energy}%"></i></div></div>
          </div>
          <div class="fed">🍽️ ${t('stat.lastFed', { t: c.lastFed ? agoText(c.lastFed) : t('stat.never') })}</div>
          <div class="actions">
            <button class="act-btn main" data-act="feed-cat" data-id="${c.id}">${t('btn.feed')}</button>
            <button class="act-btn" data-act="treat-cat">${t('btn.treat')}</button>
            <button class="act-btn" data-act="ball-cat">${t('btn.ball')}</button>
            <button class="act-btn" data-act="laser">${t('btn.laser')}</button>
            <button class="act-btn" data-act="dance-cat">${t('danceNow')}</button>
            <button class="act-btn" data-act="joke-cat">${t('speakNow')}</button>
          </div>`}
        </div>
      </div>`;
  }
  // after a cat ate or was moved on screen: update the numbers without rebuilding the page
  function refreshLight() {
    renderSide();
    if (view === 'cat' && cat()) {
      const old = $('#hero');
      if (old) { const tmp = document.createElement('div'); tmp.innerHTML = heroHTML(cat()); old.replaceWith(tmp.firstElementChild); }
    } else if (view === 'home') renderHome();
  }

  function renderCat() {
    const c = cat();
    const mem = isMemorial(c);
    const name = c.name || t('unnamed');
    main.innerHTML = heroHTML(c) + `
      <div class="tabs">${['look', 'story', 'care', 'card'].map(k => `<button class="tab ${tab === k ? 'active' : ''}" data-act="tab" data-v="${k}" role="tab" aria-selected="${tab === k}">${t('tab.' + k)}</button>`).join('')}</div>

      <div class="editor">
        <div id="tab-body">${({ look: lookTab, story: storyTab, care: careTab, card: cardTab }[tab])(c)}</div>
        <div class="preview">
          <div class="stage pose-${previewPose}" id="stage"></div>
          <div class="pose-pick">${[['hang', '🧶'], ['sit', '🐈'], ['loaf', '🍞']].map(([p, ic]) => `<button class="${previewPose === p ? 'on' : ''}" data-act="pose" data-v="${p}" title="${p}">${ic}</button>`).join('')}</div>
          <div class="stage-cap">${mem ? t('preview.capMem') : esc(t('preview.cap', { name }))}</div>
          <div class="stage-actions">
            <button class="btn tiny" data-act="randomize">${t('surprise')}</button>
            <label class="btn tiny"><input type="checkbox" data-f="onScreen" ${c.onScreen ? 'checked' : ''} style="vertical-align:-3px"> ${t('onScreen')}</label>
          </div>
        </div>
      </div>`;
    updatePreview();
    if (tab === 'card') drawCard(c);
  }

  function updatePreview() {
    const c = cat();
    const st = $('#stage');
    if (!c || !st) return;
    if (previewPose === 'hang') {
      const rope = Math.max(10, Math.min(160, c.rope || 60));
      st.style.setProperty('--rope', c.look.collar ? CatArt.mix(c.look.collarColor, '#F4E6D6', 0.35) : '#CDA57F');
      st.innerHTML = `<div class="shelf"></div><div class="hanger" style="animation-duration:${(4.2 - (c.traits.energy / 100) * 2).toFixed(2)}s">
        <div class="rope" style="height:${rope * 0.7 + 8}px"></div>
        <div class="catbox" style="top:${rope * 0.7 - 2}px">${CatArt.svg(c.look, { id: 'pv' + c.id, halo: isMemorial(c) })}</div></div>`;
    } else {
      st.innerHTML = `<div class="floor"></div><div class="floor-shadow"></div><div class="sitbox ${previewPose}">${CatArt.svg(c.look, { id: 'pv' + c.id, pose: previewPose, halo: isMemorial(c) })}</div>`;
    }
  }

  // ---------- tabs ----------
  const segF = (path, cur, values, group) => `<div class="seg">${values.map(v => `<button data-act="set" data-f="${path}" data-v="${v}" class="${cur === v ? 'on' : ''}">${t('opt.' + group + '.' + v)}</button>`).join('')}</div>`;
  const swatches = (path, cur, list) => `<div class="swatches">${list.map(([h, n]) =>
    `<button class="sw ${String(cur).toLowerCase() === h.toLowerCase() ? 'on' : ''}" style="background:${h}" title="${n}" data-act="set" data-f="${path}" data-v="${h}"></button>`).join('')}
    <input class="sw-custom" type="color" value="${cur}" data-f="${path}" title="${t('look.anyColor')}"></div>`;

  function lookTab(c) {
    const L = c.look;
    const two = L.pattern !== 'solid';
    const secondLbl = L.pattern === 'calico' ? t('look.patch2') : L.pattern === 'pointed' ? t('look.points') : L.pattern === 'tabby' ? t('look.stripes') : L.pattern === 'spots' ? t('look.spots') : t('look.second');
    const patternCards = CatArt.OPTIONS.pattern.map(v => `<button class="pattern-opt ${L.pattern === v ? 'on' : ''}" data-act="set" data-f="look.pattern" data-v="${v}">
      <div class="mini">${CatArt.svg(Object.assign({}, L, { pattern: v, collar: false, bow: false }), { id: 'pt' + v, pose: 'sit', still: true })}</div>${t('opt.pattern.' + v)}</button>`).join('');
    return `
      <div class="card"><h3>${t('look.pattern')}</h3><div class="pattern-grid">${patternCards}</div></div>
      <div class="card"><h3>${t('look.colors')}</h3>
        <div class="row"><div class="lbl">${L.pattern === 'calico' ? t('look.patch1') : t('look.main')}</div>${swatches('look.fur', L.fur, CatArt.FUR_COLORS)}</div>
        ${two ? `<div class="row"><div class="lbl">${secondLbl}</div>${swatches('look.fur2', L.fur2, CatArt.FUR_COLORS)}</div>` : ''}
        <div class="row"><div class="lbl">${t('look.eyeL')}</div>${swatches('look.eyeL', L.eyeL, CatArt.EYE_COLORS)}</div>
        <div class="row"><div class="lbl">${t('look.eyeR')}</div>${swatches('look.eyeR', L.eyeR, CatArt.EYE_COLORS)}</div>
        <div class="row"><div class="lbl">${t('look.photo')}</div><div>
          <label class="btn tiny">${t('look.photoBtn')}<input type="file" accept="image/*" id="photo-file" hidden></label>
          ${photoColors.length ? `<div class="photo-swatches">
            <div class="lbl">${t('look.useMain')}</div><div class="swatches">${photoColors.map(h => `<button class="sw" style="background:${h}" data-act="set" data-f="look.fur" data-v="${h}"></button>`).join('')}</div>
            <div class="lbl">${t('look.useSecond')}</div><div class="swatches">${photoColors.map(h => `<button class="sw" style="background:${h}" data-act="set" data-f="look.fur2" data-v="${h}"></button>`).join('')}</div>
          </div>` : ''}
        </div></div>
      </div>
      <div class="card"><h3>${t('look.shape')}</h3>
        <div class="row"><div class="lbl">${t('look.body')}</div>${segF('look.body', L.body, CatArt.OPTIONS.body, 'body')}</div>
        <div class="row"><div class="lbl">${t('look.ears')}</div>${segF('look.ears', L.ears, CatArt.OPTIONS.ears, 'ears')}</div>
        <div class="row"><div class="lbl">${t('look.tail')}</div>${segF('look.tail', L.tail, CatArt.OPTIONS.tail, 'tail')}</div>
      </div>
      <div class="card"><h3>${t('look.extras')}</h3>
        <div class="checks">${['collar', 'bell', 'bow', 'scar', 'blush'].map(k => `<label><input type="checkbox" data-f="look.${k}" ${L[k] ? 'checked' : ''}> ${t('look.' + k)}</label>`).join('')}</div>
        <div class="row" style="margin-top:12px"><div class="lbl">${t('look.accent')}</div><div class="swatches">${CatArt.ACCENTS.map(h =>
          `<button class="sw ${L.collarColor === h ? 'on' : ''}" style="background:${h}" data-act="set" data-f="look.collarColor" data-v="${h}"></button>`).join('')}
          <input class="sw-custom" type="color" value="${L.collarColor}" data-f="look.collarColor"></div></div>
      </div>
      <div class="card"><h3>${t('look.screen')}</h3>
        <div class="slider-row"><span>${t('look.short')}</span><input type="range" min="10" max="160" value="${c.rope}" data-f="rope" data-num><span>${t('look.long')}</span></div>
        <div class="slider-row"><span>${t('look.left')}</span><input type="range" min="2" max="98" value="${Math.round(c.x * 100)}" data-f="x" data-num data-pct><span>${t('look.right')}</span></div>
        <div class="hint" style="padding:0">${t('look.dragHint')}</div>
      </div>`;
  }

  function storyTab(c) {
    const others = data.cats.filter(o => o.id !== c.id);
    const name = c.name || t('unnamed');
    return `
      <div class="card"><h3>${t('story.about')}</h3>
        <div class="grid2">
          <label class="field"><span>${t('story.name')}</span><input type="text" maxlength="40" value="${esc(c.name)}" data-f="name"></label>
          <label class="field"><span>${t('story.nick')}</span><input type="text" maxlength="80" value="${esc(c.nicknames)}" data-f="nicknames" placeholder="${esc(t('story.nickPh'))}"></label>
          <label class="field"><span>${t('story.birthday')}</span><input type="date" value="${esc(c.birthday)}" data-f="birthday"></label>
          <label class="field"><span>${t('story.sex')}</span><select data-f="pronoun">${['she', 'he', 'they'].map(v => `<option value="${v}" ${c.pronoun === v ? 'selected' : ''}>${t('sex.' + v)}</option>`).join('')}</select></label>
          <label class="field"><span>${t('story.origin')}</span><select data-f="origin">${Stories.ORIGINS.map(v => `<option value="${v}" ${c.origin === v ? 'selected' : ''}>${t('origin.' + v)}</option>`).join('')}</select></label>
          <label class="field"><span>${t('story.spot')}</span><input type="text" maxlength="80" value="${esc(c.spot)}" data-f="spot" placeholder="${esc(t('story.spotPh'))}"></label>
          <label class="field"><span>${t('story.likes')}</span><input type="text" maxlength="100" value="${esc(c.likes)}" data-f="likes" placeholder="${esc(t('story.likesPh'))}"></label>
          <label class="field"><span>${t('story.dislikes')}</span><input type="text" maxlength="100" value="${esc(c.dislikes)}" data-f="dislikes" placeholder="${esc(t('story.dislikesPh'))}"></label>
        </div>
      </div>
      <div class="card"><h3>${t('story.personality')} <span class="sub">${t('story.personalitySub')}</span></h3>
        ${TRAITS.map(k => `<div class="slider-row"><span>${t('trait.' + k + '.lo')}</span><input type="range" min="0" max="100" value="${c.traits[k]}" data-f="traits.${k}" data-num><span>${t('trait.' + k + '.hi')}</span></div>`).join('')}
      </div>
      <div class="card"><h3>${t('story.relations')}</h3>
        ${others.length ? (c.relations || []).map((r, i) => `<div class="rel">
            <select data-rel="${i}" data-k="type">${Stories.RELATIONS.map(v => `<option value="${v}" ${r.type === v ? 'selected' : ''}>${esc(name)} ${t('rel.' + v)}</option>`).join('')}</select>
            <select data-rel="${i}" data-k="to">${others.map(o => `<option value="${o.id}" ${r.to === o.id ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select>
            <button class="iconbtn" data-act="rel-del" data-i="${i}" title="${t('delete')}">✕</button></div>`).join('') +
          `<button class="btn tiny" data-act="rel-add">${t('story.relAdd')}</button>`
          : `<div class="muted">${t('story.relNone')}</div>`}
      </div>
      <div class="card"><h3>${t('story.story')}</h3>
        <textarea data-f="story" maxlength="3000" placeholder="${esc(t('story.storyPh', { name: gen(name) }))}">${esc(c.story)}</textarea>
        <div style="display:flex;gap:8px;margin-top:10px;align-items:center"><button class="btn primary" data-act="gen-story">${t('story.gen')}</button>
          <span class="muted" style="font-size:12.5px">${t('story.genHint')}</span></div>
      </div>
      <div class="card"><h3>${t('story.memorial')}</h3>
        <div class="checks"><label><input type="checkbox" data-f="memorial.on" ${isMemorial(c) ? 'checked' : ''}> ${esc(t('story.memorialOn', { name }))}</label></div>
        ${isMemorial(c) ? `<div class="row" style="margin-top:10px"><label>${t('story.memorialDate')}</label><input type="date" value="${esc(c.memorial.date || '')}" data-f="memorial.date"></div>
          <div class="muted" style="font-size:12.5px">${esc(t('story.memorialNote', { name }))}</div>` : ''}
      </div>`;
  }

  function careTab(c) {
    const rems = c.reminders || [];
    const name = c.name || t('unnamed');
    return `
      <div class="card"><h3>${t('care.feeding')} <span class="sub">${esc(t('care.feedingSub', { name }))}</span></h3>
        <div class="times">${(c.feeding || []).map((tm, i) => `<span class="t"><input type="time" value="${esc(tm)}" data-feed="${i}"><button class="iconbtn" data-act="feed-del" data-i="${i}">✕</button></span>`).join('')}
          <button class="btn tiny" data-act="feed-add">${t('care.addTime')}</button></div>
      </div>
      <div class="card"><h3>${t('care.reminders')} <span class="sub">${esc(t('care.remindersSub', { name }))}</span></h3>
        ${rems.length ? rems.map(r => {
          const d = r.date ? daysUntil(r.date) : null;
          return `<div class="rem ${d !== null && d <= 0 ? 'due' : ''}">
            <input type="text" value="${esc(r.title)}" data-rem="${r.id}" data-k="title" maxlength="60">
            <input type="date" value="${esc(r.date)}" data-rem="${r.id}" data-k="date">
            <select data-rem="${r.id}" data-k="repeat">${REPEATS.map(v => `<option value="${v}" ${Number(r.repeat) === v ? 'selected' : ''}>${t('rep.' + v)}</option>`).join('')}</select>
            <button class="btn tiny" data-act="rem-done" data-id="${c.id}" data-rid="${r.id}" title="${Number(r.repeat) ? t('care.doneRepeat') : t('care.doneOnce')}">${t('done')}</button>
            <button class="iconbtn" data-act="rem-del" data-rid="${r.id}">✕</button>
          </div>`;
        }).join('') : `<div class="muted" style="margin-bottom:6px">${t('care.none')}</div>`}
        <div class="presets">${PRESETS.map(([k, rep]) => `<button class="btn tiny" data-act="rem-add" data-t="${esc(t('preset.' + k))}" data-rep="${rep}">${t('preset.' + k)}</button>`).join('')}
          <button class="btn tiny" data-act="rem-add" data-t="${esc(t('care.newRem'))}" data-rep="0">${t('care.other')}</button></div>
      </div>`;
  }

  function cardTab(c) {
    return `<div class="card"><h3>${t('card.title')} <span class="sub">${esc(t('card.sub', { name: gen(c.name || t('unnamed')) }))}</span></h3>
      <div class="share-wrap"><canvas id="share" width="1080" height="1350"></canvas></div>
      <div style="display:flex;gap:8px;justify-content:center;margin-top:14px"><button class="btn primary" data-act="save-card">${t('card.save')}</button></div></div>`;
  }

  // ---------- share card ----------
  function wrapText(ctx, text, maxW) {
    const words = String(text).split(/\s+/); const lines = []; let cur = '';
    for (const w of words) { const x = cur ? cur + ' ' + w : w; if (ctx.measureText(x).width > maxW && cur) { lines.push(cur); cur = w; } else cur = x; }
    if (cur) lines.push(cur);
    return lines;
  }
  function drawCard(c) {
    const cv = $('#share'); if (!cv) return;
    const ctx = cv.getContext('2d');
    const W = 1080, H = 1350;
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, CatArt.mix(c.look.fur, '#FFF8F0', 0.78)); g.addColorStop(1, CatArt.mix(c.look.collarColor || '#E8743B', '#FFF8F0', 0.7));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(60,40,25,.18)'; ctx.fillRect(0, 0, W, 26);
    ctx.strokeStyle = '#B98D66'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(W / 2, 26); ctx.lineTo(W / 2, 96); ctx.stroke();
    const svg = CatArt.svg(c.look, { id: 'card' + c.id, halo: isMemorial(c), still: true }).replace('<svg ', '<svg width="420" height="690" ');
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, W / 2 - 210, 70, 420, 690);
      ctx.fillStyle = '#2A211C'; ctx.textAlign = 'center';
      ctx.font = '700 88px "Segoe UI", sans-serif';
      ctx.fillText(c.name || t('unnamed'), W / 2, 860);
      ctx.font = '400 34px "Segoe UI", sans-serif'; ctx.fillStyle = '#6B5A4E';
      const sub = [isMemorial(c) ? t('forever') : ageText(c.birthday), c.nicknames ? '“' + c.nicknames + '”' : ''].filter(Boolean).join('  ·  ');
      if (sub) ctx.fillText(sub, W / 2, 912);
      const chips = TRAITS.map(k => (c.traits[k] >= 60 ? t('trait.' + k + '.hi') : c.traits[k] <= 40 ? t('trait.' + k + '.lo') : null)).filter(Boolean);
      ctx.font = '600 30px "Segoe UI", sans-serif';
      const widths = chips.map(x => ctx.measureText(x).width + 44);
      let x = W / 2 - (widths.reduce((s, w) => s + w, 0) + (chips.length - 1) * 14) / 2;
      chips.forEach((txt, i) => {
        ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.roundRect(x, 950, widths[i], 54, 27); ctx.fill();
        ctx.fillStyle = '#4A3A30'; ctx.textAlign = 'center'; ctx.fillText(txt, x + widths[i] / 2, 987);
        x += widths[i] + 14;
      });
      ctx.font = '400 32px Georgia, serif'; ctx.fillStyle = '#3A2E27'; ctx.textAlign = 'center';
      let lines = wrapText(ctx, c.story || Stories.generate(c, data.cats), 900);
      if (lines.length > 5) { lines = lines.slice(0, 5); lines[4] = lines[4].replace(/\s+\S*$/, '') + '…'; }
      lines.forEach((l, i) => ctx.fillText(l, W / 2, 1065 + i * 44));
      ctx.font = '600 26px "Segoe UI", sans-serif'; ctx.fillStyle = 'rgba(60,40,25,.45)';
      ctx.fillText('🐾 Nurehouse', W / 2, H - 36);
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  function download(url, name) { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }

  // ---------- photo colors ----------
  function photoToColors(file) {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas'); cv.width = 72; cv.height = 72;
      const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0, 72, 72);
      const px = ctx.getImageData(0, 0, 72, 72).data;
      const buckets = new Map();
      for (let i = 0; i < px.length; i += 4) {
        const p = i / 4, x = p % 72, y = Math.floor(p / 72);
        const wgt = (x > 12 && x < 60 && y > 10 && y < 64) ? 2 : 1;
        const k = (px[i] >> 4) + ',' + (px[i + 1] >> 4) + ',' + (px[i + 2] >> 4);
        const b = buckets.get(k) || { n: 0, r: 0, g: 0, b: 0 };
        b.n += wgt; b.r += px[i] * wgt; b.g += px[i + 1] * wgt; b.b += px[i + 2] * wgt; buckets.set(k, b);
      }
      const cols = [...buckets.values()].sort((a, b) => b.n - a.n).map(b => [b.r / b.n, b.g / b.n, b.b / b.n]);
      const out = [];
      for (const c of cols) { if (out.every(o => Math.hypot(o[0] - c[0], o[1] - c[1], o[2] - c[2]) > 40)) out.push(c); if (out.length >= 8) break; }
      photoColors = out.map(c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join(''));
      URL.revokeObjectURL(url);
      renderMain();
      toast(t('look.photoDone'));
    };
    img.onerror = () => toast(t('look.photoBad'));
    img.src = url;
  }

  // ---------- sound in this window (for testing) ----------
  function applySound() { Sound.setEnabled(data.settings.sound !== false); Sound.setVolume(data.settings.volume ?? 0.6); }

  // ---------- events ----------
  function changed(path) {
    save();
    if (path === 'name') { const el = $('#cat-title'); if (el) el.textContent = cat().name || t('unnamed'); renderSide(); }
    else if (path.startsWith('look.') || path === 'rope' || path.startsWith('traits.') || path === 'onScreen') { updatePreview(); if (path.startsWith('look.') || path === 'onScreen') renderSide(); }
    else if (path.startsWith('memorial.') || path === 'birthday' || path === 'nicknames' || path === 'origin') renderSide();
  }

  document.addEventListener('input', (e) => {
    const el = e.target;
    const c = cat();
    if (el.dataset.f && c) {
      let v = el.type === 'checkbox' ? el.checked : el.value;
      if ('num' in el.dataset) v = Number(v);
      if ('pct' in el.dataset) v = v / 100;
      setPath(c, el.dataset.f, v);
      changed(el.dataset.f);
      if (el.type === 'checkbox' && (el.dataset.f === 'memorial.on' || el.dataset.f.startsWith('look.'))) renderMain();
    } else if (el.dataset.rem && c) {
      const r = c.reminders.find(x => x.id === el.dataset.rem);
      if (r) { r[el.dataset.k] = el.dataset.k === 'repeat' ? Number(el.value) : el.value; save(); renderSide(); }
    } else if (el.dataset.feed !== undefined && c) {
      c.feeding[Number(el.dataset.feed)] = el.value; save();
    } else if (el.dataset.rel !== undefined && c) {
      c.relations[Number(el.dataset.rel)][el.dataset.k] = el.value; save();
    } else if (el.dataset.s) {
      let v = el.type === 'checkbox' ? el.checked : (el.value || null);
      if ('num' in el.dataset) v = Number(v);
      data.settings[el.dataset.s] = v; save(); renderSide(); applySound();
      if (el.dataset.s === 'volume') { const sp = el.parentElement.querySelector('span:last-child'); if (sp) sp.textContent = Math.round(v * 100) + '%'; }
    } else if (el.id === 'show-cats') {
      data.settings.showCats = el.checked; save();
      if (view === 'settings') renderSettings();
    }
  });

  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.type === 'color' && el.dataset.f) renderMain();
    if (el.id === 'photo-file' && el.files[0]) photoToColors(el.files[0]);
    if (el.id === 'import-file' && el.files[0]) {
      el.files[0].text().then(txt => {
        const d = JSON.parse(txt);
        if (!d || !Array.isArray(d.cats)) throw new Error('bad');
        const prev = data;
        data = Model.normalizeData(Object.assign({}, d, { settings: Object.assign({}, prev.settings, d.settings || {}) }));
        save(); render();
        toast(t('set.imported', { n: data.cats.length }), () => { data = prev; save(); render(); });
      }).catch(() => toast(t('set.importBad')));
    }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('house-cat')) { e.preventDefault(); e.target.click(); }
  });

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    const c = cat();
    switch (act) {
      case 'view-home': view = 'home'; render(); break;
      case 'view-settings': view = 'settings'; render(); break;
      case 'open': selId = el.dataset.id; view = 'cat'; photoColors = []; render(); main.scrollTop = 0; break;
      case 'tab': tab = el.dataset.v; renderMain(); break;
      case 'pose': previewPose = el.dataset.v; renderMain(); break;
      case 'add-cat': {
        const n = newCat(); data.cats.push(n); selId = n.id; view = 'cat'; tab = 'look'; save(); render();
        setTimeout(() => toast(t('toast.added')), 50);
        break;
      }
      case 'add-samples': data.cats.push(...sampleCats()); save(); render(); toast(t('toast.samples')); break;
      case 'set': if (c) { setPath(c, el.dataset.f, el.dataset.v); save(); renderMain(); renderSide(); } break;
      case 'set-s': {
        const v = 'num' in el.dataset ? Number(el.dataset.v) : el.dataset.v;
        data.settings[el.dataset.k] = v;
        if (el.dataset.k === 'lang') I18N.setLang(v);
        save(); render();
        break;
      }
      case 'randomize': if (c) { c.look = CatArt.randomLook(); save(); renderMain(); renderSide(); } break;
      case 'gen-story': if (c) {
        const old = c.story; c.story = Stories.generate(c, data.cats); save(); renderMain();
        if (old && old.trim()) toast(t('story.newStory'), () => { c.story = old; save(); renderMain(); });
      } break;
      case 'delete-cat': if (c) {
        const idx = data.cats.indexOf(c);
        data.cats.splice(idx, 1);
        const lost = [];
        for (const o of data.cats) for (const r of (o.relations || [])) if (r.to === c.id) lost.push([o.id, r]);
        for (const o of data.cats) o.relations = (o.relations || []).filter(r => r.to !== c.id);
        const undo = { c, idx, lost };
        view = 'home'; save(); render();
        toast(t('toast.deleted', { name: c.name || t('unnamed') }), () => {
          data.cats.splice(Math.min(undo.idx, data.cats.length), 0, undo.c);
          for (const [oid, r] of undo.lost) { const o = data.cats.find(x => x.id === oid); if (o) o.relations.push(r); }
          selId = undo.c.id; view = 'cat'; save(); render();
        });
      } break;
      case 'undo': { const el2 = $('#toast'); if (el2._undo) el2._undo(); el2.classList.remove('show'); el2._undo = null; break; }
      case 'feed-add': if (c) { c.feeding = c.feeding || []; c.feeding.push('08:00'); save(); renderMain(); } break;
      case 'feed-del': if (c) { c.feeding.splice(Number(el.dataset.i), 1); save(); renderMain(); } break;
      case 'rel-add': if (c) { const o = data.cats.find(x => x.id !== c.id); if (o) { c.relations.push({ to: o.id, type: 'best friends with' }); save(); renderMain(); } } break;
      case 'rel-del': if (c) { c.relations.splice(Number(el.dataset.i), 1); save(); renderMain(); } break;
      case 'rem-add': if (c) { c.reminders.push({ id: uid(), title: el.dataset.t, date: todayISO(), repeat: Number(el.dataset.rep) }); save(); renderMain(); renderSide(); } break;
      case 'rem-del': if (c) { c.reminders = c.reminders.filter(r => r.id !== el.dataset.rid); save(); renderMain(); renderSide(); } break;
      case 'rem-done': {
        const k = data.cats.find(x => x.id === el.dataset.id);
        const r = k && k.reminders.find(x => x.id === el.dataset.rid);
        if (!r) break;
        if (Number(r.repeat)) {
          let next = r.date || todayISO();
          do { next = addDays(next, Number(r.repeat)); } while (daysUntil(next) <= 0);
          r.date = next; toast(t('care.next', { d: next }));
        } else { k.reminders = k.reminders.filter(x => x !== r); toast(t('care.ok')); }
        save(); render();
        break;
      }
      case 'party': window.paw.command('dance'); break;
      case 'feed-cat': {
        e.stopPropagation();
        const k = data.cats.find(x => x.id === el.dataset.id);
        if (!k) break;
        if (data.settings.showCats && k.onScreen) { window.paw.command('feed', k.id); toast(t('btn.feed') + ' → ' + k.name); }
        else { k.lastFed = Date.now(); save(); render(); toast('🍽️ ' + k.name); }
        break;
      }
      case 'feed-all': window.paw.command('feed'); toast(t('tray.feedAll')); break;
      case 'treat-cat': if (c) window.paw.command('treat', c.id); break;
      case 'ball-cat': if (c) window.paw.command('ball', c.id); break;
      case 'ball': window.paw.command('ball'); break;
      case 'laser': window.paw.command('laser'); break;
      case 'dance-cat': if (c) window.paw.command('dance', c.id); break;
      case 'joke-cat': if (c) window.paw.command('joke', c.id); break;
      case 'joke': window.paw.command('joke'); break;
      case 'test-meow': applySound(); Sound.meow(c || data.cats[0] || {}, 'meow'); break;
      case 'test-voice': {
        applySound();
        const o = String(data.settings.owners || '').split(',')[0].trim();
        const line = tr() ? `Merhaba ${o || 'insan'}! Ben senin kedinim. Mama saati geldi mi?` : `Hello ${o || 'human'}! I am your cat. Is it dinner time?`;
        window.paw.say(line, I18N.getLang()).then(async bytes => {
          if (bytes) await Sound.playVoice(bytes, 1.15);
          else { Sound.babble({ id: 'x' }, line); toast(tr() ? 'Türkçe ses yok, kedi dilinde konuştu 🐾' : 'No voice installed, spoke cat language 🐾'); }
        });
        break;
      }
      case 'export': download('data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(data, null, 2)), `nurehouse-yedek-${todayISO()}.json`); break;
      case 'save-card': { const cv = $('#share'); if (cv && c) download(cv.toDataURL('image/png'), `${(c.name || 'kedi').replace(/[^\w\- ğüşıöçĞÜŞİÖÇ]+/g, '')}.png`); break; }
    }
  });

  // ---------- start ----------
  // everything except the meal time and screen position: if only those changed, refresh lightly
  const structKey = (d) => JSON.stringify(d, (k, v) => (k === 'lastFed' || k === 'x' ? undefined : v));
  window.paw.getData().then(d => {
    data = Model.normalizeData(d);
    I18N.setLang(data.settings.lang || 'tr');
    applySound();
    render();
  });
  window.paw.voices().then(v => { voices = v || []; if (view === 'settings') renderSettings(); });
  window.paw.onData(d => {
    const ae = document.activeElement;
    const small = data && structKey(d) === structKey(data);
    data = Model.normalizeData(d);
    I18N.setLang(data.settings.lang || 'tr');
    if (selId && !cat()) view = 'home';
    const typing = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT') && main.contains(ae);
    if (small) refreshLight(); else if (typing) renderSide(); else render();
  });
  // keep the "last meal" times fresh while the window is open
  setInterval(() => { if (data && !document.hidden) refreshLight(); }, 60000);
  window.paw.onSelect(id => { if (data.cats.find(c => c.id === id)) { selId = id; view = 'cat'; render(); } });
})();
