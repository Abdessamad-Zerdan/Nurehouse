// Nurehouse sounds — every sound is synthesized with Web Audio: no audio files, nothing to download.
(function (global) {
  'use strict';
  let ctx = null, master = null;
  let volume = 0.6, enabled = true;

  function ac() {
    if (!ctx) {
      ctx = new (global.AudioContext || global.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = volume;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function setVolume(v) { volume = Math.max(0, Math.min(1, v)); if (master) master.gain.value = volume; }
  function setEnabled(on) { enabled = !!on; if (!on) Music.stop(); }

  let noiseBuf = null;
  function noise() {
    const c = ac();
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const n = c.createBufferSource();
    n.buffer = noiseBuf; n.loop = true;
    return n;
  }

  // Cat voice pitch from the look: kittens and slim cats are higher, chonky cats lower.
  function voiceOf(cat) {
    const body = (cat && cat.look && cat.look.body) || 'normal';
    const base = { slim: 720, normal: 620, chonky: 480, fluffy: 560 }[body] || 600;
    // stable per cat, so each cat always sounds like itself
    let h = 0; for (const ch of String((cat && cat.id) || 'x')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return base * (0.9 + (h % 100) / 500);
  }

  // A meow: a buzzy source through two moving vowel filters ("mee-aa-ow").
  function meow(cat, kind) {
    if (!enabled) return 0;
    const c = ac(); const t = c.currentTime + 0.01;
    const f0 = voiceOf(cat);
    const shapes = {
      meow: { dur: 0.6, rise: 1.28, end: 0.78, gain: 0.32 },
      mew: { dur: 0.26, rise: 1.15, end: 1.05, gain: 0.22 },
      demand: { dur: 0.95, rise: 1.35, end: 0.7, gain: 0.36 },
      mrrp: { dur: 0.32, rise: 1.3, end: 1.25, gain: 0.26, trill: true },
      sad: { dur: 0.8, rise: 1.05, end: 0.62, gain: 0.26 }
    };
    const s = shapes[kind] || shapes.meow;
    const osc = c.createOscillator(); osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f0 * 0.92, t);
    osc.frequency.linearRampToValueAtTime(f0 * s.rise, t + s.dur * 0.35);
    osc.frequency.exponentialRampToValueAtTime(f0 * s.end, t + s.dur);
    const vib = c.createOscillator(); vib.frequency.value = 6.5;
    const vibG = c.createGain(); vibG.gain.value = f0 * 0.015;
    vib.connect(vibG); vibG.connect(osc.frequency);
    const f1 = c.createBiquadFilter(); f1.type = 'bandpass'; f1.Q.value = 6;
    f1.frequency.setValueAtTime(700, t); f1.frequency.linearRampToValueAtTime(1150, t + s.dur * 0.4); f1.frequency.linearRampToValueAtTime(650, t + s.dur);
    const f2 = c.createBiquadFilter(); f2.type = 'bandpass'; f2.Q.value = 8;
    f2.frequency.setValueAtTime(2500, t); f2.frequency.linearRampToValueAtTime(1900, t + s.dur * 0.45); f2.frequency.linearRampToValueAtTime(1100, t + s.dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(s.gain, t + 0.04);
    g.gain.setValueAtTime(s.gain, t + s.dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + s.dur);
    let src = osc;
    if (s.trill) {
      const am = c.createGain(); am.gain.value = 0.5;
      const lfo = c.createOscillator(); lfo.frequency.value = 28; const lg = c.createGain(); lg.gain.value = 0.5;
      lfo.connect(lg); lg.connect(am.gain); osc.connect(am); src = am;
      lfo.start(t); lfo.stop(t + s.dur + 0.05);
    }
    const mixG = c.createGain(); mixG.gain.value = 1;
    src.connect(f1); src.connect(f2); f1.connect(mixG); f2.connect(mixG);
    const dry = c.createGain(); dry.gain.value = 0.05; src.connect(dry); dry.connect(mixG);
    mixG.connect(g); g.connect(master);
    osc.start(t); vib.start(t); osc.stop(t + s.dur + 0.05); vib.stop(t + s.dur + 0.05);
    return s.dur;
  }

  function hiss() {
    if (!enabled) return;
    const c = ac(); const t = c.currentTime;
    const n = noise(); const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2800;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.05);
    g.gain.setValueAtTime(0.25, t + 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    n.connect(hp); hp.connect(g); g.connect(master); n.start(t); n.stop(t + 0.85);
  }

  // Eating: a short crunchy click. Chirp: the excited "ek-ek-ek" cats make at prey. Pop: an item appears.
  function nom() {
    if (!enabled) return;
    const c = ac(); const t = c.currentTime;
    for (let i = 0; i < 2; i++) {
      const at = t + i * 0.07;
      const n = noise(); const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400 + Math.random() * 900; bp.Q.value = 3;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.22, at + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
      n.connect(bp); bp.connect(g); g.connect(master); n.start(at); n.stop(at + 0.06);
    }
  }
  function chirp(cat) {
    if (!enabled) return;
    const c = ac(); const t = c.currentTime; const f0 = voiceOf(cat) * 1.4;
    for (let i = 0; i < 4; i++) {
      const at = t + i * 0.09;
      const o = c.createOscillator(); o.type = 'triangle';
      o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f0 * 1.5, at + 0.05);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.16, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
      o.connect(g); g.connect(master); o.start(at); o.stop(at + 0.07);
    }
  }
  function pop() {
    if (!enabled) return;
    const c = ac(); const t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(300, t); o.frequency.exponentialRampToValueAtTime(900, t + 0.08);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.13);
  }
  function kibble() {
    if (!enabled) return;
    const c = ac(); const t = c.currentTime;
    for (let i = 0; i < 14; i++) {
      const at = t + i * 0.025 + Math.random() * 0.02;
      const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 1800 + Math.random() * 2400;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.05, at + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.03);
      o.connect(g); g.connect(master); o.start(at); o.stop(at + 0.035);
    }
  }

  // Purr: low noise pulsed ~25 times a second, breathing in and out. Returns stop().
  function purr() {
    if (!enabled) return () => {};
    const c = ac(); const t = c.currentTime;
    const n = noise(); const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
    const pulse = c.createGain(); pulse.gain.value = 0.5;
    const lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 24;
    const lg = c.createGain(); lg.gain.value = 0.5; lfo.connect(lg); lg.connect(pulse.gain);
    const breath = c.createGain(); breath.gain.value = 0.32;
    const bl = c.createOscillator(); bl.frequency.value = 0.7; const bg = c.createGain(); bg.gain.value = 0.12;
    bl.connect(bg); bg.connect(breath.gain);
    const out = c.createGain();
    out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.9, t + 0.4);
    n.connect(lp); lp.connect(pulse); pulse.connect(breath); breath.connect(out); out.connect(master);
    n.start(t); lfo.start(t); bl.start(t);
    let stopped = false;
    return () => {
      if (stopped) return; stopped = true;
      const e = c.currentTime;
      out.gain.cancelScheduledValues(e); out.gain.setValueAtTime(out.gain.value, e); out.gain.exponentialRampToValueAtTime(0.0001, e + 0.4);
      for (const x of [n, lfo, bl]) x.stop(e + 0.45);
    };
  }

  // Cat-language "talking": one little mew per syllable of the text. Returns duration in seconds.
  function babble(cat, text) {
    if (!enabled) return 0;
    const syll = Math.max(2, Math.min(12, (String(text).match(/[aeıioöuü]/gi) || []).length / 2.2 | 0));
    const c = ac(); const base = c.currentTime + 0.02;
    const f0 = voiceOf(cat);
    for (let i = 0; i < syll; i++) {
      const t = base + i * 0.13;
      const d = 0.08 + Math.random() * 0.05;
      const osc = c.createOscillator(); osc.type = 'triangle';
      const p = f0 * (0.95 + Math.random() * 0.45) * (i === syll - 1 ? 1.2 : 1);
      osc.frequency.setValueAtTime(p, t); osc.frequency.linearRampToValueAtTime(p * (Math.random() < 0.5 ? 1.15 : 0.9), t + d);
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1200 + Math.random() * 800; bp.Q.value = 2;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.28, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      osc.connect(bp); bp.connect(g); g.connect(master);
      osc.start(t); osc.stop(t + d + 0.02);
    }
    return syll * 0.13 + 0.1;
  }

  // Play speech (a WAV from Windows text-to-speech), sped up a little so it sounds like a cat.
  async function playVoice(bytes, rate) {
    if (!enabled) return 0;
    const c = ac();
    const buf = await c.decodeAudioData(bytes.buffer ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) : bytes);
    const src = c.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate || 1.15;
    const g = c.createGain(); g.gain.value = 1.3;
    src.connect(g); g.connect(master); src.start();
    return buf.duration / src.playbackRate.value;
  }

  // ---------- dance music: an original little chiptune, made up fresh for every party ----------
  const Music = {
    playing: null,
    start(bars) {
      if (!enabled) return null;
      this.stop();
      const c = ac();
      const bpm = 118 + Math.floor(Math.random() * 14);
      const beat = 60 / bpm;
      const t0 = c.currentTime + 0.1;
      const bus = c.createGain(); bus.gain.value = 0.55; bus.connect(master);
      const nodes = [];
      const note = (freq, at, dur, type, gain) => {
        const o = c.createOscillator(); o.type = type; o.frequency.value = freq;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
        o.connect(g); g.connect(bus); o.start(at); o.stop(at + dur + 0.02); nodes.push(o);
      };
      const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
      const keys = [60, 62, 65, 67, 57];
      const root = keys[Math.floor(Math.random() * keys.length)];
      const prog = [0, -3, 5, 7].map(x => root + x - 12);        // I - vi - IV - V
      const scale = [0, 2, 4, 7, 9, 12, 14, 16];                // major pentatonic
      const phrase = Array.from({ length: 8 }, () => Math.random() < 0.2 ? null : scale[Math.floor(Math.random() * scale.length)]);
      const phrase2 = phrase.map(x => (x == null || Math.random() < 0.3) ? (Math.random() < 0.5 ? null : scale[Math.floor(Math.random() * scale.length)]) : x);
      bars = bars || 8;
      for (let b = 0; b < bars; b++) {
        const chord = prog[b % 4];
        const ph = (b % 4 < 2) ? phrase : phrase2;
        for (let i = 0; i < 8; i++) {                           // eighth notes
          const at = t0 + (b * 4 + i / 2) * beat;
          if (i % 2 === 0) note(hz(chord + (i % 4 === 0 ? 0 : 7)), at, beat * 0.45, 'square', 0.12);   // bass
          if (ph[i] != null) note(hz(root + 12 + ph[i] + (b % 4 === 3 ? 2 : 0)), at, beat * 0.4, 'square', 0.07);  // melody
          // hi-hat
          const n = noise(); const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
          const g = c.createGain(); g.gain.setValueAtTime(i % 2 ? 0.05 : 0.08, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
          n.connect(hp); hp.connect(g); g.connect(bus); n.start(at); n.stop(at + 0.06); nodes.push(n);
          if (i === 0 || i === 4) {                              // kick
            const k = c.createOscillator(); const kg = c.createGain();
            k.frequency.setValueAtTime(140, at); k.frequency.exponentialRampToValueAtTime(40, at + 0.15);
            kg.gain.setValueAtTime(0.5, at); kg.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
            k.connect(kg); kg.connect(bus); k.start(at); k.stop(at + 0.22); nodes.push(k);
          }
        }
      }
      const total = bars * 4 * beat;
      this.playing = { bus, nodes, t0, beat, total, wallStart: performance.now() + 100 };
      return { beatMs: beat * 1000, totalMs: total * 1000 + 200 };
    },
    stop() {
      if (!this.playing) return;
      const { bus, nodes } = this.playing;
      const e = ctx.currentTime;
      bus.gain.setValueAtTime(bus.gain.value, e); bus.gain.exponentialRampToValueAtTime(0.0001, e + 0.3);
      setTimeout(() => { for (const n of nodes) { try { n.stop(); } catch (_) {} } bus.disconnect(); }, 400);
      this.playing = null;
    }
  };

  global.Sound = { meow, hiss, purr, babble, playVoice, Music, setVolume, setEnabled, voiceOf, nom, chirp, pop, kibble };
})(typeof window !== 'undefined' ? window : globalThis);
